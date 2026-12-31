import type { SprigNode } from './sprig-node';

/** テスト用の Node を作る。版・著者・日時を毎回書かずに済ませる。 */
export function makeNode(id: string, body: string, version = 1): SprigNode {
	return { id, version, body, author: 'tester', createdAt: '2026-12-18T00:00:00Z' };
}
