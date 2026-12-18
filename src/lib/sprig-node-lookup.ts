import type { SprigNode } from './sprig-node';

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

/**
 * ID から Node を引く関数を作る。
 * ID が重複していると、どれを返すべきか決められないので例外にする。
 * 未知の ID には `undefined` を返す(例外にはしない)。
 */
export function createSprigNodeLookup(
	nodes: readonly SprigNode[]
): (id: string) => SprigNode | undefined {
	const duplicates = findDuplicateIds(nodes);
	if (duplicates.length > 0) {
		throw new Error(`Node の ID が重複しています: ${duplicates.join(', ')}`);
	}
	const byId = new Map(nodes.map((node) => [node.id, node]));
	return (id) => byId.get(id);
}
