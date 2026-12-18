import type { SprigNode } from './sprig-node';
import { findVersionProblems } from './version-integrity';

/** 一覧のうち、複数回出現する ID を重複なく返す。Node にも記事構成にも使える。 */
export function findDuplicateIds(items: readonly { readonly id: string }[]): string[] {
	const seen = new Set<string>();
	const duplicates = new Set<string>();
	for (const { id } of items) {
		if (seen.has(id)) duplicates.add(id);
		seen.add(id);
	}
	return [...duplicates];
}

/** Node の一覧の問題を、すべて集めて返す(問題がなければ空配列)。版の重複と欠番を検出する。 */
export function findSprigNodeProblems(nodes: readonly SprigNode[]): string[] {
	return findVersionProblems(nodes, 'Node');
}

/** ID(と版)から Node を引く関数。版を省略すると最新を返し、見つからなければ `undefined`。 */
export type SprigNodeLookup = (id: string, version?: number) => SprigNode | undefined;

/**
 * ID と版から Node を引く関数を作る。
 * 一覧に問題があると、どれを返すべきか決められないので、問題をすべて示して例外にする。
 * 未知の ID や存在しない版には `undefined` を返す(例外にはしない)。
 */
export function createSprigNodeLookup(nodes: readonly SprigNode[]): SprigNodeLookup {
	const problems = findSprigNodeProblems(nodes);
	if (problems.length > 0) throw new Error(problems.join('\n'));
	const byId = new Map<string, SprigNode[]>();
	for (const node of nodes) {
		const versions = byId.get(node.id);
		if (versions === undefined) byId.set(node.id, [node]);
		else versions.push(node);
	}
	for (const versions of byId.values()) versions.sort((a, b) => a.version - b.version);
	return (id, version) => {
		const versions = byId.get(id);
		if (versions === undefined) return undefined;
		if (version === undefined) return versions[versions.length - 1];
		return versions.find((node) => node.version === version);
	};
}
