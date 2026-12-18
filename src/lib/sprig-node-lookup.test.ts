import { describe, expect, test } from 'vitest';
import sampleNodes from './data/sprig-nodes.json';
import type { SprigNode } from './sprig-node';
import { createSprigNodeLookup, findDuplicateIds } from './sprig-node-lookup';

const nodes: SprigNode[] = [
	{ id: 'a', body: 'A' },
	{ id: 'b', body: 'B' }
];

describe('createSprigNodeLookup', () => {
	test('ID を指定すると対応する Node を取得できる', () => {
		const lookup = createSprigNodeLookup(nodes);
		expect(lookup('a')).toEqual({ id: 'a', body: 'A' });
		expect(lookup('b')).toEqual({ id: 'b', body: 'B' });
	});

	test('未知の ID には undefined を返し、例外にしない', () => {
		const lookup = createSprigNodeLookup(nodes);
		expect(lookup('unknown')).toBeUndefined();
	});

	test('ID が重複していると例外にする', () => {
		expect(() =>
			createSprigNodeLookup([
				{ id: 'a', body: 'A' },
				{ id: 'a', body: 'A2' }
			])
		).toThrow('a');
	});
});

describe('findDuplicateIds', () => {
	test('重複した ID を重複なく返す', () => {
		const duplicated = [
			{ id: 'a', body: '1' },
			{ id: 'a', body: '2' },
			{ id: 'a', body: '3' },
			{ id: 'b', body: '4' },
			{ id: 'b', body: '5' },
			{ id: 'c', body: '6' }
		];
		expect(findDuplicateIds(duplicated)).toEqual(['a', 'b']);
	});

	test('重複がなければ空配列を返す', () => {
		expect(findDuplicateIds(nodes)).toEqual([]);
	});
});

describe('サンプルデータ', () => {
	test('複数の Node が定義されている', () => {
		expect(sampleNodes.length).toBeGreaterThan(1);
	});

	test('ID が重複していない', () => {
		expect(findDuplicateIds(sampleNodes)).toEqual([]);
	});

	test('ID から取得できる', () => {
		const lookup = createSprigNodeLookup(sampleNodes);
		for (const node of sampleNodes) {
			expect(lookup(node.id)).toEqual(node);
		}
	});
});
