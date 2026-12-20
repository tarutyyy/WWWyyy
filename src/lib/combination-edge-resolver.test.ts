import { describe, expect, test } from 'vitest';
import { makeEdge } from './combination-edge.fixture';
import {
	createCombinationEdgeLookup,
	createEdgesByNode,
	findReachableNodeIds,
	MissingEdgeNodeError,
	resolveEdgeNodes
} from './combination-edge-resolver';
import sampleEdges from './data/sample/combination-edges.json';
import sampleNodes from './data/sample/sprig-nodes.json';
import { createSprigNodeLookup } from './sprig-node-lookup';

const lookupNode = createSprigNodeLookup(sampleNodes);

describe('createCombinationEdgeLookup', () => {
	const edges = [
		makeEdge('e1', ['a'], ['b'], 1, '誤字あり'),
		makeEdge('e1', ['a'], ['b'], 2, '直した'),
		makeEdge('e2', ['b'], ['c'])
	];

	test('版を省略すると最新、指定するとその版を返す', () => {
		const lookup = createCombinationEdgeLookup(edges);
		expect(lookup('e1')?.reason).toBe('直した');
		expect(lookup('e1', 1)?.reason).toBe('誤字あり');
	});

	test('未知の ID や存在しない版には undefined を返す', () => {
		const lookup = createCombinationEdgeLookup(edges);
		expect(lookup('nope')).toBeUndefined();
		expect(lookup('e2', 2)).toBeUndefined();
	});

	test('版に問題があれば例外にする', () => {
		expect(() =>
			createCombinationEdgeLookup([makeEdge('e1', ['a'], ['b']), makeEdge('e1', ['a'], ['b'])])
		).toThrow('Edge e1 の版が重複しています');
	});
});

describe('resolveEdgeNodes', () => {
	test('tail と head の Node を、定義された順序で返す', () => {
		const edge = makeEdge('e', ['sample-node-2', 'sample-node-1'], ['sample-node-3']);
		const { tail, head } = resolveEdgeNodes(edge, lookupNode);
		expect(tail.map((n) => n.id)).toEqual(['sample-node-2', 'sample-node-1']);
		expect(head.map((n) => n.id)).toEqual(['sample-node-3']);
	});

	test('存在しない Node を、tail と head をまたいで、すべて示して例外にする', () => {
		const edge = makeEdge('e', ['nope-1', 'sample-node-1'], ['nope-2', 'nope-1']);
		try {
			resolveEdgeNodes(edge, lookupNode);
			expect.unreachable();
		} catch (error) {
			expect(error).toBeInstanceOf(MissingEdgeNodeError);
			expect((error as MissingEdgeNodeError).missingIds).toEqual(['nope-1', 'nope-2']);
		}
	});

	test('Edge も Node も変更しない', () => {
		const edge = makeEdge('e', ['sample-node-1'], ['sample-node-2']);
		const snapshot = JSON.stringify([edge, sampleNodes]);
		resolveEdgeNodes(edge, lookupNode);
		expect(JSON.stringify([edge, sampleNodes])).toBe(snapshot);
	});
});

describe('createEdgesByNode', () => {
	const edges = [
		makeEdge('e1', ['a', 'b'], ['c']),
		makeEdge('e2', ['c'], ['a']),
		makeEdge('e3', ['a'], ['a'])
	];

	test('Node を tail に持つ Edge と、head に持つ Edge を、区別して返す', () => {
		const byNode = createEdgesByNode(edges);
		expect(byNode('a').asTail.map((e) => e.id)).toEqual(['e1', 'e3']);
		expect(byNode('a').asHead.map((e) => e.id)).toEqual(['e2', 'e3']);
		expect(byNode('c').asTail.map((e) => e.id)).toEqual(['e2']);
		expect(byNode('c').asHead.map((e) => e.id)).toEqual(['e1']);
	});

	test('未知の ID には空の配列を返し、例外にしない', () => {
		expect(createEdgesByNode(edges)('nope')).toEqual({ asTail: [], asHead: [] });
	});

	test('ID ごとの最新の版だけを対象にする', () => {
		const versioned = [makeEdge('e1', ['a'], ['b'], 1), makeEdge('e1', ['c'], ['b'], 2)];
		const byNode = createEdgesByNode(versioned);
		expect(byNode('a').asTail).toEqual([]);
		expect(byNode('c').asTail.map((e) => e.version)).toEqual([2]);
	});

	test('返した配列を変えても、元に影響しない', () => {
		const byNode = createEdgesByNode(edges);
		byNode('a').asTail.length = 0;
		expect(byNode('a').asTail).toHaveLength(2);
	});
});

describe('findReachableNodeIds', () => {
	test('Edge を tail から head へ辿って届く Node を、見つけた順に返す', () => {
		const edges = [makeEdge('e1', ['a'], ['b', 'c']), makeEdge('e2', ['b'], ['d'])];
		expect(findReachableNodeIds(edges, 'a')).toEqual(['b', 'c', 'd']);
		expect(findReachableNodeIds(edges, 'd')).toEqual([]);
	});

	test('循環があっても終わり、始点自身は含まない', () => {
		const edges = [
			makeEdge('e1', ['a'], ['b']),
			makeEdge('e2', ['b'], ['a', 'c']),
			makeEdge('e3', ['c'], ['c'])
		];
		expect(findReachableNodeIds(edges, 'a')).toEqual(['b', 'c']);
	});

	test('tail に複数の Node があるとき、そのどれか 1 つから辿れる', () => {
		const edges = [makeEdge('e1', ['a', 'b'], ['c'])];
		expect(findReachableNodeIds(edges, 'b')).toEqual(['c']);
	});
});

describe('サンプルデータ', () => {
	test('すべての Edge が、存在する Node に解決できる', () => {
		for (const edge of sampleEdges) {
			expect(() => resolveEdgeNodes(edge, lookupNode)).not.toThrow();
		}
	});

	test('sample-node-1 から、2 つの Node に辿れる', () => {
		expect(findReachableNodeIds(sampleEdges, 'sample-node-1').sort()).toEqual([
			'sample-node-2',
			'sample-node-3'
		]);
	});
});
