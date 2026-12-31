import { expect, test } from 'vitest';
import type { CombinationEdge } from './combination-edge';

test('Edge は ID・版・tail・head・述語・理由・著者・日時を持つ', () => {
	const edge: CombinationEdge = {
		id: 'e1',
		version: 1,
		tail: ['a', 'b'],
		head: ['c'],
		predicate: '考察',
		reason: '並べて読んだ',
		author: 'tarutyyy',
		createdAt: '2026-12-18T00:00:00Z'
	};
	expect(edge.tail).toEqual(['a', 'b']);
	expect(edge.head).toEqual(['c']);
});

// 型の拒否は実行時ではなく `pnpm run check` で検証される。
test('tail・head・ID を欠いた値や、Node の本文を持つ値は型チェックで拒否される', () => {
	// @ts-expect-error tail と head がない
	const noEnds: CombinationEdge = {
		id: 'e1',
		version: 1,
		predicate: 'p',
		reason: 'r',
		author: 'a',
		createdAt: 'x'
	};
	// @ts-expect-error id がない
	const noId: CombinationEdge = {
		version: 1,
		tail: ['a'],
		head: ['b'],
		predicate: 'p',
		reason: 'r',
		author: 'a',
		createdAt: 'x'
	};
	const withBody: CombinationEdge = {
		id: 'e1',
		version: 1,
		tail: ['a'],
		head: ['b'],
		predicate: 'p',
		reason: 'r',
		author: 'a',
		createdAt: 'x',
		// @ts-expect-error 解釈の本文は Node に置き、Edge は持たない
		body: '本文'
	};
	expect([noEnds, noId, withBody]).toHaveLength(3);
});
