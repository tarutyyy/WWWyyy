import { randomInt } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Arrangement, ArrangementItem } from '#lib/arrangement.ts';
import { findArrangementProblems } from '#lib/arrangement-integrity.ts';
import type { CombinationEdge } from '#lib/combination-edge.ts';
import { createCombinationEdgeLookup } from '#lib/combination-edge-resolver.ts';
import { findCombinationEdgeProblems } from '#lib/combination-edge-integrity.ts';
import { findHiddenCharacters } from '#lib/plain-text.ts';
import { assertTagIntegrity } from '#lib/tag-integrity.ts';
import { sample } from '#lib/site-data.ts';
import { createSprigNodeLookup, findSprigNodeProblems } from '#lib/sprig-node-lookup.ts';
import type { SprigNode } from '#lib/sprig-node.ts';
import type { Tag } from '#lib/tag.ts';
import type { Outcome } from './composition-tools.ts';

// 著者の道具の書き込み先と、MCP が読むデータ。
//
// 書き込み先は 2 つある。
// - 本物のデータ(`src/lib/data/content/`): 既定。本番で公開する。ID は `node-1` など。
//   本番には本物のデータしか出ないので、本物のデータは、本物のデータだけを参照できる。
// - 試作用のデータ(`.trial/`。Git の管理外): 環境変数 `WWWYYY_WRITE_TO=trial` のとき。ID は `trial-node-1` など。
//   試すためのもので、本物のデータとサンプルデータも参照できる。
// サンプルデータ(`src/lib/data/sample/`。ID は `sample-node-1` など)は、書き換えない。
//
// 場所は、環境変数 `WWWYYY_CONTENT_DIR`、`WWWYYY_TRIAL_DIR` で変えられる(テスト用)。
// 本物のデータは、MCP が書き換えるので、読むたびにファイルから読む(起動時の import は使わない)。

const NODES_FILE = 'sprig-nodes.json';
const EDGES_FILE = 'combination-edges.json';
const ARRANGEMENTS_FILE = 'arrangements.json';
const TAGS_FILE = 'tags.json';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** 書き込み先。 */
export interface Store {
	kind: 'content' | 'trial';
	dir: string;
	/** 新しい ID の先頭(本物のデータは空、試作用は `trial-`)。 */
	idPrefix: string;
}

/** 本物のデータの書き込み先。 */
export function contentStore(
	dir: string = process.env.WWWYYY_CONTENT_DIR ?? join(root, 'src', 'lib', 'data', 'content')
): Store {
	return { kind: 'content', dir, idPrefix: '' };
}

/** 試作用のデータの書き込み先。 */
export function trialStore(
	dir: string = process.env.WWWYYY_TRIAL_DIR ?? join(root, '.trial')
): Store {
	return { kind: 'trial', dir, idPrefix: 'trial-' };
}

/** 著者の道具の書き込み先。既定は本物のデータ。`WWWYYY_WRITE_TO=trial` なら試作用。 */
export function defaultStore(): Store {
	return process.env.WWWYYY_WRITE_TO === 'trial' ? trialStore() : contentStore();
}

const storeName = (store: Store) => (store.kind === 'content' ? '本物のデータ' : '試作用のデータ');

/** JSON の配列のファイルを読む。ファイルがなければ、空。 */
function readFile<T>(dir: string, file: string): T[] {
	let text: string;
	try {
		text = readFileSync(join(dir, file), 'utf-8');
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
		throw error;
	}
	return JSON.parse(text) as T[];
}

function writeFile(dir: string, file: string, items: readonly unknown[]): void {
	mkdirSync(dir, { recursive: true });
	writeFileSync(join(dir, file), JSON.stringify(items, null, '\t') + '\n');
}

/** 書き込み先の Node を読む。 */
export function readNodes(store: Store): SprigNode[] {
	return readFile<SprigNode>(store.dir, NODES_FILE);
}

/** 書き込み先の Edge を読む。 */
export function readEdges(store: Store): CombinationEdge[] {
	return readFile<CombinationEdge>(store.dir, EDGES_FILE);
}

/** 書き込み先の記事(Arrangement)を読む。 */
export function readArrangements(store: Store): Arrangement[] {
	return readFile<Arrangement>(store.dir, ARRANGEMENTS_FILE);
}

/** 書き込み先のタグを読む。 */
export function readTags(store: Store): Tag[] {
	return readFile<Tag>(store.dir, TAGS_FILE);
}

