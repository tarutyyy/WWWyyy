import { describe, expect, test } from 'vitest';
import { composeRow, exchange, gather, makeRoom } from './typeset';

test('gather: 行頭から、字の幅だけ詰めて並ぶ', () => {
	expect(gather([{ width: 10 }, { width: 20 }, { width: 10 }], 5)).toEqual([5, 15, 35]);
});

describe('makeRoom', () => {
	const from = [0, 10, 20];
	const to = [30, 40, 120];
	const { tracks, end } = makeRoom(from, to, 7, 100);

	test('右端の字から動き出し、本来の位置で終わる', () => {
		expect(tracks[2][0].t).toBeLessThan(tracks[1][0].t);
		expect(tracks[1][0].t).toBeLessThan(tracks[0][0].t);
		expect(tracks.map((track) => track.at(-1)!.x)).toEqual(to);
		expect(end).toBe(Math.max(...tracks.map((track) => track.at(-1)!.t)));
	});

	test('途中で、左の字が右の字を追い越したり、重なったりしない', () => {
		const at = (track: (typeof tracks)[number], t: number) => {
			const next = track.findIndex((point) => point.t >= t);
			if (next === 0) return track[0].x;
			if (next === -1) return track.at(-1)!.x;
			const [a, b] = [track[next - 1], track[next]];
			return a.x + ((b.x - a.x) * (t - a.t)) / (b.t - a.t);
		};
		for (let t = 100; t <= end; t += 5)
			for (let k = 1; k < tracks.length; k++)
				expect(at(tracks[k], t) - at(tracks[k - 1], t)).toBeGreaterThanOrEqual(9.99);
	});
});

test('exchange: 右へ行く字は下、左へ行く字は上を通り、動かなくてよい字は残る', () => {
	const place = (x: number) => ({ x, y: 100 });
	const { tracks } = exchange([
		{ from: place(0), to: place(60), height: 20 },
		{ from: place(60), to: place(0), height: 20 },
		{ from: place(30), to: place(30), height: 20 }
	]);
	expect(Math.min(...tracks[0].map(({ y }) => y))).toBe(100);
	expect(Math.max(...tracks[0].map(({ y }) => y))).toBeGreaterThan(110);
	expect(Math.max(...tracks[1].map(({ y }) => y))).toBe(100);
	expect(Math.min(...tracks[1].map(({ y }) => y))).toBeLessThan(90);
	expect(tracks[2]).toEqual([{ t: 0, x: 30, y: 100 }]);
	expect(tracks.map((track) => track.at(-1)!.x)).toEqual([60, 0, 30]);
});

describe('composeRow', () => {
	const xs = [0, 20, 40, 60];
	const row = composeRow(xs, [undefined, 900, undefined, undefined], [0, 0, 0, 0], 0, 100);

	test('歩いてくる字を待ってから、行を締める', () => {
		expect(row.lock).toBeGreaterThan(900);
		expect(
			composeRow(
				xs,
				xs.map(() => undefined),
				[0, 0, 0, 0],
				0,
				100
			).lock
		).toBeLessThan(900);
	});

	test('締める前は、字間が等しく、少し広い。行頭は動かない', () => {
		const gaps = row.loose.slice(1).map((x, k) => x - row.loose[k]);
		expect(row.loose[0]).toBe(0);
		for (const gap of gaps) {
			expect(gap).toBeCloseTo(gaps[0]);
			expect(gap).toBeGreaterThan(20);
		}
	});

	test('歩いてこない字は、行頭から順に入る', () => {
		expect(row.at[0]).toBeLessThan(row.at[2]);
		expect(row.at[2]).toBeLessThan(row.at[3]);
	});
});
