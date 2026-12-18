import { describe, expect, test } from 'vitest';
import type { ArticleComposition } from './article-composition';
import sampleArticles from './data/article-compositions.json';
import sampleSpores from './data/spores.json';
import { createSporeLookup } from './spore-lookup';

test('記事構成は ID・タイトル・スポア ID の順序付き参照を持つ', () => {
	const article: ArticleComposition = { id: 'a', title: 'T', sporeIds: ['x', 'y'] };
	expect(article.sporeIds).toEqual(['x', 'y']);
});

// 型の拒否は実行時ではなく `pnpm run check` で検証される。
test('必須属性を欠いた値や、本文を持つ値は型チェックで拒否される', () => {
	// @ts-expect-error sporeIds がない
	const noSporeIds: ArticleComposition = { id: 'a', title: 'T' };
	// @ts-expect-error title がない
	const noTitle: ArticleComposition = { id: 'a', sporeIds: [] };
	// @ts-expect-error 記事は本文を複製して持たない
	const withBody: ArticleComposition = { id: 'a', title: 'T', sporeIds: [], body: '本文' };
	expect([noSporeIds, noTitle, withBody]).toHaveLength(3);
});

describe('サンプルの記事構成', () => {
	test('2 件以上が定義されている', () => {
		expect(sampleArticles.length).toBeGreaterThanOrEqual(2);
	});

	test('参照するスポアがすべて存在する', () => {
		const lookup = createSporeLookup(sampleSpores);
		for (const article of sampleArticles) {
			for (const sporeId of article.sporeIds) {
				expect(lookup(sporeId), `${article.id} が参照する ${sporeId}`).toBeDefined();
			}
		}
	});

	test('同一のスポアを、異なる記事から参照できる', () => {
		const [first, second] = sampleArticles;
		const shared = first.sporeIds.filter((id) => second.sporeIds.includes(id));
		expect(shared.length).toBeGreaterThan(0);
	});
});
