import { expect, test } from 'vitest';
import type { Tag } from './tag';

test('タグは ID・名前・別名・Node ID の参照を持つ', () => {
	const tag: Tag = { id: 'tag-1', name: '設計', aliases: ['デザイン'], nodeIds: ['node-1'] };
	expect(tag.name).toBe('設計');
	expect(tag.aliases).toEqual(['デザイン']);
	expect(tag.nodeIds).toEqual(['node-1']);
});

// 型の拒否は実行時ではなく `pnpm run check` で検証される。
test('必須属性を欠いた値や、本文を持つ値は型チェックで拒否される', () => {
	// @ts-expect-error id がない
	const noId: Tag = { name: 'n', aliases: [], nodeIds: [] };
	// @ts-expect-error name がない
	const noName: Tag = { id: 't', aliases: [], nodeIds: [] };
	// @ts-expect-error aliases がない
	const noAliases: Tag = { id: 't', name: 'n', nodeIds: [] };
	// @ts-expect-error nodeIds がない
	const noNodeIds: Tag = { id: 't', name: 'n', aliases: [] };
	// @ts-expect-error タグは Node の本文を複製して持たない
	const withBody: Tag = { id: 't', name: 'n', aliases: [], nodeIds: [], body: '本文' };
	expect([noId, noName, noAliases, noNodeIds, withBody]).toHaveLength(5);
});
