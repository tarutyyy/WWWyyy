import { describe, expect, test } from 'vitest';
import {
	keywordMask,
	pairBlocks,
	planUnits,
	type Leftover,
	type MatchGlyph,
	type Plan,
	type UnitKind
} from './match';

/** 文字列を、横一列に並んだ字にする(1 字の幅 10 px)。 */
function line(text: string, y = 0): MatchGlyph[] {
	return [...text].map((key, index) => ({ key, x: index * 10, y }));
}

const options = (leftover: Leftover, unit: UnitKind = 'row') => ({
	unit,
	leftover,
	order: 'sequential' as const,
	scope: 'region' as const,
	timing: () => ({ move: 400, stagger: 0 }),
	appear: 100
});

/** 旧の字 `i` の、時刻 `t` での位置(移動は、一定の速さとして調べる)。 */
function positionAt(plan: Plan, from: readonly MatchGlyph[], i: number, t: number) {
	let { x, y } = from[i];
	for (const step of plan.steps[i]) {
		if (t <= step.start) break;
		const progress = Math.min(1, (t - step.start) / (step.end - step.start));
		x += (step.x - x) * progress;
		y += (step.y - y) * progress;
		if (progress < 1) break;
	}
	return { x, y };
}

describe('planUnits', () => {
	test('同じ紙面なら、どの字も、その場で使い回す', () => {
		const from = [...line('文字の', 0), ...line('紙面', 30)];
		const plan = planUnits(from, from, options('push'));
		expect(plan.pairs).toEqual([
			[0, 0],
			[1, 1],
			[2, 2],
			[3, 3],
			[4, 4]
		]);
		expect(plan.removed).toEqual([]);
		expect(plan.added).toEqual([]);
		expect(plan.pushed).toBe(0);
	});

	test('行は、上から順に、重ならずに処理する', () => {
		const from = [...line('一行目', 0), ...line('二行目', 30), ...line('三行目', 60)];
		const to = [...line('三行目', 0), ...line('一行目', 30), ...line('二行目', 60)];
		const plan = planUnits(from, to, options('push'));
		expect(plan.units).toEqual([
			{ y: 0, start: 0, end: 400 },
			{ y: 30, start: 400, end: 800 },
			{ y: 60, start: 800, end: 1200 }
		]);
		expect(plan.total).toBe(1200);
		// 使い回した字は、行き先の行の時間に動いて、その行の位置に着く
		for (const [i, j] of plan.pairs) {
			const last = plan.steps[i].at(-1)!;
			const row = plan.units.find((r) => r.y === to[j].y)!;
			expect(last).toEqual({ start: row.start, end: row.end, x: to[j].x, y: to[j].y });
		}
	});

	test('行の中では、左の字から順に、少しずつ重ねて動く。行ごとに速さを変えられる', () => {
		const from = [...line('一行目', 0), ...line('二行目', 30), ...line('三行目', 60)];
		const plan = planUnits(from, from, {
			unit: 'row',
			leftover: 'push',
			order: 'sequential',
			scope: 'region',
			timing: (row) => (row === 0 ? { move: 400, stagger: 60 } : { move: 200, stagger: 30 }),
			appear: 100
		});
		// 1 行目: 3 字目が 120 ms に動き出し、520 ms に着く。2 行目からは、倍の速さ
		expect(plan.units).toEqual([
			{ y: 0, start: 0, end: 520 },
			{ y: 30, start: 520, end: 780 },
			{ y: 60, start: 780, end: 1040 }
		]);
		expect(plan.total).toBe(1040);
		expect(plan.steps.slice(0, 3)).toEqual([
			[{ start: 0, end: 400, x: 0, y: 0 }],
			[{ start: 60, end: 460, x: 10, y: 0 }],
			[{ start: 120, end: 520, x: 20, y: 0 }]
		]);
		expect(plan.steps[3]).toEqual([{ start: 520, end: 720, x: 0, y: 30 }]);
	});

	test('領域の中の、同じ字で、いちばん近いものを使う', () => {
		// 新の「字」は、x = 0。旧の「字」は、x = 100 と x = 20(後者が近い)
		const from = [
			{ key: '字', x: 100, y: 0 },
			{ key: '字', x: 20, y: 30 }
		];
		const to = [{ key: '字', x: 0, y: 0 }];
		const plan = planUnits(from, to, options('drop'));
		expect(plan.pairs).toEqual([[1, 0]]);
		expect(plan.removed).toEqual([0]);
	});

	test("'push' では、行にいて使わない字を、次の行へ押し出し、後の行で使う", () => {
		// 旧の 1 行目の「古」は、新の 1 行目では要らないが、新の 2 行目で要る
		const from = [...line('古い', 0), ...line('紙面', 30)];
		const to = [...line('新い', 0), ...line('古紙面', 30)];
		const plan = planUnits(from, to, options('push'));
		expect(plan.pushed).toBe(1);
		// 「古」(旧の 0 番)は、1 行目の時間に、2 行目の上端へ押し出され、2 行目の時間に、行き先へ動く
		expect(plan.steps[0]).toEqual([
			{ start: 0, end: 400, x: 0, y: 30 },
			{ start: 400, end: 800, x: 0, y: 30 }
		]);
		expect(plan.pairs).toContainEqual([0, 2]);
		expect(plan.added.map(({ index }) => index)).toEqual([0]); // 「新」
	});

	test("'drop' では、行にいて使わない字を、その場で消し、後の行では新しく現す", () => {
		const from = [...line('古い', 0), ...line('紙面', 30)];
		const to = [...line('新い', 0), ...line('古紙面', 30)];
		const plan = planUnits(from, to, options('drop'));
		expect(plan.pushed).toBe(0);
		expect(plan.removed).toEqual([0]); // 旧の「古」は使わない(始めた瞬間に消える)
		expect(plan.added.map(({ index }) => index)).toEqual([0, 2]); // 「新」と、2 行目の「古」
		// 現れる字は、自分の行の終わりに、現れきる
		expect(plan.added[1]).toEqual({ index: 2, start: 700, end: 800 });
	});

	for (const leftover of ['push', 'drop'] as const) {
		test(`${leftover}: 確定した行には、どの字も入らず、どの字も出ていかない`, () => {
			const from = [
				...line('あいうえおかき', 0),
				...line('くけこあいう', 30),
				...line('さしすせそ', 60),
				...line('たちつてと', 90)
			];
			const to = [
				...line('さしあいう', 0),
				...line('たちつくけこ', 30),
				...line('かきえおすせ', 60),
				...line('そてと', 90)
			];
			// 行の中で、字を少しずつ重ねて動かすとき
			const plan = planUnits(from, to, {
				...options(leftover),
				timing: (row) => (row === 0 ? { move: 400, stagger: 60 } : { move: 200, stagger: 30 })
			});
			const finalOf = new Map(plan.pairs.map(([i, j]) => [i, to[j]]));
			for (let t = 0; t <= plan.total; t += 10) {
				// 時刻 t で処理している行。それより上は、確定している
				const current = plan.units.find((row) => t < row.end) ?? plan.units.at(-1)!;
				plan.steps.forEach((path, i) => {
					if (path.length === 0) return; // 使わない字は、始めた瞬間に消えている
					const { y } = positionAt(plan, from, i, t);
					const arrived = path.at(-1)!.end <= t;
					if (arrived) expect(y).toBe(finalOf.get(i)!.y);
					else expect(y).toBeGreaterThanOrEqual(current.y - 1e-9);
				});
			}
			// 旧の字は、使うか消えるかのどちらか。新の字は、使い回したか現れたかのどちらか
			expect(plan.pairs.length + plan.removed.length).toBe(from.length);
			expect(plan.pairs.length + plan.added.length).toBe(to.length);
		});
	}

	test("'push' は 'drop' より、多くの字を使い回す", () => {
		const from = [...line('あいうえお', 0), ...line('かきくけこ', 30)];
		const to = [...line('かきくけこ', 0), ...line('あいうえお', 30)];
		const push = planUnits(from, to, options('push'));
		const drop = planUnits(from, to, options('drop'));
		expect(push.pairs).toHaveLength(10);
		expect(drop.pairs.length).toBeLessThan(push.pairs.length);
	});

	test('空の紙面', () => {
		expect(planUnits([], line('字'), options('push')).added).toHaveLength(1);
		expect(planUnits(line('字'), [], options('push'))).toMatchObject({
			units: [],
			removed: [0],
			total: 0
		});
	});
});

