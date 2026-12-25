import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import contentNodes from '../../lib/data/content/sprig-nodes.json' with { type: 'json' };

// 読者の画面と、読者の AI Agent が、MCP でつながること。本番と同じ workerd と D1 で動かす。

const bodyOf = (id: string) => contentNodes.find((node) => node.id === id)!.body;
const sheet = (page: Page) => page.locator('article p[data-node-id]');

type ToolResult = {
	isError?: boolean;
	content: { text: string }[];
	structuredContent: { nodes: { id: string }[]; notes: { id: string }[]; id: string };
};

/** AI Agent の代わりに、MCP の道具を呼ぶ。 */
async function call(
	request: APIRequestContext,
	address: string,
	name: string,
	args: object = {}
): Promise<ToolResult> {
	const response = await request.post(address, {
		headers: { accept: 'application/json, text/event-stream' },
		data: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }
	});
	expect(response.status()).toBe(200);
	const text = await response.text();
	const data = text.startsWith('{') ? text : /^data: (.+)$/m.exec(text)![1];
	return (JSON.parse(data) as { result: ToolResult }).result;
}

async function connect(page: Page, path: string): Promise<string> {
	await page.goto(path);
	await page.getByRole('button', { name: 'AI Agent をつなぐ' }).click();
	return (await page.getByTestId('mcp-address').textContent())!;
}

test('AI Agent が組み替えると、読者の画面の字が組み変わり、元の記事に戻れる', async ({
	page,
	request
}) => {
	const address = await connect(page, '/articles/article-1');

	// AI Agent は、読者が開いている記事の Node を読める
	const current = await call(request, address, 'get_current_paper');
	expect(current.structuredContent.nodes.map((node) => node.id)).toEqual(
		contentNodes.map((node) => node.id)
	);

	await call(request, address, 'show_paper', { nodeIds: ['node-5', 'node-3'] });
	await expect(page.locator('[data-animation-layer]')).toHaveCount(2);
	// 記事を離れずに、その記事のまま組み変わる
	await expect(page).toHaveURL(/\/articles\/article-1\?n=node-5@1,node-3@1$/);
	await expect(page.getByRole('heading', { level: 1, name: 'このサイトについて' })).toBeVisible();
	await expect(sheet(page)).toHaveText([bodyOf('node-5'), bodyOf('node-3')]);
	await expect(page.locator('[data-animation-layer]')).toHaveCount(0);

	await call(request, address, 'add_to_paper', { nodeId: 'node-1', after: 'node-5' });
	await expect(sheet(page)).toHaveText(['node-5', 'node-1', 'node-3'].map(bodyOf));

	await page.getByRole('link', { name: '元の紙面に戻る' }).click();
	await expect(page).toHaveURL(/\/articles\/article-1$/);
	await expect(page.getByRole('heading', { level: 1, name: 'このサイトについて' })).toBeVisible();
});

test('読者が画面で組み替えると、AI Agent からも、その紙面が見える', async ({ page, request }) => {
	const address = await connect(page, '/compose?n=node-1@1,node-2@1');
	await page.getByRole('button', { name: 'この紙面を組み替える' }).click();
	await page.locator('p[data-node-id="node-1"]').getByRole('link', { name: '除く' }).click();
	await expect(sheet(page)).toHaveText([bodyOf('node-2')]);
	await expect
		.poll(async () =>
			(await call(request, address, 'get_current_paper')).structuredContent.nodes.map((n) => n.id)
		)
		.toEqual(['node-2']);
});

test('再読み込みしても、つながりは続く。切り離すと、使えなくなる', async ({ page, request }) => {
	const address = await connect(page, '/articles/article-1');
	await page.reload();
	await expect(page.getByTestId('mcp-address')).toHaveText(address);
	await page.getByRole('button', { name: '切り離す' }).click();
	await expect(page.getByRole('button', { name: 'AI Agent をつなぐ' })).toBeVisible();
	await expect.poll(async () => (await request.post(address, { data: {} })).status()).toBe(404);
});

test('サイトにない Node や、自由な文字列は、置けない', async ({ request, baseURL }) => {
	for (const n of ['node-999@1', 'こんにちは', 3]) {
		const response = await request.post('/session', {
			data: { n },
			headers: { origin: baseURL! }
		});
		expect(response.status()).toBe(400);
	}
});

test.describe('AI の補足', () => {
	const notes = (page: Page) => page.getByRole('complementary', { name: 'AI の補足' });

	test('Node の直後に、著者の文章と分けて出る。URL と本文は変わらず、消すこともできる', async ({
		page,
		request
	}) => {
		const address = await connect(page, '/articles/article-1');
		const before = await sheet(page).allTextContents();
		const add = (nodeId: string, text: string) =>
			call(request, address, 'add_note', { nodeId, text });

		const first = await add('node-3', '<b>紙面</b>とは、読む面のことです。');
		await expect(notes(page)).toHaveCount(1);
		// 書式や HTML は、文字のまま出す
		await expect(notes(page)).toContainText('<b>紙面</b>とは、読む面のことです。');
		await expect(page.locator('p[data-node-id="node-3"] + aside')).toHaveCount(1);
		await expect(page).toHaveURL(/\/articles\/article-1$/);
		await expect(sheet(page)).toHaveText(before);
		const font = (selector: string) =>
			page.locator(selector).evaluate((element) => getComputedStyle(element).fontFamily);
		expect(await font('aside .text')).not.toBe(await font('p[data-node-id="node-3"]'));

		// 組み替えても、Node についていく
		await call(request, address, 'show_paper', { nodeIds: ['node-3', 'node-1'] });
		await expect(sheet(page)).toHaveText([bodyOf('node-3'), bodyOf('node-1')]);
		await expect(page.locator('p[data-node-id="node-3"] + aside')).toHaveCount(1);
		expect((await add('node-5', '補足')).isError).toBe(true);

		// AI Agent が消す
		await call(request, address, 'remove_note', { noteId: first.structuredContent.id });
		await expect(notes(page)).toHaveCount(0);

		// 読者が消す
		await add('node-1', '読者が消す補足');
		await notes(page).getByRole('button', { name: '消す' }).click();
		await expect(notes(page)).toHaveCount(0);
		await expect
			.poll(async () => (await call(request, address, 'get_current_paper')).structuredContent.notes)
			.toEqual([]);
	});

	test('その読者の画面にだけ出て、読み込み直すと消える。つながりは続く', async ({
		page,
		request,
		browser
	}) => {
		const address = await connect(page, '/articles/article-1');
		const other = await (await browser.newContext()).newPage();
		await connect(other, new URL(page.url()).href);

		await call(request, address, 'add_note', { nodeId: 'node-1', text: '一時的な補足' });
		await expect(notes(page)).toHaveCount(1);
		await other.waitForTimeout(1500); // 置き場を 1 回は見に行くまで待つ
		await expect(notes(other)).toHaveCount(0);

		await page.reload();
		await expect(page.getByTestId('mcp-address')).toHaveText(address);
		await expect
			.poll(async () => (await call(request, address, 'get_current_paper')).structuredContent.notes)
			.toEqual([]);
		await page.waitForTimeout(1500);
		await expect(notes(page)).toHaveCount(0);

		await call(request, address, 'add_note', { nodeId: 'node-1', text: '開き直した後の補足' });
		await expect(notes(page)).toContainText('開き直した後の補足');
	});
});
