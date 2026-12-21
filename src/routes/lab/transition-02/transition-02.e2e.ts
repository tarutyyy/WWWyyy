import { expect, test } from '@playwright/test';
import { compare, pageSize, paperArea, shoot, viewports } from '../pixel-diff';

// PoC 02 — 文字の分離と移動。字を 1 字ずつ散らして戻し、次のことを確かめる。
// - 動いている途中、字はそれぞれ別の位置にある(1 字ずつ独立して動いている)。切り抜いた字も動く。
// - 戻った後の複製は、動かす前の紙面と、PoC 01 と同じ程度に一致する。
// - 戻った後は、Content Layer に戻る。
// 合格の基準は、PoC 01 と同じく未定。測った値を報告する。

for (const viewport of viewports) {
	test(`${viewport.name}: 字を散らして戻し、元の紙面との差を測る`, async ({ browser }) => {
		const { name, ...size } = viewport;
		const context = await browser.newContext({
			viewport: { width: size.width, height: size.height },
			deviceScaleFactor: size.deviceScaleFactor
		});
		const page = await context.newPage();
		await page.goto('/lab/transition-02');

		const controls = page.locator('.controls');
		await expect(controls).not.toHaveAttribute('data-glyphs', '0');
		const glyphs = Number(await controls.getAttribute('data-glyphs'));
		// 戻った後も複製のまま止めて、動かす前の紙面と見比べる
		await page.getByLabel('戻った後も、複製のまま止める').check();
		await page.mouse.move(0, 0);
		const area = await pageSize(page);
		// 比べるのは紙面だけ(操作欄のボタンの状態や、計測の表示は、動かす前後で変わる)
		const paper = await paperArea(page);
		const shot = () => shoot(page, paper);
		const before = await shot();

		await page.keyboard.press('s');
		await expect(controls).toHaveAttribute('data-phase', 'moving');

		// 途中で止めて、字の位置を調べる(散らし終えて、止まっている間)
		const midway = await page.evaluate(() => {
			for (const animation of document.getAnimations()) {
				animation.pause();
				animation.currentTime = 1000;
			}
			const spans = [...document.querySelectorAll<HTMLElement>('[data-glyph]')];
			const transforms = spans.map((span) => getComputedStyle(span).transform);
			const contextual = spans.filter((span) => span.dataset.contextual !== undefined);
			return {
				moved: transforms.filter((transform) => transform !== 'none').length,
				distinct: new Set(transforms).size,
				contextualMoved: contextual.filter((span) => getComputedStyle(span).transform !== 'none')
					.length,
				contextual: contextual.length
			};
		});
		// 字がページの外へ動いても、ページのスクロールできる範囲は変わらない
		expect(await pageSize(page)).toEqual(area);
		expect(midway.moved).toBe(glyphs);
		expect(midway.distinct).toBe(glyphs);
		expect(midway.contextual).toBeGreaterThan(0);
		expect(midway.contextualMoved).toBe(midway.contextual);
		const scattered = await compare(page, before, await shot());
		await page.evaluate(() => document.getAnimations().forEach((animation) => animation.play()));

		await expect(controls).toHaveAttribute('data-phase', 'returned', { timeout: 10_000 });
		await expect(page.locator('html')).toHaveAttribute('data-layer', 'animation');
		const returned = await compare(page, before, await shot());

		await page.keyboard.press('t');
		await expect(page.locator('html')).toHaveAttribute('data-layer', 'content');
		const back = await compare(page, before, await shot());
		// 紙面は、動かす前と同じ位置にある(計測の表示などで、押し下げられていない)
		expect(await paperArea(page)).toEqual(paper);
		// 動いている途中の紙面は、元と大きく違う(動きが実際に描かれている)
		expect(scattered.different).toBeGreaterThan(returned.different);

		const stats = (await page.locator('.report').textContent())?.replace(/\s+/g, ' ').trim();
		const report = `${name}(${size.width}x${size.height}、倍率 ${size.deviceScaleFactor}): ${glyphs} 字、途中で別々の位置にある字 ${midway.distinct}(切り抜いた字 ${midway.contextualMoved} / ${midway.contextual})。戻った後の複製と元の紙面の差: 異なる画素 ${returned.different} / ${returned.total}、色の差の最大 ${returned.maxDelta}。Content Layer に戻した後の差: ${back.different}。途中の差: ${scattered.different}。${stats}`;
		test.info().annotations.push({ type: 'scatter', description: report });
		console.log(report);

		await context.close();
	});
}

test('戻った後は、Content Layer に戻る', async ({ page }) => {
	await page.goto('/lab/transition-02');
	const controls = page.locator('.controls');
	await expect(controls).not.toHaveAttribute('data-glyphs', '0');
	await page.getByRole('button', { name: '散らして戻す' }).click();
	await expect(page.locator('html')).toHaveAttribute('data-layer', 'animation');
	await expect(controls).toHaveAttribute('data-phase', 'returned', { timeout: 10_000 });
	await expect(page.locator('html')).toHaveAttribute('data-layer', 'content');
	await expect(page.locator('main')).toHaveCSS('visibility', 'visible');
});
