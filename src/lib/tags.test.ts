import { describe, expect, test, vi } from 'vitest';
import { readTag, tags } from './tags';
import { fixtureNodes } from './test-fixtures';

vi.mock('./site-data', async () => {
	const { fixtureSite } = await import('./test-fixtures');
	return { site: fixtureSite };
});

describe('readTag', () => {
	test('ID・名前・タグに定義された順序の Node を返す', () => {
		const tag = tags[0];
		const result = readTag(tag.id);
		expect(result?.id).toBe(tag.id);
		expect(result?.name).toBe(tag.name);
		expect(result?.nodes.map((s) => s.id)).toEqual(tag.nodeIds);
		for (const node of result?.nodes ?? []) {
			expect(fixtureNodes).toContainEqual(node);
		}
	});

	test('存在しないタグには undefined を返す', () => {
		expect(readTag('nope')).toBeUndefined();
	});
});
