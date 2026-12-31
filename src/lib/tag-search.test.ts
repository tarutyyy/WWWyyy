import { describe, expect, test } from 'vitest';
import type { Tag } from './tag';
import { editDistance, normalize, searchTags } from './tag-search';
import { fixtureTags } from './test-fixtures';

const tag = (id: string, name: string, aliases: string[] = []): Tag => ({
	id,
	name,
	aliases,
	nodeIds: []
});

describe('normalize', () => {
	test('全角英数・大文字小文字・カタカナ・前後の空白をそろえる', () => {
		expect(normalize('  ＳｖｅｌｔｅＫｉｔ ')).toBe('sveltekit');
		expect(normalize('スポア')).toBe('すぽあ');
		expect(normalize('ｽﾎﾟｱ')).toBe('すぽあ');
	});
});

describe('editDistance', () => {
	test('挿入・削除・置換を 1 と数える', () => {
		expect(editDistance('kitten', 'sitting')).toBe(3);
		expect(editDistance('', 'abc')).toBe(3);
		expect(editDistance('abc', 'abc')).toBe(0);
	});
});

describe('searchTags', () => {
	const tags = [
		tag('1', 'スポア', ['情報の単位']),
		tag('2', 'タグクラウド', ['tag cloud']),
		tag('3', 'Svelte')
	];

	test('名前の完全一致を返す', () => {
		const [first] = searchTags(tags, 'スポア');
		expect(first.tag.id).toBe('1');
		expect(first.score).toBe(1);
	});

	test('別名にも一致し、一致した言葉を示す', () => {
		const [first] = searchTags(tags, '情報の単位');
		expect(first.tag.id).toBe('1');
		expect(first.matched).toBe('情報の単位');
	});

	test('部分一致・前方一致を返す', () => {
		expect(searchTags(tags, 'クラウド')[0].tag.id).toBe('2');
		expect(searchTags(tags, 'タグ')[0].tag.id).toBe('2');
	});

	test('ひらがな・カタカナ・大文字小文字・全角を区別しない', () => {
		expect(searchTags(tags, 'すぽあ')[0].tag.id).toBe('1');
		expect(searchTags(tags, 'SVELTE')[0].tag.id).toBe('3');
		expect(searchTags(tags, 'ｓｖｅｌｔｅ')[0].tag.id).toBe('3');
	});

	test('誤字を許す', () => {
		expect(searchTags(tags, 'Sveltr')[0].tag.id).toBe('3');
		expect(searchTags(tags, 'スポワ')[0].tag.id).toBe('1');
	});

	test('無関係な語や、誤りの多い短い語は一致しない', () => {
		expect(searchTags(tags, 'まったく関係ない')).toEqual([]);
		expect(searchTags(tags, 'すや')).toEqual([]);
	});

	test('点数の高い順に返す', () => {
		const list = [tag('part', 'ab スポア cd'), tag('exact', 'スポア'), tag('prefix', 'スポアの話')];
		expect(searchTags(list, 'スポア').map((r) => r.tag.id)).toEqual(['exact', 'prefix', 'part']);
	});

	test('同点なら、与えられた順序を保つ', () => {
		const list = [tag('b', 'あ'), tag('a', 'あ')];
		expect(searchTags(list, 'あ').map((r) => r.tag.id)).toEqual(['b', 'a']);
	});

	test('空の検索語や空白のみには、空の配列を返す', () => {
		expect(searchTags(tags, '')).toEqual([]);
		expect(searchTags(tags, '  　')).toEqual([]);
	});

	test('タグがなければ空の配列を返す', () => {
		expect(searchTags([], 'a')).toEqual([]);
	});

	test('入力を変更しない', () => {
		const before = structuredClone(tags);
		searchTags(tags, 'スポア');
		expect(tags).toEqual(before);
	});

	test('固定データのタグを検索できる', () => {
		expect(searchTags(fixtureTags, 'こんせぷと')[0].tag.id).toBe('fixture-tag-1');
		expect(searchTags(fixtureTags, '設計思想')[0].tag.id).toBe('fixture-tag-1');
	});
});
