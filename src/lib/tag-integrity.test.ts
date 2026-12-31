import { describe, expect, test } from 'vitest';
import { createSprigNodeLookup } from './sprig-node-lookup';
import type { Tag } from './tag';
import { assertTagIntegrity } from './tag-integrity';
import { fixtureNodes, fixtureTags } from './test-fixtures';

const lookup = createSprigNodeLookup(fixtureNodes);

describe('assertTagIntegrity', () => {
	test('正しいタグの一覧では何も起きない', () => {
		const tags: Tag[] = [{ id: 't1', name: 'a', aliases: [], nodeIds: ['fixture-node-1'] }];
		expect(() => assertTagIntegrity(tags, lookup)).not.toThrow();
	});

	test('タグ ID の重複を検出する', () => {
		const tags: Tag[] = [
			{ id: 't1', name: 'a', aliases: [], nodeIds: [] },
			{ id: 't1', name: 'b', aliases: [], nodeIds: [] }
		];
		expect(() => assertTagIntegrity(tags, lookup)).toThrow('タグの ID が重複しています: t1');
	});

	test('存在しない Node ID への参照を、すべて示して検出する', () => {
		const tags: Tag[] = [
			{ id: 't1', name: 'a', aliases: [], nodeIds: ['fixture-node-1', 'nope-1', 'nope-2'] }
		];
		expect(() => assertTagIntegrity(tags, lookup)).toThrow(
			'タグ t1 が、存在しない Node を参照しています: nope-1, nope-2'
		);
	});

	test('重複と欠けた参照が同時にあれば、両方を報告する', () => {
		const tags: Tag[] = [
			{ id: 't1', name: 'a', aliases: [], nodeIds: ['nope'] },
			{ id: 't1', name: 'b', aliases: [], nodeIds: [] }
		];
		expect(() => assertTagIntegrity(tags, lookup)).toThrow(/重複.*\n.*存在しない/s);
	});

	test('入力を変更しない', () => {
		const tags: Tag[] = [{ id: 't1', name: 'a', aliases: ['x'], nodeIds: ['fixture-node-1'] }];
		const before = structuredClone(tags);
		assertTagIntegrity(tags, lookup);
		expect(tags).toEqual(before);
	});
});

describe('固定データのタグ', () => {
	test('2 件以上が定義されている', () => {
		expect(fixtureTags.length).toBeGreaterThanOrEqual(2);
	});

	test('整合性の検証を通る', () => {
		expect(() => assertTagIntegrity(fixtureTags, lookup)).not.toThrow();
	});

	test('同一の Node を複数のタグが参照している', () => {
		const referencing = fixtureTags.filter((tag) => tag.nodeIds.includes('fixture-node-2'));
		expect(referencing.length).toBeGreaterThanOrEqual(2);
	});

	test('Node の型にタグの情報が入り込んでいない', () => {
		for (const node of fixtureNodes) {
			expect(Object.keys(node).sort()).toEqual(['author', 'body', 'createdAt', 'id', 'version']);
		}
	});
});
