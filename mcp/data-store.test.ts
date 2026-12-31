import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { getComposition } from './composition-tools';
import {
	contentStore,
	createArticle,
	createEdge,
	createNode,
	currentData,
	setTag,
	readTags,
	readArrangements,
	readEdges,
	readNodes,
	trialStore,
	updateArticle,
	type Store
} from './data-store';
import { listArticles, listNodes } from './tools';
import { fixtureArrangements, fixtureEdges, fixtureNodes } from '../src/lib/test-fixtures';

let dir: string;
let base: string;
let store: Store;
beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'wwwyyy-trial-'));
	// 試作用のデータから参照できる「本物のデータ」は、固定データを置いた一時ディレクトリにする
	base = mkdtempSync(join(tmpdir(), 'wwwyyy-content-'));
	writeFileSync(join(base, 'sprig-nodes.json'), JSON.stringify(fixtureNodes));
	writeFileSync(join(base, 'combination-edges.json'), JSON.stringify(fixtureEdges));
	writeFileSync(join(base, 'arrangements.json'), JSON.stringify(fixtureArrangements));
	process.env.WWWYYY_CONTENT_DIR = base;
	store = trialStore(dir);
});
afterEach(() => {
	delete process.env.WWWYYY_CONTENT_DIR;
	rmSync(dir, { recursive: true, force: true });
	rmSync(base, { recursive: true, force: true });
});

const fixedNow = () => new Date('2026-12-19T12:34:56.789Z');

describe('createNode', () => {
	test('trial- の付いた ID で、版 1 の Node を、試作用のファイルに書く', () => {
		const outcome = createNode(' 試しの考え。 ', { store, author: 'tester', now: fixedNow });
		expect(outcome).toEqual({
			ok: true,
			value: {
				node: {
					id: expect.stringMatching(/^trial-node-[0-9a-z]{8}$/) as string,
					version: 1,
					body: '試しの考え。',
					author: 'tester',
					createdAt: '2026-12-19T12:34:56Z'
				}
			}
		});
		expect(readNodes(store)).toHaveLength(1);
		expect(JSON.parse(readFileSync(join(dir, 'sprig-nodes.json'), 'utf-8'))).toHaveLength(1);
	});

	test('続けて作ると、別の ID が付き、先に作った Node は残る', () => {
		createNode('一つ目', { store });
		createNode('二つ目', { store });
		const ids = readNodes(store).map((n) => n.id);
		expect(ids).toHaveLength(2);
		expect(new Set(ids).size).toBe(2);
	});

	test('本文が空(空白だけ)だと、失敗し、何も書かない', () => {
		expect(createNode('  ', { store })).toEqual({ ok: false, message: '本文が空です。' });
		expect(readNodes(store)).toEqual([]);
	});

	test('実データは変わらない', () => {
		const before = structuredClone(fixtureNodes);
		createNode('一つ', { store });
		expect(fixtureNodes).toEqual(before);
	});
});

describe('試作用の Node は、読む道具から見える', () => {
	test('listNodes、getComposition に現れる', () => {
		createNode('見えるはず', { store });
		const nodes = [...fixtureNodes, ...readNodes(store)];
		expect(listNodes(nodes).at(-1)?.body).toBe('見えるはず');
		const view = getComposition(undefined, 'http://example.test', nodes);
		expect(view.ok && view.value.nodes.at(-1)?.body).toBe('見えるはず');
	});

	test('試作用のファイルがなければ、空', () => {
		expect(readNodes(store)).toEqual([]);
	});
});

describe('createEdge', () => {
	const input = {
		tail: ['fixture-node-1'],
		head: ['fixture-node-3'],
		predicate: '考察',
		reason: ' 試しの理由 '
	};

	test('trial- の付いた ID で、版 1 の Edge を、試作用のファイルに書く', () => {
		const outcome = createEdge(input, { store, author: 'tester', now: fixedNow });
		expect(outcome).toEqual({
			ok: true,
			value: {
				edge: {
					id: expect.stringMatching(/^trial-edge-[0-9a-z]{8}$/) as string,
					version: 1,
					tail: ['fixture-node-1'],
					head: ['fixture-node-3'],
					predicate: '考察',
					reason: '試しの理由',
					author: 'tester',
					createdAt: '2026-12-19T12:34:56Z'
				}
			}
		});
		expect(readEdges(store)).toHaveLength(1);
	});

	test('試作用の Node も結べる。理由は省略でき、重複した ID は 1 つにまとまる', () => {
		const made = createNode('試作用の Node', { store });
		if (!made.ok) throw new Error(made.message);
		const outcome = createEdge(
			{ tail: ['fixture-node-1', 'fixture-node-1'], head: [made.value.node.id], predicate: '帰結' },
			{ store }
		);
		expect(outcome.ok && outcome.value.edge.tail).toEqual(['fixture-node-1']);
		expect(outcome.ok && outcome.value.edge.reason).toBe('');
	});

	test('存在しない Node、空の tail や head、空の述語は、失敗し、何も書かない', () => {
		const missing = createEdge({ ...input, head: ['node-999'] }, { store });
		expect(!missing.ok && missing.message).toContain('node-999');
		const empty = createEdge({ ...input, tail: [] }, { store });
		expect(!empty.ok && empty.message).toContain('tail が空です');
		expect(createEdge({ ...input, predicate: ' ' }, { store }).ok).toBe(false);
		expect(readEdges(store)).toEqual([]);
	});

	test('実データは変わらない', () => {
		const before = structuredClone(fixtureEdges);
		createEdge(input, { store });
		expect(fixtureEdges).toEqual(before);
	});
});

