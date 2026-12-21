import { expect, test } from '@playwright/test';
import { compare, pageSize, shoot, viewports } from '../pixel-diff';

// PoC 01 — 紙面の完全な複製。Content Layer と Animation Layer のスクリーンショットを、
// 同じ実行の中で撮って、1 画素ずつ比べる。基準画像のファイルは作らない(書体や OS で変わるため)。
// 合格の基準は、数値を測ってから決める(docs/roadmap.md)。今は、測った値を報告し、
// 「Animation Layer が実際に表示されている」「差分の計測が、ずれを検出できる」ことだけを確かめる。

for (const viewport of viewports) {
	test(`${viewport.name}: Content Layer と Animation Layer の差を測る`, async ({ browser }) => {
		const { name, ...size } = viewport;
		const context = await browser.newContext({
			viewport: { width: size.width, height: size.height },
			deviceScaleFactor: size.deviceScaleFactor
		});
		const page = await context.newPage();
		await page.goto('/lab/transition-01');

		const controls = page.locator('.controls');
		await expect(controls).not.toHaveAttribute('data-glyphs', '0');
		const glyphs = Number(await controls.getAttribute('data-glyphs'));
		const area = await pageSize(page);
		const shot = () => shoot(page, area);

		await expect(page.locator('html')).toHaveAttribute('data-layer', 'content');
		const content = await shot();

		await page.keyboard.press('t');
		await expect(page.locator('html')).toHaveAttribute('data-layer', 'animation');
		// Animation Layer が実際に表示され、Content Layer は隠れている
		await expect(page.locator('main')).toHaveCSS('visibility', 'hidden');
		await expect(page.locator('[data-animation-layer] [data-glyph]')).toHaveCount(glyphs);
		await expect(page.locator('[data-animation-layer]')).toHaveCSS('visibility', 'visible');
		const animation = await shot();

		const diff = await compare(page, content, animation);
		await test.info().attach('content.png', { body: content, contentType: 'image/png' });
		await test.info().attach('animation.png', { body: animation, contentType: 'image/png' });

		// 差分の計測が、ずれを検出できることを確かめる(複製を 1 px ずらす)
		await page.locator('[data-animation-layer]').evaluate((layer) => (layer.style.left = '1px'));
		const shifted = await compare(page, content, await shot());
		expect(shifted.different).toBeGreaterThan(diff.different);

		const offsets = await controls.locator('p').last().textContent();
		const report = `${name}(${size.width}x${size.height}、倍率 ${size.deviceScaleFactor}): ${glyphs} 字。異なる画素 ${diff.different} / ${diff.total}(${((diff.different / diff.total) * 100).toFixed(4)}%)、色の差の最大 ${diff.maxDelta}、差のある範囲 ${JSON.stringify(diff.box)}。1 px ずらした場合 ${shifted.different}。${offsets?.replace(/\s+/g, ' ').trim()}`;
		test.info().annotations.push({ type: 'pixel-diff', description: report });
		console.log(report);

		await context.close();
	});
}

test('画面の幅が変わり、紙面の位置だけが変わっても、複製は元の文字に重なる', async ({ page }) => {
	// 紙面の幅は最大 34em なので、広い画面では、幅を変えても紙面の大きさは変わらず、位置だけが変わる。
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/lab/transition-01');
	await expect(page.locator('.controls')).not.toHaveAttribute('data-glyphs', '0');
	await page.setViewportSize({ width: 1000, height: 800 });

	// 見出しの最初の字と、複製の最初の字の位置を比べる
	const gap = () =>
		page.evaluate(() => {
			const text = document.querySelector('main h1')!.firstChild!;
			const range = document.createRange();
			range.setStart(text, 0);
			range.setEnd(text, 1);
			const original = range.getBoundingClientRect();
			const replica = document.querySelector('[data-glyph]')!.getBoundingClientRect();
			return Math.max(Math.abs(original.left - replica.left), Math.abs(original.top - replica.top));
		});
	await expect.poll(gap).toBeLessThan(0.01);
});

test('ページの幅だけが狭まり(スクロールバーが出たときなど)、紙面が横にずれても、複製は元の文字に重なる', async ({
	page
}) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/lab/transition-01');
	await expect(page.locator('.controls')).not.toHaveAttribute('data-glyphs', '0');
	// スクロールバーの場所は、いつも空けてある(組み替えの途中で、紙面がずれないように)
	await expect(page.locator('html')).toHaveCSS('scrollbar-gutter', 'stable');
	// スクロールバーが出たときと同じように、画面の大きさは変えずに、ページの幅だけを 15 px 狭める
	await page.evaluate(() => (document.documentElement.style.width = 'calc(100% - 15px)'));

	const gap = () =>
		page.evaluate(() => {
			const text = document.querySelector('main h1')!.firstChild!;
			const range = document.createRange();
			range.setStart(text, 0);
			range.setEnd(text, 1);
			const original = range.getBoundingClientRect();
			const replica = document.querySelector('[data-glyph]')!.getBoundingClientRect();
			return Math.max(Math.abs(original.left - replica.left), Math.abs(original.top - replica.top));
		});
	await expect.poll(gap).toBeLessThan(0.01);
});
