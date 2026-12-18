import { describe, expect, test } from 'vitest';
import sampleSpores from './data/spores.json';
import { readTag, tags } from './tags';

describe('readTag', () => {
	test('ID・名前・タグに定義された順序のスポアを返す', () => {
		const tag = tags[0];
		const result = readTag(tag.id);
		expect(result?.id).toBe(tag.id);
		expect(result?.name).toBe(tag.name);
		expect(result?.spores.map((s) => s.id)).toEqual(tag.sporeIds);
		for (const spore of result?.spores ?? []) {
			expect(sampleSpores).toContainEqual(spore);
		}
	});

	test('存在しないタグには undefined を返す', () => {
		expect(readTag('nope')).toBeUndefined();
	});
});