describe('planUnits(段落ごと)', () => {
	/** 段落 `block` の字を、幅 3 字で折り返して並べる(行の高さ 30 px、上端 `top`)。 */
	function paragraph(text: string, block: number, top: number): MatchGlyph[] {
		return [...text].map((key, index) => ({
			key,
			x: (index % 3) * 10,
			y: top + Math.floor(index / 3) * 30,
			block
		}));
	}

	test('段落ごとに、読む順で、少しずつ重ねて組む', () => {
		// 段落 0 は 2 行、段落 1 は 1 行
		const to = [...paragraph('一二三四五', 0, 0), ...paragraph('六七', 1, 60)];
		const plan = planUnits(to, to, {
			...options('push', 'block'),
			timing: () => ({ move: 100, stagger: 10 })
		});
		expect(plan.units).toEqual([
			{ y: 0, start: 0, end: 140 },
			{ y: 60, start: 140, end: 250 }
		]);
		// 段落 0 の 4 字目(2 行目の最初の字)は、3 字目の 10 ms 後に動き出す
		expect(plan.steps[3]).toEqual([{ start: 30, end: 130, x: 0, y: 30 }]);
	});

	for (const leftover of ['push', 'drop'] as const) {
		test(`${leftover}: 確定した段落には、どの字も入らず、どの字も出ていかない`, () => {
			const from = [
				...paragraph('あいうえおかきくけ', 0, 0),
				...paragraph('さしすせそ', 1, 90),
				...paragraph('たちつてと', 2, 150)
			];
			const to = [
				...paragraph('さしすあいう', 0, 0),
				...paragraph('たちつてとかき', 1, 60),
				...paragraph('えおくけせそ', 2, 150)
			];
			const plan = planUnits(from, to, {
				...options(leftover, 'block'),
				timing: (index) => (index === 0 ? { move: 400, stagger: 60 } : { move: 200, stagger: 30 })
			});
			const finalOf = new Map(plan.pairs.map(([i, j]) => [i, to[j]]));
			for (let t = 0; t <= plan.total; t += 10) {
				const current = plan.units.find((unit) => t < unit.end) ?? plan.units.at(-1)!;
				plan.steps.forEach((path, i) => {
					if (path.length === 0) return;
					const { y } = positionAt(plan, from, i, t);
					if (path.at(-1)!.end <= t) expect(y).toBe(finalOf.get(i)!.y);
					else expect(y).toBeGreaterThanOrEqual(current.y - 1e-9);
				});
			}
			expect(plan.pairs.length + plan.removed.length).toBe(from.length);
			expect(plan.pairs.length + plan.added.length).toBe(to.length);
		});
	}
});

