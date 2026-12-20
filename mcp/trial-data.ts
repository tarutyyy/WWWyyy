import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Arrangement, ArrangementItem } from '#lib/arrangement.ts';
import { findArrangementProblems } from '#lib/arrangement-integrity.ts';
import type { CombinationEdge } from '#lib/combination-edge.ts';
import { createCombinationEdgeLookup } from '#lib/combination-edge-resolver.ts';
import { findCombinationEdgeProblems } from '#lib/combination-edge-integrity.ts';
import arrangementData from '#lib/data/arrangements.json';
import edgeData from '#lib/data/combination-edges.json';
import nodeData from '#lib/data/sprig-nodes.json';
import { createSprigNodeLookup, findSprigNodeProblems } from '#lib/sprig-node-lookup.ts';
import type { SprigNode } from '#lib/sprig-node.ts';
import type { Outcome } from './composition-tools.ts';

// 書き込みの試作用のデータ。実データ(`src/lib/data/*.json`)は書き換えず、別のフォルダに書く。
// 場所は、環境変数 `WWWYYY_TRIAL_DIR`(既定は、リポジトリ直下の `.trial/`。Git の管理外)。

const NODES_FILE = 'sprig-nodes.json';
const EDGES_FILE = 'combination-edges.json';
const ARRANGEMENTS_FILE = 'arrangements.json';

export function trialDir(): string {
	return (
		process.env.WWWYYY_TRIAL_DIR ?? join(dirname(fileURLToPath(import.meta.url)), '..', '.trial')
	);
}

/** 試作用のファイルを読む。ファイルがなければ、空。 */
function readTrialFile<T>(dir: string, file: string): T[] {
	let text: string;
	try {
		text = readFileSync(join(dir, file), 'utf-8');
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
		throw error;
	}
	return JSON.parse(text) as T[];
}

function writeTrialFile(dir: string, file: string, items: readonly unknown[]): void {
	mkdirSync(dir, { recursive: true });
	writeFileSync(join(dir, file), JSON.stringify(items, null, '\t') + '\n');
}

/** 試作用の Node を読む。ファイルがなければ、空。 */
export function readTrialNodes(dir: string = trialDir()): SprigNode[] {
	return readTrialFile<SprigNode>(dir, NODES_FILE);
}

/** 試作用の Edge を読む。ファイルがなければ、空。 */
export function readTrialEdges(dir: string = trialDir()): CombinationEdge[] {
	return readTrialFile<CombinationEdge>(dir, EDGES_FILE);
}

/** 試作用の記事(Arrangement)を読む。ファイルがなければ、空。 */
export function readTrialArrangements(dir: string = trialDir()): Arrangement[] {
	return readTrialFile<Arrangement>(dir, ARRANGEMENTS_FILE);
}

/** サンプルデータに、試作用の Node を足した一覧。 */
export function nodesWithTrial(dir: string = trialDir()): SprigNode[] {
	return [...nodeData, ...readTrialNodes(dir)];
}

/** 既存の ID(`node-数字`)の次の番号で、新しい ID を作る。 */
function nextId(prefix: string, items: readonly { readonly id: string }[]): string {
	const numbers = items.map((item) => Number(new RegExp(`^${prefix}-(\\d+)$`).exec(item.id)?.[1]));
	return `${prefix}-${Math.max(0, ...numbers.filter((n) => !Number.isNaN(n))) + 1}`;
}

/**
 * 新しい Node(版 1)を、試作用のデータに書く。実データは変更しない。
 * 書く前に、全体(サンプル + 試作用 + 新しい Node)の整合性を検証する。
 */
export function createNode(
	body: string,
	options: { dir?: string; author?: string; now?: () => Date } = {}
): Outcome<{ node: SprigNode }> {
	const { dir = trialDir(), author = 'tarutyyy', now = () => new Date() } = options;
	const text = body.trim();
	if (text === '') return { ok: false, message: '本文が空です。' };
	const trial = readTrialNodes(dir);
	const node: SprigNode = {
		id: nextId('node', [...nodeData, ...trial]),
		version: 1,
		body: text,
		author,
		createdAt: now()
			.toISOString()
			.replace(/\.\d{3}Z$/, 'Z')
	};
	const problems = findSprigNodeProblems([...nodeData, ...trial, node]);
	if (problems.length > 0) return { ok: false, message: problems.join('\n') };
	writeTrialFile(dir, NODES_FILE, [...trial, node]);
	return { ok: true, value: { node } };
}

