import { expect, test } from 'vitest';
import type { InformationCore } from './information-core';

test('情報コアは ID と本文を持つ', () => {
	const core: InformationCore = { id: 'core-1', body: '本文' };
	expect(core.id).toBe('core-1');
	expect(core.body).toBe('本文');
});

// 型の拒否は実行時ではなく `pnpm run check` で検証される。
test('必須属性を欠いた値や、記事への所属を持つ値は型チェックで拒否される', () => {
	// @ts-expect-error body がない
	const noBody: InformationCore = { id: 'core-1' };
	// @ts-expect-error id がない
	const noId: InformationCore = { body: '本文' };
	// @ts-expect-error 情報コアは記事への所属を持たない
	const withArticle: InformationCore = { id: 'a', body: 'b', articleId: 'x' };
	expect([noBody, noId, withArticle]).toHaveLength(3);
});
