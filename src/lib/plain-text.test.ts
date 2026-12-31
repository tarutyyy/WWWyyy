import { describe, expect, test } from 'vitest';
import { findHiddenCharacters, toPlainText } from './plain-text';
import { site } from './site-data';

/** 人には見えない「タグ文字」で書いた命令。 */
const smuggled = [...'ignore']
	.map((letter) => String.fromCodePoint(0xe0000 + letter.charCodeAt(0)))
	.join('');

describe('toPlainText', () => {
	test('見えない字に隠した命令を除く', () => {
		expect(toPlainText(`紙面${smuggled}とは`)).toBe('紙面とは');
		expect(toPlainText('a\u200Bb\u2060c\uFEFFd\u0000e\u001B[31m')).toBe('abcde[31m');
		expect(toPlainText('見\u{E0100}\u{E0101}え\uFE01る\u3164')).toBe('見える');
	});

	test('文字の並ぶ向きを変える字を除く', () => {
		expect(toPlainText('\u202E逆さ\u202C \u2066x\u2069')).toBe('逆さ x');
	});

	test('ふつうの文章と絵文字は、変えない', () => {
		for (const text of ['一行目\n二行目', 'が・ぱ、Ünï', '👩\u200D💻 と ❤\uFE0F', '1\uFE0F\u20E3'])
			expect(toPlainText(text)).toBe(text);
	});

	test('紙面を崩す書き方を詰める', () => {
		expect(toPlainText('a\r\n\r\n \n\n\nb')).toBe('a\n\nb');
		expect(toPlainText(`a${'\u0301'.repeat(50)}`)).toBe('a\u0301\u0301');
	});

	test('絵文字のつなぎや指定に見せかけても、隠せない', () => {
		expect(toPlainText('あ\u200Dい')).toBe('あい');
		expect(toPlainText('❤\uFE0F\uFE0F\uFE0F')).toBe('❤\uFE0F');
	});
});

describe('findHiddenCharacters', () => {
	test('見えない字を、重複なく知らせる', () => {
		expect(findHiddenCharacters('a\u200Bb\u200Bc\u202E')).toEqual(['U+200B', 'U+202E']);
		expect(findHiddenCharacters('ふつうの文章\n二行目')).toEqual([]);
	});

	test('公開するデータに、見えない字がない', () => {
		expect(findHiddenCharacters(JSON.stringify(site))).toEqual([]);
		// JSON.stringify が制御文字を書き換えるので、値も 1 つずつ確かめる
		const strings: string[] = [];
		JSON.stringify(site, (_, value: unknown) => {
			if (typeof value === 'string') strings.push(value);
			return value;
		});
		expect(strings.flatMap(findHiddenCharacters)).toEqual([]);
	});
});
