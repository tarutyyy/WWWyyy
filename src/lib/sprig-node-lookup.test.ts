import { describe, expect, test } from 'vitest';
import sampleNodes from './data/sample/sprig-nodes.json';
import type { SprigNode } from './sprig-node';
import { makeNode } from './sprig-node.fixture';
import {
	createSprigNodeLookup,
	findDuplicateIds,
	findSprigNodeProblems
} from './sprig-node-lookup';

const nodes: SprigNode[] = [
	makeNode('a', 'A'),
	makeNode('b', 'B'),
	makeNode('a', 'A(誤字を直した)', 2),
	makeNode('a', 'A(さらに直した)', 3)
];

describe('createSprigNodeLookup', () => {
	test('版を省略すると、その ID の最新の版を取得できる', () => {
		const lookup = createSprigNodeLookup(nodes);
		expect(lookup('a')).toEqual(makeNode('a', 'A(さらに直した)', 3));
		expect(lookup('b')).toEqual(makeNode('b', 'B'));
	});

	test('版を指定すると、その版を取得できる(新しい版があっても変わらない)', () => {
		const lookup = createSprigNodeLookup(nodes);
		expect(lookup('a', 1)?.body).toBe('A');
		expect(lookup('a', 2)?.body).toBe('A(誤字を直した)');
	});

	test('一覧の並び順に関係なく、最新を返す', () => {
		const lookup = createSprigNodeLookup([...nodes].reverse());
		expect(lookup('a')?.version).toBe(3);
		expect(lookup('a', 1)?.body).toBe('A');
	});

	test('未知の ID や存在しない版には undefined を返し、例外にしない', () => {
		const lookup = createSprigNodeLookup(nodes);
		expect(lookup('unknown')).toBeUndefined();
		expect(lookup('a', 9)).toBeUndefined();
		expect(lookup('b', 2)).toBeUndefined();
	});

	test('元の一覧を変更しない', () => {
		const snapshot = JSON.stringify(nodes);
		createSprigNodeLookup(nodes)('a');
		expect(JSON.stringify(nodes)).toBe(snapshot);
	});

	test('問題があれば、すべて示して例外にする', () => {
		expect(() =>
			createSprigNodeLookup([makeNode('a', 'x'), makeNode('a', 'y'), makeNode('b', 'z', 3)])
		).toThrow(
			/Node a の版が重複しています: 1[\s\S]*Node b の版が、1 から始まる連番ではありません: 3/
		);
	});
});

describe('findSprigNodeProblems', () => {
	test('問題がなければ空配列を返す', () => {
		expect(findSprigNodeProblems(nodes)).toEqual([]);
	});

	test('同じ ID と版の重複を検出する', () => {
		expect(findSprigNodeProblems([makeNode('a', 'x'), makeNode('a', 'y')])).toEqual([
			'Node a の版が重複しています: 1'
		]);
	});

	test('欠番、0、負の数、小数の版を検出する', () => {
		expect(findSprigNodeProblems([makeNode('a', 'x'), makeNode('a', 'y', 3)])).toHaveLength(1);
		expect(findSprigNodeProblems([makeNode('a', 'x', 0)])).toHaveLength(1);
		expect(findSprigNodeProblems([makeNode('a', 'x', -1)])).toHaveLength(1);
		expect(findSprigNodeProblems([makeNode('a', 'x', 1.5)])).toHaveLength(1);
	});
});

describe('findDuplicateIds', () => {
	test('重複した ID を重複なく返す', () => {
		const duplicated = [
			{ id: 'a' },
			{ id: 'a' },
			{ id: 'a' },
			{ id: 'b' },
			{ id: 'b' },
			{ id: 'c' }
		];
		expect(findDuplicateIds(duplicated)).toEqual(['a', 'b']);
	});

	test('重複がなければ空配列を返す', () => {
		expect(findDuplicateIds([{ id: 'a' }, { id: 'b' }])).toEqual([]);
	});
});

describe('サンプルデータ', () => {
	test('複数の Node が定義されている', () => {
		expect(sampleNodes.length).toBeGreaterThan(1);
	});

	test('ID と版に問題がない', () => {
		expect(findSprigNodeProblems(sampleNodes)).toEqual([]);
	});

	test('ID と版から取得できる', () => {
		const lookup = createSprigNodeLookup(sampleNodes);
		for (const node of sampleNodes) {
			expect(lookup(node.id, node.version)).toEqual(node);
		}
	});
});