/** MCP が読むデータ。本物のデータ(ファイルから)とサンプルデータ。`includeTrial` なら試作用のデータも足す。 */
export function currentData(options: { includeTrial: boolean }): {
	nodes: SprigNode[];
	edges: CombinationEdge[];
	arrangements: Arrangement[];
	tags: Tag[];
} {
	const content = contentStore();
	const trial = options.includeTrial ? [trialStore()] : [];
	return {
		nodes: [...readNodes(content), ...sample.nodes, ...trial.flatMap(readNodes)],
		edges: [...readEdges(content), ...sample.edges, ...trial.flatMap(readEdges)],
		arrangements: [
			...readArrangements(content),
			...sample.arrangements,
			...trial.flatMap(readArrangements)
		],
		tags: [...readTags(content), ...sample.tags, ...trial.flatMap(readTags)]
	};
}

/** 書き込み先の項目が参照してよい、ほかのデータ(書き換えない)。本物のデータは、ほかを参照しない。 */
function baseOf(store: Store) {
	if (store.kind === 'content') return { nodes: [], edges: [], arrangements: [], tags: [] };
	const content = contentStore();
	return {
		nodes: [...readNodes(content), ...sample.nodes],
		edges: [...readEdges(content), ...sample.edges],
		arrangements: [...readArrangements(content), ...sample.arrangements],
		tags: [...readTags(content), ...sample.tags]
	};
}

const ID_CHARS = '0123456789abcdefghijklmnopqrstuvwxyz';

/** 新しい ID(`node-k7m2q9xd` など)を作る。一意であることだけを保証し、順番の意味は持たせない。 */
function newId(prefix: string, items: readonly { readonly id: string }[]): string {
	const taken = new Set(items.map((item) => item.id));
	for (;;) {
		const suffix = Array.from({ length: 8 }, () => ID_CHARS[randomInt(ID_CHARS.length)]).join('');
		const id = `${prefix}-${suffix}`;
		if (!taken.has(id)) return id;
	}
}

const timestamp = (now: () => Date) =>
	now()
		.toISOString()
		.replace(/\.\d{3}Z$/, 'Z');

/**
 * 見えない字が紛れていれば、書かずに知らせる。ここに書いた文章は、公開すると、すべての読者の AI Agent が読む。
 * 著者の AI Agent がほかから写した文章に、隠れた命令が混ざっていても、著者は見て気づけないため。
 */
function hiddenIn(...texts: readonly string[]): { ok: false; message: string } | undefined {
	const found = [...new Set(texts.flatMap(findHiddenCharacters))];
	if (found.length === 0) return undefined;
	return {
		ok: false,
		message: `見えない文字が含まれています: ${found.join(', ')}。取り除いてください。`
	};
}

/** 書き込みの道具に共通の指定。 */
type WriteOptions = { store?: Store; author?: string; now?: () => Date };

/** 新しい Node(版 1)を、書き込み先に書く。書く前に、全体の整合性を検証する。 */
export function createNode(body: string, options: WriteOptions = {}): Outcome<{ node: SprigNode }> {
	const { store = defaultStore(), author = 'tarutyyy', now = () => new Date() } = options;
	const text = body.trim();
	if (text === '') return { ok: false, message: '本文が空です。' };
	const hidden = hiddenIn(text);
	if (hidden !== undefined) return hidden;
	const base = baseOf(store);
	const own = readNodes(store);
	const node: SprigNode = {
		id: newId(`${store.idPrefix}node`, own),
		version: 1,
		body: text,
		author,
		createdAt: timestamp(now)
	};
	const problems = findSprigNodeProblems([...base.nodes, ...own, node]);
	if (problems.length > 0) return { ok: false, message: problems.join('\n') };
	writeFile(store.dir, NODES_FILE, [...own, node]);
	return { ok: true, value: { node } };
}

/**
 * 新しい Edge(版 1)を、書き込み先に書く。結べるのは、書き込み先が参照できる Node だけ
 * (本物のデータなら、本物のデータの Node だけ)。書く前に、全体の整合性を検証する。
 */
