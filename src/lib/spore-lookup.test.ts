import { describe, expect, test } from 'vitest';
import sampleSpores from './data/spores.json';
import type { Spore } from './spore';
import { createSporeLookup, findDuplicateIds } from './spore-lookup';

const spores: Spore[] = [
	{ id: 'a', body: 'A' },
	{ id: 'b', body: 'B' }
];

describe('createSporeLookup', () => {
	test('ID を指定すると対応するスポアを取得できる', () => {
		const lookup = createSporeLookup(spores);
		expect(lookup('a')).toEqual({ id: 'a', body: 'A' });
		expect(lookup('b')).toEqual({ id: 'b', body: 'B' });
	});

	test('未知の ID には undefined を返し、例外にしない', () => {
		const lookup = createSporeLookup(spores);
		expect(lookup('unknown')).toBeUndefined();
	});

	test('ID が重複していると例外にする', () => {
		expect(() =>
			createSporeLookup([
				{ id: 'a', body: 'A' },
				{ id: 'a', body: 'A2' }
			])
		).toThrow('a');
	});
});

describe('findDuplicateIds', () => {
	test('重複した ID を重複なく返す', () => {
		const duplicated = [
			{ id: 'a', body: '1' },
			{ id: 'a', body: '2' },
			{ id: 'a', body: '3' },
			{ id: 'b', body: '4' },
			{ id: 'b', body: '5' },
			{ id: 'c', body: '6' }
		];
		expect(findDuplicateIds(duplicated)).toEqual(['a', 'b']);
	});

	test('重複がなければ空配列を返す', () => {
		expect(findDuplicateIds(spores)).toEqual([]);
	});
});

describe('サンプルデータ', () => {
	test('複数のスポアが定義されている', () => {
		expect(sampleSpores.length).toBeGreaterThan(1);
	});

	test('ID が重複していない', () => {
		expect(findDuplicateIds(sampleSpores)).toEqual([]);
	});

	test('ID から取得できる', () => {
		const lookup = createSporeLookup(sampleSpores);
		for (const spore of sampleSpores) {
			expect(lookup(spore.id)).toEqual(spore);
		}
	});
});
