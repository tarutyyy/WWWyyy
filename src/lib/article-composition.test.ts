import { describe, expect, test } from 'vitest';
import type { ArticleComposition } from './article-composition';
import sampleArticles from './data/article-compositions.json';
import sampleNodes from './data/sprig-nodes.json';
import { createSprigNodeLookup } from './sprig-node-lookup';

test('記事構成は ID・タイトル・Node ID の順序付き参照を持つ', () => {
	const article: ArticleComposition = { id: 'a', title: 'T', nodeIds: ['x', 'y'] };
	expect(article.nodeIds).toEqual(['x', 'y']);
});

// 型の拒否は実行時ではなく `pnpm run check` で検証される。
test('必須属性を欠いた値や、本文を持つ値は型チェックで拒否される', () => {
	// @ts-expect-error nodeIds がない
	const noNodeIds: ArticleComposition = { id: 'a', title: 'T' };
	// @ts-expect-error title がない
	const noTitle: ArticleComposition = { id: 'a', nodeIds: [] };
	// @ts-expect-error 記事は本文を複製して持たない
	const withBody: ArticleComposition = { id: 'a', title: 'T', nodeIds: [], body: '本文' };
	expect([noNodeIds, noTitle, withBody]).toHaveLength(3);
});

describe('サンプルの記事構成', () => {
	test('2 件以上が定義されている', () => {
		expect(sampleArticles.length).toBeGreaterThanOrEqual(2);
	});

	test('参照する Node がすべて存在する', () => {
		const lookup = createSprigNodeLookup(sampleNodes);
		for (const article of sampleArticles) {
			for (const nodeId of article.nodeIds) {
				expect(lookup(nodeId), `${article.id} が参照する ${nodeId}`).toBeDefined();
			}
		}
	});

	test('同一の Node を、異なる記事から参照できる', () => {
		const [first, second] = sampleArticles;
		const shared = first.nodeIds.filter((id) => second.nodeIds.includes(id));
		expect(shared.length).toBeGreaterThan(0);
	});
});
