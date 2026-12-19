import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import sampleNodes from '../src/lib/data/sprig-nodes.json';
import { getComposition } from './composition-tools';
import sampleEdges from '../src/lib/data/combination-edges.json';
import {
	createEdge,
	createNode,
	nodesWithTrial,
	readTrialEdges,
	readTrialNodes
} from './trial-data';
import { listNodes } from './tools';

let dir: string;
beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'wwwyyy-trial-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const fixedNow = () => new Date('2026-12-19T12:34:56.789Z');
const lastId = sampleNodes
	.map((n) => Number(n.id.replace('node-', '')))
	.reduce((a, b) => Math.max(a, b));

describe('createNode', () => {
	test('サンプルの次の番号の ID で、版 1 の Node を、試作用のファイルに書く', () => {
		const outcome = createNode(' 試しの考え。 ', { dir, author: 'tester', now: fixedNow });
		expect(outcome).toEqual({
			ok: true,
			value: {
				node: {
					id: `node-${lastId + 1}`,
					version: 1,
					body: '試しの考え。',
					author: 'tester',
					createdAt: '2026-12-19T12:34:56Z'
				}
			}
		});
		expect(readTrialNodes(dir)).toHaveLength(1);
		expect(JSON.parse(readFileSync(join(dir, 'sprig-nodes.json'), 'utf-8'))).toHaveLength(1);
	});

	test('続けて作ると、ID が増え、先に作った Node は残る', () => {
		createNode('一つ目', { dir });
		createNode('二つ目', { dir });
		expect(readTrialNodes(dir).map((n) => n.id)).toEqual([
			`node-${lastId + 1}`,
			`node-${lastId + 2}`
		]);
	});

	test('本文が空(空白だけ)だと、失敗し、何も書かない', () => {
		expect(createNode('  ', { dir })).toEqual({ ok: false, message: '本文が空です。' });
		expect(readTrialNodes(dir)).toEqual([]);
	});

	test('実データは変わらない', () => {
		const before = structuredClone(sampleNodes);
		createNode('一つ', { dir });
		expect(sampleNodes).toEqual(before);
	});
});

describe('試作用の Node は、読む道具から見える', () => {
	test('nodesWithTrial、listNodes、getComposition に現れる', () => {
		createNode('見えるはず', { dir });
		const nodes = nodesWithTrial(dir);
		expect(listNodes(nodes).at(-1)?.body).toBe('見えるはず');
		const view = getComposition(undefined, 'http://example.test', nodes);
		expect(view.ok && view.value.nodes.at(-1)?.body).toBe('見えるはず');
	});

	test('試作用のファイルがなければ、サンプルだけ', () => {
		expect(nodesWithTrial(dir)).toEqual(sampleNodes);
	});
});

describe('createEdge', () => {
	const edgeLastId = sampleEdges
		.map((e) => Number(e.id.replace('edge-', '')))
		.reduce((a, b) => Math.max(a, b));
	const input = { tail: ['node-1'], head: ['node-3'], predicate: '考察', reason: ' 試しの理由 ' };

	test('サンプルの次の番号の ID で、版 1 の Edge を、試作用のファイルに書く', () => {
		const outcome = createEdge(input, { dir, author: 'tester', now: fixedNow });
		expect(outcome).toEqual({
			ok: true,
			value: {
				edge: {
					id: `edge-${edgeLastId + 1}`,
					version: 1,
					tail: ['node-1'],
					head: ['node-3'],
					predicate: '考察',
					reason: '試しの理由',
					author: 'tester',
					createdAt: '2026-12-19T12:34:56Z'
				}
			}
		});
		expect(readTrialEdges(dir)).toHaveLength(1);
	});

	test('試作用の Node も結べる。理由は省略でき、重複した ID は 1 つにまとまる', () => {
		const made = createNode('試作用の Node', { dir });
		if (!made.ok) throw new Error(made.message);
		const outcome = createEdge(
			{ tail: ['node-1', 'node-1'], head: [made.value.node.id], predicate: '帰結' },
			{ dir }
		);
		expect(outcome.ok && outcome.value.edge.tail).toEqual(['node-1']);
		expect(outcome.ok && outcome.value.edge.reason).toBe('');
	});

	test('存在しない Node、空の tail や head、空の述語は、失敗し、何も書かない', () => {
		const missing = createEdge({ ...input, head: ['node-999'] }, { dir });
		expect(!missing.ok && missing.message).toContain('node-999');
		const empty = createEdge({ ...input, tail: [] }, { dir });
		expect(!empty.ok && empty.message).toContain('tail が空です');
		expect(createEdge({ ...input, predicate: ' ' }, { dir }).ok).toBe(false);
		expect(readTrialEdges(dir)).toEqual([]);
	});

	test('実データは変わらない', () => {
		const before = structuredClone(sampleEdges);
		createEdge(input, { dir });
		expect(sampleEdges).toEqual(before);
	});
});
