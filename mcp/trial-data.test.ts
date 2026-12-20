import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import sampleNodes from '../src/lib/data/sample/sprig-nodes.json';
import { getComposition } from './composition-tools';
import sampleEdges from '../src/lib/data/sample/combination-edges.json';
import {
	createArticle,
	createEdge,
	createNode,
	nodesWithTrial,
	readTrialArrangements,
	readTrialEdges,
	readTrialNodes,
	updateArticle
} from './trial-data';
import { listArticles, listNodes } from './tools';
import sampleArrangements from '../src/lib/data/sample/arrangements.json';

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

describe('createArticle', () => {
	const lastArticle = sampleArrangements
		.map((a) => Number(a.id.replace('article-', '')))
		.reduce((a, b) => Math.max(a, b));

	test('読み順から骨格を作り、最新の版を固定して、試作用のファイルに書く', () => {
		const outcome = createArticle(
			{
				title: '試しの記事',
				subject: 'node-1',
				items: [
					{ text: 'はじめに' },
					{ nodeId: 'node-1' },
					{ text: 'つぎに' },
					{ nodeId: 'node-2' }
				],
				edgeIds: ['edge-1']
			},
			{ dir }
		);
		expect(outcome).toEqual({
			ok: true,
			value: {
				article: {
					id: `article-${lastArticle + 1}`,
					title: '試しの記事',
					subject: 'node-1',
					skeleton: {
						nodes: [
							{ id: 'node-1', version: 1 },
							{ id: 'node-2', version: 1 }
						],
						edges: [{ id: 'edge-1', version: 1 }]
					},
					order: [
						{ kind: 'text', text: 'はじめに' },
						{ kind: 'node', id: 'node-1' },
						{ kind: 'text', text: 'つぎに' },
						{ kind: 'node', id: 'node-2' }
					],
					showGraph: false
				}
			}
		});
		expect(readTrialArrangements(dir)).toHaveLength(1);
	});

	test('試作用の Node も、記事に載せられる。list_articles にも現れる', () => {
		const node = createNode('試作の考え', { dir });
		if (!node.ok) throw new Error(node.message);
		const outcome = createArticle(
			{ title: '試作の記事', items: [{ nodeId: node.value.node.id }] },
			{ dir }
		);
		expect(outcome.ok).toBe(true);
		const listed = listArticles([...sampleArrangements, ...readTrialArrangements(dir)] as never);
		expect(listed.at(-1)?.title).toBe('試作の記事');
	});

	test('主題は省略できる', () => {
		const outcome = createArticle({ title: '主題なし', items: [{ nodeId: 'node-1' }] }, { dir });
		expect(outcome.ok && 'subject' in outcome.value.article).toBe(false);
	});

	test.each([
		['タイトルが空', { title: ' ', items: [{ nodeId: 'node-1' }] }, 'タイトルが空です。'],
		['読み順が空', { title: 't', items: [] }, '読み順が空です。'],
		[
			'自前の文言が空',
			{ title: 't', items: [{ text: ' ' }, { nodeId: 'node-1' }] },
			'自前の文言が空です。'
		],
		[
			'存在しない Node',
			{ title: 't', items: [{ nodeId: 'node-999' }] },
			'Node node-999 は存在しません。'
		],
		[
			'存在しない Edge',
			{ title: 't', items: [{ nodeId: 'node-1' }], edgeIds: ['edge-999'] },
			'Edge edge-999 は存在しません。'
		]
	])('%s と、失敗し、何も書かない', (_name, input, message) => {
		expect(createArticle(input, { dir })).toEqual({ ok: false, message });
		expect(readTrialArrangements(dir)).toEqual([]);
	});

	test('同じ Node を 2 回載せると、失敗する', () => {
		const outcome = createArticle(
			{ title: 't', items: [{ nodeId: 'node-1' }, { nodeId: 'node-1' }] },
			{ dir }
		);
		expect(outcome.ok).toBe(false);
		expect(!outcome.ok && outcome.message).toContain('読み順に同じ Node が複数回あります: node-1');
		expect(readTrialArrangements(dir)).toEqual([]);
	});

	test('主題が読み順にない Node だと、失敗する', () => {
		const outcome = createArticle(
			{ title: 't', subject: 'node-2', items: [{ nodeId: 'node-1' }] },
			{ dir }
		);
		expect(!outcome.ok && outcome.message).toContain('主題 node-2 が、骨格の Node にありません');
	});

	test('Edge の端点が読み順にないと、失敗する', () => {
		const outcome = createArticle(
			{ title: 't', items: [{ nodeId: 'node-1' }], edgeIds: ['edge-1'] },
			{ dir }
		);
		expect(!outcome.ok && outcome.message).toContain('端点が、骨格の Node にありません');
	});

	test('続けて作ると、ID が増え、実データは変わらない', () => {
		const before = structuredClone(sampleArrangements);
		createArticle({ title: '一', items: [{ nodeId: 'node-1' }] }, { dir });
		createArticle({ title: '二', items: [{ nodeId: 'node-1' }] }, { dir });
		expect(readTrialArrangements(dir).map((a) => a.id)).toEqual([
			`article-${lastArticle + 1}`,
			`article-${lastArticle + 2}`
		]);
		expect(sampleArrangements).toEqual(before);
	});
});

