import { describe, expect, test } from 'vitest';
import type { Arrangement } from './arrangement';
import { MissingArrangementNodeError, resolveArrangement } from './arrangement-resolver';
import sampleArrangements from './data/sample/arrangements.json';
import sampleNodes from './data/sample/sprig-nodes.json';
import { makeNode } from './sprig-node.fixture';
import { createSprigNodeLookup } from './sprig-node-lookup';

const nodes = [makeNode('a', 'A'), makeNode('a', 'A2', 2), makeNode('b', 'B'), makeNode('c', 'C')];
const lookup = createSprigNodeLookup(nodes);

function make(overrides: Partial<Arrangement> = {}): Arrangement {
	return {
		id: 'x',
		title: 'X',
		skeleton: {
			nodes: [
				{ id: 'a', version: 1 },
				{ id: 'b', version: 1 },
				{ id: 'c', version: 1 }
			],
			edges: []
		},
		order: [
			{ kind: 'node', id: 'c' },
			{ kind: 'text', text: 'つなぎ' },
			{ kind: 'node', id: 'a' },
			{ kind: 'node', id: 'b' }
		],
		showGraph: false,
		...overrides
	};
}

describe('正常系', () => {
	test('読み順どおりに、Node と自前の文言を並べる', () => {
		const resolved = resolveArrangement(make(), lookup);
		expect(resolved.map((item) => (item.kind === 'node' ? item.node.id : item.text))).toEqual([
			'c',
			'つなぎ',
			'a',
			'b'
		]);
	});

	test('骨格で固定した版の Node を使い、新しい版があっても変わらない', () => {
		const resolved = resolveArrangement(make(), lookup);
		const a = resolved.find((item) => item.kind === 'node' && item.node.id === 'a');
		expect(a?.kind === 'node' && a.node.version).toBe(1);
	});

	test('骨格で版 2 を固定すれば、版 2 を使う', () => {
		const arrangement = make({
			skeleton: {
				nodes: [
					{ id: 'a', version: 2 },
					{ id: 'b', version: 1 },
					{ id: 'c', version: 1 }
				],
				edges: []
			}
		});
		const resolved = resolveArrangement(arrangement, lookup);
		const a = resolved.find((item) => item.kind === 'node' && item.node.id === 'a');
		expect(a?.kind === 'node' && a.node.body).toBe('A2');
	});

	test('同じ Node を複数回置くと、その回数だけ並ぶ', () => {
		const arrangement = make({
			order: [
				{ kind: 'node', id: 'a' },
				{ kind: 'node', id: 'b' },
				{ kind: 'node', id: 'c' },
				{ kind: 'node', id: 'a' }
			]
		});
		expect(resolveArrangement(arrangement, lookup)).toHaveLength(4);
	});

	test('サンプルの Arrangement をすべて解決できる', () => {
		const sampleLookup = createSprigNodeLookup(sampleNodes);
		for (const arrangement of sampleArrangements as Arrangement[]) {
			const resolved = resolveArrangement(arrangement, sampleLookup);
			expect(resolved).toHaveLength(arrangement.order.length);
		}
	});
});

describe('異常系', () => {
	test('存在しない Node を、すべて示して、明示的なエラーにする', () => {
		const arrangement = make({
			order: [
				{ kind: 'node', id: 'p' },
				{ kind: 'node', id: 'a' },
				{ kind: 'node', id: 'q' },
				{ kind: 'node', id: 'p' }
			]
		});
		try {
			resolveArrangement(arrangement, lookup);
			expect.unreachable('例外が投げられるはずです');
		} catch (error) {
			expect(error).toBeInstanceOf(MissingArrangementNodeError);
			const missing = error as MissingArrangementNodeError;
			expect(missing.arrangementId).toBe('x');
			expect(missing.missingIds).toEqual(['p', 'q']);
		}
	});

	test('骨格にない版は、存在しない Node として扱う', () => {
		const arrangement = make({
			skeleton: { nodes: [{ id: 'a', version: 9 }], edges: [] },
			order: [{ kind: 'node', id: 'a' }]
		});
		expect(() => resolveArrangement(arrangement, lookup)).toThrow(MissingArrangementNodeError);
	});
});

describe('入力を変更しない', () => {
	test('Arrangement と Node を変更せず、結果の配列を変えても元に影響しない', () => {
		const frozenNodes = nodes.map((node) => Object.freeze({ ...node }));
		const arrangement = Object.freeze(make());
		const before = JSON.stringify({ arrangement, frozenNodes });
		const resolved = resolveArrangement(arrangement, createSprigNodeLookup(frozenNodes));
		resolved.reverse();
		expect(JSON.stringify({ arrangement, frozenNodes })).toBe(before);
	});

	test('解決結果の Node は、元の Node そのものである(複製しない)', () => {
		const resolved = resolveArrangement(make(), lookup);
		const a = resolved.find((item) => item.kind === 'node' && item.node.id === 'a');
		expect(a?.kind === 'node' && a.node).toBe(nodes[0]);
	});
});
