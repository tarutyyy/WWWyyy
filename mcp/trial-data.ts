import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import nodeData from '#lib/data/sprig-nodes.json';
import { findSprigNodeProblems } from '#lib/sprig-node-lookup.ts';
import type { SprigNode } from '#lib/sprig-node.ts';
import type { Outcome } from './composition-tools.ts';

// 書き込みの試作用のデータ。実データ(`src/lib/data/*.json`)は書き換えず、別のフォルダに書く。
// 場所は、環境変数 `WWWYYY_TRIAL_DIR`(既定は、リポジトリ直下の `.trial/`。Git の管理外)。

const NODES_FILE = 'sprig-nodes.json';

export function trialDir(): string {
	return (
		process.env.WWWYYY_TRIAL_DIR ?? join(dirname(fileURLToPath(import.meta.url)), '..', '.trial')
	);
}

/** 試作用の Node を読む。ファイルがなければ、空。 */
export function readTrialNodes(dir: string = trialDir()): SprigNode[] {
	let text: string;
	try {
		text = readFileSync(join(dir, NODES_FILE), 'utf-8');
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
		throw error;
	}
	return JSON.parse(text) as SprigNode[];
}

/** サンプルデータに、試作用の Node を足した一覧。 */
export function nodesWithTrial(dir: string = trialDir()): SprigNode[] {
	return [...nodeData, ...readTrialNodes(dir)];
}

/** 既存の ID(`node-数字`)の次の番号で、新しい ID を作る。 */
function nextNodeId(nodes: readonly SprigNode[]): string {
	const numbers = nodes.map((node) => /^node-(\d+)$/.exec(node.id)?.[1]).map(Number);
	return `node-${Math.max(0, ...numbers.filter((n) => !Number.isNaN(n))) + 1}`;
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
		id: nextNodeId([...nodeData, ...trial]),
		version: 1,
		body: text,
		author,
		createdAt: now()
			.toISOString()
			.replace(/\.\d{3}Z$/, 'Z')
	};
	const problems = findSprigNodeProblems([...nodeData, ...trial, node]);
	if (problems.length > 0) return { ok: false, message: problems.join('\n') };
	mkdirSync(dir, { recursive: true });
	writeFileSync(join(dir, NODES_FILE), JSON.stringify([...trial, node], null, '\t') + '\n');
	return { ok: true, value: { node } };
}