describe('createArticle', () => {
	test('読み順から骨格を作り、最新の版を固定して、試作用のファイルに書く', () => {
		const outcome = createArticle(
			{
				title: '試しの記事',
				subject: 'fixture-node-1',
				items: [
					{ text: 'はじめに' },
					{ nodeId: 'fixture-node-1' },
					{ text: 'つぎに' },
					{ nodeId: 'fixture-node-2' }
				],
				edgeIds: ['fixture-edge-1']
			},
			{ store }
		);
		expect(outcome).toEqual({
			ok: true,
			value: {
				article: {
					id: expect.stringMatching(/^trial-article-[0-9a-z]{8}$/) as string,
					title: '試しの記事',
					subject: 'fixture-node-1',
					skeleton: {
						nodes: [
							{ id: 'fixture-node-1', version: 1 },
							{ id: 'fixture-node-2', version: 1 }
						],
						edges: [{ id: 'fixture-edge-1', version: 1 }]
					},
					order: [
						{ kind: 'text', text: 'はじめに' },
						{ kind: 'node', id: 'fixture-node-1' },
						{ kind: 'text', text: 'つぎに' },
						{ kind: 'node', id: 'fixture-node-2' }
					],
					showGraph: false
				}
			}
		});
		expect(readArrangements(store)).toHaveLength(1);
	});

	test('試作用の Node も、記事に載せられる。list_articles にも現れる', () => {
		const node = createNode('試作の考え', { store });
		if (!node.ok) throw new Error(node.message);
		const outcome = createArticle(
			{ title: '試作の記事', items: [{ nodeId: node.value.node.id }] },
			{ store }
		);
		expect(outcome.ok).toBe(true);
		const listed = listArticles([...fixtureArrangements, ...readArrangements(store)] as never);
		expect(listed.at(-1)?.title).toBe('試作の記事');
	});

	test('主題は省略できる', () => {
		const outcome = createArticle(
			{ title: '主題なし', items: [{ nodeId: 'fixture-node-1' }] },
			{ store }
		);
		expect(outcome.ok && 'subject' in outcome.value.article).toBe(false);
	});

	test.each([
		['タイトルが空', { title: ' ', items: [{ nodeId: 'fixture-node-1' }] }, 'タイトルが空です。'],
		['読み順が空', { title: 't', items: [] }, '読み順が空です。'],
		[
			'自前の文言が空',
			{ title: 't', items: [{ text: ' ' }, { nodeId: 'fixture-node-1' }] },
			'自前の文言が空です。'
		],
		[
			'存在しない Node',
			{ title: 't', items: [{ nodeId: 'node-999' }] },
			'Node node-999 は存在しません。'
		],
		[
			'存在しない Edge',
			{ title: 't', items: [{ nodeId: 'fixture-node-1' }], edgeIds: ['edge-999'] },
			'Edge edge-999 は存在しません。'
		]
	])('%s と、失敗し、何も書かない', (_name, input, message) => {
		expect(createArticle(input, { store })).toEqual({ ok: false, message });
		expect(readArrangements(store)).toEqual([]);
	});

	test('同じ Node を 2 回載せると、失敗する', () => {
		const outcome = createArticle(
			{ title: 't', items: [{ nodeId: 'fixture-node-1' }, { nodeId: 'fixture-node-1' }] },
			{ store }
		);
		expect(outcome.ok).toBe(false);
		expect(!outcome.ok && outcome.message).toContain(
			'読み順に同じ Node が複数回あります: fixture-node-1'
		);
		expect(readArrangements(store)).toEqual([]);
	});

	test('主題が読み順にない Node だと、失敗する', () => {
		const outcome = createArticle(
			{ title: 't', subject: 'fixture-node-2', items: [{ nodeId: 'fixture-node-1' }] },
			{ store }
		);
		expect(!outcome.ok && outcome.message).toContain(
			'主題 fixture-node-2 が、骨格の Node にありません'
		);
	});

	test('Edge の端点が読み順にないと、失敗する', () => {
		const outcome = createArticle(
			{ title: 't', items: [{ nodeId: 'fixture-node-1' }], edgeIds: ['fixture-edge-1'] },
			{ store }
		);
		expect(!outcome.ok && outcome.message).toContain('端点が、骨格の Node にありません');
	});

	test('続けて作ると、別の ID が付き、実データは変わらない', () => {
		const before = structuredClone(fixtureArrangements);
		createArticle({ title: '一', items: [{ nodeId: 'fixture-node-1' }] }, { store });
		createArticle({ title: '二', items: [{ nodeId: 'fixture-node-1' }] }, { store });
		const ids = readArrangements(store).map((a) => a.id);
		expect(new Set(ids).size).toBe(2);
		expect(fixtureArrangements).toEqual(before);
	});
});

