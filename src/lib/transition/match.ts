// 文字遷移エンジンの検証(PoC 03 — 文字の対応付け)。
//
// 旧の紙面の字を使い回して、新の紙面を、上から 1 区切りずつ組み上げる(Matching と Planning)。
// 読む人は、画面の上から読むので、上から先に完成させる。区切りは、行か段落(`UnitKind`)。
//
// 1. 新の紙面の字を、区切りごとに分ける。アニメーション領域は、はじめは紙面全体。
// 2. いちばん上の区切りの字を、1 字ずつ、領域の中にいる旧の字のうち、同じ字で、いちばん近いものから取ってくる。
//    見つからなければ、その字は新しく現れる。
// 3. その区切りで使わなかった旧の字が、その区切りの範囲にいれば、どかす。どかし方は 2 通り(`Leftover`)。
//    - 'push': 領域の中(次の区切りの上端)へ押し出して、待たせる。後の区切りで使われることがある。
//    - 'drop': その場で消す。後の区切りで同じ字が要るときは、新しく現れる。
// 4. 区切りが終わったら、その範囲は確定して、領域から外す(領域は狭まる)。次の区切りで 2〜4 を繰り返す。
// 5. 最後まで使われなかった旧の字は、始めた瞬間に消す。
//
// 区切りは、完全に順番に処理する(前の区切りが終わってから、次の区切りが始まる)。区切りの中では、読む順に、
// 少しずつ重ねて動かす(前の字が動き出して `stagger` ミリ秒経ったら、次の字が動き出す)。区切りごとに、速さを変えられる。
//
// 比べるための切り替え(`PlanOptions`):
// - `order: 'parallel'`: すべての区切りを同時に始める(領域は狭めない)。
// - `scope: 'block'`: 字は、対になる旧の段落(`pairBlocks`)からだけ取ってくる。
// - `MatchGlyph.movable`: 動かさない字は、旧の紙面ではすぐに消え、新の紙面では、その場で現れる(見出しとキーワードだけを動かす)。
// 計画は、DOM に依存しない純粋な処理にして、単体テストで確かめる。実際に動かすのは `animatePlan`(Web Animations API)。

import type { Glyph } from './replica.ts';

/** 計画を立てるための、1 字の情報。 */
export interface MatchGlyph {
	/** 同じ字と見なす印。同じ印の字どうしだけを使い回す。 */
	readonly key: string;
	/** 位置(px。ページの左上から、字の矩形の左上まで)。 */
	readonly x: number;
	readonly y: number;
	/** 段落などの、ひとまとまりの番号。段落ごとに組むときと、同じ段落の中だけで使い回すときに使う。 */
	readonly block?: number;
	/**
	 * 旧の字から動かしてよい字か(書かなければ、動かしてよい)。動かさない字は、旧の紙面ではすぐに消え、
	 * 新の紙面では、その場で現れる(見出しとキーワードだけを動かすときなどに使う)。
	 */
	readonly movable?: boolean;
}

/**
 * 同じ字と見なす印。字が同じでも、大きさや太さが違えば(見出しと本文など)、動かしても形が合わないので、別の字とする。
 * 色は含めない(色だけが違う字は、動かしてから色を変えれば済むが、PoC 03 では、まだ色を変えない)。
 */
export function glyphKey(glyph: Glyph): string {
	const style = glyph.run.style;
	return [
		glyph.text,
		style['font-family'],
		style['font-size'],
		style['font-weight'],
		style['font-style'],
		style['letter-spacing']
	].join('\u0000');
}

/**
 * 文字列の中で、キーワードのどれかに含まれる位置に印を付ける(UTF-16 の位置ごとに true か false)。
 * キーワードどうしが重なっていても、どちらかに含まれれば true。
 */
export function keywordMask(text: string, keywords: readonly string[]): boolean[] {
	const mask = Array.from({ length: text.length }, () => false);
	for (const keyword of keywords) {
		if (keyword === '') continue;
		for (let at = text.indexOf(keyword); at !== -1; at = text.indexOf(keyword, at + 1)) {
			mask.fill(true, at, at + keyword.length);
		}
	}
	return mask;
}

/**
 * 新の紙面の段落ごとに、対になる旧の紙面の段落を決める(新の段落の番号 → 旧の段落の番号)。
 * 共通の字(同じ印の字を、少ない方の数だけ数える)がいちばん多い組から順に決める。どの段落も、1 回だけ使う。
 */
