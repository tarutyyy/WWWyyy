import { expect, test, type Page } from '@playwright/test';

// PoC 01 — 紙面の完全な複製。Content Layer と Animation Layer のスクリーンショットを、
// 同じ実行の中で撮って、1 画素ずつ比べる。基準画像のファイルは作らない(書体や OS で変わるため)。
// 合格の基準は、数値を測ってから決める(docs/roadmap.md)。今は、測った値を報告し、
// 「Animation Layer が実際に表示されている」「差分の計測が、ずれを検出できる」ことだけを確かめる。

const viewports = [
	{ name: 'デスクトップ', width: 1280, height: 800, deviceScaleFactor: 1 },
	// 画面の拡大率が 125%・150% のとき(Windows や Linux の画面で多い)。倍率が整数でないと、差が出やすい。
	{ name: 'デスクトップ 125%', width: 942, height: 700, deviceScaleFactor: 1.25 },
	{ name: 'デスクトップ 150%', width: 1280, height: 800, deviceScaleFactor: 1.5 },
	{ name: 'モバイル', width: 375, height: 812, deviceScaleFactor: 2 }
] as const;

interface Diff {
	total: number;
	/** 1 つでも色の成分が違う画素の数。 */
	different: number;
	/** 色の成分(0〜255)の差の、最大値。 */
	maxDelta: number;
	/** 異なる画素を囲む矩形(CSS の px ではなく、画像の px)。差がなければ null。 */
	box: { left: number; top: number; right: number; bottom: number } | null;
}

/** 2 枚の PNG を、ブラウザの canvas で 1 画素ずつ比べる(新しい依存を入れないため)。 */
async function compare(page: Page, a: Buffer, b: Buffer): Promise<Diff> {
	return page.evaluate(
		async ([a, b]) => {
			const decode = async (base64: string) => {
				const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
				const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
				const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
				const context = canvas.getContext('2d')!;
				context.drawImage(bitmap, 0, 0);
				return context.getImageData(0, 0, bitmap.width, bitmap.height);
			};
			const [x, y] = await Promise.all([decode(a), decode(b)]);
			if (x.width !== y.width || x.height !== y.height) {
				throw new Error(`大きさが違う: ${x.width}x${x.height} と ${y.width}x${y.height}`);
			}
			let different = 0;
			let maxDelta = 0;
			let box: { left: number; top: number; right: number; bottom: number } | null = null;
			for (let i = 0; i < x.data.length; i += 4) {
				let delta = 0;
				for (let c = 0; c < 4; c++)
					delta = Math.max(delta, Math.abs(x.data[i + c] - y.data[i + c]));
				if (delta > 0) {
					different++;
					const px = (i / 4) % x.width;
					const py = Math.floor(i / 4 / x.width);
					box = box
						? {
								left: Math.min(box.left, px),
								top: Math.min(box.top, py),
								right: Math.max(box.right, px),
								bottom: Math.max(box.bottom, py)
							}
						: { left: px, top: py, right: px, bottom: py };
				}
				maxDelta = Math.max(maxDelta, delta);
			}
			return { total: x.width * x.height, different, maxDelta, box };
		},
		[a.toString('base64'), b.toString('base64')] as const
	);
}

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
		const shot = () => page.screenshot({ fullPage: true, animations: 'disabled' });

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
