import { expect, test } from '@playwright/test';
import articles from '../../lib/data/content/arrangements.json' with { type: 'json' };
import nodes from '../../lib/data/content/sprig-nodes.json' with { type: 'json' };

const allIds = nodes.map((node) => node.id);
const [n1, , n3, , n5] = allIds;

const bodyOf = (id: string) => nodes.find((node) => node.id === id)!.body;
const nodeIdsOf = (article: (typeof articles)[number]) =>
	article.order.flatMap((item) => (item.kind === 'node' ? [item.id] : []));
const [first] = articles;

test('すべての記事を、URL から開ける', async ({ page }) => {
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

test('紙面の終わりの目次では、今読んでいる記事だけが現在位置として示される', async ({ page }) => {
	await page.goto(`/articles/${first.id}`);
	const nav = page.getByRole('navigation', { name: '目次' });
	await expect(nav.getByRole('link', { name: first.title })).toHaveAttribute(
		'aria-current',
		'page'
	);
});

test('記事からトップページへ戻れる', async ({ page }) => {
	await page.goto(`/articles/${first.id}`);
	await page.locator('footer').getByRole('link', { name: 'WWWyyy' }).click();
	await expect(page).toHaveURL('/');
	await expect(page.getByRole('heading', { level: 1, name: 'WWWyyy' })).toBeVisible();
});

test('存在しない記事は 404 になる', async ({ page }) => {
	const response = await page.goto('/articles/nothing');
	expect(response?.status()).toBe(404);
});

test('スマートフォンの幅でも、横にはみ出さない', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 812 });
	for (const path of [
		'/',
		'/tags',
		'/compose',
		...articles.map((article) => `/articles/${article.id}`)
	]) {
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

test.describe('記事の中での組み替え', () => {
	const article = first;
	const path = `/articles/${article.id}`;
	/** 著者の読み順から、要素を番号で除いた文章。 */
	const without = (...dropped: number[]) =>
		article.order
			.filter((_, index) => !dropped.includes(index))
			.map((item) => (item.kind === 'node' ? bodyOf(item.id) : (item as { text?: string }).text!));
	const paragraphs = (page: import('@playwright/test').Page) =>
		page.locator('article .article-body p');

	test('段落を除くと、記事のまま組み変わり、足すと、元の記事に戻る', async ({ page }) => {
		await page.goto(path);
		await expect(paragraphs(page)).toHaveText(without());
		await page.getByRole('button', { name: 'この紙面を組み替える' }).click();
		await page.locator(`p[data-node-id="${n3}"]`).getByRole('link', { name: '除く' }).click();
		await expect(page).toHaveURL(
			`${path}?n=${allIds
				.filter((id) => id !== n3)
				.map((id) => `${id}@1`)
				.join(',')}`
		);
		// 題名は記事のまま
		await expect(page.getByRole('heading', { level: 1, name: article.title })).toBeVisible();
		await expect(page.getByText('組み替えた紙面です。')).toBeVisible();
		await page.getByRole('button', { name: '組み替えを終える' }).click();
		const removed = article.order.findIndex((item) => item.id === n3);
		await expect(paragraphs(page)).toHaveText(without(removed));

		await page.getByRole('button', { name: 'この紙面を組み替える' }).click();
		await page.getByRole('list', { name: '足せる考え' }).getByRole('link').first().click();
		await expect(page).toHaveURL(path);
		await page.getByRole('button', { name: '組み替えを終える' }).click();
		await expect(paragraphs(page)).toHaveText(without());
	});

	test('途中の段落を除いても、読んでいる場所から離れない', async ({ page }) => {
		await page.setViewportSize({ width: 375, height: 600 });
		await page.goto(path);
		await page.getByRole('button', { name: 'この紙面を組み替える' }).click();
		const link = page.locator(`p[data-node-id="${n3}"]`).getByRole('link', { name: '除く' });
		await link.click();
		await expect(page).toHaveURL(/\?n=/);
		await expect(page.locator('html[data-turning]')).toHaveCount(0);
		expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
	});

	test('組み替えた URL を開くと、同じ紙面が見え、元の記事に戻れる', async ({ page }) => {
		await page.goto(`${path}?n=${n5}@1,${n1}@1`);
		await expect(paragraphs(page)).toHaveText([n5, n1].map(bodyOf));
		await page.getByRole('link', { name: '元の紙面に戻る' }).click();
		await expect(page).toHaveURL(path);
		await expect(paragraphs(page)).toHaveText(without());
	});
});
