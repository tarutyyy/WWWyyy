import { expect, test, type Page } from '@playwright/test';
import { compare, paperArea, shoot, viewports, type Area } from '../pixel-diff';

// PoC 04 — 整列アニメーション。PoC 03 で選んだ組み合わせ(見出しとキーワードだけ・段落ごと・上から順に)を土台に、
// 切り替えごとに組み替え、次のことを確かめる(PoC 03 の e2e と同じ形)。
// - 旧の字は、使い回すか消えるかのどちらか。新の字は、使い回したか現れたかのどちらか。使わない旧の字は、始めた瞬間に消えている。
// - 2 つ目の段落が組み上がると、見出しは確定していて、その後、終わるまで変わらない。
// - 動き終えた瞬間の紙面と、新の紙面との差を測る(合格の基準は未定。値を報告する)。
// - 見えている範囲から組むと、範囲の外の段落は、始めた瞬間に組み上がっている。
// Animation を終わりの時刻まで進めて確かめる。

/** すべての Animation を止めて、組み替えを始めてから `time` ミリ秒の状態にする。 */
function seek(page: Page, time: number | 'end') {
	return page.evaluate((time) => {
		for (const animation of document.getAnimations()) {
			animation.pause();
			animation.currentTime =
				time === 'end' ? Number(animation.effect?.getComputedTiming().endTime ?? 0) : time;
		}
	}, time);
}

async function planned(page: Page) {
	await expect(page.locator('.report')).toHaveAttribute('data-pairs', /^\d+$/);
}

/** 動いている組み替えを、終わりまで進める(`play()` は、終わりにいる Animation を始めに戻すので、`finish()` を使う)。 */
async function finish(page: Page) {
	await planned(page);
	await page.evaluate(() => document.getAnimations().forEach((animation) => animation.finish()));
}

function areaOf(page: Page, selector: string): Promise<Area> {
	return page.locator(selector).evaluate((element) => {
		const rect = element.getBoundingClientRect();
		return {
			x: rect.left + window.scrollX,
			y: rect.top + window.scrollY,
			width: rect.width,
			height: rect.height
		};
	});
}

/** スライダーの値を変える(`弧と速さ` を開いてから)。 */
async function slide(page: Page, label: string, value: number) {
	const details = page.locator('details');
	if (!(await details.evaluate((element: HTMLDetailsElement) => element.open)))
		await page.getByText('弧と速さ').click();
	await page.getByLabel(label).fill(String(value));
}

interface Case {
	name: string;
	labels: string[];
	/** 弧の膨らみ(%)。 */
	arc?: number;
}

const cases: Case[] = [
	{ name: '最初の設定(見えている範囲から・まとめて現す・待たない)', labels: [] },
	{
		name: 'PoC 03 と同じ(ページの上から・まとめて現す・待つ)',
		labels: ['ページの上から', '1 段落分、待つ']
	},
	{ name: '1 行ずつ現す・一定の速さ', labels: ['1 行ずつ', '一定の速さ'] },
	{
		name: '1 字ずつ現す・弧を描く・着くときにゆっくり',
		labels: ['読む順に 1 字ずつ', '速く出て、着くときにゆっくり'],
		arc: 20
	}
];

