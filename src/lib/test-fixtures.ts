// 単体テストだけが読む固定データ。画面にも MCP にも出ない。中身に意味はなく、形(共有する Node、複数の始点、版の違い)だけを持つ。

import type { Arrangement } from './arrangement';
import type { CombinationEdge } from './combination-edge';
import type { SprigNode } from './sprig-node';
import type { Tag } from './tag';

const author = 'tester';
const createdAt = '2026-01-01T00:00:00Z';

export const fixtureNodes: SprigNode[] = ['一つ目の本文。', '二つ目の本文。', '三つ目の本文。'].map(
	(body, index) => ({ id: `fixture-node-${index + 1}`, version: 1, body, author, createdAt })
);

const edge = (
	id: string,
	version: number,
	tail: number[],
	head: number[],
	reason: string
): CombinationEdge => ({
	id,
	version,
	tail: tail.map((n) => `fixture-node-${n}`),
	head: head.map((n) => `fixture-node-${n}`),
	predicate: '関係',
	reason,
	author,
	createdAt
});

export const fixtureEdges: CombinationEdge[] = [
	edge('fixture-edge-1', 1, [1], [2], '理由一'),
	edge('fixture-edge-2', 1, [1, 2], [3], '理由二'),
	edge('fixture-edge-2', 2, [1, 2], [3], '理由二の改訂')
];

export const fixtureTags: Tag[] = [
	{
		id: 'fixture-tag-1',
		name: '設計思想',
		aliases: ['コンセプト'],
		nodeIds: ['fixture-node-1', 'fixture-node-2']
	},
	{
		id: 'fixture-tag-2',
		name: '別の札',
		aliases: [],
		nodeIds: ['fixture-node-1', 'fixture-node-2', 'fixture-node-3']
	}
];

const article = (id: string, title: string, nodes: number[], edges: string[]): Arrangement => ({
	id,
	title,
	skeleton: {
		nodes: nodes.map((n) => ({ id: `fixture-node-${n}`, version: 1 })),
		edges: edges.map((edgeId) => ({ id: edgeId, version: 1 }))
	},
	order: nodes.map((n) => ({ kind: 'node', id: `fixture-node-${n}` })),
	showGraph: false
});

export const fixtureArrangements: Arrangement[] = [
	article('fixture-article-1', '固定の記事一', [1, 2], ['fixture-edge-1']),
	article('fixture-article-2', '固定の記事二', [3, 2], [])
];

/** `site-data.ts` を差し替えるときの 1 組。 */
export const fixtureSite = {
	nodes: fixtureNodes,
	edges: fixtureEdges,
	tags: fixtureTags,
	arrangements: fixtureArrangements
};