export function pairBlocks(
	from: readonly MatchGlyph[],
	to: readonly MatchGlyph[]
): Map<number, number> {
	const count = (glyphs: readonly MatchGlyph[]) => {
		const blocks = new Map<number, Map<string, number>>();
		for (const { block, key } of glyphs) {
			if (block === undefined) continue;
			const keys = blocks.get(block) ?? new Map<string, number>();
			keys.set(key, (keys.get(key) ?? 0) + 1);
			blocks.set(block, keys);
		}
		return blocks;
	};
	const fromBlocks = count(from);
	const toBlocks = count(to);
	const candidates: { to: number; from: number; shared: number }[] = [];
	for (const [toBlock, toKeys] of toBlocks) {
		for (const [fromBlock, fromKeys] of fromBlocks) {
			let shared = 0;
			for (const [key, n] of toKeys) shared += Math.min(n, fromKeys.get(key) ?? 0);
			if (shared > 0) candidates.push({ to: toBlock, from: fromBlock, shared });
		}
	}
	candidates.sort((a, b) => b.shared - a.shared || a.to - b.to || a.from - b.from);
	const pairs = new Map<number, number>();
	const usedFrom = new Set<number>();
	for (const candidate of candidates) {
		if (pairs.has(candidate.to) || usedFrom.has(candidate.from)) continue;
		pairs.set(candidate.to, candidate.from);
		usedFrom.add(candidate.from);
	}
	return pairs;
}

/** 組む区切り。'row' は行ごと、'block' は段落など(`MatchGlyph.block` が同じ字)ごと。 */
export type UnitKind = 'row' | 'block';

/** 処理している区切りの範囲にいるが、その区切りでは使わない旧の字の、どかし方(上から順に組むときだけ)。 */
export type Leftover = 'push' | 'drop';

/** 区切りの進め方。'sequential' は上から順に(領域を狭めながら)、'parallel' はすべての区切りを同時に始める。 */
export type Order = 'sequential' | 'parallel';

/** 字を取ってくる範囲。'region' は、まだ確定していない領域のどこからでも。'block' は、対になる旧の段落からだけ。 */
export type Scope = 'region' | 'block';

export interface PlanOptions {
	readonly unit: UnitKind;
	readonly leftover: Leftover;
	readonly order: Order;
	readonly scope: Scope;
	/** 上から `index` 番目(0 から数える)の区切りの、字の動かし方。 */
	readonly timing: (index: number) => UnitTiming;
	/** 現れる字(と下線)が、薄い状態から現れきるまでの時間(ミリ秒)。自分の番の終わりに、現れきる。 */
	readonly appear: number;
}

/** 1 つの区切りの中の、字の動かし方(ミリ秒)。 */
export interface UnitTiming {
	/** 1 字が動くのにかける時間。 */
	readonly move: number;
	/** 前の字が動き出してから、次の字が動き出すまでの時間。 */
	readonly stagger: number;
}

/** 新の紙面の 1 つの区切りと、それを組む時間(ミリ秒。組み替えを始めてから)。 */
export interface Unit {
	/** 区切りの上端(その区切りの字の矩形の、いちばん上)。 */
	readonly y: number;
	readonly start: number;
	readonly end: number;
}

/** 旧の字の、1 回の移動。`start` から `end` の間に、(`x`, `y`)へ動く。 */
export interface Step {
	readonly start: number;
	readonly end: number;
	readonly x: number;
	readonly y: number;
}

export interface Plan {
	readonly units: readonly Unit[];
	/** 旧の字ごとの移動(時刻の順)。最後の移動の行き先が、新の紙面での位置。使わない字は空。 */
	readonly steps: readonly (readonly Step[])[];
	/** 使い回した字の、[旧の番号, 新の番号]。 */
	readonly pairs: readonly (readonly [number, number])[];
	/** 一度でも押し出された字のうち、後で使われた字の数('drop' では 0)。 */
	readonly pushed: number;
	/** 使わない旧の字(始めた瞬間に消える)。 */
	readonly removed: readonly number[];
	/** 新しく現れる字と、その現れ方。 */
	readonly added: readonly {
		readonly index: number;
		readonly start: number;
		readonly end: number;
	}[];
	/** 現れる字(と下線)が、現れきるまでの時間。 */
	readonly appear: number;
	/** すべてが終わる時刻。 */
	readonly total: number;
}

/** 字の上端が、これだけ以内で揃っていれば、同じ行と見なす(px)。 */
const rowTolerance = 1;

/** 読む順(上の行から、行の中は左から)に並べる。 */
function readingOrder(to: readonly MatchGlyph[], members: number[]): number[] {
	return members.sort((a, b) =>
		Math.abs(to[a].y - to[b].y) < rowTolerance ? to[a].x - to[b].x : to[a].y - to[b].y
	);
}

