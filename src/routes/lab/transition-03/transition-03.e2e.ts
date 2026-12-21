import { expect, test, type Page } from '@playwright/test';
import { compare, paperArea, shoot, viewports, type Area } from '../pixel-diff';

// PoC 03 — 文字の対応付け。文章 A から B へ、上から 1 行ずつ(または 1 段落ずつ)組み替え、次のことを確かめる。
// - 旧の字は、使い回すか消えるかのどちらか。新の字は、使い回したか現れたかのどちらか。
// - 使わない旧の字は、始めた瞬間に消えている。
// - 区切りは順番に確定する。2 つ目の区切りが組み上がると、見出しは確定していて、その後、終わるまで変わらない。
// - 動き終えた瞬間の紙面(動いてきた旧の字と、現れた新の字)と、B の紙面との差を測る。
// - (a) 押し出す では、押し出してから使う字がある。(b) その場で消す では、ない。
// - 組み替えた後は、B の Content Layer に戻る。もう一度組み替えると、A に戻る。
// 文章が長く、実際の時間で待つと 1 分近くかかるので、Animation を終わりの時刻まで進めて確かめる。
// 合格の基準は、PoC 01 と同じく未定。測った値を報告する。

const units = [
	{ label: '行ごと', value: 'row' },
	{ label: '段落ごと', value: 'block' }
] as const;

const leftovers = [
	{ label: '(a) 次の区切りへ押し出して、待たせる', name: '押し出す', value: 'push' },
	{ label: '(b) その場で消す', name: '消す', value: 'drop' }
] as const;

/** すべての Animation を止めて、組み替えを始めてから `time` ミリ秒の状態にする(遅れも含めた時刻)。 */
function seek(page: Page, time: number | 'end') {
	return page.evaluate((time) => {
		for (const animation of document.getAnimations()) {
			animation.pause();
			animation.currentTime =
				time === 'end' ? Number(animation.effect?.getComputedTiming().endTime ?? 0) : time;
		}
	}, time);
}

/** 組み替えの計画ができ、Animation が作られるまで待つ(文章が長いと、少し時間がかかる)。 */
async function planned(page: Page) {
	await expect(page.locator('.report')).toHaveAttribute('data-pairs', /^\d+$/);
}

/** 動いている組み替えを、終わりまで進める。 */
async function finish(page: Page) {
	await planned(page);
	// `play()` は、終わりにいる Animation を始めに戻してしまうので、`finish()` で終わらせる。
	await page.evaluate(() => document.getAnimations().forEach((animation) => animation.finish()));
}

function headingArea(page: Page): Promise<Area> {
	return page.locator('h1').evaluate((h1) => {
		const rect = h1.getBoundingClientRect();
		return {
			x: rect.left + window.scrollX,
			y: rect.top + window.scrollY,
			width: rect.width,
			height: rect.height
		};
	});
}

/** 1 つの試し方。`labels` は、画面で選ぶ項目(ラベルの文字)。 */
interface Case {
	viewport: (typeof viewports)[number];
	name: string;
	labels: string[];
	/** 上から順に組むか(すべて同時に組むときは、見出しが先に確定することを確かめない)。 */
	sequential: boolean;
	/** 押し出してから使う字があるか(ないか)を確かめる。確かめないときは undefined。 */
	pushes?: boolean;
}

/**
 * すべての字を、上から順に組む試し方。倍率が整数でない画面は、行ごと・押し出す だけで試す(時間を抑えるため)。
 */
const allGlyphCases: Case[] = viewports.flatMap((viewport) =>
	units.flatMap((unit) =>
		leftovers
			.filter(
				(leftover) =>
					Number.isInteger(viewport.deviceScaleFactor) ||
					(unit.value === 'row' && leftover.value === 'push')
			)
			.map((leftover) => ({
				viewport,
				name: `${unit.label}・${leftover.name}`,
				labels: ['すべての字', unit.label, leftover.label],
				sequential: true,
				pushes: leftover.value === 'push'
			}))
	)
);

/** 比べるための切り替えを使う試し方(デスクトップとモバイル)。 */
const comparisonCases: Case[] = viewports
	.filter((viewport) => Number.isInteger(viewport.deviceScaleFactor))
	.flatMap((viewport) => [
		{
			viewport,
			name: 'キーワードだけ・段落ごと・上から順に(最初の設定)',
			labels: [],
			sequential: true
		},
		{
			viewport,
			name: 'キーワードだけ・行ごと・上から順に',
			labels: ['見出しとキーワードだけ', '行ごと', '上から順に'],
			sequential: true
		},
		{
			viewport,
			name: 'すべての字・対になる段落から・段落ごと・すべて同時に',
			labels: ['すべての字', '対になる旧の段落からだけ', '段落ごと', 'すべて同時に'],
			sequential: false,
			pushes: false
		},
		{
			viewport,
			name: 'キーワードだけ・対になる段落から・段落ごと・すべて同時に',
			labels: ['見出しとキーワードだけ', '対になる旧の段落からだけ', '段落ごと', 'すべて同時に'],
			sequential: false,
			pushes: false
		}
	]);

