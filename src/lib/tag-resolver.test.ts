import { describe, expect, test } from 'vitest';
import sampleSpores from './data/spores.json';
import sampleTags from './data/tags.json';
import { createSporeLookup } from './spore-lookup';
import type { Tag } from './tag';
import {
	createTagLookup,
	createTagsBySpore,
	MissingTagSporeError,
	resolveTagSpores
} from './tag-resolver';

const lookupSpore = createSporeLookup(sampleSpores);

describe('createTagLookup', () => {
	test('ID からタグを引ける', () => {
		const lookup = createTagLookup(sampleTags);
		expect(lookup('tag-1')).toBe(sampleTags[0]);
	});

	test('未知の ID には undefined を返す', () => {
		expect(createTagLookup(sampleTags)('nope')).toBeUndefined();
	});

	test('ID が重複していると例外にする', () => {
		const tags: Tag[] = [
			{ id: 't', name: 'a', aliases: [], sporeIds: [] },
			{ id: 't', name: 'b', aliases: [], sporeIds: [] }
		];
		expect(() => createTagLookup(tags)).toThrow('タグの ID が重複しています: t');
	});
});

describe('resolveTagSpores', () => {
	test('タグに定義された順序でスポアを返す', () => {
		const tag: Tag = { id: 't', name: 'n', aliases: [], sporeIds: ['spore-3', 'spore-1'] };
		expect(resolveTagSpores(tag, lookupSpore).map((s) => s.id)).toEqual(['spore-3', 'spore-1']);
	});

	test('存在しないスポアを、すべて示して MissingTagSporeError にする', () => {
		const tag: Tag = { id: 't', name: 'n', aliases: [], sporeIds: ['x', 'spore-1', 'y'] };
		try {
			resolveTagSpores(tag, lookupSpore);
			expect.unreachable();
		} catch (error) {
			expect(error).toBeInstanceOf(MissingTagSporeError);
			expect((error as MissingTagSporeError).tagId).toBe('t');
			expect((error as MissingTagSporeError).missingIds).toEqual(['x', 'y']);
		}
	});

	test('タグもスポアも変更しない', () => {
		const tag: Tag = { id: 't', name: 'n', aliases: ['a'], sporeIds: ['spore-1'] };
		const tagBefore = structuredClone(tag);
		const sporesBefore = structuredClone(sampleSpores);
		const result = resolveTagSpores(tag, lookupSpore);
		expect(tag).toEqual(tagBefore);
		expect(sampleSpores).toEqual(sporesBefore);
		expect(result).not.toBe(tag.sporeIds);
	});
});

describe('createTagsBySpore', () => {
	test('スポアを結びつけるタグを、与えられた順序で返す', () => {
		const tagsOf = createTagsBySpore(sampleTags);
		expect(tagsOf('spore-2').map((t) => t.id)).toEqual(['tag-1', 'tag-2']);
		expect(tagsOf('spore-1').map((t) => t.id)).toEqual(['tag-1']);
	});

	test('未知のスポア ID や、どのタグにもないスポアには空配列を返す', () => {
		const tagsOf = createTagsBySpore(sampleTags);
		expect(tagsOf('nope')).toEqual([]);
		expect(createTagsBySpore([])('spore-1')).toEqual([]);
	});

	test('同じタグが同じスポアを重複して挙げても、タグは 1 度だけ返す', () => {
		const tags: Tag[] = [{ id: 't', name: 'n', aliases: [], sporeIds: ['s', 's'] }];
		expect(createTagsBySpore(tags)('s')).toHaveLength(1);
	});

	test('返した配列を変更しても、次の結果に影響しない', () => {
		const tagsOf = createTagsBySpore(sampleTags);
		tagsOf('spore-2').pop();
		expect(tagsOf('spore-2')).toHaveLength(2);
	});
});
