import { expect, test } from 'vitest';
import type { Tag } from './tag';

test('タグは ID・名前・別名・スポア ID の参照を持つ', () => {
	const tag: Tag = { id: 'tag-1', name: '設計', aliases: ['デザイン'], sporeIds: ['spore-1'] };
	expect(tag.name).toBe('設計');
	expect(tag.aliases).toEqual(['デザイン']);
	expect(tag.sporeIds).toEqual(['spore-1']);
});

// 型の拒否は実行時ではなく `pnpm run check` で検証される。
test('必須属性を欠いた値や、本文を持つ値は型チェックで拒否される', () => {
	// @ts-expect-error id がない
	const noId: Tag = { name: 'n', aliases: [], sporeIds: [] };
	// @ts-expect-error name がない
	const noName: Tag = { id: 't', aliases: [], sporeIds: [] };
	// @ts-expect-error aliases がない
	const noAliases: Tag = { id: 't', name: 'n', sporeIds: [] };
	// @ts-expect-error sporeIds がない
	const noSporeIds: Tag = { id: 't', name: 'n', aliases: [] };
	// @ts-expect-error タグはスポアの本文を複製して持たない
	const withBody: Tag = { id: 't', name: 'n', aliases: [], sporeIds: [], body: '本文' };
	expect([noId, noName, noAliases, noSporeIds, withBody]).toHaveLength(5);
});
