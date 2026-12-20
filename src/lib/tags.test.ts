import { describe, expect, test } from 'vitest';
import sampleNodes from './data/sample/sprig-nodes.json';
import { readTag, tags } from './tags';

describe('readTag', () => {
	test('ID・名前・タグに定義された順序の Node を返す', () => {
		const tag = tags[0];
		const result = readTag(tag.id);
		expect(result?.id).toBe(tag.id);
		expect(result?.name).toBe(tag.name);
		expect(result?.nodes.map((s) => s.id)).toEqual(tag.nodeIds);
		for (const node of result?.nodes ?? []) {
			expect(sampleNodes).toContainEqual(node);
		}
	});

	test('存在しないタグには undefined を返す', () => {
		expect(readTag('nope')).toBeUndefined();
	});
});
