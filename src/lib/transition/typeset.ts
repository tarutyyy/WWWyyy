// 文字遷移エンジンの検証 — 字が自分たちで行を組む。
//
// `flock.ts` が、席まで歩く動きを決めるのに対して、ここでは、行の中での字どうしの間合いを決める。
// - `gather`: 行に着いた字は、まず行頭から詰めて並ぶ(まだ来ていない本文の分は、空けない)。
// - `makeRoom`: 本文が来るときに、右端の字から順に右へ寄り、間を空ける。
// - `exchange`: 1 行の中での並べ替え(タイトル)。右へ行く字は行の下を、左へ行く字は行の上を通り、ぶつからずに入れ替わる。
// DOM に依存しない純粋な計算にして、単体テストで確かめる。
import type { Point } from './flock.ts';

interface Place {
	readonly x: number;
	readonly y: number;
}

const tick = 16;
/** 出だしと着くときをゆっくりにする。 */
const ease = (p: number) => p * p * (3 - 2 * p);

/** 折れ線の道筋を、角で止まらずに進む足あと。 */
export function follow(path: readonly Place[], start: number, duration: number): Point[] {
	const lengths = path
		.slice(1)
		.map((to, k) => Math.abs(to.x - path[k].x) + Math.abs(to.y - path[k].y));
	const whole = lengths.reduce((sum, length) => sum + length, 0);
	const points: Point[] = [{ t: start, x: path[0].x, y: path[0].y }];
	for (let t = tick; t < duration; t += tick) {
		let left = ease(t / duration) * whole;
		let k = 0;
		while (k < lengths.length - 1 && left > lengths[k]) left -= lengths[k++];
		const p = lengths[k] === 0 ? 1 : left / lengths[k];
		points.push({
			t: start + t,
			x: path[k].x + (path[k + 1].x - path[k].x) * p,
			y: path[k].y + (path[k + 1].y - path[k].y) * p
		});
	}
	const last = path[path.length - 1];
	points.push({ t: start + duration, x: last.x, y: last.y });
	return points;
}

/** 行頭 `left` から、詰めて並んだときの x 座標。`row` は、左から順。 */
export function gather(row: readonly { readonly width: number }[], left: number): number[] {
	let x = left;
	return row.map(({ width }) => {
		const place = x;
		x += width;
		return place;
	});
}

/** 1 字が、間を空けるのにかける時間と、右隣の字が動き出してから、自分が動き出すまでの時間(ミリ秒)。 */
const yieldTime = 320;
const yieldDelay = 45;

/** 詰めて並んだ行が、本来の位置まで間を空ける。右端の字から動く。`from` と `to` は、左から順の x 座標。 */
export function makeRoom(
	from: readonly number[],
	to: readonly number[],
	y: number,
	start: number
): { tracks: Point[][]; end: number } {
	let end = start;
	let turn = 0;
	const tracks: Point[][] = from.map(() => []);
	for (let k = from.length - 1; k >= 0; k--) {
		if (Math.abs(to[k] - from[k]) < 0.5) {
			tracks[k] = [
				{ t: start, x: from[k], y },
				{ t: start + tick, x: to[k], y }
			];
			continue;
		}
		const at = start + turn++ * yieldDelay;
		tracks[k] = follow(
			[
				{ x: from[k], y },
				{ x: to[k], y }
			],
			at,
			yieldTime
		);
		end = Math.max(end, at + yieldTime);
	}
	return { tracks, end };
}

/** 1 行の中で、字を並べ替える。動かなくてよい字は、その場に残る。左の席の字から、少しずつ遅れて動き出す。 */
export function exchange(
	movers: readonly { readonly from: Place; readonly to: Place; readonly height: number }[]
): { tracks: Point[][]; end: number } {
	const order = movers.map((_, k) => k).sort((a, b) => movers[a].to.x - movers[b].to.x);
	const tracks: Point[][] = movers.map(() => []);
	let end = 0;
	let turn = 0;
	for (const k of order) {
		const { from, to, height } = movers[k];
		const dx = to.x - from.x;
		if (Math.abs(dx) < 0.5 && Math.abs(to.y - from.y) < 0.5) {
			tracks[k] = [{ t: 0, ...from }];
			continue;
		}
		const start = turn++ * 60;
		const lane = to.y + (dx > 0 ? height : -height) * 0.8;
		const duration = Math.min(1300, 600 + Math.abs(dx) * 1.5);
		tracks[k] = [
			...(start > 0 ? [{ t: 0, x: from.x, y: from.y }] : []),
			...follow([from, { x: from.x, y: lane }, { x: to.x, y: lane }, to], start, duration)
		];
		end = Math.max(end, start + duration);
	}
	return { tracks, end };
}
