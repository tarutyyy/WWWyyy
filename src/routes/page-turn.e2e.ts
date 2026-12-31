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
	// 字でない罫線と入力欄も、記事かどうかに関係なく、同じように組み変わる
	await expect(layers(page).first().locator('[data-fixture="rule"]')).toHaveCount(1);
	await expect(layers(page).first().locator('[data-fixture="control"]')).not.toHaveCount(0);
	await expect(page).toHaveURL(/\/articles\/article-1$/);
	await settled(page);
	await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();

	await page.goBack();
	await turning(page);
	await settled(page);
	await expect(page.getByRole('heading', { level: 1, name: 'WWWyyy' })).toBeVisible();
	await expect(page.getByRole('search')).toBeVisible();
});

test('トップからタグへ移っても、組み変わる', async ({ page }) => {
	test.skip(tags.length === 0, 'タグが必要');
	await open(page, '/');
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
