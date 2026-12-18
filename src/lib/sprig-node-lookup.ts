import type { SprigNode } from './sprig-node';
import {
	createVersionedLookup,
	findVersionProblems,
	type VersionedLookup
} from './version-integrity';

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
export type SprigNodeLookup = VersionedLookup<SprigNode>;

/**
 * ID と版から Node を引く関数を作る。
 * 一覧に問題があると、どれを返すべきか決められないので、問題をすべて示して例外にする。
 * 未知の ID や存在しない版には `undefined` を返す(例外にはしない)。
 */
export function createSprigNodeLookup(nodes: readonly SprigNode[]): SprigNodeLookup {
	return createVersionedLookup(nodes, 'Node');
}