/** 新の紙面の字を、区切りに分ける。区切りは上から順、区切りの中は読む順。 */
function splitUnits(to: readonly MatchGlyph[], kind: UnitKind): { y: number; members: number[] }[] {
	const order = readingOrder(
		to,
		to.map((_, j) => j)
	);
	const units: { y: number; members: number[] }[] = [];
	if (kind === 'row') {
		for (const j of order) {
			const unit = units.at(-1);
			if (unit !== undefined && to[j].y - unit.y < rowTolerance) unit.members.push(j);
			else units.push({ y: to[j].y, members: [j] });
		}
		return units;
	}
	const byBlock = new Map<number | undefined, { y: number; members: number[] }>();
	for (const j of order) {
		const unit = byBlock.get(to[j].block);
		if (unit !== undefined) unit.members.push(j);
		else {
			const created = { y: to[j].y, members: [j] };
			byBlock.set(to[j].block, created);
			units.push(created);
		}
	}
	return units.sort((a, b) => a.y - b.y);
}

const isMovable = (glyph: MatchGlyph) => glyph.movable !== false;

/** 旧の紙面 `from` の字を使い回して、新の紙面 `to` を、1 区切りずつ組む計画を立てる。 */
export function planUnits(
	from: readonly MatchGlyph[],
	to: readonly MatchGlyph[],
	options: PlanOptions
): Plan {
	const sequential = options.order === 'sequential';
	const groups = splitUnits(to, options.unit);
	const timings = groups.map((_, k) => options.timing(k));
	const blockPairs = options.scope === 'block' ? pairBlocks(from, to) : undefined;
	const units: Unit[] = [];
	groups.forEach((group, k) => {
		const start = sequential ? (units.at(-1)?.end ?? 0) : 0;
		const { move, stagger } = timings[k];
		// 動かす字だけが、順番に少しずつ重ねて動く。動かさない字は、区切りの終わりに現れる。
		const moving = group.members.filter((j) => isMovable(to[j])).length;
		units.push({ y: group.y, start, end: start + Math.max(0, moving - 1) * stagger + move });
	});
	const position = from.map(({ x, y }) => ({ x, y }));
	/** まだ領域の中にいて、使える字。動かさない字は、はじめから使わない。 */
	const available = from.map(isMovable);
	const target = from.map(() => -1);
	const steps: Step[][] = from.map(() => []);
	const pushedOnce = new Set<number>();
	/** 同じ印の旧の字の番号(字が数千あっても、同じ字の中だけを探せば済むように)。 */
	const byKey = new Map<string, number[]>();
	from.forEach((glyph, i) => {
		const list = byKey.get(glyph.key);
		if (list === undefined) byKey.set(glyph.key, [i]);
		else list.push(i);
	});
	const pairs: [number, number][] = [];
	const added: { index: number; start: number; end: number }[] = [];
	const appearAt = (start: number, end: number) => ({
		start: Math.max(start, end - options.appear),
		end
	});

	groups.forEach((group, k) => {
		const unit = units[k];
		const { move, stagger } = timings[k];
		let n = 0;
		for (const j of group.members) {
			if (!isMovable(to[j])) {
				added.push({ index: j, ...appearAt(unit.start, unit.end) });
				continue;
			}
			// 動かす字のうち、読む順で n 番目の字の番
			const slot = { start: unit.start + n * stagger, end: unit.start + n * stagger + move };
			n++;
			// 同じ段落の中だけで使い回すときは、対になる旧の段落の字だけを候補にする
			const fromBlock =
				blockPairs === undefined ? undefined : blockPairs.get(to[j].block ?? Number.NaN);
			// 領域の中の、同じ字で、いちばん近いもの(同じ距離なら、番号の小さいもの)
			let best = -1;
			let bestDistance = Infinity;
			for (const i of byKey.get(to[j].key) ?? []) {
				if (!available[i]) continue;
				if (blockPairs !== undefined && from[i].block !== fromBlock) continue;
				const distance = Math.hypot(to[j].x - position[i].x, to[j].y - position[i].y);
				if (distance < bestDistance) {
					best = i;
					bestDistance = distance;
				}
			}
			if (best === -1) {
				added.push({ index: j, ...appearAt(slot.start, slot.end) });
				continue;
			}
			available[best] = false;
			target[best] = j;
			steps[best].push({ ...slot, x: to[j].x, y: to[j].y });
			pairs.push([best, j]);
		}

		// 上から順に組むときは、この区切りの範囲にいて、使わなかった字をどかす。範囲の下端は、次の区切りの上端とする。
		// 区切りの始めに動き出し、最初の字が着くまでに、どき終える。すべて同時に組むときは、領域を狭めない。
		if (!sequential) return;
		const next = units[k + 1]?.y;
		from.forEach((_, i) => {
			if (!available[i] || (next !== undefined && position[i].y >= next)) return;
			if (options.leftover === 'push' && next !== undefined) {
				position[i] = { x: position[i].x, y: next };
				steps[i].push({ start: unit.start, end: unit.start + move, ...position[i] });
				pushedOnce.add(i);
			} else available[i] = false;
		});
	});

	const removed = from.flatMap((_, i) => (target[i] === -1 ? [i] : []));
	for (const i of removed) steps[i] = [];
	return {
		units,
		steps,
		pairs,
		pushed: [...pushedOnce].filter((i) => target[i] !== -1).length,
		removed,
		added,
		appear: options.appear,
		total: Math.max(0, ...units.map((unit) => unit.end))
	};
}

