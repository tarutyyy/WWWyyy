import { describe, expect, test } from 'vitest';
import { fill, settle } from './settle';

const body = (x: number, y: number) => ({ x, y, width: 16, height: 20 });

describe('settle', () => {
	const walkers = Array.from({ length: 30 }, (_, i) =>
		body((i % 10) * 20, Math.floor(i / 10) * 30)
	);
	const seats = walkers.map((_, i) => ({ x: ((i * 7) % 30) * 20, y: 300 }));
	const result = settle(walkers, seats, [0]);

	test('どの字も、まっすぐ歩いて、行き過ぎずに席に着く', () => {
		result.tracks.forEach((track, i) => {
			const [from, to] = [walkers[i], seats[i]];
			expect(track.at(-1)).toMatchObject(to);
			for (const { x, y } of track) {
				expect((x - from.x) * (to.y - from.y) - (y - from.y) * (to.x - from.x)).toBeCloseTo(0, 5);
				expect(y).toBeLessThanOrEqual(to.y + 0.01);
			}
		});
	});

	test('触れた字から動き出し、離れた字ほど、後で気づく', () => {
		expect(result.starts[0]).toBe(0);
		expect(result.starts[1]).toBeGreaterThan(0);
		expect(result.starts[29]).toBeGreaterThan(result.starts[1]);
	});

	test('遠くへ行く字ほど、長くかかる(着く時刻を、そろえない)', () => {
		const { starts, arrivals } = settle(
			[body(0, 0), body(0, 500)],
			[body(100, 0), body(900, 500)],
			[0, 1]
		);
		expect(arrivals[1] - starts[1]).toBeGreaterThan(arrivals[0] - starts[0]);
	});

	test('席にいる字は、動かない', () => {
		expect(settle([body(5, 5)], [body(5, 5)], []).tracks[0]).toEqual([{ t: 0, x: 5, y: 5 }]);
	});
});

describe('fill', () => {
	test('落ち着いた字から、両隣へ広がる', () => {
		expect(fill([undefined, undefined, 100, undefined], 0)).toEqual([136, 118, 100, 118]);
		expect(fill([undefined, undefined], 40)).toEqual([40, 58]);
	});
});
