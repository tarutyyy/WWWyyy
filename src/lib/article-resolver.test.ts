import { describe, expect, test } from 'vitest';
import type { ArticleComposition } from './article-composition';
import sampleArticles from './data/article-compositions.json';
import sampleSpores from './data/spores.json';
import type { Spore } from './spore';
import { createSporeLookup } from './spore-lookup';
import { MissingSporeError, resolveArticleComposition } from './article-resolver';

const spores: Spore[] = [
	{ id: 'a', body: 'A' },
	{ id: 'b', body: 'B' },
	{ id: 'c', body: 'C' }
];
const lookup = createSporeLookup(spores);

describe('正常系', () => {
	test('記事構成に指定された順序でスポアを解決する', () => {
		const article: ArticleComposition = { id: 'x', title: 'X', sporeIds: ['c', 'a', 'b'] };
		expect(resolveArticleComposition(article, lookup).map((spore) => spore.id)).toEqual([
			'c',
			'a',
			'b'
		]);
	});

	test('同じスポアを複数回参照すると、その回数だけ並ぶ', () => {
		const article: ArticleComposition = { id: 'x', title: 'X', sporeIds: ['a', 'b', 'a'] };
		expect(resolveArticleComposition(article, lookup).map((spore) => spore.id)).toEqual([
			'a',
			'b',
			'a'
		]);
	});

	test('参照が空の記事は、空の列になる', () => {
		const article: ArticleComposition = { id: 'x', title: 'X', sporeIds: [] };
		expect(resolveArticleComposition(article, lookup)).toEqual([]);
	});

	test('サンプルの記事構成をすべて解決できる', () => {
		const sampleLookup = createSporeLookup(sampleSpores);
		for (const article of sampleArticles) {
			const resolved = resolveArticleComposition(article, sampleLookup);
			expect(resolved.map((spore) => spore.id)).toEqual(article.sporeIds);
		}
	});
});

describe('異常系', () => {
	test('未知のスポア ID を含むと、明示的なエラーになる', () => {
		const article: ArticleComposition = { id: 'x', title: 'X', sporeIds: ['a', 'zzz'] };
		expect(() => resolveArticleComposition(article, lookup)).toThrow(MissingSporeError);
	});

	test('エラーは記事 ID と、欠けた ID をすべて示す', () => {
		const article: ArticleComposition = {
			id: 'x',
			title: 'X',
			sporeIds: ['p', 'a', 'q']
		};
		try {
			resolveArticleComposition(article, lookup);
			expect.unreachable('例外が投げられるはずです');
		} catch (error) {
			expect(error).toBeInstanceOf(MissingSporeError);
			const missing = error as MissingSporeError;
			expect(missing.articleId).toBe('x');
			expect(missing.missingIds).toEqual(['p', 'q']);
		}
	});
});

describe('入力を変更しない', () => {
	test('記事構成とスポアを変更せず、結果の配列を変えても元に影響しない', () => {
		const frozenSpores: Spore[] = spores.map((spore) => Object.freeze({ ...spore }));
		const article: ArticleComposition = Object.freeze({
			id: 'x',
			title: 'X',
			sporeIds: Object.freeze(['b', 'a'])
		});
		const before = JSON.stringify({ article, frozenSpores });

		const resolved = resolveArticleComposition(article, createSporeLookup(frozenSpores));
		resolved.reverse();

		expect(JSON.stringify({ article, frozenSpores })).toBe(before);
		expect(article.sporeIds).toEqual(['b', 'a']);
	});

	test('解決結果のスポアは、元のスポアそのものである(複製しない)', () => {
		const article: ArticleComposition = { id: 'x', title: 'X', sporeIds: ['a'] };
		expect(resolveArticleComposition(article, lookup)[0]).toBe(spores[0]);
	});
});
