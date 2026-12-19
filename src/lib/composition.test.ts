import { describe, expect, test } from 'vitest';
import {
	addNode,
	compositionQuery,
	compositionToArrangement,
	decodeComposition,
	encodeComposition,
	excludeNode,
	narrowByTag,
	resolveComposition
} from './composition';
import { makeNode } from './sprig-node.fixture';
import { createSprigNodeLookup } from './sprig-node-lookup';
import type { Tag } from './tag';

const lookup = createSprigNodeLookup([
	makeNode('a', 'A'),
	makeNode('a', 'A2', 2),
	makeNode('b', 'B'),
	makeNode('c', 'C')
]);
const tag = (nodeIds: string[]): Tag => ({ id: 't', name: 't', aliases: [], nodeIds });
const pins = [
	{ id: 'a', version: 1 },
	{ id: 'b', version: 1 },
	{ id: 'c', version: 1 }
];

describe('URL の文字列との往復', () => {
	test('書き出した文字列を読み取ると、同じ紙面に戻る(順序と版も保つ)', () => {
		const text = encodeComposition([
			{ id: 'c', version: 1 },
			{ id: 'a', version: 2 }
		]);
		expect(text).toBe('c@1,a@2');
		expect(decodeComposition(text)).toEqual({
			pins: [
				{ id: 'c', version: 1 },
				{ id: 'a', version: 2 }
			],
			problems: []
		});
	});

	test('空の紙面は、空の文字列になり、空の紙面に戻る', () => {
		expect(encodeComposition([])).toBe('');
		expect(decodeComposition('')).toEqual({ pins: [], problems: [] });
	});

	test('URL の問い合わせ部分では、@ とコンマを読みやすいまま残し、他の記号は符号化する', () => {
		expect(compositionQuery(pins)).toBe('n=a@1,b@1,c@1');
		expect(compositionQuery([{ id: 'x&y', version: 1 }])).toBe('n=x%26y@1');
	});

	test('読み取れない指定と重複を、すべて集めて返し、例外にしない', () => {
		const decoded = decodeComposition('a@1,zzz,b@0,a@2,c@x');
		expect(decoded.pins).toEqual([{ id: 'a', version: 1 }]);
		expect(decoded.problems).toEqual([
			'読み取れない指定です: zzz',
			'読み取れない指定です: b@0',
			'同じ Node が複数回指定されています: a',
			'読み取れない指定です: c@x'
		]);
	});
});

describe('絞る', () => {
	test('タグが結びつける Node だけを残し、順序は変えない', () => {
		expect(narrowByTag(pins, tag(['c', 'a']))).toEqual([
			{ id: 'a', version: 1 },
			{ id: 'c', version: 1 }
		]);
	});

	test('紙面にない Node は、タグが持っていても、加わらない(積であり、和ではない)', () => {
		expect(narrowByTag([{ id: 'a', version: 1 }], tag(['a', 'b']))).toEqual([
			{ id: 'a', version: 1 }
		]);
	});

	test('重ねて絞ると、両方のタグに含まれる Node だけが残る', () => {
		const once = narrowByTag(pins, tag(['a', 'b']));
		expect(narrowByTag(once, tag(['b', 'c']))).toEqual([{ id: 'b', version: 1 }]);
	});

	test('入力を変更しない', () => {
		const before = structuredClone(pins);
		narrowByTag(pins, tag(['a']));
		expect(pins).toEqual(before);
	});
});

describe('除く', () => {
	test('指定した Node だけを除き、順序は変えない', () => {
		expect(excludeNode(pins, 'b').map((pin) => pin.id)).toEqual(['a', 'c']);
	});

	test('紙面にない ID を除いても、何も変わらない', () => {
		expect(excludeNode(pins, 'zzz')).toEqual(pins);
	});
});

describe('解決', () => {
	test('紙面は Arrangement として表せ、指定した版の Node に解決される', () => {
		const arrangement = compositionToArrangement([{ id: 'a', version: 1 }]);
		expect(arrangement.skeleton.edges).toEqual([]);
		const result = resolveComposition([{ id: 'a', version: 1 }], lookup);
		expect(result.ok && result.items.map((item) => item.kind === 'node' && item.node.body)).toEqual(
			['A']
		);
	});

	test('新しい版があっても、指定した版のままになる(あとで開いても同じ紙面)', () => {
		const result = resolveComposition([{ id: 'a', version: 1 }], lookup);
		expect(result.ok && result.items[0].kind === 'node' && result.items[0].node.version).toBe(1);
	});

	test('存在しない Node と版は、すべて集めて、例外にせず返す', () => {
		const result = resolveComposition(
			[
				{ id: 'a', version: 9 },
				{ id: 'zzz', version: 1 },
				{ id: 'b', version: 1 }
			],
			lookup
		);
		expect(result).toEqual({ ok: false, missingIds: ['a', 'zzz'] });
	});
});

describe('加える', () => {
	const base = [
		{ id: 'a', version: 1 },
		{ id: 'c', version: 1 }
	];

	test('省略すると、末尾に、最新の版で足す', () => {
		expect(addNode(base, 'b', lookup)).toEqual({
			ok: true,
			pins: [...base, { id: 'b', version: 1 }]
		});
		expect(addNode([], 'a', lookup)).toEqual({ ok: true, pins: [{ id: 'a', version: 2 }] });
	});

	test('after を指定すると、その Node の直後に置く', () => {
		const result = addNode(base, 'b', lookup, 'a');
		expect(result.ok && result.pins.map((pin) => pin.id)).toEqual(['a', 'b', 'c']);
	});

	test('存在しない Node は足さず、理由を返す', () => {
		expect(addNode(base, 'zzz', lookup)).toEqual({
			ok: false,
			message: '存在しない Node です: zzz'
		});
	});

	test('すでに紙面にある Node は、足さない', () => {
		expect(addNode(base, 'a', lookup)).toEqual({
			ok: false,
			message: 'すでに紙面にある Node です: a'
		});
	});

	test('紙面にない Node の後ろには、置けない', () => {
		expect(addNode(base, 'b', lookup, 'zzz')).toEqual({
			ok: false,
			message: '紙面にない Node の後ろには置けません: zzz'
		});
	});

	test('入力を変更しない', () => {
		const before = structuredClone(base);
		addNode(base, 'b', lookup, 'a');
		expect(base).toEqual(before);
	});
});
