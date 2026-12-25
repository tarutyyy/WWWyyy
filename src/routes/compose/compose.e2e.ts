import { expect, test, type Page } from '@playwright/test';
import contentNodes from '../../lib/data/content/sprig-nodes.json' with { type: 'json' };
import contentTags from '../../lib/data/content/tags.json' with { type: 'json' };
import sampleNodes from '../../lib/data/sample/sprig-nodes.json' with { type: 'json' };
import sampleTags from '../../lib/data/sample/tags.json' with { type: 'json' };

// サイトと同じ順(本物のデータ、サンプルデータ)に並べる(`site-data.ts`)。
const nodes = [...contentNodes, ...sampleNodes];
const tags = [...contentTags, ...sampleTags];

const bodyOf = (id: string) => nodes.find((node) => node.id === id)!.body;
const allIds = nodes.map((node) => node.id);
// 一部の Node にだけ結びつくタグ(絞ると、紙面が変わる)
const narrowing = tags.find((tag) => tag.nodeIds.length < allIds.length)!;
const sheet = (page: Page) => page.locator('article p[data-node-id]');

/** 組み替えの操作を出す。 */
async function edit(page: Page, path: string) {
	await page.goto(path);
	await page.getByRole('button', { name: 'この紙面を組み替える' }).click();
	await expect(page.getByRole('button', { name: '組み替えを終える' })).toBeVisible();
}
const exclude = (page: Page, id: string) =>
	page.locator(`p[data-node-id="${id}"]`).getByRole('link', { name: '除く' }).click();
/** 操作の文字を除いた、段落の本文。 */
const shown = (page: Page) =>
	page.evaluate(() =>
		[...document.querySelectorAll('article p[data-node-id]')].map((p) => p.firstChild!.textContent)
	);

test('n がないときは、すべての Node が、データの順に並ぶ', async ({ page }) => {
	await page.goto('/compose');
	await expect(sheet(page)).toHaveText(allIds.map(bodyOf));
});

test('除くと、その Node が消え、URL が結果(ID と版)になる', async ({ page }) => {
	await edit(page, '/compose');
	const [, second] = allIds;
	await exclude(page, second);
	const rest = allIds.filter((id) => id !== second);
	await expect.poll(() => shown(page)).toEqual(rest.map(bodyOf));
	expect(new URL(page.url()).searchParams.get('n')).toBe(rest.map((id) => `${id}@1`).join(','));
});

test('絞ると、タグが結びつける Node だけが残り、その URL を開くと、同じ紙面に戻る', async ({
	page,
	context
}) => {
	await edit(page, '/compose');
	await page
		.getByRole('list', { name: '絞る' })
		.getByRole('link', { name: narrowing.name, exact: true })
		.click();
	const expected = narrowing.nodeIds.map(bodyOf);
	await expect.poll(() => shown(page)).toEqual(expected);

	const other = await context.newPage();
	await other.goto(page.url());
	await expect(sheet(other)).toHaveText(expected);
});

test('ブラウザの戻る操作で、前の紙面に戻れる', async ({ page }) => {
	await edit(page, '/compose');
	await exclude(page, allIds[0]);
	await expect(sheet(page)).toHaveCount(allIds.length - 1);
	await page.goBack();
	await expect(sheet(page)).toHaveCount(allIds.length);
});

test('読み取れない URL や、存在しない Node を指す URL は、そのことを伝え、元の紙面を見せる', async ({
	page
}) => {
	for (const n of ['こわれた文字列', 'node-999@1', 'node-1@99']) {
		await page.goto(`/compose?n=${encodeURIComponent(n)}`);
		await expect(page.getByRole('status')).toContainText('読み取れませんでした');
		await expect(sheet(page)).toHaveCount(allIds.length);
	}
});
