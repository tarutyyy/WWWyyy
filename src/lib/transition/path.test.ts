import { describe, expect, test } from 'vitest';
import { waypoints } from './path';

describe('waypoints', () => {
	test("'straight' は、行き先へまっすぐ", () => {
		expect(waypoints({ x: 0, y: 0 }, { x: 30, y: 40 }, 'straight')).toEqual([
			{ at: 0, x: 0, y: 0 },
			{ at: 1, x: 30, y: 40 }
		]);
	});

	test("'vertical-first' は、縦に動いてから横に動く。角までの時間は、道のりに比例する", () => {
		expect(waypoints({ x: 0, y: 0 }, { x: 30, y: 10 }, 'vertical-first')).toEqual([
			{ at: 0, x: 0, y: 0 },
			{ at: 0.25, x: 0, y: 10 },
			{ at: 1, x: 30, y: 10 }
		]);
	});

	test("'horizontal-first' は、横に動いてから縦に動く", () => {
		expect(waypoints({ x: 0, y: 0 }, { x: 30, y: 10 }, 'horizontal-first')).toEqual([
			{ at: 0, x: 0, y: 0 },
			{ at: 0.75, x: 30, y: 0 },
			{ at: 1, x: 30, y: 10 }
		]);
	});

	test('縦か横の一方にしか動かないときは、角を作らない', () => {
		expect(waypoints({ x: 0, y: 0 }, { x: 30, y: 0 }, 'vertical-first')).toHaveLength(2);
		expect(waypoints({ x: 0, y: 0 }, { x: 0, y: 30 }, 'horizontal-first')).toHaveLength(2);
		expect(waypoints({ x: 5, y: 5 }, { x: 5, y: 5 }, 'vertical-first')).toHaveLength(2);
		// 計測の誤差ほどの差は、動かないと見なす
		expect(waypoints({ x: 0, y: 0 }, { x: 30, y: 0.0001 }, 'vertical-first')).toHaveLength(2);
	});
});
