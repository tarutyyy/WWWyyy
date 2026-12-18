import { expect, test } from 'vitest';
import type { SprigNode } from './sprig-node';

test('Node は ID と本文を持つ', () => {
	const node: SprigNode = { id: 'node-1', body: '本文' };
	expect(node.id).toBe('node-1');
	expect(node.body).toBe('本文');
});

// 型の拒否は実行時ではなく `pnpm run check` で検証される。
test('必須属性を欠いた値や、記事への所属を持つ値は型チェックで拒否される', () => {
	// @ts-expect-error body がない
	const noBody: SprigNode = { id: 'node-1' };
	// @ts-expect-error id がない
	const noId: SprigNode = { body: '本文' };
	// @ts-expect-error Node は記事への所属を持たない
	const withArticle: SprigNode = { id: 'a', body: 'b', articleId: 'x' };
	expect([noBody, noId, withArticle]).toHaveLength(3);
});
