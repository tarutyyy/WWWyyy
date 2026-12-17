import { describe, expect, test } from 'vitest';
import type { ArticleComposition } from './article-composition';
import sampleArticles from './data/article-compositions.json';
import sampleCores from './data/information-cores.json';
import { createInformationCoreLookup } from './information-core-lookup';

test('記事構成は ID・タイトル・情報コア ID の順序付き参照を持つ', () => {
	const article: ArticleComposition = { id: 'a', title: 'T', coreIds: ['x', 'y'] };
	expect(article.coreIds).toEqual(['x', 'y']);
});

// 型の拒否は実行時ではなく `pnpm run check` で検証される。
test('必須属性を欠いた値や、本文を持つ値は型チェックで拒否される', () => {
	// @ts-expect-error coreIds がない
	const noCoreIds: ArticleComposition = { id: 'a', title: 'T' };
	// @ts-expect-error title がない
	const noTitle: ArticleComposition = { id: 'a', coreIds: [] };
	// @ts-expect-error 記事は本文を複製して持たない
	const withBody: ArticleComposition = { id: 'a', title: 'T', coreIds: [], body: '本文' };
	expect([noCoreIds, noTitle, withBody]).toHaveLength(3);
});

describe('サンプルの記事構成', () => {
	test('2 件以上が定義されている', () => {
		expect(sampleArticles.length).toBeGreaterThanOrEqual(2);
	});

	test('参照する情報コアがすべて存在する', () => {
		const lookup = createInformationCoreLookup(sampleCores);
		for (const article of sampleArticles) {
			for (const coreId of article.coreIds) {
				expect(lookup(coreId), `${article.id} が参照する ${coreId}`).toBeDefined();
			}
		}
	});

	test('同一の情報コアを、異なる記事から参照できる', () => {
		const [first, second] = sampleArticles;
		const shared = first.coreIds.filter((id) => second.coreIds.includes(id));
		expect(shared.length).toBeGreaterThan(0);
	});
});
