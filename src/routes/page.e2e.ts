import { expect, test } from '@playwright/test';

test('扉ページには必要な文言とリンクが表示される', async ({ page }) => {
	await page.goto('/');

	await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
	await expect(page.getByRole('heading', { level: 1, name: 'WWWyyy' })).toBeVisible();
	await expect(page.getByText('たるてぃのウェブサイト')).toBeVisible();
	// 扉ページの文言は、記事への入口が加わっても、見出し・サブタイトル・外部リンクがこの順に並ぶ。
	await expect(page.locator('main')).toHaveText(
		/^\s*WWWyyy\s*たるてぃのウェブサイト[\s\S]*X\s*GitHub\s*$/
	);

	await expect(page.getByRole('link', { name: 'X' })).toHaveAttribute(
		'href',
		'https://x.com/tarutyyy'
	);
	await expect(page.getByRole('link', { name: 'GitHub' })).toHaveAttribute(
		'href',
		'https://github.com/tarutyyy'
	);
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