describe('updateArticle', () => {
	const make = () => {
		const outcome = createArticle(
			{
				title: '初稿',
				subject: 'node-1',
				items: [{ text: 'はじめに' }, { nodeId: 'node-1' }, { nodeId: 'node-2' }],
				edgeIds: ['edge-1']
			},
			{ dir }
		);
		if (!outcome.ok) throw new Error(outcome.message);
		return outcome.value.article;
	};

	test('指定した項目だけを変え、ほかは今のまま残す。ID は変わらない', () => {
		const before = make();
		const outcome = updateArticle(
			before.id,
			{ items: [{ text: '推敲した、はじめに' }, { nodeId: 'node-1' }, { nodeId: 'node-2' }] },
			{ dir }
		);
		expect(outcome.ok).toBe(true);
		const [saved] = readTrialArrangements(dir);
		expect(saved).toEqual({
			...before,
			order: [{ kind: 'text', text: '推敲した、はじめに' }, ...before.order.slice(1)]
		});
		expect(readTrialArrangements(dir)).toHaveLength(1);
	});

	test('タイトルだけを変えても、読み順・主題・Edge は残る', () => {
		const before = make();
		updateArticle(before.id, { title: '改題' }, { dir });
		expect(readTrialArrangements(dir)).toEqual([{ ...before, title: '改題' }]);
	});

	test('読み順から Node を外すと、骨格も作り直される(Edge の端点が欠けるなら失敗する)', () => {
		const before = make();
		const outcome = updateArticle(before.id, { items: [{ nodeId: 'node-1' }] }, { dir });
		expect(outcome.ok).toBe(false);
		expect(readTrialArrangements(dir)).toEqual([before]);
		const ok = updateArticle(
			before.id,
			{ items: [{ nodeId: 'node-1' }], edgeIds: [], subject: 'node-1' },
			{ dir }
		);
		expect(ok.ok && ok.value.article.skeleton.nodes.map((pin) => pin.id)).toEqual(['node-1']);
	});

	test('失敗したときは、ファイルを変えない(空の文言、存在しない Node)', () => {
		const before = make();
		expect(updateArticle(before.id, { items: [{ text: ' ' }] }, { dir }).ok).toBe(false);
		expect(updateArticle(before.id, { items: [{ nodeId: 'node-9999' }] }, { dir }).ok).toBe(false);
		expect(readTrialArrangements(dir)).toEqual([before]);
	});

	test('実データの記事と、存在しない記事は、書き直せない', () => {
		const sampleId = sampleArrangements[0].id;
		expect(updateArticle(sampleId, { title: 'x' }, { dir })).toEqual({
			ok: false,
			message: `記事 ${sampleId} は実データの記事で、書き直せません。`
		});
		expect(updateArticle('article-9999', { title: 'x' }, { dir })).toEqual({
			ok: false,
			message: '試作用の記事 article-9999 は存在しません。'
		});
	});
});
