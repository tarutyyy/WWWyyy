import { describe, expect, test } from 'vitest';
import { makeEdge } from './combination-edge.fixture';
import {
	assertCombinationEdgeIntegrity,
	findCombinationEdgeProblems
} from './combination-edge-integrity';
import { createSprigNodeLookup } from './sprig-node-lookup';
import { fixtureEdges, fixtureNodes } from './test-fixtures';

const lookup = createSprigNodeLookup(fixtureNodes);

describe('findCombinationEdgeProblems', () => {
	test('正しい Edge の一覧では、問題がない', () => {
		const edges = [
			makeEdge('e1', ['fixture-node-1'], ['fixture-node-2']),
			makeEdge('e2', ['fixture-node-1', 'fixture-node-2'], ['fixture-node-3'])
		];
		expect(findCombinationEdgeProblems(edges, lookup)).toEqual([]);
	});

	test('同じ ID と版の重複、版の欠番を検出する', () => {
		const edges = [
			makeEdge('e1', ['fixture-node-1'], ['fixture-node-2']),
			makeEdge('e1', ['fixture-node-1'], ['fixture-node-2']),
			makeEdge('e2', ['fixture-node-1'], ['fixture-node-2'], 3)
		];
		expect(findCombinationEdgeProblems(edges, lookup)).toEqual([
			'Edge e1 の版が重複しています: 1',
			'Edge e2 の版が、1 から始まる連番ではありません: 3'
		]);
	});

	test('tail または head が空の Edge を検出する', () => {
		const problems = findCombinationEdgeProblems(
			[makeEdge('e1', [], ['fixture-node-2']), makeEdge('e2', ['fixture-node-1'], [])],
			lookup
		);
		expect(problems).toEqual(['Edge e1 (版 1): tail が空です', 'Edge e2 (版 1): head が空です']);
	});

	test('存在しない Node への参照を、tail と head の両方から、すべて示す', () => {
		const problems = findCombinationEdgeProblems(
			[makeEdge('e1', ['fixture-node-1', 'nope-1'], ['nope-2', 'nope-1'])],
			lookup
		);
		expect(problems).toEqual(['Edge e1 (版 1): 存在しない Node を参照しています: nope-1, nope-2']);
	});

	test('循環した Edge があっても、問題にしない', () => {
		const edges = [
			makeEdge('e1', ['fixture-node-1'], ['fixture-node-2']),
			makeEdge('e2', ['fixture-node-2'], ['fixture-node-1'])
		];
		expect(findCombinationEdgeProblems(edges, lookup)).toEqual([]);
	});

	test('入力を変更しない', () => {
		const edges = [makeEdge('e1', [], ['nope'])];
		const snapshot = JSON.stringify(edges);
		findCombinationEdgeProblems(edges, lookup);
		expect(JSON.stringify(edges)).toBe(snapshot);
	});
});

describe('assertCombinationEdgeIntegrity', () => {
	test('正しければ何も起きない', () => {
		expect(() =>
			assertCombinationEdgeIntegrity(
				[makeEdge('e1', ['fixture-node-1'], ['fixture-node-2'])],
				lookup
			)
		).not.toThrow();
	});

	test('壊れていれば、問題をすべて示して例外にする', () => {
		expect(() =>
			assertCombinationEdgeIntegrity(
				[makeEdge('e1', [], ['nope']), makeEdge('e1', ['fixture-node-1'], ['fixture-node-2'])],
				lookup
			)
		).toThrow(/版が重複[\s\S]*tail が空[\s\S]*存在しない Node/);
	});
});

describe('固定データ', () => {
	test('問題がない', () => {
		expect(() => assertCombinationEdgeIntegrity(fixtureEdges, lookup)).not.toThrow();
	});

	test('複数の Node を結ぶ Edge と、複数の版を持つ Edge が含まれる', () => {
		expect(fixtureEdges.some((e) => e.tail.length > 1)).toBe(true);
		expect(new Set(fixtureEdges.map((e) => e.id)).size).toBeLessThan(fixtureEdges.length);
	});
});
