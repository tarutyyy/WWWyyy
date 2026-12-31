import { describe, expect, test, vi } from 'vitest';
import { articles, getArticle, readArticle } from './articles';

vi.mock('./site-data', async () => {
	const { fixtureSite } = await import('./test-fixtures');
	return { site: fixtureSite };
});

describe('articles', () => {
	test('2 件以上の記事がある', () => {
		expect(articles.length).toBeGreaterThanOrEqual(2);
	});

	test('記事 ID は重複しない', () => {
		const ids = articles.map((article) => article.id);
		expect(new Set(ids).size).toBe(ids.length);
	});

	test('すべての記事が、読み順どおりに解決できる', () => {
		for (const article of articles) {
			expect(readArticle(article.id)?.items).toHaveLength(article.order.length);
		}
	});

	test('同一の Node を、異なる記事から参照できる', () => {
		const ids = articles.flatMap((article) => [
			...new Set(article.skeleton.nodes.map((pin) => pin.id))
		]);
		expect(new Set(ids).size).toBeLessThan(ids.length);
	});

	test('Edge を採用している記事がある(骨格に Edge を持てる)', () => {
		expect(articles.some((article) => article.skeleton.edges.length > 0)).toBe(true);
	});

	test('繋がりの図は、既定では見せない', () => {
		expect(articles.every((article) => article.showGraph === false)).toBe(true);
	});
});

describe('getArticle / readArticle', () => {
	test('存在しない記事 ID には undefined を返す', () => {
		expect(getArticle('nothing')).toBeUndefined();
		expect(readArticle('nothing')).toBeUndefined();
	});

	test('記事のタイトルと、読み順どおりの要素を返す', () => {
		const article = readArticle('fixture-article-1');
		expect(article?.id).toBe('fixture-article-1');
		expect(article?.title).toBe('固定の記事一');
		expect(article?.items.length).toBe(2);
	});
});
