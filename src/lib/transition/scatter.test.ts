import { describe, expect, test } from 'vitest';
import { planScatter, seededRandom } from './scatter';

const options = { distance: 100, rotation: 30, stagger: 200, seed: 1 };

describe('seededRandom', () => {
	test('同じ種からは、同じ数の並びが出る', () => {
		const a = seededRandom(42);
		const b = seededRandom(42);
		expect([a(), a(), a()]).toEqual([b(), b(), b()]);
	});

	test('数は 0 以上 1 未満', () => {
		const random = seededRandom(7);
		for (let i = 0; i < 1000; i++) {
			const value = random();
			expect(value).toBeGreaterThanOrEqual(0);
			expect(value).toBeLessThan(1);
		}
	});
});

describe('planScatter', () => {
	test('字の数だけ、動きを計画する', () => {
		expect(planScatter(5, options)).toHaveLength(5);
		expect(planScatter(0, options)).toEqual([]);
	});

	test('同じ種なら同じ動き、違う種なら違う動きになる', () => {
		expect(planScatter(10, options)).toEqual(planScatter(10, options));
		expect(planScatter(10, options)).not.toEqual(planScatter(10, { ...options, seed: 2 }));
	});

	test('距離・回転・遅れは、指定した範囲に収まる', () => {
		for (const move of planScatter(500, options)) {
			const distance = Math.hypot(move.dx, move.dy);
			expect(distance).toBeGreaterThanOrEqual(30 - 1e-9);
			expect(distance).toBeLessThanOrEqual(100 + 1e-9);
			expect(Math.abs(move.rotate)).toBeLessThanOrEqual(30);
			expect(move.delay).toBeGreaterThanOrEqual(0);
			expect(move.delay).toBeLessThan(200);
		}
	});

	test('字ごとに、ばらばらの向きへ動く(全方位に散る)', () => {
		const moves = planScatter(400, options);
		// 4 つの象限すべてに、十分な数の字が向かう
		const quadrants = [0, 0, 0, 0];
		for (const { dx, dy } of moves) quadrants[(dx >= 0 ? 0 : 1) + (dy >= 0 ? 0 : 2)]++;
		for (const count of quadrants) expect(count).toBeGreaterThan(60);
	});
});
