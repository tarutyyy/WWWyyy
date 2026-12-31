import { expect, test, type Page } from '@playwright/test';
import tags from '../lib/data/content/tags.json' with { type: 'json' };

// 本物のページ(トップ・記事・タグ・組み替え)を移ると、字が組み変わること。動きの細部は、試作(`/lab/`)で確かめている。

const title = 'このサイトについて';
const layers = (page: Page) => page.locator('[data-animation-layer]');

/** 動けるようになるまで待つ(それより前にリンクを押すと、ふつうのページの読み込みになる)。 */
async function open(page: Page, path: string) {
	await page.goto(path);
	await expect(page.getByRole('button', { name: 'AI Agent をつなぐ' })).toBeVisible();
}

/** 組み変わっている最中(旧と新の複製があり、字が動いている)。 */
async function turning(page: Page, moreThan = 5) {
	await expect(layers(page)).toHaveCount(2);
	// 字が、その場で消えたり現れたりするだけでなく、旧の紙面から新の紙面へ歩いていること
	// 線(下線、罫線、枠)が、横に縮み、広がっていること
	const { walkers, lines } = await page.evaluate(() => {
		const tracks = document
			.getAnimations()
			.map(({ effect }) =>
				effect instanceof KeyframeEffect
					? effect.getKeyframes().map((frame) => String(frame.transform ?? ''))
					: []
			);
		const starts = tracks.map((track) => track[0] ?? '');
		return {
			// その場の近くで去る字・生まれる字は、2、3 点だけ。歩く字は、足あとが長い
			walkers: tracks.filter((track) => track.length > 10).length,
			lines: [...new Set(starts.filter((transform) => transform.startsWith('scaleX')))].sort()
		};
	});
	expect(walkers).toBeGreaterThan(moreThan);
	expect(lines).toEqual(['scaleX(0)', 'scaleX(1)']);
	await expect(page.locator('main')).toHaveCSS('visibility', 'hidden');
}

/** 組み上がって、本物の紙面だけが見えている。 */
async function settled(page: Page) {
	await expect(layers(page)).toHaveCount(0);
	await expect(page.locator('main')).toHaveCSS('visibility', 'visible');
}

test('トップから記事へ移ると、字が組み変わり、戻るときも組み変わる', async ({ page }) => {
	await open(page, '/');
	await page.getByRole('link', { name: title }).click();
	await turning(page);
	// 字でない線(目次の上の線)と入力欄の枠も、同じように組み変わる。トップには線がなく、記事に現れる
	await expect(layers(page).first().locator('[data-fixture="rule"]')).toHaveCount(0);
	await expect(layers(page).last().locator('[data-fixture="rule"]')).toHaveCount(1);
	await expect(layers(page).first().locator('[data-fixture="control"]')).not.toHaveCount(0);
	await expect(page).toHaveURL(/\/articles\/article-1$/);
	await settled(page);
	await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();

	await page.goBack();
	await turning(page);
	await expect(layers(page).first().locator('[data-fixture="rule"]')).toHaveCount(1);
	await settled(page);
	await expect(page.getByRole('heading', { level: 1, name: 'WWWyyy' })).toBeVisible();
});

test('トップからタグの紙面、タグへと移っても、組み変わる', async ({ page }) => {
	test.skip(tags.length === 0, 'タグが必要');
	await open(page, '/');
	await page.getByRole('link', { name: 'タグ', exact: true }).click();
	await turning(page);
	// 検索欄の枠も写る
	await expect(layers(page).last().locator('select[data-fixture="control"]')).toHaveCount(1);
	await settled(page);
	await expect(page.getByRole('search')).toBeVisible();

	await page.getByRole('navigation', { name: 'タグ' }).getByRole('link').first().click();
	await turning(page);
	await settled(page);
});

test('紙面から Node を除くと、同じページの中でも、字が組み変わる', async ({ page }) => {
	await open(page, '/compose');
	await page.getByRole('button', { name: 'この紙面を組み替える' }).click();
	// 本文は動かず、操作の文字だけが増えるので、歩く字は少ない
	await turning(page, 0);
	await settled(page);
	await page.locator('article').getByRole('link', { name: '除く' }).first().click();
	await turning(page);
	await settled(page);
});

test('動きを減らす設定のときは、組み変えずに移る', async ({ browser }) => {
	const context = await browser.newContext({ reducedMotion: 'reduce' });
	const page = await context.newPage();
	await open(page, '/');
	await page.getByRole('link', { name: title }).click();
	await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
	await expect(layers(page)).toHaveCount(0);
	await context.close();
});

test('字が動いている間に押すと、すぐに組み上がる', async ({ page }) => {
	await open(page, '/');
	await page.getByRole('link', { name: title }).click();
	await turning(page);
	await page.keyboard.press('ArrowDown');
	await expect(layers(page)).toHaveCount(0, { timeout: 500 });
	await expect(page.locator('main')).toHaveCSS('visibility', 'visible');
});

test('線は、左から右へ抜けて消え、左から右へ引かれて現れる', async ({ page }) => {
	await open(page, '/');
	await page.getByRole('link', { name: title }).click();
	await expect(layers(page)).toHaveCount(2);
	const origins = await page.evaluate(() => {
		const animations = document.getAnimations();
		for (const animation of animations) animation.pause();
		return animations.flatMap(({ effect }) => {
			if (!(effect instanceof KeyframeEffect)) return [];
			const first = String(effect.getKeyframes()[0].transform ?? '');
			const line = effect.target as HTMLElement;
			if (!first.startsWith('scaleX')) return [];
			const x = parseFloat(getComputedStyle(line).transformOrigin);
			const edge = x === 0 ? '左端' : Math.abs(x - line.offsetWidth) < 1 ? '右端' : `${x}px`;
			return [`${first === 'scaleX(1)' ? '消える' : '現れる'}:${edge}`];
		});
	});
	expect([...new Set(origins)].sort()).toEqual(['消える:右端', '現れる:左端'].sort());
});

