import { expect, test, type Page } from '@playwright/test';
import { compare, viewports } from '../pixel-diff';

// PoC 05 — ページ遷移との統合。試作のページどうしを、リンク(SvelteKit のページ移動)で移り、次のことを確かめる。
// - 移ると、字が組み変わる。終わると、複製は外れ、新のページの紙面が見える。動き終えた瞬間と、新の紙面との差を測る。
// - ブラウザの「戻る」でも組み変わり、スクロールの位置は元に戻る。
// - 組み替えの途中で次の移動が始まったら、前の組み替えはすぐに終わり、次の組み替えになる。
// - 動きを減らす設定のときは、組み替えずに移る。試作の外のページへ移るときも、組み替えない。
// 実際の時間で待たずに、Animation を終わりの時刻まで進めて確かめる。

/** ページを開き、動かせる状態になるまで待つ(それより前にリンクを押すと、ふつうのページの読み込みになるため)。 */
async function open(page: Page, path: string) {
	await page.goto(path);
	await expect(page.locator('.report')).toHaveAttribute('data-ready', 'true');
}

/** 組み替えを始め、計画ができるまで待つ。 */
async function planned(page: Page) {
	await expect(page.locator('.report')).toHaveAttribute('data-phase', 'moving');
	await expect(page.locator('.report')).toHaveAttribute('data-walked', /^\d+$/);
}

/** すべての Animation を、終わりの時刻で止める(終わった状態が描かれる)。 */
function seekEnd(page: Page) {
	return page.evaluate(() => {
		for (const animation of document.getAnimations()) {
			animation.pause();
			animation.currentTime = Number(animation.effect?.getComputedTiming().endTime ?? 0);
		}
	});
}

/** 動いている組み替えを、終わりまで進める(`play()` は、終わりにいる Animation を始めに戻すので、`finish()` を使う)。 */
function finish(page: Page) {
	return page.evaluate(() => document.getAnimations().forEach((animation) => animation.finish()));
}

/** 組み替えが終わり、新のページの紙面だけが見えていること。 */
async function settled(page: Page, count: number) {
	const report = page.locator('.report');
	await expect(report).toHaveAttribute('data-phase', 'done');
	await expect(report).toHaveAttribute('data-count', String(count));
	await expect(page.locator('[data-animation-layer]')).toHaveCount(0);
	await expect(page.locator('html')).not.toHaveAttribute('data-transitioning');
	await expect(page.locator('main')).toHaveCSS('visibility', 'visible');
}

/** 今見えている範囲のスクリーンショット。 */
function view(page: Page) {
	return page.screenshot();
}

for (const viewport of viewports.filter((viewport) =>
	Number.isInteger(viewport.deviceScaleFactor)
)) {
	test(`リンクで移ると、字が組み変わり、戻ると元の位置に戻る・${viewport.name}`, async ({
		browser
	}) => {
		const { name, ...size } = viewport;
		const context = await browser.newContext({
			viewport: { width: size.width, height: size.height },
			deviceScaleFactor: size.deviceScaleFactor
		});
		const page = await context.newPage();
		await open(page, '/lab/transition-05/trial-a');
		await expect(page.locator('h1')).toHaveText('文字が組み変わるための文章');
		const report = page.locator('.report');

		// ページの下のリンクを押す(押すときに、リンクの位置までスクロールする)
		await page.getByRole('link', { name: '組み変わった文字の文章' }).click();
		await planned(page);
		await expect(page).toHaveURL(/\/trial-b$/);
		expect(Number(await report.getAttribute('data-walked'))).toBeGreaterThan(0);
		const scrolledA = await page.evaluate(() => window.scrollY);
		await seekEnd(page);
		const ending = await view(page);
		await finish(page);
		await settled(page, 1);
		await expect(page.locator('h1')).toHaveText('組み変わった文字の文章');
		const content = await view(page);
		const atEnd = await compare(page, ending, content);
		const stats = (await report.textContent())?.replace(/\s+/g, ' ').trim();

		// 戻ると、A へ組み変わり、スクロールの位置は、押す前の位置に戻る
		const before = await page.evaluate(() => window.scrollY);
		await page.goBack();
		await planned(page);
		await expect(page).toHaveURL(/\/trial-a$/);
		await finish(page);
		await settled(page, 2);
		await expect(page.locator('h1')).toHaveText('文字が組み変わるための文章');
		const restored = await page.evaluate(() => window.scrollY);
		expect(before).toBe(0);
		expect(restored).toBeGreaterThan(0);

		const summary = `${name}(${size.width}x${size.height}、倍率 ${size.deviceScaleFactor}): ${stats} 動き終えた瞬間と B の紙面の差(見えている範囲): 異なる画素 ${atEnd.different} / ${atEnd.total}、色の差の最大 ${atEnd.maxDelta}。戻った後のスクロール ${restored} px(移る直後は ${scrolledA} px)。`;
		test.info().annotations.push({ type: 'transition', description: summary });
		console.log(summary);
		await context.close();
	});
}

test('組み替えの途中で次の移動が始まると、前の組み替えはすぐに終わる', async ({ page }) => {
	await open(page, '/lab/transition-05/trial-a');
	await page.getByRole('link', { name: '組み変わった文字の文章' }).click();
	await planned(page);
	// 動いている途中で戻る(Animation は、進めずに、動いたまま)
	await page.goBack();
	await expect(page).toHaveURL(/\/trial-a$/);
	await planned(page);
	// 前の組み替えの複製は外れ、今の組み替えの 2 つ(旧と新)だけが残る
	await expect(page.locator('[data-animation-layer]')).toHaveCount(2);
	await finish(page);
	await settled(page, 1);
	await expect(page.locator('h1')).toHaveText('文字が組み変わるための文章');
});

test('サンプル記事どうしでも組み変わる', async ({ page }) => {
	await open(page, '/lab/transition-05/sample-article-1');
	const title = await page.locator('h1').textContent();
	await page.getByRole('link', { name: '共有される情報' }).click();
	await planned(page);
	await finish(page);
	await settled(page, 1);
	await expect(page.locator('h1')).toHaveText('共有される情報');
	expect(title).not.toBe('共有される情報');
});

test('動きを減らす設定のときは、組み替えずに移る', async ({ browser }) => {
	const context = await browser.newContext({ reducedMotion: 'reduce' });
	const page = await context.newPage();
	await open(page, '/lab/transition-05/trial-a');
	await page.getByRole('link', { name: '組み変わった文字の文章' }).click();
	await expect(page).toHaveURL(/\/trial-b$/);
	await expect(page.locator('.report')).toHaveAttribute('data-phase', 'skipped');
	await expect(page.locator('[data-animation-layer]')).toHaveCount(0);
	await expect(page.locator('html')).not.toHaveAttribute('data-transitioning');
	await expect(page.locator('h1')).toHaveText('組み変わった文字の文章');
	await context.close();
});

test('試作の外のページへ移るときは、組み替えない', async ({ page }) => {
	await open(page, '/lab/transition-05/trial-a');
	await page.getByRole('link', { name: 'トップページ' }).click();
	await expect(page).toHaveURL(/\/$/);
	await expect(page.locator('[data-animation-layer]')).toHaveCount(0);
	await expect(page.locator('html')).not.toHaveAttribute('data-transitioning');
});