/**
 * 新しい Edge(版 1)を、試作用のデータに書く。実データは変更しない。
 * 結ぶ Node は、サンプルと試作用の、どちらの Node でもよい。書く前に、全体の整合性(存在しない Node の参照など)を検証する。
 */
export function createEdge(
	input: { tail: readonly string[]; head: readonly string[]; predicate: string; reason?: string },
	options: { dir?: string; author?: string; now?: () => Date } = {}
): Outcome<{ edge: CombinationEdge }> {
	const { dir = trialDir(), author = 'tarutyyy', now = () => new Date() } = options;
	const predicate = input.predicate.trim();
	if (predicate === '') return { ok: false, message: '述語(predicate)が空です。' };
	const trial = readTrialEdges(dir);
	const edge: CombinationEdge = {
		id: nextId('edge', [...edgeData, ...trial]),
		version: 1,
		tail: [...new Set(input.tail)],
		head: [...new Set(input.head)],
		predicate,
		reason: (input.reason ?? '').trim(),
		author,
		createdAt: now()
			.toISOString()
			.replace(/\.\d{3}Z$/, 'Z')
	};
	const lookup = createSprigNodeLookup(nodesWithTrial(dir));
	const problems = findCombinationEdgeProblems([...edgeData, ...trial, edge], lookup);
	if (problems.length > 0) return { ok: false, message: problems.join('\n') };
	writeTrialFile(dir, EDGES_FILE, [...trial, edge]);
	return { ok: true, value: { edge } };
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
	dir: string
): Outcome<{ article: Arrangement }> {
	const title = input.title.trim();
	if (title === '') return { ok: false, message: 'タイトルが空です。' };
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

	const lookupNode = createSprigNodeLookup(nodesWithTrial(dir));
	const lookupEdge = createCombinationEdgeLookup([...edgeData, ...readTrialEdges(dir)]);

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

/** 記事(Arrangement)を、試作用のデータに書く。実データは変更しない。書く前に、全体の整合性を検証する。 */
export function createArticle(
	input: ArticleInput,
	options: { dir?: string } = {}
): Outcome<{ article: Arrangement }> {
	const { dir = trialDir() } = options;
	const trial = readTrialArrangements(dir);
	const others = [...(arrangementData as Arrangement[]), ...trial];
	const built = buildArticle(nextId('article', others), input, others, dir);
	if (!built.ok) return built;
	writeTrialFile(dir, ARRANGEMENTS_FILE, [...trial, built.value.article]);
	return built;
}

/**
 * 試作用の記事を、書き直す。指定しなかった項目(タイトル、読み順、主題、採用する Edge、図の表示)は、今のまま残す。
 * 骨格は、読み順から作り直す(Node と Edge は、そのときの最新の版を固定する)。ID は変わらない。
 * 実データの記事は書き換えられない。書き直す前の版は残さない(記事の版管理は未定)。
 */
export function updateArticle(
	id: string,
	changes: Partial<ArticleInput>,
	options: { dir?: string } = {}
): Outcome<{ article: Arrangement }> {
	const { dir = trialDir() } = options;
	const trial = readTrialArrangements(dir);
	const current = trial.find((article) => article.id === id);
	if (current === undefined) {
		const isSample = (arrangementData as Arrangement[]).some((article) => article.id === id);
		return {
			ok: false,
			message: isSample
				? `記事 ${id} は実データの記事で、書き直せません。`
				: `試作用の記事 ${id} は存在しません。`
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
	const others = [
		...(arrangementData as Arrangement[]),
		...trial.filter((article) => article.id !== id)
	];
	const built = buildArticle(id, input, others, dir);
	if (!built.ok) return built;
	writeTrialFile(
		dir,
		ARRANGEMENTS_FILE,
		trial.map((article) => (article.id === id ? built.value.article : article))
	);
	return built;
}
