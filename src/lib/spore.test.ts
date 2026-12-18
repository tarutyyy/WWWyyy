import { expect, test } from 'vitest';
import type { Spore } from './spore';

test('スポアは ID と本文を持つ', () => {
	const spore: Spore = { id: 'spore-1', body: '本文' };
	expect(spore.id).toBe('spore-1');
	expect(spore.body).toBe('本文');
});

// 型の拒否は実行時ではなく `pnpm run check` で検証される。
test('必須属性を欠いた値や、記事への所属を持つ値は型チェックで拒否される', () => {
	// @ts-expect-error body がない
	const noBody: Spore = { id: 'spore-1' };
	// @ts-expect-error id がない
	const noId: Spore = { body: '本文' };
	// @ts-expect-error スポアは記事への所属を持たない
	const withArticle: Spore = { id: 'a', body: 'b', articleId: 'x' };
	expect([noBody, noId, withArticle]).toHaveLength(3);
});
