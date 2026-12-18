import { describe, expect, test } from 'vitest';
import type { ArticleComposition } from './article-composition';
import sampleArticles from './data/article-compositions.json';
import sampleNodes from './data/sprig-nodes.json';
import type { SprigNode } from './sprig-node';
import { makeNode } from './sprig-node.fixture';
import { createSprigNodeLookup } from './sprig-node-lookup';
import { MissingSprigNodeError, resolveArticleComposition } from './article-resolver';

const nodes: SprigNode[] = [makeNode('a', 'A'), makeNode('b', 'B'), makeNode('c', 'C')];
const lookup = createSprigNodeLookup(nodes);

describe('正常系', () => {
	test('記事構成に指定された順序で Node を解決する', () => {
		const article: ArticleComposition = { id: 'x', title: 'X', nodeIds: ['c', 'a', 'b'] };
		expect(resolveArticleComposition(article, lookup).map((node) => node.id)).toEqual([
			'c',
			'a',
			'b'
		]);
	});

	test('同じ Node を複数回参照すると、その回数だけ並ぶ', () => {
		const article: ArticleComposition = { id: 'x', title: 'X', nodeIds: ['a', 'b', 'a'] };
		expect(resolveArticleComposition(article, lookup).map((node) => node.id)).toEqual([
			'a',
			'b',
			'a'
		]);
	});

	test('参照が空の記事は、空の列になる', () => {
		const article: ArticleComposition = { id: 'x', title: 'X', nodeIds: [] };
		expect(resolveArticleComposition(article, lookup)).toEqual([]);
	});

	test('サンプルの記事構成をすべて解決できる', () => {
		const sampleLookup = createSprigNodeLookup(sampleNodes);
		for (const article of sampleArticles) {
			const resolved = resolveArticleComposition(article, sampleLookup);
			expect(resolved.map((node) => node.id)).toEqual(article.nodeIds);
		}
	});
});

describe('異常系', () => {
	test('未知の Node ID を含むと、明示的なエラーになる', () => {
		const article: ArticleComposition = { id: 'x', title: 'X', nodeIds: ['a', 'zzz'] };
		expect(() => resolveArticleComposition(article, lookup)).toThrow(MissingSprigNodeError);
	});

	test('エラーは記事 ID と、欠けた ID をすべて示す', () => {
		const article: ArticleComposition = {
			id: 'x',
			title: 'X',
			nodeIds: ['p', 'a', 'q']
		};
		try {
			resolveArticleComposition(article, lookup);
			expect.unreachable('例外が投げられるはずです');
		} catch (error) {
			expect(error).toBeInstanceOf(MissingSprigNodeError);
			const missing = error as MissingSprigNodeError;
			expect(missing.articleId).toBe('x');
			expect(missing.missingIds).toEqual(['p', 'q']);
		}
	});
});

describe('入力を変更しない', () => {
	test('記事構成と Node を変更せず、結果の配列を変えても元に影響しない', () => {
		const frozenNodes: SprigNode[] = nodes.map((node) => Object.freeze({ ...node }));
		const article: ArticleComposition = Object.freeze({
			id: 'x',
			title: 'X',
			nodeIds: Object.freeze(['b', 'a'])
		});
		const before = JSON.stringify({ article, frozenNodes });

		const resolved = resolveArticleComposition(article, createSprigNodeLookup(frozenNodes));
		resolved.reverse();

		expect(JSON.stringify({ article, frozenNodes })).toBe(before);
		expect(article.nodeIds).toEqual(['b', 'a']);
	});

	test('解決結果の Node は、元の Node そのものである(複製しない)', () => {
		const article: ArticleComposition = { id: 'x', title: 'X', nodeIds: ['a'] };
		expect(resolveArticleComposition(article, lookup)[0]).toBe(nodes[0]);
	});
});