describe('updateArticle', () => {
	const make = () => {
		const outcome = createArticle(
			{
				title: '初稿',
				subject: 'fixture-node-1',
				items: [{ text: 'はじめに' }, { nodeId: 'fixture-node-1' }, { nodeId: 'fixture-node-2' }],
				edgeIds: ['fixture-edge-1']
			},
			{ store }
		);
		if (!outcome.ok) throw new Error(outcome.message);
		return outcome.value.article;
	};

	test('指定した項目だけを変え、ほかは今のまま残す。ID は変わらない', () => {
		const before = make();
		const outcome = updateArticle(
			before.id,
			{
				items: [
					{ text: '推敲した、はじめに' },
					{ nodeId: 'fixture-node-1' },
					{ nodeId: 'fixture-node-2' }
				]
			},
			{ store }
		);
		expect(outcome.ok).toBe(true);
		const [saved] = readArrangements(store);
		expect(saved).toEqual({
			...before,
			order: [{ kind: 'text', text: '推敲した、はじめに' }, ...before.order.slice(1)]
		});
		expect(readArrangements(store)).toHaveLength(1);
	});

	test('タイトルだけを変えても、読み順・主題・Edge は残る', () => {
		const before = make();
		updateArticle(before.id, { title: '改題' }, { store });
		expect(readArrangements(store)).toEqual([{ ...before, title: '改題' }]);
	});

	test('読み順から Node を外すと、骨格も作り直される(Edge の端点が欠けるなら失敗する)', () => {
		const before = make();
		const outcome = updateArticle(before.id, { items: [{ nodeId: 'fixture-node-1' }] }, { store });
		expect(outcome.ok).toBe(false);
		expect(readArrangements(store)).toEqual([before]);
		const ok = updateArticle(
			before.id,
			{ items: [{ nodeId: 'fixture-node-1' }], edgeIds: [], subject: 'fixture-node-1' },
			{ store }
		);
		expect(ok.ok && ok.value.article.skeleton.nodes.map((pin) => pin.id)).toEqual([
			'fixture-node-1'
		]);
	});

	test('失敗したときは、ファイルを変えない(空の文言、存在しない Node)', () => {
		const before = make();
		expect(updateArticle(before.id, { items: [{ text: ' ' }] }, { store }).ok).toBe(false);
		expect(updateArticle(before.id, { items: [{ nodeId: 'node-9999' }] }, { store }).ok).toBe(
			false
		);
		expect(readArrangements(store)).toEqual([before]);
	});

	test('書き込み先にない記事と、存在しない記事は、書き直せない', () => {
		const otherId = fixtureArrangements[0].id;
		expect(updateArticle(otherId, { title: 'x' }, { store })).toEqual({
			ok: false,
			message: `記事 ${otherId} は、書き込み先(試作用のデータ)の記事ではないため、書き直せません。`
		});
		expect(updateArticle('article-9999', { title: 'x' }, { store })).toEqual({
			ok: false,
			message: '試作用のデータに、記事 article-9999 は存在しません。'
		});
	});
});

