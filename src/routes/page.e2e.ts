import { expect, test } from '@playwright/test';
import contentArticles from '../lib/data/content/arrangements.json' with { type: 'json' };
import sampleArticles from '../lib/data/sample/arrangements.json' with { type: 'json' };

// サイトと同じ順(本物のデータ、サンプルデータ)に並べる(`site-data.ts`)。
const articles = [...contentArticles, ...sampleArticles];

test('トップページには見出しとサブタイトルが表示される', async ({ page }) => {
	await page.goto('/');

	await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
	await expect(page.getByRole('heading', { level: 1, name: 'WWWyyy' })).toBeVisible();
	await expect(page.getByText('たるてぃのウェブサイト')).toBeVisible();
	// 見出し、サブタイトルの順に並ぶ。その後ろに検索欄、タグクラウド、記事の一覧が続く。
	await expect(page.locator('main')).toHaveText(/^\s*WWWyyy\s*たるてぃのウェブサイト/);
});

test('X や GitHub へのリンクは、トップページに置かない', async ({ page }) => {
	await page.goto('/');
	await expect(page.getByRole('link', { name: 'X', exact: true })).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'GitHub' })).toHaveCount(0);
});

test('紹介の記事は入口に、ほかの記事は一覧に並び、記事へ移れる', async ({ page }) => {
	await page.goto('/');
	const list = page.getByRole('navigation', { name: '記事' });
	// サイトの紹介の記事(先頭)は、副題のすぐ下の入口にあるので、一覧には出ない
	const [about, ...others] = articles;
	await expect(list.getByRole('link')).toHaveText(others.map((article) => article.title));

	const cloud = await page.getByRole('navigation', { name: 'タグ' }).boundingBox();
	const box = await list.boundingBox();
	expect(box!.y).toBeGreaterThanOrEqual(cloud!.y + cloud!.height);

	await page.getByRole('link', { name: about.title, exact: true }).click();
	await expect(page).toHaveURL(new RegExp(`/articles/${about.id}$`));
	await expect(page.getByRole('heading', { level: 1, name: about.title })).toBeVisible();

	// 左上のサイト名から、トップへ戻れる
	await page.getByRole('link', { name: 'WWWyyy', exact: true }).click();
	await expect(page).toHaveURL('/');
});

test('罫線は画面の縦中央にある', async ({ page }) => {
	for (const size of [
		{ width: 1280, height: 800 },
		{ width: 375, height: 812 }
	]) {
		await page.setViewportSize(size);
		await page.goto('/');

		const box = await page.locator('hr').boundingBox();
		expect(box).not.toBeNull();
		const center = box!.y + box!.height / 2;
		expect(Math.abs(center - size.height / 2)).toBeLessThan(1);
	}
});

test('背景色は #f7f4ef', async ({ page }) => {
	await page.goto('/');

	const background = await page.evaluate(
		() => getComputedStyle(document.documentElement).backgroundColor
	);
	expect(background).toBe('rgb(247, 244, 239)');
});
