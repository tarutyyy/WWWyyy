import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CombinationEdge } from '#lib/combination-edge.ts';
import { findCombinationEdgeProblems } from '#lib/combination-edge-integrity.ts';
import edgeData from '#lib/data/combination-edges.json';
import nodeData from '#lib/data/sprig-nodes.json';
import { createSprigNodeLookup, findSprigNodeProblems } from '#lib/sprig-node-lookup.ts';
import type { SprigNode } from '#lib/sprig-node.ts';
import type { Outcome } from './composition-tools.ts';

// 書き込みの試作用のデータ。実データ(`src/lib/data/*.json`)は書き換えず、別のフォルダに書く。
// 場所は、環境変数 `WWWYYY_TRIAL_DIR`(既定は、リポジトリ直下の `.trial/`。Git の管理外)。

const NODES_FILE = 'sprig-nodes.json';
const EDGES_FILE = 'combination-edges.json';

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
