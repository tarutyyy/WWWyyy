import { describe, expect, test } from 'vitest';
import sampleArticles from '../src/lib/data/arrangements.json';
import sampleNodes from '../src/lib/data/sprig-nodes.json';
import sampleTags from '../src/lib/data/tags.json';
import { listArticles, listNodes, listTags } from './tools';

describe('listNodes', () => {
	test('各 Node の最新の版を、1 つずつ、データの順に返す', () => {
		const nodes = listNodes();
		const ids = [...new Set(sampleNodes.map((node) => node.id))];
		expect(nodes.map((node) => node.id)).toEqual(ids);
		for (const node of nodes) {
			const latest = Math.max(...sampleNodes.filter((n) => n.id === node.id).map((n) => n.version));
			expect(node.version).toBe(latest);
		}
	});

	test('本文を含み、結びつくタグの ID と名前が付く', () => {
		for (const node of listNodes()) {
			expect(node.body).toBe(
				sampleNodes.find((n) => n.id === node.id && n.version === node.version)!.body
			);
			const expected = sampleTags
				.filter((tag) => tag.nodeIds.includes(node.id))
				.map((tag) => ({ id: tag.id, name: tag.name }));
			expect(node.tags).toEqual(expected);
		}
	});

	test('呼び出しても、データは変わらない', () => {
		const before = structuredClone(sampleNodes);
		listNodes();
		expect(sampleNodes).toEqual(before);
	});
});

describe('listTags', () => {
	test('すべてのタグを、名前・別名・結びつく Node の ID つきで返す', () => {
		expect(listTags()).toEqual(
			sampleTags.map(({ id, name, aliases, nodeIds }) => ({ id, name, aliases, nodeIds }))
		);
	});
});

describe('listArticles', () => {
	test('すべての記事を、読み順に、記事が固定した版つきで返す', () => {
		const articles = listArticles();
		expect(articles.map((article) => article.id)).toEqual(sampleArticles.map((a) => a.id));
		for (const article of articles) {
			const source = sampleArticles.find((a) => a.id === article.id)!;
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