describe('keywordMask', () => {
	test('キーワードに含まれる位置に、印を付ける(重なっていても、どちらかに含まれれば印)', () => {
		expect(keywordMask('紙面の文字と文字', ['文字', '字と'])).toEqual([
			false,
			false,
			false,
			true,
			true,
			true,
			true,
			true
		]);
		expect(keywordMask('なし', ['文字', ''])).toEqual([false, false]);
	});
});

describe('pairBlocks', () => {
	test('共通の字がいちばん多い段落どうしを、1 回ずつ組にする', () => {
		const block = (text: string, block: number) =>
			[...text].map((key) => ({ key, x: 0, y: 0, block }));
		const from = [...block('あいうえ', 0), ...block('かきくけ', 1)];
		const to = [...block('かきくこ', 0), ...block('あいさ', 1), ...block('かき', 2)];
		// 新の 0 は旧の 1 と 3 字、新の 1 は旧の 0 と 2 字が共通。新の 2 の候補(旧の 1)は、もう使われている
		expect(pairBlocks(from, to)).toEqual(
			new Map([
				[0, 1],
				[1, 0]
			])
		);
	});
});

describe('planUnits(比べるための切り替え)', () => {
	test('動かさない字は、旧の側ではすぐに消え、新の側では、区切りの終わりに現れる', () => {
		const from = [...line('見出し', 0)].map((glyph, i) => ({ ...glyph, movable: i === 0 }));
		const to = [...line('見出し', 0)].map((glyph, i) => ({ ...glyph, movable: i === 0 }));
		const plan = planUnits(from, to, options('drop'));
		expect(plan.pairs).toEqual([[0, 0]]);
		expect(plan.removed).toEqual([1, 2]);
		// 区切りの長さは、動かす字の数だけで決まる(1 字なので、move の 400 ms)
		expect(plan.units).toEqual([{ y: 0, start: 0, end: 400 }]);
		expect(plan.added).toEqual([
			{ index: 1, start: 300, end: 400 },
			{ index: 2, start: 300, end: 400 }
		]);
	});

	test("'parallel' では、すべての区切りが同時に始まり、領域を狭めない", () => {
		const from = [...line('一行目', 0), ...line('二行目', 30)];
		const to = [...line('二行目', 0), ...line('一行目', 30)];
		const plan = planUnits(from, to, { ...options('push'), order: 'parallel' });
		expect(plan.units.map(({ start }) => start)).toEqual([0, 0]);
		expect(plan.total).toBe(400);
		expect(plan.pushed).toBe(0);
		// 字は一度だけ動く(押し出されない)
		for (const path of plan.steps) expect(path.length).toBeLessThanOrEqual(1);
		expect(plan.pairs).toHaveLength(6);
	});

	test("'block' では、対になる旧の段落からだけ、字を取ってくる", () => {
		const at = (text: string, block: number, y: number) =>
			[...text].map((key, index) => ({ key, x: index * 10, y, block }));
		// 旧の段落 0「あいう」、段落 1「あかき」。新の段落 0「かきあ」は、旧の段落 1 と組になる
		const from = [...at('あいう', 0, 0), ...at('あかき', 1, 30)];
		const to = [...at('かきあ', 0, 0), ...at('いう', 1, 30)];
		// (領域を狭めると、旧の段落 0 の字は、新の段落 0 を組むときに、どかされてしまうので、同時に組んで確かめる)
		const plan = planUnits(from, to, {
			...options('drop', 'block'),
			order: 'parallel',
			scope: 'block'
		});
		// 新の「あ」(2 番)は、近い旧の段落 0 の「あ」(0 番)ではなく、対になる旧の段落 1 の「あ」(3 番)から来る
		expect(plan.pairs).toContainEqual([3, 2]);
		expect(plan.removed).toEqual([0]);
	});
});

