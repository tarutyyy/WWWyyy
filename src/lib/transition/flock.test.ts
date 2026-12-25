import { describe, expect, test } from 'vitest';
import { awaken, roam, stir, walk, type Walker } from './flock';

const walker = (x: number, y: number): Walker => ({
	x,
	y,
	width: 10,
	height: 10
});
const options = { speed: 200, avoid: true };

describe('walk', () => {
	test('どの字も、席に着いて終わる(向かい合っても、行き詰まらない)', () => {
		const seats = [
			{ x: 100, y: 0 },
			{ x: 0, y: 0 }
		];
		const result = walk([walker(0, 0), walker(100, 0)], seats, options);
		result.tracks.forEach((track, i) => {
			const end = track.at(-1)!;
			expect({ x: end.x, y: end.y }).toEqual(seats[i]);
		});
	});

	test('足あとの時刻は、順に進む', () => {
		const seats = [
			{ x: 50, y: 60 },
			{ x: 0, y: 30 }
		];
		const { tracks } = walk([walker(0, 0), walker(50, 30)], seats, options);
		for (const track of tracks)
			for (let k = 1; k < track.length; k++) expect(track[k].t).toBeGreaterThan(track[k - 1].t);
	});
});

describe('awaken', () => {
	const pairs = Array.from({ length: 1000 }, (_, k) => ({
		from: { x: 0, y: 0 },
		to: { x: k % 2 === 0 ? 50 : 500, y: 0 }
	}));

	test('席が遠い字は動かず、近い字のうち、およそ指定した割合が動く', () => {
		const awake = awaken(pairs, { reach: 100, share: 0.4, seed: 1 });
		expect(awake.every((k) => k % 2 === 0)).toBe(true);
		expect(awake.length).toBeGreaterThan(150);
		expect(awake.length).toBeLessThan(250);
	});

	test('同じ種なら同じ字が、違う種なら違う字が動く', () => {
		const pick = (seed: number) => awaken(pairs, { reach: 100, share: 0.4, seed });
		expect(pick(1)).toEqual(pick(1));
		expect(pick(1)).not.toEqual(pick(2));
	});
});

describe('stir', () => {
	const places = Array.from({ length: 200 }, (_, i) => ({ x: (i % 20) * 30, y: i * 3 }));

	test('いっせいには動き出さず、長く待たせもしない', () => {
		const wakes = stir(places, 3);
		expect(new Set(wakes).size).toBeGreaterThan(80);
		expect(Math.max(...wakes)).toBeLessThanOrEqual(560);
	});
});

describe('roam', () => {
	const walkers = Array.from({ length: 100 }, (_, i) => walker((i % 10) * 40, i * 6));
	const seats = walkers.map((_, i) => ({ x: ((i * 37) % 100) * 7, y: ((i * 53) % 100) * 6 }));
	const flock = roam(walkers, seats, stir(walkers, 5), 5);

	test('どの字も、自分で席にたどり着く(時間切れにならない)', () => {
		flock.tracks.forEach((track, i) => {
			expect(track.at(-1)).toMatchObject(seats[i]);
			expect(flock.arrivals[i]).toBeLessThan(2000);
		});
	});

	test('動きが途切れない(瞬間移動も、急停止もしない)', () => {
		for (const track of flock.tracks) {
			const b = track[track.length - 1];
			const a = track.at(-2) ?? b; // もともと席にいる字は、動かない
			expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(3);
		}
	});

	test('同じ道のりでも、字ごとに、違う道を違う時間で歩く', () => {
		const pair = [walker(0, 0), walker(0, 300)];
		const { tracks, arrivals } = roam(
			pair,
			[
				{ x: 400, y: 0 },
				{ x: 400, y: 300 }
			],
			[0, 0],
			5
		);
		expect(arrivals[0]).not.toBe(arrivals[1]);
		// 歩いている途中の、席の列からの外れ方
		const strayed = tracks.map((track, k) => track.map(({ y }) => Math.round(y - pair[k].y)));
		expect(strayed[0]).not.toEqual(strayed[1]);
	});
});