for (const { viewport, name: caseName, labels, sequential, pushes } of [
	...allGlyphCases,
	...comparisonCases
]) {
	test(`${caseName}・${viewport.name}: 組み替え、動き終えた紙面と、新の紙面との差を測る`, async ({
		browser
	}) => {
		test.setTimeout(120_000);
		const { name, ...size } = viewport;
		const context = await browser.newContext({
			viewport: { width: size.width, height: size.height },
			deviceScaleFactor: size.deviceScaleFactor
		});
		const page = await context.newPage();
		await page.goto('/lab/transition-03');

		const controls = page.locator('.controls');
		const report = page.locator('.report');
		await expect(controls).not.toHaveAttribute('data-glyphs', '0');
		const glyphsA = Number(await controls.getAttribute('data-glyphs'));
		for (const label of labels) await page.getByLabel(label).check();
		await page.getByLabel('組み替えた後も、複製のまま止める').check();
		await page.mouse.move(0, 0);

		await page.keyboard.press('r');
		await expect(controls).toHaveAttribute('data-phase', 'moving');
		await expect(controls).toHaveAttribute('data-text', 'b');
		await planned(page);

		// 比べるのは、B の紙面の範囲(B の Content Layer は、隠れていても組版が残っている)
		const paper = await paperArea(page);
		const heading = await headingArea(page);
		const shot = () => shoot(page, paper);

		// 始めた瞬間。使わない字は、もう消えている
		await seek(page, 0);
		const goneNow = await page.evaluate(
			() =>
				[
					...document
						.querySelectorAll<HTMLElement>('[data-animation-layer]')[0]
						.querySelectorAll<HTMLElement>('[data-glyph]')
				].filter((span) => getComputedStyle(span).opacity === '0').length
		);
		// 2 つ目の区切りが組み上がった時点(見出しは確定し、下は、まだ組んでいる)
		await seek(page, Number(await report.getAttribute('data-second-unit-end')));
		const headingMidway = await shoot(page, heading);
		const midway = await shot();
		// 動き終えた瞬間(どの Animation も `fill: 'both'` なので、終わった状態が描かれる)
		await seek(page, 'end');
		const headingEnd = await shoot(page, heading);
		const ending = await shot();
		await finish(page);

		await expect(controls).toHaveAttribute('data-phase', 'done');
		await expect(page.locator('html')).toHaveAttribute('data-layer', 'animation');
		// 旧の複製は外れ、新の複製だけが残る
		await expect(page.locator('[data-animation-layer]')).toHaveCount(1);
		const replica = await shot();
		await page.keyboard.press('t');
		await expect(page.locator('html')).toHaveAttribute('data-layer', 'content');
		const content = await shot();
		expect(await paperArea(page)).toEqual(paper);

		const read = async (name: string) => Number(await report.getAttribute(`data-${name}`));
		const pairs = await read('pairs');
		const pushed = await read('pushed');
		const removed = await read('removed');
		const added = await read('added');
		const glyphsB = Number(await controls.getAttribute('data-glyphs'));
		expect(pairs + removed).toBe(glyphsA);
		expect(pairs + added).toBe(glyphsB);
		expect(goneNow).toBe(removed);
		if (pushes === true) expect(pushed).toBeGreaterThan(0);
		if (pushes === false) expect(pushed).toBe(0);

		if (sequential) {
			// 確定した見出しは、その後、終わるまで変わらない。下は、まだ組み終わっていない
			expect((await compare(page, headingMidway, headingEnd)).different).toBe(0);
			expect((await compare(page, midway, ending)).different).toBeGreaterThan(0);
		}

		const atEnd = await compare(page, ending, content);
		const settled = await compare(page, replica, content);
		const stats = (await report.textContent())?.replace(/\s+/g, ' ').trim();

		// もう一度組み替えると、A に戻る
		await page.keyboard.press('r');
		await expect(controls).toHaveAttribute('data-phase', 'moving');
		await finish(page);
		await expect(controls).toHaveAttribute('data-phase', 'done');
		await expect(controls).toHaveAttribute('data-text', 'a');
		await expect(controls).toHaveAttribute('data-glyphs', String(glyphsA));

		const summary = `${caseName}・${name}(${size.width}x${size.height}、倍率 ${size.deviceScaleFactor}): A ${glyphsA} 字 → B ${glyphsB} 字。${stats} 動き終えた瞬間と B の紙面の差: 異なる画素 ${atEnd.different} / ${atEnd.total}、色の差の最大 ${atEnd.maxDelta}。B の複製と B の紙面の差: ${settled.different}(最大 ${settled.maxDelta})。`;
		test.info().annotations.push({ type: 'units', description: summary });
		console.log(summary);

		await context.close();
	});
}

test('組み替えた後は、Content Layer に戻る', async ({ page }) => {
	await page.goto('/lab/transition-03');
	const controls = page.locator('.controls');
	await expect(controls).not.toHaveAttribute('data-glyphs', '0');
	await page.getByRole('button', { name: '組み替える' }).click();
	await expect(page.locator('html')).toHaveAttribute('data-layer', 'animation');
	await expect(controls).toHaveAttribute('data-phase', 'moving');
	await finish(page);
	await expect(controls).toHaveAttribute('data-phase', 'done');
	await expect(page.locator('html')).toHaveAttribute('data-layer', 'content');
	await expect(page.locator('main')).toHaveCSS('visibility', 'visible');
	await expect(page.locator('h1')).toHaveText('組み変わった文字の文章');
	await expect(page.locator('[data-animation-layer]')).toHaveCount(1);
});