describe('planUnits(PoC 04 の切り替え)', () => {
	/** 段落 `block` を 1 行に並べる。`keyword` の位置の字だけを動かす。 */
	function sentence(text: string, block: number, y: number, keyword = ''): MatchGlyph[] {
		const mask = keywordMask(text, keyword === '' ? [] : [keyword]);
		return [...text].map((key, index) => ({ key, x: index * 10, y, block, movable: mask[index] }));
	}
	const base = {
		unit: 'block' as const,
		leftover: 'push' as const,
		order: 'sequential' as const,
		scope: 'region' as const,
		timing: () => ({ move: 100, stagger: 10, pace: 5 }),
		appear: 50
	};

	test('見えている範囲の外の区切りは、始めた瞬間に組み上がり、旧の字を使わない', () => {
		const from = [
			...sentence('紙面と文字', 0, 0, '文字'),
			...sentence('文字の紙面', 1, 300, '文字')
		];
		const to = [
			...sentence('外の文字', 0, 0, '文字'),
			...sentence('紙面の文字', 1, 300, '文字'),
			...sentence('下の紙面', 2, 600, '紙面')
		];
		// 見えているのは、2 つ目の段落だけ
		const plan = planUnits(from, to, { ...base, focus: { top: 300, bottom: 600 } });
		expect(plan.units).toEqual([
			{ y: 0, start: 0, end: 0 },
			{ y: 300, start: 0, end: 110 },
			{ y: 600, start: 0, end: 0 }
		]);
		// 2 つ目の段落の「文字」だけが、旧の字から来る(いちばん近い、旧の 2 つ目の段落の「文字」。旧の 1 つ目の「文字」は使わない)
		expect(plan.pairs).toEqual([
			[5, 7],
			[6, 8]
		]);
		// 範囲の外の段落の字は、どれも始めた瞬間に現れる
		for (const j of [0, 1, 2, 3, 9, 10, 11, 12])
			expect(plan.added).toContainEqual({ index: j, start: 0, end: 0 });
		expect(plan.pairs.length + plan.removed.length).toBe(from.length);
		expect(plan.pairs.length + plan.added.length).toBe(to.length);
	});

	test('見えている範囲の最初の区切りが、最初の区切りの速さで組まれる', () => {
		const to = [...sentence('一の文字', 0, 0, '文字'), ...sentence('二の文字', 1, 300, '文字')];
		const plan = planUnits(to, to, {
			...base,
			timing: (index) => ({ move: index === 0 ? 400 : 100, stagger: 0 }),
			focus: { top: 300, bottom: 600 }
		});
		expect(plan.units[1]).toEqual({ y: 300, start: 0, end: 400 });
	});

	test('動かす字のない区切りは、待たずに、現れるだけにできる', () => {
		const from = sentence('文字', 0, 0, '文字');
		const to = [...sentence('何もない', 0, 0), ...sentence('文字', 1, 30, '文字')];
		const waiting = planUnits(from, to, base);
		const skipping = planUnits(from, to, { ...base, skipEmpty: true });
		expect(waiting.units.map(({ start, end }) => [start, end])).toEqual([
			[0, 100],
			[100, 210]
		]);
		expect(skipping.units.map(({ start, end }) => [start, end])).toEqual([
			[0, 0],
			[0, 110]
		]);
		// 待たない区切りの字は、始めから現れ始める
		expect(skipping.added).toContainEqual({ index: 0, start: 0, end: 50 });
	});

	test('1 字ずつ出すときは、現れる字が読む順に同じ間隔で出て、出し終えるまで区切りは組み上がらない', () => {
		const to = [...sentence('何もない', 0, 0), ...sentence('新しい文字だ', 1, 30, '文字')];
		const plan = planUnits([], to, { ...base, skipEmpty: true, stream: 40 });
		expect(plan.added.map(({ start, end }) => [start, end])).toEqual([
			// 1 つ目の区切り(4 字)
			[0, 1],
			[40, 41],
			[80, 81],
			[120, 121],
			// 2 つ目の区切り。旧の字がないので、キーワードも読む順の番に現れる
			[160, 161],
			[200, 201],
			[240, 241],
			[280, 281],
			[320, 321],
			[360, 361]
		]);
		expect(plan.units.map(({ start, end }) => [start, end])).toEqual([
			[0, 160],
			[160, 400]
		]);
	});

	test('待たずに済ませる区切りでも、字の移動は、時刻の順に並ぶ(次の区切りの動きと重ならない)', () => {
		// 1 つ目の段落にはキーワードがなく、そこにいる旧の「文字」は、押し出されてから、2 つ目の段落で使われる
		const from = sentence('文字', 0, 0, '文字');
		const to = [...sentence('何もない', 0, 0), ...sentence('文字', 1, 30, '文字')];
		const plan = planUnits(from, to, { ...base, skipEmpty: true });
		expect(plan.pushed).toBe(2);
		for (const path of plan.steps) {
			for (const [a, b] of path.slice(1).map((step, n) => [path[n], step])) {
				expect(a.start).toBeLessThanOrEqual(a.end);
				expect(a.end).toBeLessThanOrEqual(b.start);
			}
		}
		// 押し出しは、待たない区切りの中で、その場で移る
		expect(plan.steps[0][0]).toEqual({ start: 0, end: 0, x: 0, y: 30 });
	});

	test("'glyph' では、読む順に 1 字ずつ番が来る。動かす字は、自分の番に動き出す", () => {
		const to = sentence('紙面の文字', 0, 0, '文字');
		const plan = planUnits(to, to, { ...base, reveal: 'glyph' });
		// 番は 5 ms おき。「紙面の」は現れ、「文字」は動く
		expect(plan.added.slice(0, 3)).toEqual([
			{ index: 0, start: 0, end: 50 },
			{ index: 1, start: 5, end: 55 },
			{ index: 2, start: 10, end: 60 }
		]);
		expect(plan.steps[3]).toEqual([{ start: 15, end: 115, x: 30, y: 0 }]);
		expect(plan.steps[4]).toEqual([{ start: 20, end: 120, x: 40, y: 0 }]);
		expect(plan.units).toEqual([{ y: 0, start: 0, end: 120 }]);
	});

	test("'row' では、1 行ずつ番が来る。行の中の動かす字は、行の番から少しずつ重ねて動く", () => {
		// 1 行目「紙面の」、2 行目「文字だ」
		const to = [...sentence('紙面の', 0, 0, '紙面'), ...sentence('文字だ', 0, 30, '文字')];
		const plan = planUnits(to, to, {
			...base,
			reveal: 'row',
			timing: () => ({ move: 100, stagger: 10, pace: 200 })
		});
		expect(plan.steps[0]).toEqual([{ start: 0, end: 100, x: 0, y: 0 }]);
		expect(plan.steps[1]).toEqual([{ start: 10, end: 110, x: 10, y: 0 }]);
		expect(plan.steps[3]).toEqual([{ start: 200, end: 300, x: 0, y: 30 }]);
		expect(plan.added).toEqual([
			{ index: 2, start: 0, end: 50 },
			{ index: 5, start: 200, end: 250 }
		]);
		expect(plan.units).toEqual([{ y: 0, start: 0, end: 310 }]);
	});

	for (const reveal of ['row', 'glyph'] as const) {
		test(`${reveal}: 確定した段落には、どの字も入らず、どの字も出ていかない`, () => {
			const paragraph = (text: string, block: number, top: number) =>
				[...text].map((key, index) => ({
					key,
					x: (index % 3) * 10,
					y: top + Math.floor(index / 3) * 30,
					block
				}));
			const from = [
				...paragraph('あいうえおかきくけ', 0, 0),
				...paragraph('さしすせそ', 1, 90),
				...paragraph('たちつてと', 2, 150)
			];
			const to = [
				...paragraph('さしすあいう', 0, 0),
				...paragraph('たちつてとかき', 1, 60),
				...paragraph('えおくけせそ', 2, 150)
			];
			const plan = planUnits(from, to, {
				...base,
				reveal,
				timing: (index) =>
					index === 0 ? { move: 400, stagger: 60, pace: 80 } : { move: 200, stagger: 30, pace: 40 }
			});
			const finalOf = new Map(plan.pairs.map(([i, j]) => [i, to[j]]));
			for (let t = 0; t <= plan.total; t += 10) {
				const current = plan.units.find((unit) => t < unit.end) ?? plan.units.at(-1)!;
				plan.steps.forEach((path, i) => {
					if (path.length === 0) return;
					const { y } = positionAt(plan, from, i, t);
					if (path.at(-1)!.end <= t) expect(y).toBe(finalOf.get(i)!.y);
					else expect(y).toBeGreaterThanOrEqual(current.y - 1e-9);
				});
			}
			expect(plan.pairs.length + plan.removed.length).toBe(from.length);
			expect(plan.pairs.length + plan.added.length).toBe(to.length);
		});
	}
});