export function createEdge(
	input: { tail: readonly string[]; head: readonly string[]; predicate: string; reason?: string },
	options: WriteOptions = {}
): Outcome<{ edge: CombinationEdge }> {
	const { store = defaultStore(), author = 'tarutyyy', now = () => new Date() } = options;
	const predicate = input.predicate.trim();
	if (predicate === '') return { ok: false, message: '述語(predicate)が空です。' };
	const hidden = hiddenIn(predicate, input.reason ?? '');
	if (hidden !== undefined) return hidden;
	const base = baseOf(store);
	const own = readEdges(store);
	const edge: CombinationEdge = {
		id: newId(`${store.idPrefix}edge`, own),
		version: 1,
		tail: [...new Set(input.tail)],
		head: [...new Set(input.head)],
		predicate,
		reason: (input.reason ?? '').trim(),
		author,
		createdAt: timestamp(now)
	};
	const lookup = createSprigNodeLookup([...base.nodes, ...readNodes(store)]);
	const problems = findCombinationEdgeProblems([...base.edges, ...own, edge], lookup);
	if (problems.length > 0) return { ok: false, message: problems.join('\n') };
	writeFile(store.dir, EDGES_FILE, [...own, edge]);
	return { ok: true, value: { edge } };
}

/**
 * 名前で指したタグに、結びつける Node を指定する。同じ名前のタグが書き込み先にあれば、`nodeIds` で置き換え、
 * なければ作る。`nodeIds` が空なら、そのタグを消す。`aliases` を省略すると、今の別名を残す。
 */
export function setTag(
	input: { name: string; nodeIds: readonly string[]; aliases?: readonly string[] },
	options: { store?: Store } = {}
): Outcome<{ tag: Tag; removed: boolean }> {
	const { store = defaultStore() } = options;
	const name = input.name.trim();
	if (name === '') return { ok: false, message: 'タグの名前が空です。' };
	const aliases = input.aliases?.map((alias) => alias.trim()).filter((alias) => alias !== '');
	const hidden = hiddenIn(name, ...(aliases ?? []));
	if (hidden !== undefined) return hidden;

	const base = baseOf(store);
	const own = readTags(store);
	const current = own.find((tag) => tag.name === name);
	const nodeIds = [...new Set(input.nodeIds)];
	if (nodeIds.length === 0) {
		if (current === undefined) {
			return { ok: false, message: `${storeName(store)}に、タグ「${name}」はありません。` };
		}
		writeFile(
			store.dir,
			TAGS_FILE,
			own.filter((tag) => tag !== current)
		);
		return { ok: true, value: { tag: current, removed: true } };
	}

	const tag: Tag = {
		id: current?.id ?? newId(`${store.idPrefix}tag`, own),
		name,
		aliases: [...new Set(aliases ?? current?.aliases ?? [])],
		nodeIds
	};
	const others = [...base.tags, ...own.filter((other) => other !== current)];
	// 名前と別名は、検索で同じように扱うので、ほかのタグと重ねない。
	const taken = new Set(others.flatMap((other) => [other.name, ...other.aliases]));
	const clash = [tag.name, ...tag.aliases].filter((word) => taken.has(word));
	if (clash.length > 0) {
		return { ok: false, message: `ほかのタグの名前か別名と重なります: ${clash.join(', ')}` };
	}
	const lookup = createSprigNodeLookup([...base.nodes, ...readNodes(store)]);
	try {
		assertTagIntegrity([...others, tag], lookup);
	} catch (error) {
		return { ok: false, message: (error as Error).message };
	}
	writeFile(
		store.dir,
		TAGS_FILE,
		current === undefined ? [...own, tag] : own.map((other) => (other === current ? tag : other))
	);
	return { ok: true, value: { tag, removed: false } };
}

/** 記事に整えるときの、読み順の 1 要素。Node の ID か、自前の文言。 */
export type ArticleItemInput = { nodeId: string } | { text: string };

type ArticleInput = {
	title: string;
	items: readonly ArticleItemInput[];
	subject?: string;
	edgeIds?: readonly string[];
	showGraph?: boolean;
};

/**
 * 入力から記事を組み立て、`others`(この記事を除く、全体の記事)と合わせて整合性を検証する。
 * 骨格の Node は、読み順に現れる Node の最新の版を固定する。Edge は、指定した ID の最新の版を骨格に入れる
 * (端点の Node が、読み順になければ失敗する)。
 */
