import { describe, expect, test } from 'vitest';
import sampleTags from './data/sample/tags.json';
import type { Tag } from './tag';
import { calculateTagWeight, calculateTagWeights } from './tag-weight';

const tag = (id: string, nodeIds: string[]): Tag => ({ id, name: id, aliases: [], nodeIds });

describe('calculateTagWeight', () => {
	test('結びつく Node の数が重みになる', () => {
		expect(calculateTagWeight(tag('t', ['a', 'b', 'c']))).toBe(3);
	});

	test('結びつく Node が多いタグほど、重みが大きい', () => {
		expect(calculateTagWeight(tag('many', ['a', 'b', 'c']))).toBeGreaterThan(
			calculateTagWeight(tag('few', ['a']))
		);
	});

	test('Node を持たないタグの重みは 0 で、例外にならない', () => {
		expect(calculateTagWeight(tag('empty', []))).toBe(0);
	});

	test('同じ Node ID の重複は 1 つと数える', () => {
		expect(calculateTagWeight(tag('t', ['a', 'a', 'b']))).toBe(2);
	});

	test('タグに重要度の属性がなくても計算できる(手書きの重みを持たない)', () => {
		expect(Object.keys(sampleTags[0]).sort()).toEqual(['aliases', 'id', 'name', 'nodeIds']);
		expect(calculateTagWeight(sampleTags[0])).toBe(2);
	});
});

describe('calculateTagWeights', () => {
	test('与えられた順序のまま、タグと重みの組を返す', () => {
		const tags = [tag('a', ['x']), tag('b', []), tag('c', ['x', 'y'])];
		expect(calculateTagWeights(tags).map(({ tag: t, weight }) => [t.id, weight])).toEqual([
			['a', 1],
			['b', 0],
			['c', 2]
		]);
	});

	test('入力を変更しない', () => {
		const tags = [tag('a', ['x', 'x'])];
		const before = structuredClone(tags);
		calculateTagWeights(tags);
		expect(tags).toEqual(before);
	});

	test('空の一覧には空の配列を返す', () => {
		expect(calculateTagWeights([])).toEqual([]);
	});
});
