import { describe, expect, test } from 'vitest';
import sampleCores from './data/information-cores.json';
import type { InformationCore } from './information-core';
import { createInformationCoreLookup, findDuplicateIds } from './information-core-lookup';

const cores: InformationCore[] = [
	{ id: 'a', body: 'A' },
	{ id: 'b', body: 'B' }
];

describe('createInformationCoreLookup', () => {
	test('ID を指定すると対応する情報コアを取得できる', () => {
		const lookup = createInformationCoreLookup(cores);
		expect(lookup('a')).toEqual({ id: 'a', body: 'A' });
		expect(lookup('b')).toEqual({ id: 'b', body: 'B' });
	});

	test('未知の ID には undefined を返し、例外にしない', () => {
		const lookup = createInformationCoreLookup(cores);
		expect(lookup('unknown')).toBeUndefined();
	});

	test('ID が重複していると例外にする', () => {
		expect(() =>
			createInformationCoreLookup([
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
		expect(findDuplicateIds(cores)).toEqual([]);
	});
});

describe('サンプルデータ', () => {
	test('複数の情報コアが定義されている', () => {
		expect(sampleCores.length).toBeGreaterThan(1);
	});

	test('ID が重複していない', () => {
		expect(findDuplicateIds(sampleCores)).toEqual([]);
	});

	test('ID から取得できる', () => {
		const lookup = createInformationCoreLookup(sampleCores);
		for (const core of sampleCores) {
			expect(lookup(core.id)).toEqual(core);
		}
	});
});
