import { expect, test } from '@playwright/test';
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
const sheet = (page: import('@playwright/test').Page) => page.locator('ol.sheet p');

test('n がないときは、すべての Node が、データの順に並ぶ', async ({ page }) => {
	await page.goto('/compose');
	await expect(sheet(page)).toHaveText(allIds.map(bodyOf));
});

test('除くと、その Node が消え、URL が結果(ID と版)になる', async ({ page }) => {
	await page.goto('/compose');
	const [first, second] = allIds;
	await page.locator(`li[data-node-id="${second}"]`).getByRole('link', { name: '除く' }).click();
	const rest = allIds.filter((id) => id !== second);
	await expect(sheet(page)).toHaveText(rest.map(bodyOf));
	expect(new URL(page.url()).searchParams.get('n')).toBe(rest.map((id) => `${id}@1`).join(','));
	expect(rest).toContain(first);
});

test('絞ると、タグが結びつける Node だけが残る', async ({ page }) => {
	await page.goto('/compose');
	await page
		.getByRole('navigation', { name: '絞る' })
		.getByRole('link', { name: narrowing.name })
		.click();
	await expect(sheet(page)).toHaveText(narrowing.nodeIds.map(bodyOf));
});

test('操作した結果の URL を、新しいタブで開くと、同じ紙面に戻る', async ({ page, context }) => {
	await page.goto('/compose');
	await page
		.getByRole('navigation', { name: '絞る' })
		.getByRole('link', { name: narrowing.name })
		.click();
	await page.locator('ol.sheet li').first().getByRole('link', { name: '除く' }).click();
	const expected = await sheet(page).allTextContents();

	const other = await context.newPage();
	await other.goto(page.url());
	await expect(sheet(other)).toHaveText(expected);
});

test('表示される URL は、いま開いている URL と同じ', async ({ page }) => {
	await page.goto('/compose');
	await page.locator('ol.sheet li').first().getByRole('link', { name: '除く' }).click();
	await expect(page).toHaveURL(/\?n=/);
	await expect(page.getByTestId('url')).toHaveText(page.url());
});

test('ブラウザの戻る操作で、前の紙面に戻れる', async ({ page }) => {
	await page.goto('/compose');
	await page.locator('ol.sheet li').first().getByRole('link', { name: '除く' }).click();
	await expect(sheet(page)).toHaveCount(allIds.length - 1);
	await page.goBack();
	await expect(sheet(page)).toHaveText(allIds.map(bodyOf));
});

test('すべて除くと、該当する Node がない、と表示される', async ({ page }) => {
	await page.goto('/compose?n=');
	await expect(page.getByText('該当する Node がありません')).toBeVisible();
});

test('読み取れない URL は、問題を示し、紙面は出さない', async ({ page }) => {
	await page.goto('/compose?n=zzz');
	await expect(page.getByText('この URL は、読み取れませんでした。')).toBeVisible();
	await expect(page.getByText('読み取れない指定です: zzz')).toBeVisible();
	await expect(sheet(page)).toHaveCount(0);
});

test('存在しない Node や版を指す URL は、その ID を示す', async ({ page }) => {
	await page.goto(`/compose?n=${allIds[0]}@99,node-999@1`);
	await expect(page.getByText('この URL が指す Node が、見つかりません。')).toBeVisible();
	await expect(page.locator('ul.problems li')).toHaveText([allIds[0], 'node-999']);
});

test.describe('JavaScript を無効にした場合', () => {
	test.use({ javaScriptEnabled: false });

	test('動かない旨を示す', async ({ page }) => {
		await page.goto('/compose');
		// `noscript` の中身は、画面の文字としては拾えないので、配信された HTML を調べる。
		expect(await page.content()).toContain('JavaScript がないと動きません');
		await expect(page.locator('ol.sheet')).toHaveCount(0);
	});
});
