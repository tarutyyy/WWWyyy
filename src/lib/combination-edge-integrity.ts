import type { CombinationEdge } from './combination-edge';
import type { SprigNode } from './sprig-node';
import { findVersionProblems } from './version-integrity';

/**
 * Edge の一覧の問題を、すべて集めて返す(問題がなければ空配列)。
 * - 同じ ID と版の組が重複している、版が連番でない
 * - tail または head が空である
 * - 存在しない Node の ID を参照している
 * 循環(A → B → A)は、問題にしない。
 */
export function findCombinationEdgeProblems(
	edges: readonly CombinationEdge[],
	lookup: (id: string) => SprigNode | undefined
): string[] {
	const problems = findVersionProblems(edges, 'Edge');
	for (const edge of edges) {
		const name = `Edge ${edge.id} (版 ${edge.version})`;
		if (edge.tail.length === 0) problems.push(`${name}: tail が空です`);
		if (edge.head.length === 0) problems.push(`${name}: head が空です`);
		const missingIds = [...edge.tail, ...edge.head].filter(
			(nodeId) => lookup(nodeId) === undefined
		);
		if (missingIds.length > 0) {
			problems.push(
				`${name}: 存在しない Node を参照しています: ${[...new Set(missingIds)].join(', ')}`
			);
		}
	}
	return problems;
}

/** Edge の一覧が壊れていれば、見つかった問題をすべて示して例外にする。 */
export function assertCombinationEdgeIntegrity(
	edges: readonly CombinationEdge[],
	lookup: (id: string) => SprigNode | undefined
): void {
	const problems = findCombinationEdgeProblems(edges, lookup);
	if (problems.length > 0) throw new Error(problems.join('\n'));
}
