import { expect, test } from '@playwright/test';
import nodes from '../../lib/data/sample/sprig-nodes.json' with { type: 'json' };
import tags from '../../lib/data/sample/tags.json' with { type: 'json' };

const bodyOf = (id: string) => nodes.find((node) => node.id === id)!.body;
const [first, second] = tags;
// 2 つのタグが共有している Node
const sharedId = first.nodeIds.find((id) => second.nodeIds.includes(id))!;

test('タグクラウドに、すべてのタグがリンクとして表示される', async ({ page }) => {
	await page.goto('/');
	const links = page.getByRole('navigation', { name: 'タグ' }).getByRole('link');
	await expect(links).toHaveText(tags.map((tag) => tag.name));
});

test('タグクラウドでは、結びつく Node の多いタグほど文字が大きい', async ({ page }) => {
	await page.goto('/');
	const sizeOf = async (name: string) =>
		page
			.getByRole('navigation', { name: 'タグ' })
			.getByRole('link', { name })
			.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));

	const many = tags.reduce((a, b) => (b.nodeIds.length > a.nodeIds.length ? b : a));
	const few = tags.reduce((a, b) => (b.nodeIds.length < a.nodeIds.length ? b : a));
	test.skip(many.nodeIds.length === few.nodeIds.length, '重みに差のあるサンプルが必要');
	expect(await sizeOf(many.name)).toBeGreaterThan(await sizeOf(few.name));
});

test('タグクラウドから、タグのページへ移動し、Node が定義順に表示される', async ({ page }) => {
	for (const tag of tags) {
		await page.goto('/');
		await page
			.getByRole('navigation', { name: 'タグ' })
			.getByRole('link', { name: tag.name })
			.click();
		await expect(page).toHaveURL(`/tags/${tag.id}`);
		await expect(page.getByRole('heading', { level: 1, name: tag.name })).toBeVisible();
		await expect(page.locator('article p')).toHaveText(tag.nodeIds.map(bodyOf));
	}
});

test('同じ Node を、複数のタグのページで読める', async ({ page }) => {
	for (const tag of [first, second]) {
		await page.goto(`/tags/${tag.id}`);
		await expect(page.getByText(bodyOf(sharedId))).toBeVisible();
	}
});

test('タグのページからトップページへ戻れる', async ({ page }) => {
	await page.goto(`/tags/${first.id}`);
	await page.getByRole('link', { name: 'トップページ' }).click();
	await expect(page).toHaveURL('/');
});

test('存在しないタグは 404 になる', async ({ page }) => {
	const response = await page.goto('/tags/nothing');
	expect(response?.status()).toBe(404);
});

test.describe('検索欄', () => {
	test('自由記述だけで検索し、結果を選んで開ける', async ({ page }) => {
		await page.goto('/');
		await page.getByRole('searchbox', { name: '自由記述' }).fill('こんせぷと');
		await page.getByRole('button', { name: '検索' }).click();

		const results = page.getByRole('list', { name: '検索結果' });
		await expect(results.getByRole('link')).toHaveText([first.name]);
		await results.getByRole('link', { name: first.name }).click();
		await expect(page).toHaveURL(`/tags/${first.id}`);
	});

	test('誤字があっても検索できる', async ({ page }) => {
		await page.goto('/');
		await page.getByRole('searchbox', { name: '自由記述' }).fill('スポワ');
		await page.getByRole('button', { name: '検索' }).click();
		await expect(
			page.getByRole('list', { name: '検索結果' }).getByRole('link', { name: second.name })
		).toBeVisible();
	});

	test('タグの選択だけで検索すると、そのタグと関連するタグが出る', async ({ page }) => {
		await page.goto('/');
		await page.getByRole('combobox', { name: 'タグ' }).selectOption(first.id);
		await page.getByRole('button', { name: '検索' }).click();

		const results = page.getByRole('list', { name: '検索結果' });
		await expect(results.getByRole('link').first()).toHaveText(first.name);
		await expect(results.getByRole('link', { name: second.name })).toBeVisible();
	});

	test('一致しない語では、見つからなかったと表示する', async ({ page }) => {
		await page.goto('/');
		await page.getByRole('searchbox', { name: '自由記述' }).fill('まったく関係ない言葉');
		await page.getByRole('button', { name: '検索' }).click();
		await expect(page.getByText('見つかりませんでした。')).toBeVisible();
	});

	test('スマートフォンの幅でも、結果が出ても横にはみ出さない', async ({ page }) => {
		await page.setViewportSize({ width: 375, height: 812 });
		await page.goto('/');
		await page.getByRole('combobox', { name: 'タグ' }).selectOption(first.id);
		await page.getByRole('button', { name: '検索' }).click();
		await expect(page.getByRole('list', { name: '検索結果' })).toBeVisible();
		const overflow = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth
		);
		expect(overflow).toBeLessThanOrEqual(0);
	});
});

test.describe('JavaScript を無効にした場合', () => {
	test.use({ javaScriptEnabled: false });

	test('検索欄は出ないが、タグクラウドからタグのページへ辿れる', async ({ page }) => {
		await page.goto('/');
		await expect(page.getByRole('search')).toHaveCount(0);
		await page.getByRole('link', { name: first.name }).click();
		await expect(page).toHaveURL(`/tags/${first.id}`);
		await expect(page.locator('article p')).toHaveText(first.nodeIds.map(bodyOf));
	});
});
