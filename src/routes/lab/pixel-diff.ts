import type { Page } from '@playwright/test';

// 文字遷移エンジンの試作ページ(`/lab/…`)の e2e で共有する、スクリーンショットの比較。
// ファイル名が `.e2e.ts` で終わらないので、Playwright はこれをテストとしては実行しない。

/** 試す画面の大きさと倍率。 */
export const viewports = [
	{ name: 'デスクトップ', width: 1280, height: 800, deviceScaleFactor: 1 },
	// 画面の拡大率が 125%・150% のとき(Windows や Linux の画面で多い)。倍率が整数でないと、差が出やすい。
	{ name: 'デスクトップ 125%', width: 942, height: 700, deviceScaleFactor: 1.25 },
	{ name: 'デスクトップ 150%', width: 1280, height: 800, deviceScaleFactor: 1.5 },
	{ name: 'モバイル', width: 375, height: 812, deviceScaleFactor: 2 }
] as const;

export interface Diff {
	total: number;
	/** 1 つでも色の成分が違う画素の数。 */
	different: number;
	/** 色の成分(0〜255)の差の、最大値。 */
	maxDelta: number;
	/** 異なる画素を囲む矩形(CSS の px ではなく、画像の px)。差がなければ null。 */
	box: { left: number; top: number; right: number; bottom: number } | null;
}

/** 2 枚の PNG を、ブラウザの canvas で 1 画素ずつ比べる(新しい依存を入れないため)。 */
export async function compare(page: Page, a: Buffer, b: Buffer): Promise<Diff> {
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

/** 撮る範囲(ページの左上からの CSS の px)。 */
export interface Area {
	x: number;
	y: number;
	width: number;
	height: number;
}

/** ページのスクロールできる範囲。 */
export async function pageSize(page: Page): Promise<Area> {
	return page.evaluate(() => ({
		x: 0,
		y: 0,
		width: document.documentElement.scrollWidth,
		height: document.documentElement.scrollHeight
	}));
}

/** 紙面(`main`)の範囲。操作欄や計測の表示を除いて比べるため。 */
export async function paperArea(page: Page): Promise<Area> {
	return page.locator('main').evaluate((main) => {
		const rect = main.getBoundingClientRect();
		return {
			x: rect.left + window.scrollX,
			y: rect.top + window.scrollY,
			width: rect.width,
			height: rect.height
		};
	});
}

/**
 * ページを、決めた範囲で撮る。`fullPage` だけだと、Playwright は、切り取られて見えない字の分まで
 * 大きく撮ることがあり、2 枚の大きさが揃わない。
 */
export function shoot(page: Page, area: Area) {
	return page.screenshot({ fullPage: true, clip: area });
}
