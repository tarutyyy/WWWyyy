import { describe, expect, test } from 'vitest';
import type { Tag } from './tag';
import { exploreTags, relatedTags } from './tag-explore';

const tag = (id: string, name: string, sporeIds: string[], aliases: string[] = []): Tag => ({
	id,
	name,
	aliases,
	sporeIds
});

const tags = [
	tag('a', '設計', ['s1', 's2', 's3']),
	tag('b', 'スポア', ['s2', 's3']),
	tag('c', 'Svelte', ['s3']),
	tag('d', '日記', ['s9'], ['にっき'])
];

describe('relatedTags', () => {
	test('スポアを共有するタグを、共有が多い順に返し、自身と無関係なタグは含まない', () => {
		expect(relatedTags(tags, 'a').map((t) => t.id)).toEqual(['b', 'c']);
	});

	test('存在しないタグには空の配列を返す', () => {
		expect(relatedTags(tags, 'nope')).toEqual([]);
	});
});

describe('exploreTags', () => {
	test('選択だけ: 選んだタグが先頭で、関連するタグが続く', () => {
		expect(exploreTags(tags, { tagId: 'b' }).map((t) => t.id)).toEqual(['b', 'a', 'c']);
	});

	test('自由記述だけ: すべてのタグから、あいまいに検索する', () => {
		expect(exploreTags(tags, { query: 'にっき' }).map((t) => t.id)).toEqual(['d']);
		expect(exploreTags(tags, { query: 'svelt' }).map((t) => t.id)).toEqual(['c']);
	});

	test('両方: 選んだタグと関連するタグの中から検索する', () => {
		expect(exploreTags(tags, { tagId: 'a', query: 'スポア' }).map((t) => t.id)).toEqual(['b']);
		// 日記は選んだタグと無関係なので、一致しても出ない
		expect(exploreTags(tags, { tagId: 'a', query: 'にっき' })).toEqual([]);
	});

	test('どちらも空、空白だけ、存在しないタグの選択には空の配列を返す', () => {
		expect(exploreTags(tags, {})).toEqual([]);
		expect(exploreTags(tags, { tagId: '', query: '  ' })).toEqual([]);
		expect(exploreTags(tags, { tagId: 'nope' })).toEqual([]);
		expect(exploreTags(tags, { tagId: 'nope', query: 'a' })).toEqual([]);
	});

	test('入力を変更しない', () => {
		const before = structuredClone(tags);
		exploreTags(tags, { tagId: 'a', query: 'スポア' });
		expect(tags).toEqual(before);
	});
});