/** 位置 `y` を含む区切り(上端が `y` 以下で、いちばん下のもの)。下線の位置から、その区切りを探すため。 */
export function unitAt(plan: Plan, y: number): Unit | undefined {
	let found = plan.units[0];
	for (const unit of plan.units) if (unit.y <= y + rowTolerance) found = unit;
	return found;
}

/**
 * 旧の複製(`from.layer`)の字を、計画どおりに動かす。使わない字は、すぐに消す。現れる字は、新の複製の側で、
 * 薄い状態から現す。新の複製の、使い回した字は、隠しておく(動いてきた旧の字が、その代わりに見える)。
 * どれも `fill: 'both'` にして、始まる前は始まりの状態、終わった後は終わった状態のまま止める。
 * 呼び出し側が、終わったら旧の複製を外し、新の複製の Animation を取り消して(`cancel`)、
 * 新の複製か Content Layer を見せる。
 */
export function animatePlan(
	from: { layer: HTMLElement; glyphs: readonly Glyph[] },
	to: { layer: HTMLElement; glyphs: readonly Glyph[] },
	plan: Plan
): Animation[] {
	const fromSpans = [...from.layer.querySelectorAll<HTMLElement>('[data-glyph]')];
	const toSpans = [...to.layer.querySelectorAll<HTMLElement>('[data-glyph]')];
	const total = Math.max(1, plan.total);
	const whole: KeyframeAnimationOptions = { duration: total, fill: 'both' };
	const during = (start: number, end: number): KeyframeAnimationOptions => ({
		delay: start,
		duration: Math.max(1, end - start),
		fill: 'both'
	});
	const gone: Keyframe[] = [{ opacity: 0 }, { opacity: 0 }];
	const appearing: Keyframe[] = [{ opacity: 0 }, { opacity: 1 }];
	const easing = 'cubic-bezier(0.4, 0, 0.2, 1)';

	const animations: Animation[] = [];
	from.glyphs.forEach((glyph, i) => {
		const path = plan.steps[i];
		if (path.length === 0) {
			animations.push(fromSpans[i].animate(gone, whole));
			return;
		}
		// 移動と移動の間は、その場で待つ。キーフレームの時刻は、全体の長さに対する割合。
		let current = 'none';
		const keyframes: Keyframe[] = [{ transform: current, offset: 0 }];
		for (const step of path) {
			keyframes.push({ transform: current, offset: step.start / total, easing });
			current = `translate(${step.x - glyph.x}px, ${step.y - glyph.y}px)`;
			keyframes.push({ transform: current, offset: step.end / total });
		}
		keyframes.push({ transform: current, offset: 1 });
		animations.push(fromSpans[i].animate(keyframes, whole));
	});
	for (const [, j] of plan.pairs) animations.push(toSpans[j].animate(gone, whole));
	for (const { index, start, end } of plan.added)
		animations.push(toSpans[index].animate(appearing, during(start, end)));
	// 下線は並びごとに 1 本なので、字と一緒には動かせない。旧のものはすぐに消し、新のものは、その区切りの完成に合わせて現す。
	for (const line of from.layer.querySelectorAll<HTMLElement>('[data-decoration]'))
		animations.push(line.animate(gone, whole));
	for (const line of to.layer.querySelectorAll<HTMLElement>('[data-decoration]')) {
		const unit = unitAt(plan, parseFloat(line.style.top));
		if (unit === undefined) continue;
		animations.push(
			line.animate(appearing, during(Math.max(unit.start, unit.end - plan.appear), unit.end))
		);
	}
	return animations;
}