/**
 * 動きを止めて、最初と最後を比べる。`source` の中から出て、`target` の席に着いた字(歩く字)と、
 * `target` で、その場に現れる字を返す。歩く字は、動き出すときに行き先の字へ持ち替えるので、どちらも新の複製にある。
 */
async function walked(page: Page, source: string, target: string) {
	const from = (await page.locator(source).boundingBox())!;
	await page.locator(source).click();
	await expect(layers(page)).toHaveCount(2);
	return page.evaluate(
		({ from, target }) => {
			const animations = document.getAnimations();
			for (const animation of animations) animation.pause();
			const seek = (time: number) => {
				for (const animation of animations) animation.currentTime = time;
			};
			const [, next] = [...document.querySelectorAll('[data-animation-layer]')];
			const glyphs = (layer: Element) => [...layer.querySelectorAll<HTMLElement>('[data-glyph]')];
			const center = (element: Element) => {
				const box = element.getBoundingClientRect();
				return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
			};
			const inside = (
				{ x, y }: { x: number; y: number },
				box: { x: number; y: number; width: number; height: number }
			) => x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height;

			const walkers = glyphs(next).filter((glyph) => glyph.dataset.walker !== undefined);
			const others = glyphs(next).filter((glyph) => glyph.dataset.walker === undefined);
			seek(0);
			const starts = walkers.map(center);
			seek(Math.max(...animations.map((a) => Number(a.effect!.getComputedTiming().endTime))));
			const seat = document.querySelector(target)!.getBoundingClientRect();
			const arrived = walkers.filter(
				(glyph, i) =>
					getComputedStyle(glyph).opacity === '1' &&
					inside(starts[i], from) &&
					inside(center(glyph), seat)
			);
			const born = others.filter(
				(glyph) => getComputedStyle(glyph).opacity === '1' && inside(center(glyph), seat)
			);
			for (const animation of animations) animation.finish();
			return {
				arrived: arrived.map((glyph) => glyph.dataset.walker).join(''),
				born: born.length
			};
		},
		{ from, target }
	);
}

/** 目次の題名の字だけを含む要素。 */
const row = (mark: string) => `nav[aria-label="目次"] [data-same="${mark}"]`;

for (const size of [
	{ width: 1280, height: 800 },
	{ width: 390, height: 844 }
]) {
	test(`押した題名の字と、サイト名の字は、すべて歩く(${size.width}px)`, async ({ page }) => {
		await page.setViewportSize(size);
		await open(page, '/');
		const spelled = title.replace(/\s/g, '');
		expect(await walked(page, row('article-1'), 'h1[data-same="article-1"]')).toEqual({
			arrived: spelled,
			born: 0
		});
		await settled(page);

		// 左上の名前から、トップの大きな題名へ
		expect(await walked(page, 'header [data-same="site"]', 'h1[data-same="site"]')).toEqual({
			arrived: 'WWWyyy',
			born: 0
		});
		await settled(page);
	});
}

test.describe('活字棚からの登場', () => {
	/** 紙面が最初に現れたとき、隠れていたかを記録する。 */
	const watch = (page: Page) =>
		page.addInitScript(() => {
			new MutationObserver((_, observer) => {
				const main = document.querySelector('main');
				if (main === null) return;
				observer.disconnect();
				document.addEventListener('DOMContentLoaded', () => {
					document.body.dataset.first = getComputedStyle(main).visibility;
				});
			}).observe(document, { childList: true, subtree: true });
		});

	test('トップを直接開くと、紙面を一瞬も見せずに、並んだ字から組み上がる', async ({ page }) => {
		await watch(page);
		await page.goto('/');
		await expect(page.locator('body')).toHaveAttribute('data-first', 'hidden');
		await expect(layers(page)).toHaveCount(2);
		await settled(page);
	});

	test('キーを打つと、すぐに組み上がる', async ({ page }) => {
		await page.goto('/');
		await expect(layers(page)).toHaveCount(2);
		await page.keyboard.press('ArrowDown');
		await expect(layers(page)).toHaveCount(0, { timeout: 500 });
		await expect(page.locator('main')).toHaveCSS('visibility', 'visible');
	});

	test('記事を直接開いたときは、動かない', async ({ page }) => {
		await open(page, '/articles/article-1');
		await expect(page.locator('html')).not.toHaveAttribute('data-intro');
		await expect(layers(page)).toHaveCount(0);
		await expect(page.locator('main')).toHaveCSS('visibility', 'visible');
	});

	test('動きを減らす設定のときは、はじめから見せる', async ({ browser }) => {
		const context = await browser.newContext({ reducedMotion: 'reduce' });
		const page = await context.newPage();
		await watch(page);
		await page.goto('/');
		await expect(page.locator('body')).toHaveAttribute('data-first', 'visible');
		await open(page, '/');
		await expect(layers(page)).toHaveCount(0);
		await context.close();
	});

	test('JavaScript がなくても、読める', async ({ browser }) => {
		const context = await browser.newContext({ javaScriptEnabled: false });
		const page = await context.newPage();
		await page.goto('/');
		await expect(page.getByRole('heading', { level: 1, name: 'WWWyyy' })).toBeVisible();
		await context.close();
	});

	test('アプリが動き出さなくても、紙面は現れる', async ({ page }) => {
		await page.route('**/_app/immutable/**/*.js', (route) => route.abort());
		await page.goto('/');
		await expect(page.getByRole('heading', { level: 1, name: 'WWWyyy' })).toBeVisible({
			timeout: 5000
		});
	});
});