for (const viewport of viewports.filter((viewport) =>
	Number.isInteger(viewport.deviceScaleFactor)
)) {
	for (const { name: caseName, labels, arc } of cases) {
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
			await page.goto('/lab/transition-04');

			const controls = page.locator('.controls');
			const report = page.locator('.report');
			await expect(controls).not.toHaveAttribute('data-glyphs', '0');
			const glyphsA = Number(await controls.getAttribute('data-glyphs'));
			for (const label of labels) await page.getByLabel(label, { exact: true }).check();
			if (arc !== undefined) await slide(page, '弧の膨らみ', arc);
			await page.getByLabel('組み替えた後も、複製のまま止める').check();
			await page.mouse.move(0, 0);

			await page.keyboard.press('r');
			await expect(controls).toHaveAttribute('data-phase', 'moving');
			await expect(controls).toHaveAttribute('data-text', 'b');
			await planned(page);

			const paper = await paperArea(page);
			const heading = await areaOf(page, 'h1');
			const shot = () => shoot(page, paper);

			await seek(page, 0);
			const goneNow = await page.evaluate(
				() =>
					[
						...document
							.querySelectorAll<HTMLElement>('[data-animation-layer]')[0]
							.querySelectorAll<HTMLElement>('[data-glyph]')
					].filter((span) => getComputedStyle(span).opacity === '0').length
			);
			await seek(page, Number(await report.getAttribute('data-second-unit-end')));
			const headingMidway = await shoot(page, heading);
			await seek(page, 'end');
			const headingEnd = await shoot(page, heading);
			const ending = await shot();
			await finish(page);

			await expect(controls).toHaveAttribute('data-phase', 'done');
			await expect(page.locator('[data-animation-layer]')).toHaveCount(1);
			const replica = await shot();
			await page.keyboard.press('t');
			await expect(page.locator('html')).toHaveAttribute('data-layer', 'content');
			const content = await shot();

			const read = async (name: string) => Number(await report.getAttribute(`data-${name}`));
			const pairs = await read('pairs');
			const removed = await read('removed');
			const added = await read('added');
			const glyphsB = Number(await controls.getAttribute('data-glyphs'));
			expect(pairs + removed).toBe(glyphsA);
			expect(pairs + added).toBe(glyphsB);
			expect(goneNow).toBe(removed);
			expect((await compare(page, headingMidway, headingEnd)).different).toBe(0);

			const atEnd = await compare(page, ending, content);
			const settled = await compare(page, replica, content);
			const stats = (await report.textContent())?.replace(/\s+/g, ' ').trim();

			// もう一度組み替えると、A に戻る
			await page.keyboard.press('r');
			await expect(controls).toHaveAttribute('data-phase', 'moving');
			await finish(page);
			await expect(controls).toHaveAttribute('data-phase', 'done');
			await expect(controls).toHaveAttribute('data-text', 'a');

			const summary = `${caseName}・${name}(${size.width}x${size.height}、倍率 ${size.deviceScaleFactor}): A ${glyphsA} 字 → B ${glyphsB} 字。${stats} 動き終えた瞬間と B の紙面の差: 異なる画素 ${atEnd.different} / ${atEnd.total}、色の差の最大 ${atEnd.maxDelta}。B の複製と B の紙面の差: ${settled.different}(最大 ${settled.maxDelta})。`;
			test.info().annotations.push({ type: 'units', description: summary });
			console.log(summary);

			await context.close();
		});
	}
}

test('見えている範囲から組むと、範囲の外の段落は、始めた瞬間に組み上がっている', async ({
	page
}) => {
	await page.goto('/lab/transition-04');
	const controls = page.locator('.controls');
	const report = page.locator('.report');
	await expect(controls).not.toHaveAttribute('data-glyphs', '0');
	await page.getByLabel('組み替えた後も、複製のまま止める').check();

	// ページの上から組むと、すべての段落を順に組む
	await page.getByLabel('ページの上から').check();
	await page.keyboard.press('r');
	await finish(page);
	await expect(controls).toHaveAttribute('data-phase', 'done');
	const units = Number(await report.getAttribute('data-focused'));
	const wholeTime = Number(await report.getAttribute('data-total'));
	await page.keyboard.press('r');
	await finish(page);
	await expect(controls).toHaveAttribute('data-text', 'a');

	// 紙面の途中まで動かして(見出しは、見えている範囲の外)、見えている範囲から組む
	await page.getByLabel('見えている範囲から').check();
	await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight / 2));
	await page.mouse.move(0, 0);
	await page.keyboard.press('r');
	await expect(controls).toHaveAttribute('data-phase', 'moving');
	await planned(page);
	const heading = await areaOf(page, 'h1');
	await seek(page, 0);
	const headingAtStart = await shoot(page, heading);
	await seek(page, 'end');
	const headingAtEnd = await shoot(page, heading);
	await finish(page);
	await expect(controls).toHaveAttribute('data-phase', 'done');

	const focused = Number(await report.getAttribute('data-focused'));
	const focusedTime = Number(await report.getAttribute('data-total'));
	expect(focused).toBeGreaterThan(0);
	expect(focused).toBeLessThan(units);
	expect(focusedTime).toBeLessThan(wholeTime);
	// 範囲の外の見出しは、始めた瞬間に、もう組み上がっている
	expect((await compare(page, headingAtStart, headingAtEnd)).different).toBe(0);
	console.log(
		`見えている範囲から: ${units} 段落・${(wholeTime / 1000).toFixed(1)} 秒 → ${focused} 段落・${(focusedTime / 1000).toFixed(1)} 秒`
	);
});