function buildArticle(
	id: string,
	input: ArticleInput,
	others: readonly Arrangement[],
	store: Store
): Outcome<{ article: Arrangement }> {
	const title = input.title.trim();
	if (title === '') return { ok: false, message: 'タイトルが空です。' };
	const hidden = hiddenIn(title, ...input.items.map((item) => ('text' in item ? item.text : '')));
	if (hidden !== undefined) return hidden;
	if (input.items.length === 0) return { ok: false, message: '読み順が空です。' };

	const order: ArrangementItem[] = [];
	for (const item of input.items) {
		if ('nodeId' in item) {
			order.push({ kind: 'node', id: item.nodeId });
		} else {
			const text = item.text.trim();
			if (text === '') return { ok: false, message: '自前の文言が空です。' };
			order.push({ kind: 'text', text });
		}
	}

	const base = baseOf(store);
	const lookupNode = createSprigNodeLookup([...base.nodes, ...readNodes(store)]);
	const lookupEdge = createCombinationEdgeLookup([...base.edges, ...readEdges(store)]);

	const nodePins: { id: string; version: number }[] = [];
	for (const item of order) {
		if (item.kind !== 'node') continue;
		const node = lookupNode(item.id);
		if (node === undefined) return { ok: false, message: `Node ${item.id} は存在しません。` };
		if (!nodePins.some((pin) => pin.id === node.id)) {
			nodePins.push({ id: node.id, version: node.version });
		}
	}
	const edgePins: { id: string; version: number }[] = [];
	for (const edgeId of new Set(input.edgeIds ?? [])) {
		const edge = lookupEdge(edgeId);
		if (edge === undefined) return { ok: false, message: `Edge ${edgeId} は存在しません。` };
		edgePins.push({ id: edge.id, version: edge.version });
	}

	const article: Arrangement = {
		id,
		title,
		...(input.subject === undefined ? {} : { subject: input.subject }),
		skeleton: { nodes: nodePins, edges: edgePins },
		order,
		showGraph: input.showGraph ?? false
	};
	const problems = findArrangementProblems([...others, article], lookupNode, lookupEdge);
	if (problems.length > 0) return { ok: false, message: problems.join('\n') };
	return { ok: true, value: { article } };
}

/** 記事(Arrangement)を、書き込み先に書く。書く前に、全体の整合性を検証する。 */
export function createArticle(
	input: ArticleInput,
	options: { store?: Store } = {}
): Outcome<{ article: Arrangement }> {
	const { store = defaultStore() } = options;
	const own = readArrangements(store);
	const others = [...baseOf(store).arrangements, ...own];
	const built = buildArticle(newId(`${store.idPrefix}article`, own), input, others, store);
	if (!built.ok) return built;
	writeFile(store.dir, ARRANGEMENTS_FILE, [...own, built.value.article]);
	return built;
}

/**
 * 書き込み先の記事を、書き直す。指定しなかった項目(タイトル、読み順、主題、採用する Edge、図の表示)は、今のまま残す。
 * 骨格は、読み順から作り直す(Node と Edge は、そのときの最新の版を固定する)。ID は変わらない。
 * 書き込み先にない記事(サンプルデータなど)は書き換えられない。書き直す前の版は残さない(記事の版管理は未定)。
 */
export function updateArticle(
	id: string,
	changes: Partial<ArticleInput>,
	options: { store?: Store } = {}
): Outcome<{ article: Arrangement }> {
	const { store = defaultStore() } = options;
	const own = readArrangements(store);
	const current = own.find((article) => article.id === id);
	if (current === undefined) {
		const elsewhere = currentData({ includeTrial: true }).arrangements.some(
			(article) => article.id === id
		);
		return {
			ok: false,
			message: elsewhere
				? `記事 ${id} は、書き込み先(${storeName(store)})の記事ではないため、書き直せません。`
				: `${storeName(store)}に、記事 ${id} は存在しません。`
		};
	}
	const input: ArticleInput = {
		title: changes.title ?? current.title,
		items:
			changes.items ??
			current.order.map((item) =>
				item.kind === 'node' ? { nodeId: item.id } : { text: item.text }
			),
		subject: changes.subject ?? current.subject,
		edgeIds: changes.edgeIds ?? current.skeleton.edges.map((pin) => pin.id),
		showGraph: changes.showGraph ?? current.showGraph
	};
	const others = [...baseOf(store).arrangements, ...own.filter((article) => article.id !== id)];
	const built = buildArticle(id, input, others, store);
	if (!built.ok) return built;
	writeFile(
		store.dir,
		ARRANGEMENTS_FILE,
		own.map((article) => (article.id === id ? built.value.article : article))
	);
	return built;
}
