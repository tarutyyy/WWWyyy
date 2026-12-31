import { expect, test } from 'vitest';
import type { SprigNode } from './sprig-node';

test('Node は ID・版・本文・著者・日時を持つ', () => {
	const node: SprigNode = {
		id: 'node-1',
		version: 1,
		body: '本文',
		author: 'tarutyyy',
		createdAt: '2026-12-18T00:00:00Z'
	};
	expect(node.id).toBe('node-1');
	expect(node.version).toBe(1);
	expect(node.body).toBe('本文');
	expect(node.author).toBe('tarutyyy');
	expect(node.createdAt).toBe('2026-12-18T00:00:00Z');
});

// 型の拒否は実行時ではなく `pnpm run check` で検証される。
test('必須属性を欠いた値や、記事への所属を持つ値は型チェックで拒否される', () => {
	// @ts-expect-error version と著者と日時がない
	const noVersion: SprigNode = { id: 'node-1', body: '本文' };
	// @ts-expect-error id がない
	const noId: SprigNode = { version: 1, body: '本文', author: 'a', createdAt: 'x' };
	const withArticle: SprigNode = {
		id: 'a',
		version: 1,
		body: 'b',
		author: 'a',
		createdAt: 'x',
		// @ts-expect-error Node は記事への所属を持たない
		articleId: 'x'
	};
	expect([noVersion, noId, withArticle]).toHaveLength(3);
});
