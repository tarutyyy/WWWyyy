import { describe, expect, test } from 'vitest';
import { articles, assertUniqueArticleIds, getArticle, readArticle } from './articles';

describe('articles', () => {
	test('2 件以上の記事がある', () => {
		expect(articles.length).toBeGreaterThanOrEqual(2);
	});

	test('記事 ID は重複しない', () => {
		const ids = articles.map((article) => article.id);
		expect(new Set(ids).size).toBe(ids.length);
	});

	test('すべての記事が、スポアに解決できる', () => {
		for (const { id, sporeIds } of articles) {
			expect(readArticle(id)?.spores.map((spore) => spore.id)).toEqual(sporeIds);
		}
	});
});

describe('assertUniqueArticleIds', () => {
	test('記事 ID が重複していると例外にする', () => {
		expect(() =>
			assertUniqueArticleIds([
				{ id: 'a', title: '一つ目', sporeIds: [] },
				{ id: 'a', title: '二つ目', sporeIds: [] }
			])
		).toThrow('a');
	});

	test('重複がなければ例外にしない', () => {
		expect(() => assertUniqueArticleIds(articles)).not.toThrow();
	});
});

describe('getArticle / readArticle', () => {
	test('存在しない記事 ID には undefined を返す', () => {
		expect(getArticle('nothing')).toBeUndefined();
		expect(readArticle('nothing')).toBeUndefined();
	});

	test('記事のタイトルと、構成どおりの本文を返す', () => {
		const article = readArticle('article-1');
		expect(article?.id).toBe('article-1');
		expect(article?.title).toBe('情報と記事');
		expect(article?.spores.length).toBe(2);
	});
});
