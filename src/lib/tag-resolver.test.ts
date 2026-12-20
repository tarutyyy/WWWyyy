import { describe, expect, test } from 'vitest';
import sampleNodes from './data/sample/sprig-nodes.json';
import sampleTags from './data/sample/tags.json';
import { createSprigNodeLookup } from './sprig-node-lookup';
import type { Tag } from './tag';
import {
	createTagLookup,
	createTagsByNode,
	MissingTagSprigNodeError,
	resolveTagNodes
} from './tag-resolver';

const lookupNode = createSprigNodeLookup(sampleNodes);

describe('createTagLookup', () => {
	test('ID からタグを引ける', () => {
		const lookup = createTagLookup(sampleTags);
		expect(lookup('sample-tag-1')).toBe(sampleTags[0]);
	});

	test('未知の ID には undefined を返す', () => {
		expect(createTagLookup(sampleTags)('nope')).toBeUndefined();
	});

	test('ID が重複していると例外にする', () => {
		const tags: Tag[] = [
			{ id: 't', name: 'a', aliases: [], nodeIds: [] },
			{ id: 't', name: 'b', aliases: [], nodeIds: [] }
		];
		expect(() => createTagLookup(tags)).toThrow('タグの ID が重複しています: t');
	});
});

describe('resolveTagNodes', () => {
	test('タグに定義された順序で Node を返す', () => {
		const tag: Tag = {
			id: 't',
			name: 'n',
			aliases: [],
			nodeIds: ['sample-node-3', 'sample-node-1']
		};
		expect(resolveTagNodes(tag, lookupNode).map((s) => s.id)).toEqual([
			'sample-node-3',
			'sample-node-1'
		]);
	});

	test('存在しない Node を、すべて示して MissingTagSprigNodeError にする', () => {
		const tag: Tag = { id: 't', name: 'n', aliases: [], nodeIds: ['x', 'sample-node-1', 'y'] };
		try {
			resolveTagNodes(tag, lookupNode);
			expect.unreachable();
		} catch (error) {
			expect(error).toBeInstanceOf(MissingTagSprigNodeError);
			expect((error as MissingTagSprigNodeError).tagId).toBe('t');
			expect((error as MissingTagSprigNodeError).missingIds).toEqual(['x', 'y']);
		}
	});

	test('タグも Node も変更しない', () => {
		const tag: Tag = { id: 't', name: 'n', aliases: ['a'], nodeIds: ['sample-node-1'] };
		const tagBefore = structuredClone(tag);
		const nodesBefore = structuredClone(sampleNodes);
		const result = resolveTagNodes(tag, lookupNode);
		expect(tag).toEqual(tagBefore);
		expect(sampleNodes).toEqual(nodesBefore);
		expect(result).not.toBe(tag.nodeIds);
	});
});

describe('createTagsByNode', () => {
	test('Node を結びつけるタグを、与えられた順序で返す', () => {
		const tagsOf = createTagsByNode(sampleTags);
		expect(tagsOf('sample-node-2').map((t) => t.id)).toEqual(['sample-tag-1', 'sample-tag-2']);
		expect(tagsOf('sample-node-3').map((t) => t.id)).toEqual(['sample-tag-2']);
	});

	test('未知の Node ID や、どのタグにもない Node には空配列を返す', () => {
		const tagsOf = createTagsByNode(sampleTags);
		expect(tagsOf('nope')).toEqual([]);
		expect(createTagsByNode([])('sample-node-1')).toEqual([]);
	});

	test('同じタグが同じ Node を重複して挙げても、タグは 1 度だけ返す', () => {
		const tags: Tag[] = [{ id: 't', name: 'n', aliases: [], nodeIds: ['s', 's'] }];
		expect(createTagsByNode(tags)('s')).toHaveLength(1);
	});

	test('返した配列を変更しても、次の結果に影響しない', () => {
		const tagsOf = createTagsByNode(sampleTags);
		tagsOf('sample-node-2').pop();
		expect(tagsOf('sample-node-2')).toHaveLength(2);
	});
});
