import { describe, expect, test } from 'vitest';
import type { Arrangement, ArrangementItem, VersionPin } from './arrangement';
import { assertArrangementIntegrity, findArrangementProblems } from './arrangement-integrity';
import { makeEdge } from './combination-edge.fixture';
import { createCombinationEdgeLookup } from './combination-edge-resolver';
import { makeNode } from './sprig-node.fixture';
import { createSprigNodeLookup } from './sprig-node-lookup';

const lookupNode = createSprigNodeLookup([
	makeNode('a', 'A'),
	makeNode('a', 'A2', 2),
	makeNode('b', 'B'),
	makeNode('c', 'C')
]);
const lookupEdge = createCombinationEdgeLookup([
	makeEdge('e1', ['a', 'b'], ['c']),
	makeEdge('e2', ['a'], ['b'])
]);

const pin = (id: string, version = 1): VersionPin => ({ id, version });
const node = (id: string): ArrangementItem => ({ kind: 'node', id });

function make(overrides: Partial<Arrangement> = {}): Arrangement {
	return {
		id: 'x',
		title: 'T',
		skeleton: { nodes: [pin('a'), pin('b'), pin('c')], edges: [pin('e1')] },
		order: [node('a'), { kind: 'text', text: 'したがって、' }, node('b'), node('c')],
		showGraph: false,
		...overrides
	};
}

describe('findArrangementProblems', () => {
	test('正しい Arrangement では、問題がない', () => {
		expect(findArrangementProblems([make()], lookupNode, lookupEdge)).toEqual([]);
	});

	test('Edge を採用しなくてもよい(骨格の Node の間に Edge があっても)', () => {
		const arrangement = make({ skeleton: { nodes: [pin('a'), pin('b'), pin('c')], edges: [] } });
		expect(findArrangementProblems([arrangement], lookupNode, lookupEdge)).toEqual([]);
	});

	test('Node と Edge の、任意の版を固定できる', () => {
		const arrangement = make({
			skeleton: { nodes: [pin('a', 2), pin('b'), pin('c')], edges: [pin('e1')] }
		});
		expect(findArrangementProblems([arrangement], lookupNode, lookupEdge)).toEqual([]);
	});

	test('端点が骨格の Node にない Edge を、拒む', () => {
		const arrangement = make({
			skeleton: { nodes: [pin('a'), pin('c')], edges: [pin('e1')] },
			order: [node('a'), node('c')]
		});
		expect(findArrangementProblems([arrangement], lookupNode, lookupEdge)).toEqual([
			'Arrangement x: 骨格の Edge e1 の端点が、骨格の Node にありません: b'
		]);
	});

	test('存在しない Node・Edge・版を、すべて示す', () => {
		const arrangement = make({
			skeleton: { nodes: [pin('a', 9), pin('zzz'), pin('b'), pin('c')], edges: [pin('e9')] },
			order: [node('a'), node('zzz'), node('b'), node('c')]
		});
		expect(findArrangementProblems([arrangement], lookupNode, lookupEdge)).toEqual([
			'Arrangement x: 骨格の Node a (版 9) が存在しません',
			'Arrangement x: 骨格の Node zzz (版 1) が存在しません',
			'Arrangement x: 骨格の Edge e9 (版 1) が存在しません'
		]);
	});

	test('読み順と骨格のずれを、両方向で検出する', () => {
		const arrangement = make({ order: [node('a'), node('z')] });
		expect(findArrangementProblems([arrangement], lookupNode, lookupEdge)).toEqual([
			'Arrangement x: 読み順の Node が、骨格にありません: z',
			'Arrangement x: 骨格の Node が、読み順にありません: b, c'
		]);
	});

	test('同じ Node を読み順に複数回置くのも、骨格に同じ Node や Edge が複数あるのも拒む', () => {
		const repeated = make({ order: [node('a'), node('b'), node('c'), node('a')] });
		expect(findArrangementProblems([repeated], lookupNode, lookupEdge)).toEqual([
			'Arrangement x: 読み順に同じ Node が複数回あります: a'
		]);
		const duplicated = make({
			skeleton: {
				nodes: [pin('a'), pin('a', 2), pin('b'), pin('c')],
				edges: [pin('e1'), pin('e1')]
			}
		});
		expect(findArrangementProblems([duplicated], lookupNode, lookupEdge)).toEqual([
			'Arrangement x: 骨格に同じ Node が複数あります: a',
			'Arrangement x: 骨格に同じ Edge が複数あります: e1'
		]);
	});

	test('Arrangement の ID の重複を検出し、複数の Arrangement の問題をまとめて示す', () => {
		const problems = findArrangementProblems(
			[make(), make({ order: [node('a')] })],
			lookupNode,
			lookupEdge
		);
		expect(problems).toEqual([
			'Arrangement の ID が重複しています: x',
			'Arrangement x: 骨格の Node が、読み順にありません: b, c'
		]);
	});

	test('主題は、骨格の Node でなければならない。省略もできる', () => {
		expect(findArrangementProblems([make({ subject: 'a' })], lookupNode, lookupEdge)).toEqual([]);
		expect(findArrangementProblems([make({ subject: 'z' })], lookupNode, lookupEdge)).toEqual([
			'Arrangement x: 主題 z が、骨格の Node にありません'
		]);
	});

	test('入力を変更しない', () => {
		const arrangement = make({ order: [node('a')] });
		const snapshot = JSON.stringify(arrangement);
		findArrangementProblems([arrangement], lookupNode, lookupEdge);
		expect(JSON.stringify(arrangement)).toBe(snapshot);
	});
});

describe('assertArrangementIntegrity', () => {
	test('正しければ何も起きない', () => {
		expect(() => assertArrangementIntegrity([make()], lookupNode, lookupEdge)).not.toThrow();
	});

	test('壊れていれば、問題をすべて示して例外にする', () => {
		expect(() =>
			assertArrangementIntegrity([make({ order: [node('z')] })], lookupNode, lookupEdge)
		).toThrow(/骨格にありません: z[\s\S]*読み順にありません: a, b, c/);
	});
});
