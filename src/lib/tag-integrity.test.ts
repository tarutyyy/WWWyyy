import { describe, expect, test } from 'vitest';
import sampleSpores from './data/spores.json';
import sampleTags from './data/tags.json';
import { createSporeLookup } from './spore-lookup';
import type { Tag } from './tag';
import { assertTagIntegrity } from './tag-integrity';

const lookup = createSporeLookup(sampleSpores);

describe('assertTagIntegrity', () => {
	test('正しいタグの一覧では何も起きない', () => {
		const tags: Tag[] = [{ id: 't1', name: 'a', aliases: [], sporeIds: ['spore-1'] }];
		expect(() => assertTagIntegrity(tags, lookup)).not.toThrow();
	});

	test('タグ ID の重複を検出する', () => {
		const tags: Tag[] = [
			{ id: 't1', name: 'a', aliases: [], sporeIds: [] },
			{ id: 't1', name: 'b', aliases: [], sporeIds: [] }
		];
		expect(() => assertTagIntegrity(tags, lookup)).toThrow('タグの ID が重複しています: t1');
	});

	test('存在しないスポア ID への参照を、すべて示して検出する', () => {
		const tags: Tag[] = [
			{ id: 't1', name: 'a', aliases: [], sporeIds: ['spore-1', 'nope-1', 'nope-2'] }
		];
		expect(() => assertTagIntegrity(tags, lookup)).toThrow(
			'タグ t1 が、存在しないスポアを参照しています: nope-1, nope-2'
		);
	});

	test('重複と欠けた参照が同時にあれば、両方を報告する', () => {
		const tags: Tag[] = [
			{ id: 't1', name: 'a', aliases: [], sporeIds: ['nope'] },
			{ id: 't1', name: 'b', aliases: [], sporeIds: [] }
		];
		expect(() => assertTagIntegrity(tags, lookup)).toThrow(/重複.*\n.*存在しない/s);
	});

	test('入力を変更しない', () => {
		const tags: Tag[] = [{ id: 't1', name: 'a', aliases: ['x'], sporeIds: ['spore-1'] }];
		const before = structuredClone(tags);
		assertTagIntegrity(tags, lookup);
		expect(tags).toEqual(before);
	});
});

describe('サンプルのタグ', () => {
	test('2 件以上が定義されている', () => {
		expect(sampleTags.length).toBeGreaterThanOrEqual(2);
	});

	test('整合性の検証を通る', () => {
		expect(() => assertTagIntegrity(sampleTags, lookup)).not.toThrow();
	});

	test('同一のスポアを複数のタグが参照している', () => {
		const referencing = sampleTags.filter((tag) => tag.sporeIds.includes('spore-2'));
		expect(referencing.length).toBeGreaterThanOrEqual(2);
	});

	test('スポアの型にタグの情報が入り込んでいない', () => {
		for (const spore of sampleSpores) {
			expect(Object.keys(spore).sort()).toEqual(['body', 'id']);
		}
	});
});
