import { describe, expect, test } from 'vitest';
import { pairSame, type MarkedGlyph } from './same';

const glyphs = (
	text: string,
	mark: string | null,
	group: string,
	state: { visible?: boolean; pressed?: boolean } = {}
): MarkedGlyph[] =>
	[...text].map((char) => ({
		text: char,
		mark,
		group,
		visible: state.visible ?? true,
		pressed: state.pressed ?? false
	}));

describe('pairSame', () => {
	test('同じ印の、同じ順番の字を組にする。印のない字は、組にしない', () => {
		const from = [...glyphs('本文', null, 'p'), ...glyphs('yyy', 'site', 'h1')];
		const to = [...glyphs('yyy', 'site', 'header'), ...glyphs('本文', null, 'p')];
		expect(pairSame(from, to)).toEqual([
			[2, 0],
			[3, 1],
			[4, 2]
		]);
	});

	test('旧に同じ印が 2 か所あるときは、押した所から歩く', () => {
		const from = [
			...glyphs('題', 'a', 'h1'),
			...glyphs('題', 'a', 'row', { pressed: true, visible: true })
		];
		expect(pairSame(from, glyphs('題', 'a', 'title'))).toEqual([[1, 0]]);
	});

	test('押していなければ、見えている所から歩く', () => {
		const from = [
			...glyphs('W', 'site', 'header', { visible: false }),
			...glyphs('W', 'site', 'f')
		];
		expect(pairSame(from, glyphs('W', 'site', 'h1'))).toEqual([[1, 0]]);
	});

	test('新の紙面で見えていない所へは、歩かせない', () => {
		const from = glyphs('題', 'a', 'h1');
		expect(pairSame(from, glyphs('題', 'a', 'row', { visible: false }))).toEqual([]);
		const to = [...glyphs('題', 'a', 'row', { visible: false }), ...glyphs('題', 'a', 'title')];
		expect(pairSame(from, to)).toEqual([[0, 1]]);
	});
});
