import { describe, expect, test } from 'vitest';
import type { ArticleComposition } from './article-composition';
import sampleArticles from './data/article-compositions.json';
import sampleCores from './data/information-cores.json';
import type { InformationCore } from './information-core';
import { createInformationCoreLookup } from './information-core-lookup';
import { MissingInformationCoreError, resolveArticleComposition } from './article-resolver';

const cores: InformationCore[] = [
	{ id: 'a', body: 'A' },
	{ id: 'b', body: 'B' },
	{ id: 'c', body: 'C' }
];
const lookup = createInformationCoreLookup(cores);

describe('正常系', () => {
	test('記事構成に指定された順序で情報コアを解決する', () => {
		const article: ArticleComposition = { id: 'x', title: 'X', coreIds: ['c', 'a', 'b'] };
		expect(resolveArticleComposition(article, lookup).map((core) => core.id)).toEqual([
			'c',
			'a',
			'b'
		]);
	});

	test('同じ情報コアを複数回参照すると、その回数だけ並ぶ', () => {
		const article: ArticleComposition = { id: 'x', title: 'X', coreIds: ['a', 'b', 'a'] };
		expect(resolveArticleComposition(article, lookup).map((core) => core.id)).toEqual([
			'a',
			'b',
			'a'
		]);
	});

	test('参照が空の記事は、空の列になる', () => {
		const article: ArticleComposition = { id: 'x', title: 'X', coreIds: [] };
		expect(resolveArticleComposition(article, lookup)).toEqual([]);
	});

	test('サンプルの記事構成をすべて解決できる', () => {
		const sampleLookup = createInformationCoreLookup(sampleCores);
		for (const article of sampleArticles) {
			const resolved = resolveArticleComposition(article, sampleLookup);
			expect(resolved.map((core) => core.id)).toEqual(article.coreIds);
		}
	});
});

describe('異常系', () => {
	test('未知の情報コア ID を含むと、明示的なエラーになる', () => {
		const article: ArticleComposition = { id: 'x', title: 'X', coreIds: ['a', 'zzz'] };
		expect(() => resolveArticleComposition(article, lookup)).toThrow(MissingInformationCoreError);
	});

	test('エラーは記事 ID と、欠けた ID をすべて示す', () => {
		const article: ArticleComposition = {
			id: 'x',
			title: 'X',
			coreIds: ['p', 'a', 'q']
		};
		try {
			resolveArticleComposition(article, lookup);
			expect.unreachable('例外が投げられるはずです');
		} catch (error) {
			expect(error).toBeInstanceOf(MissingInformationCoreError);
			const missing = error as MissingInformationCoreError;
			expect(missing.articleId).toBe('x');
			expect(missing.missingIds).toEqual(['p', 'q']);
		}
	});
});

describe('入力を変更しない', () => {
	test('記事構成と情報コアを変更せず、結果の配列を変えても元に影響しない', () => {
		const frozenCores: InformationCore[] = cores.map((core) => Object.freeze({ ...core }));
		const article: ArticleComposition = Object.freeze({
			id: 'x',
			title: 'X',
			coreIds: Object.freeze(['b', 'a'])
		});
		const before = JSON.stringify({ article, frozenCores });

		const resolved = resolveArticleComposition(article, createInformationCoreLookup(frozenCores));
		resolved.reverse();

		expect(JSON.stringify({ article, frozenCores })).toBe(before);
		expect(article.coreIds).toEqual(['b', 'a']);
	});

	test('解決結果の情報コアは、元の情報コアそのものである(複製しない)', () => {
		const article: ArticleComposition = { id: 'x', title: 'X', coreIds: ['a'] };
		expect(resolveArticleComposition(article, lookup)[0]).toBe(cores[0]);
	});
});
