// 本物のページの動き: 字が、自分の周りだけを見て動く(2026-12-31、著者が見比べて選んだ)。
//
// 全体の時刻表(順番、到着の時刻)を持たない。決めるのは、どの字も同じ、次の小さな決まりだけ。
// - 動き出す: 読者が触れた字から。ほかの字は、近くの字が動き出したのに気づくか、動いている字が自分の所へ来たら、動く。
//   誰にも気づかされなくても、自分の行き先が遠い字ほど早く、自分で動き出す。
// - 歩く: 自分の席へ、まっすぐ。速さは同じなので、遠い字ほど長くかかる。
// - 譲る: 先に歩いている字が前にいれば、足をゆるめて待つ。
// - 止まる: 席の手前で静かにゆるめる。行き過ぎない。
// DOM に依存しない計算にして、単体テストで確かめる。乱数は使わないので、同じ入力なら、同じ動きになる。
import type { Point } from './flock.ts';

export interface Body {
	readonly x: number;
	readonly y: number;
	readonly width: number;
	readonly height: number;
}

const tick = 16;
/** 歩く速さの上限(px/秒)と、速くなる・ゆるめる割合(px/秒²)。 */
const speed = 1100;
const push = 3200;
/** 「近く」とする距離(px)。 */
const reach = 56;
/** 気づいてから動き出すまで: すぐには動けない時間と、離れた分だけ遅く気づく割合(ミリ秒)。 */
const react = 50;
const perPixel = 0.9;
/** 前の字に譲るときの速さの割合。 */
const yielding = 0.35;
/** 自分から動き出すまで: いちばん早い時刻と、行き先が近い字ほど遅れる幅(ミリ秒)。 */
const soonest = 120;
const hesitation = 500;
/** これを過ぎたら、譲るのをやめる(いつか必ず着くように)。 */
const patience = 2500;

export interface Settling {
	/** 字ごとの足あと。 */
	readonly tracks: Point[][];
	/** 字ごとの、動き出した時刻と、着いた時刻。 */
	readonly starts: number[];
	readonly arrivals: number[];
}

/** `touched` は、読者が触れた字の番号(空なら、いちばん遠くへ行く必要のある字から)。 */
export function settle(
	walkers: readonly Body[],
	seats: readonly { readonly x: number; readonly y: number }[],
	touched: readonly number[]
): Settling {
	const agents = walkers.map((walker, i) => {
		const dx = seats[i].x - walker.x;
		const dy = seats[i].y - walker.y;
		const far = Math.hypot(dx, dy);
		return {
			from: walker,
			size: Math.min(walker.width, walker.height),
			far,
			ux: far > 0 ? dx / far : 0,
			uy: far > 0 ? dy / far : 0,
			gone: 0,
			v: 0,
			x: walker.x,
			y: walker.y,
			wake: far < 0.5 ? 0 : Infinity,
			start: -1,
			arrival: far < 0.5 ? 0 : -1,
			track: [{ t: 0, x: walker.x, y: walker.y }] as Point[]
		};
	});
	type Agent = (typeof agents)[number];
	const farthest = Math.max(1, ...agents.map((a) => a.far));
	for (const a of agents)
		if (a.arrival < 0) a.wake = Math.round(soonest + hesitation * (1 - a.far / farthest));
	const notice = (a: Agent, t: number, distance: number) => {
		if (a.arrival < 0) a.wake = Math.min(a.wake, Math.round(t + react + distance * perPixel));
	};
	for (const i of touched) if (agents[i] !== undefined) notice(agents[i], -react, 0);

	for (let t = 0; agents.some((a) => a.arrival < 0); t += tick) {
		for (const a of agents) {
			if (a.arrival >= 0 || t < a.wake) continue;
			if (a.start < 0) {
				a.start = t;
				// 動き出したことに、隣の字が気づく
				for (const b of agents) {
					const gap = Math.hypot(a.from.x - b.from.x, a.from.y - b.from.y);
					if (b !== a && gap < reach) notice(b, t, gap);
				}
			}
			const left = a.far - a.gone;
			let want = Math.min(speed, Math.sqrt(2 * push * left));
			for (const b of agents) {
				if (b === a) continue;
				const dx = b.x - a.x;
				const dy = b.y - a.y;
				const gap = Math.hypot(dx, dy);
				// 自分の行く所に、まだ立っている字は、気づいてどく
				if (b.start < 0 && gap < reach) notice(b, t, gap);
				const ahead = dx * a.ux + dy * a.uy > 0;
				const earlier = b.start >= 0 && b.arrival < 0 && b.start < a.start;
				if (earlier && ahead && gap < (a.size + b.size) / 2 && t - a.start < patience)
					want = Math.min(want, speed * yielding);
			}
			const step = (push * tick) / 1000;
			a.v = want > a.v ? Math.min(want, a.v + step) : want;
			// 席のすぐ手前でも、止まらずに着けるように、最低の速さを持つ
			a.gone = Math.min(a.far, a.gone + (Math.max(a.v, 40) * tick) / 1000);
			a.x = a.from.x + a.ux * a.gone;
			a.y = a.from.y + a.uy * a.gone;
			const last = a.track[a.track.length - 1];
			if (t > last.t + tick) a.track.push({ t, x: last.x, y: last.y });
			a.track.push({ t: t + tick, x: a.x, y: a.y });
			if (a.far - a.gone < 0.01) a.arrival = t + tick;
		}
	}
	return {
		tracks: agents.map((a) => a.track),
		starts: agents.map((a) => Math.max(0, a.start)),
		arrivals: agents.map((a) => a.arrival)
	};
}

/**
 * 歩いてこない字が現れる時刻。同じ行で、先に落ち着いた字から、隣へ、隣へと広がる。
 * 行に落ち着いた字がなければ、`fallback`(上の行が始まったころ)から、左から広がる。
 */
export function fill(settled: readonly (number | undefined)[], fallback: number): number[] {
	const step = 18;
	const times = settled.map((time) => time ?? Infinity);
	if (times.length > 0 && times.every((time) => time === Infinity)) times[0] = fallback;
	for (let n = 1; n < times.length; n++) times[n] = Math.min(times[n], times[n - 1] + step);
	for (let n = times.length - 2; n >= 0; n--) times[n] = Math.min(times[n], times[n + 1] + step);
	return times;
}
