import { expect, test } from '@playwright/test';
import nodes from '../../lib/data/content/sprig-nodes.json' with { type: 'json' };
import contentTags from '../../lib/data/content/tags.json' with { type: 'json' };

const bodyOf = (id: string) => nodes.find((node) => node.id === id)!.body;
const tags = contentTags as { id: string; name: string; aliases: string[]; nodeIds: string[] }[];
// 1 つの Node を共有する 2 つのタグを選ぶ
const shares = (a: { nodeIds: string[] }, b: { nodeIds: string[] }) =>
	a.nodeIds.some((id) => b.nodeIds.includes(id));
const first = tags.find((tag) => tags.some((other) => other !== tag && shares(tag, other)))!;
const second = tags.find((tag) => tag !== first && first !== undefined && shares(first, tag))!;
const sharedId = first?.nodeIds.find((id) => second?.nodeIds.includes(id));

// タグは著者が付けるもの。まだないうちは、飛ばす(実行した結果に skipped と出る)。
const needsTags = () =>
	test.skip(tags.length < 2 || !sharedId, '1 つの Node を共有する 2 つのタグが必要');

test('目次の「タグ」の行から、タグの紙面へ移れる', async ({ page }) => {
	await page.goto('/');
	const contents = page.getByRole('navigation', { name: '目次' });
	await contents.getByRole('link', { name: 'タグ', exact: true }).click();
	await expect(page).toHaveURL('/tags');
	await expect(page.getByRole('heading', { level: 1, name: 'タグ' })).toBeVisible();
	await expect(contents.getByRole('link', { name: 'タグ', exact: true })).toHaveAttribute(
		'aria-current',
		'page'
	);
});

test('タグクラウドに、すべてのタグがリンクとして表示される', async ({ page }) => {
	needsTags();
	await page.goto('/tags');
	const links = page.getByRole('navigation', { name: 'タグ' }).getByRole('link');
	await expect(links).toHaveText(tags.map((tag) => tag.name));
});

test('タグクラウドでは、結びつく Node の多いタグほど文字が大きい', async ({ page }) => {
	needsTags();
	await page.goto('/tags');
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
	needsTags();
	for (const tag of tags) {
		await page.goto('/tags');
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
	needsTags();
	for (const tag of [first, second]) {
		await page.goto(`/tags/${tag.id}`);
		await expect(page.getByText(bodyOf(sharedId!))).toBeVisible();
	}
});

test('タグのページからトップページへ戻れる', async ({ page }) => {
	needsTags();
	await page.goto(`/tags/${first.id}`);
	await page.getByRole('banner').getByRole('link', { name: 'WWWyyy' }).click();
	await expect(page).toHaveURL('/');
});

test('存在しないタグは 404 になる', async ({ page }) => {
	const response = await page.goto('/tags/nothing');
	expect(response?.status()).toBe(404);
});

test.describe('検索欄', () => {
	test('自由記述だけで検索し、結果を選んで開ける', async ({ page }) => {
		needsTags();
		await page.goto('/tags');
		await page.getByRole('searchbox', { name: '自由記述' }).fill(first.name);
		await page.getByRole('button', { name: '検索' }).click();

		const results = page.getByRole('list', { name: '検索結果' });
		await expect(results.getByRole('link')).toContainText([first.name]);
		await results.getByRole('link', { name: first.name }).click();
		await expect(page).toHaveURL(`/tags/${first.id}`);
	});

	test('タグの名前で検索できる', async ({ page }) => {
		needsTags();
		await page.goto('/tags');
		await page.getByRole('searchbox', { name: '自由記述' }).fill(second.name);
		await page.getByRole('button', { name: '検索' }).click();
		await expect(
			page.getByRole('list', { name: '検索結果' }).getByRole('link', { name: second.name })
		).toBeVisible();
	});

	test('タグの選択だけで検索すると、そのタグと関連するタグが出る', async ({ page }) => {
		needsTags();
		await page.goto('/tags');
		await page.getByRole('combobox', { name: 'タグ' }).selectOption(first.id);
		await page.getByRole('button', { name: '検索' }).click();

		const results = page.getByRole('list', { name: '検索結果' });
		await expect(results.getByRole('link').first()).toHaveText(first.name);
		await expect(results.getByRole('link', { name: second.name })).toBeVisible();
	});

	test('一致しない語では、見つからなかったと表示する', async ({ page }) => {
		needsTags();
		await page.goto('/tags');
		await page.getByRole('searchbox', { name: '自由記述' }).fill('まったく関係ない言葉');
		await page.getByRole('button', { name: '検索' }).click();
		await expect(page.getByText('見つかりませんでした。')).toBeVisible();
	});

	test('スマートフォンの幅でも、結果が出ても横にはみ出さない', async ({ page }) => {
		needsTags();
		await page.setViewportSize({ width: 375, height: 812 });
		await page.goto('/tags');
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
		needsTags();
		await page.goto('/tags');
		await expect(page.getByRole('search')).toHaveCount(0);
		await page.getByRole('link', { name: first.name }).click();
		await expect(page).toHaveURL(`/tags/${first.id}`);
		await expect(page.locator('article p')).toHaveText(first.nodeIds.map(bodyOf));
	});
});
