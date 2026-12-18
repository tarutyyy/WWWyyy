import type { CombinationEdge } from './combination-edge';

/** テスト用の Edge を作る。版・述語・理由・著者・日時を毎回書かずに済ませる。 */
export function makeEdge(
	id: string,
	tail: string[],
	head: string[],
	version = 1,
	reason = '理由'
): CombinationEdge {
	return {
		id,
		version,
		tail,
		head,
		predicate: '考察',
		reason,
		author: 'tester',
		createdAt: '2026-12-18T00:00:00Z'
	};
}