describe('本物のデータに書く', () => {
	let content: Store;
	beforeEach(() => {
		content = contentStore(dir);
	});

	test('ID には置き場所の印が付かない', () => {
		const a = createNode('本物の考え', { store: content });
		const b = createNode('もう一つの考え', { store: content });
		if (!a.ok || !b.ok) throw new Error('Node を作れなかった');
		const nodeIds = [a.value.node.id, b.value.node.id];
		for (const id of nodeIds) expect(id).toMatch(/^node-[0-9a-z]{8}$/);
		const edge = createEdge(
			{ tail: [nodeIds[0]], head: [nodeIds[1]], predicate: '帰結' },
			{ store: content }
		);
		if (!edge.ok) throw new Error(edge.message);
		expect(edge.value.edge.id).toMatch(/^edge-[0-9a-z]{8}$/);
		const article = createArticle(
			{
				title: '本物の記事',
				items: [{ nodeId: nodeIds[0] }, { text: 'だから' }, { nodeId: nodeIds[1] }],
				edgeIds: [edge.value.edge.id]
			},
			{ store: content }
		);
		expect(article.ok && article.value.article.id).toMatch(/^article-[0-9a-z]{8}$/);
		expect(readArrangements(content)).toHaveLength(1);
	});

	test('ほかの場所の Node・Edge は使えない', () => {
		expect(
			createEdge(
				{ tail: ['fixture-node-1'], head: ['fixture-node-2'], predicate: '考察' },
				{ store: content }
			).ok
		).toBe(false);
		expect(
			createArticle({ title: 't', items: [{ nodeId: 'fixture-node-1' }] }, { store: content })
		).toEqual({
			ok: false,
			message: 'Node fixture-node-1 は存在しません。'
		});
		expect(readEdges(content)).toEqual([]);
		expect(readArrangements(content)).toEqual([]);
	});

	test('本物のデータの記事を書き直せる。ほかの場所の記事は書き直せない', () => {
		const node = createNode('本物の考え', { store: content });
		if (!node.ok) throw new Error(node.message);
		const made = createArticle(
			{ title: '初稿', items: [{ nodeId: node.value.node.id }] },
			{ store: content }
		);
		if (!made.ok) throw new Error(made.message);
		expect(updateArticle(made.value.article.id, { title: '改題' }, { store: content }).ok).toBe(
			true
		);
		expect(readArrangements(content)[0].title).toBe('改題');
		expect(updateArticle(fixtureArrangements[0].id, { title: 'x' }, { store: content }).ok).toBe(
			false
		);
	});
});

describe('見えない文字', () => {
	test('隠れた命令が混ざった文章は、書かずに知らせる', () => {
		const store = trialStore(dir);
		const hidden = '考え\u200B\u{E0041}';
		const node = createNode(hidden, { store });
		expect(!node.ok && node.message).toContain('U+200B, U+E0041');
		const edge = createEdge(
			{ tail: ['fixture-node-1'], head: ['fixture-node-2'], predicate: '考察', reason: hidden },
			{ store }
		);
		expect(!edge.ok && edge.message).toContain('U+200B');
		const article = createArticle(
			{ title: '題', items: [{ nodeId: 'fixture-node-1' }, { text: hidden }] },
			{ store }
		);
		expect(!article.ok && article.message).toContain('U+200B');
		expect(readNodes(store)).toEqual([]);
	});
});

describe('setTag', () => {
	let content: Store;
	let first: string;
	let second: string;
	beforeEach(() => {
		content = contentStore(dir);
		const a = createNode('一つ目', { store: content });
		const b = createNode('二つ目', { store: content });
		if (!a.ok || !b.ok) throw new Error('Node を作れなかった');
		first = a.value.node.id;
		second = b.value.node.id;
	});

	test('なければ作り、同じ名前なら Node を置き換える(ID と別名は残る)', () => {
		setTag({ name: '場所', aliases: ['空間'], nodeIds: [first] }, { store: content });
		setTag({ name: ' 場所 ', nodeIds: [second, second] }, { store: content });
		expect(readTags(content)).toEqual([
			{
				id: expect.stringMatching(/^tag-[0-9a-z]{8}$/) as string,
				name: '場所',
				aliases: ['空間'],
				nodeIds: [second]
			}
		]);
	});

	test('nodeIds が空なら消す。ないタグは消せない', () => {
		setTag({ name: '場所', nodeIds: [first] }, { store: content });
		expect(setTag({ name: '場所', nodeIds: [] }, { store: content }).ok).toBe(true);
		expect(readTags(content)).toEqual([]);
		expect(setTag({ name: '場所', nodeIds: [] }, { store: content }).ok).toBe(false);
	});

	test('存在しない Node、重なる別名、見えない文字は、書かない', () => {
		setTag({ name: '場所', nodeIds: [first] }, { store: content });
		const before = readTags(content);
		for (const input of [
			{ name: '文字', nodeIds: ['fixture-node-1'] },
			{ name: '文字', aliases: ['場所'], nodeIds: [first] },
			{ name: '文\u200B字', nodeIds: [first] },
			{ name: ' ', nodeIds: [first] }
		]) {
			expect(setTag(input, { store: content }).ok).toBe(false);
		}
		expect(readTags(content)).toEqual(before);
	});

	test('書いたタグは、読むデータに現れる', () => {
		process.env.WWWYYY_CONTENT_DIR = dir;
		try {
			setTag({ name: '場所', nodeIds: [first] }, { store: content });
			const { tags } = currentData({ includeTrial: false });
			expect(tags.map((tag) => tag.name)).toContain('場所');
		} finally {
			process.env.WWWYYY_CONTENT_DIR = base;
		}
	});
});
