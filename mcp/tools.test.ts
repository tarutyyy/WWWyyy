import { describe, expect, test } from 'vitest';
import sampleArticles from '../src/lib/data/sample/arrangements.json';
import type { Arrangement } from '#lib/arrangement.ts';
import { site } from '#lib/site-data.ts';
import { getArticle, listArticles, listEdges, listNodes, listTags } from './tools';

describe('listNodes', () => {
	test('各 Node の最新の版を、1 つずつ、データの順に返す', () => {
		const nodes = listNodes();
		const ids = [...new Set(site.nodes.map((node) => node.id))];
		expect(nodes.map((node) => node.id)).toEqual(ids);
		for (const node of nodes) {
			const latest = Math.max(...site.nodes.filter((n) => n.id === node.id).map((n) => n.version));
			expect(node.version).toBe(latest);
		}
	});

	test('本文を含み、結びつくタグの ID と名前が付く', () => {
		for (const node of listNodes()) {
			expect(node.body).toBe(
				site.nodes.find((n) => n.id === node.id && n.version === node.version)!.body
			);
			const expected = site.tags
				.filter((tag) => tag.nodeIds.includes(node.id))
				.map((tag) => ({ id: tag.id, name: tag.name }));
			expect(node.tags).toEqual(expected);
		}
	});

	test('呼び出しても、データは変わらない', () => {
		const before = structuredClone(site.nodes);
		listNodes();
		expect(site.nodes).toEqual(before);
	});
});

describe('listEdges', () => {
	test('すべての Edge を返し、Node を指定すると、その Node が関わるものだけを返す', () => {
		const all = listEdges();
		expect(all.map((edge) => edge.id)).toEqual([...new Set(site.edges.map((edge) => edge.id))]);
		const nodeId = all[0].tail[0];
		const related = listEdges(undefined, nodeId);
		expect(related.length).toBeGreaterThan(0);
		expect(related.every((e) => [...e.tail, ...e.head].includes(nodeId))).toBe(true);
	});
});

describe('listTags', () => {
	test('すべてのタグを、名前・別名・結びつく Node の ID つきで返す', () => {
		expect(listTags()).toEqual(
			site.tags.map(({ id, name, aliases, nodeIds }) => ({ id, name, aliases, nodeIds }))
		);
	});
});

describe('listArticles', () => {
	test('すべての記事を、読み順に、記事が固定した版つきで返す', () => {
		const articles = listArticles();
		expect(articles.map((article) => article.id)).toEqual(site.arrangements.map((a) => a.id));
		for (const article of articles) {
			const source = site.arrangements.find((a) => a.id === article.id)!;
			expect(article.title).toBe(source.title);
			const nodeItems = article.order.filter((item) => item.kind === 'node');
			expect(nodeItems.map((item) => item.id)).toEqual(
				source.order.filter((item) => item.kind === 'node').map((item) => item.id)
			);
			for (const item of nodeItems) {
				const pin = source.skeleton.nodes.find((p) => p.id === item.id)!;
				expect(item.version).toBe(pin.version);
			}
		}
	});
});

describe('getArticle', () => {
	test('骨格と図の表示を含めて、記事 1 本を返す。実データの記事は origin が sample', () => {
		const source = sampleArticles[0] as Arrangement;
		const article = getArticle(source.id)!;
		expect(article.skeleton).toEqual(source.skeleton);
		expect(article.showGraph).toBe(source.showGraph);
		expect(article.origin).toBe('sample');
		expect(article.order).toEqual(listArticles([source])[0].order);
	});

	test('試作用の印がある ID は trial、印のない ID は content。存在しない ID は undefined', () => {
		const trial = { ...(sampleArticles[0] as Arrangement), id: 'trial-article-1' };
		expect(getArticle('trial-article-1', [trial])!.origin).toBe('trial');
		expect(getArticle('article-1', [{ ...trial, id: 'article-1' }])!.origin).toBe('content');
		expect(getArticle('sample-article-999')).toBeUndefined();
	});
});
