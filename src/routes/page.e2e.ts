import { expect, test } from '@playwright/test';

test('扉ページには見出しとサブタイトルが表示される', async ({ page }) => {
	await page.goto('/');

	await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
	await expect(page.getByRole('heading', { level: 1, name: 'WWWyyy' })).toBeVisible();
	await expect(page.getByText('たるてぃのウェブサイト')).toBeVisible();
	// 見出し、サブタイトルの順に並ぶ。その後ろに検索欄とタグクラウドが続く。
	await expect(page.locator('main')).toHaveText(/^\s*WWWyyy\s*たるてぃのウェブサイト/);
});

test('X や GitHub、記事へのリンクは、扉ページに置かない', async ({ page }) => {
	await page.goto('/');
	await expect(page.getByRole('link', { name: 'X', exact: true })).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'GitHub' })).toHaveCount(0);
	await expect(page.locator('a[href^="/articles/"]')).toHaveCount(0);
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
