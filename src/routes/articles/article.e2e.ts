import { expect, test } from '@playwright/test';
import articles from '../../lib/data/sample/arrangements.json' with { type: 'json' };
import nodes from '../../lib/data/sample/sprig-nodes.json' with { type: 'json' };

const bodyOf = (id: string) => nodes.find((node) => node.id === id)!.body;
const nodeIdsOf = (article: (typeof articles)[number]) =>
	article.order.flatMap((item) => (item.kind === 'node' ? [item.id] : []));
const [first, second] = articles;
// 2 つの記事が共有している Node
const sharedId = nodeIdsOf(first).find((id) => nodeIdsOf(second).includes(id))!;

test('2 件以上のサンプル記事を、URL から開ける', async ({ page }) => {
	expect(articles.length).toBeGreaterThanOrEqual(2);
	for (const article of articles) {
		await page.goto(`/articles/${article.id}`);
		await expect(page.getByRole('heading', { level: 1, name: article.title })).toBeVisible();
	}
});

test('記事の本文は、構成どおりの順序で表示される', async ({ page }) => {
	for (const article of articles) {
		await page.goto(`/articles/${article.id}`);
		await expect(page.locator('article p')).toHaveText(nodeIdsOf(article).map(bodyOf));
	}
});

test('同じ Node を含む、異なる記事を閲覧できる', async ({ page }) => {
	await page.goto(`/articles/${first.id}`);
	await expect(page.getByText(bodyOf(sharedId))).toBeVisible();

	// 記事の一覧から、もう一方の記事へ移る
	await page
		.getByRole('navigation', { name: '記事の一覧' })
		.getByRole('link', { name: second.title })
		.click();
	await expect(page).toHaveURL(`/articles/${second.id}`);
	await expect(page.locator('article').getByText(bodyOf(sharedId))).toBeVisible();
});

test('記事の一覧では、今読んでいる記事だけが現在位置として示される', async ({ page }) => {
	await page.goto(`/articles/${first.id}`);
	const nav = page.getByRole('navigation', { name: '記事の一覧' });
	await expect(nav.getByRole('link', { name: first.title })).toHaveAttribute(
		'aria-current',
		'page'
	);
	await expect(nav.getByRole('link', { name: second.title })).not.toHaveAttribute('aria-current');
});

test('記事から扉ページへ戻れる', async ({ page }) => {
	await page.goto(`/articles/${first.id}`);
	await page.getByRole('link', { name: '扉ページ' }).click();
	await expect(page).toHaveURL('/');
	await expect(page.getByRole('heading', { level: 1, name: 'WWWyyy' })).toBeVisible();
});

test('存在しない記事は 404 になる', async ({ page }) => {
	const response = await page.goto('/articles/nothing');
	expect(response?.status()).toBe(404);
});

test('スマートフォンの幅でも、横にはみ出さない', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 812 });
	for (const path of ['/', ...articles.map((article) => `/articles/${article.id}`)]) {
		await page.goto(path);
		const overflow = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth
		);
		expect(overflow, path).toBeLessThanOrEqual(0);
	}
});

test.describe('JavaScript を無効にした場合', () => {
	test.use({ javaScriptEnabled: false });

	test('記事の本文を静的な HTML として読める', async ({ page }) => {
		for (const article of articles) {
			await page.goto(`/articles/${article.id}`);
			await expect(page.getByRole('heading', { level: 1, name: article.title })).toBeVisible();
			await expect(page.locator('article p')).toHaveText(nodeIdsOf(article).map(bodyOf));
		}
	});
});
