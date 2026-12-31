import { describe, expect, test } from 'vitest';
import { awaken, walk, type Walker } from './flock';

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
