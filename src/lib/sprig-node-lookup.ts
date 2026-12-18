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
 * Node の一覧の問題を、すべて集めて返す(問題がなければ空配列)。
 * - 同じ ID と版の組が重複している
 * - ある ID の版が、1 から始まる連番になっていない(欠番、0 や負の数、小数)
 */
export function findSprigNodeProblems(nodes: readonly SprigNode[]): string[] {
	const problems: string[] = [];
	const versionsById = new Map<string, number[]>();
	for (const { id, version } of nodes) {
		const versions = versionsById.get(id);
		if (versions === undefined) versionsById.set(id, [version]);
		else versions.push(version);
	}
	for (const [id, versions] of versionsById) {
		const duplicated = versions.filter((v, i) => versions.indexOf(v) !== i);
		if (duplicated.length > 0) {
			problems.push(`Node ${id} の版が重複しています: ${[...new Set(duplicated)].join(', ')}`);
		}
		const sorted = [...new Set(versions)].sort((a, b) => a - b);
		if (!sorted.every((v, i) => v === i + 1)) {
			problems.push(`Node ${id} の版が、1 から始まる連番ではありません: ${sorted.join(', ')}`);
		}
	}
	return problems;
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
