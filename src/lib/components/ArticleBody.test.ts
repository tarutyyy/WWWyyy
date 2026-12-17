import { render } from 'svelte/server';
import { describe, expect, test } from 'vitest';
import type { InformationCore } from '../information-core';
import ArticleBody from './ArticleBody.svelte';

function renderHtml(cores: InformationCore[]): string {
	return render(ArticleBody, { props: { cores } }).body;
}

describe('ArticleBody', () => {
	test('情報コアを、渡された順に段落として描画する', () => {
		const html = renderHtml([
			{ id: 'b', body: '二番目に書く' },
			{ id: 'a', body: '一番目に書く' }
		]);
		expect(html).toMatch(/<p data-core-id="b"[^>]*>二番目に書く<\/p>/);
		expect(html).toMatch(/<p data-core-id="a"[^>]*>一番目に書く<\/p>/);
		expect(html.indexOf('二番目に書く')).toBeLessThan(html.indexOf('一番目に書く'));
	});

	test('同じ情報コアが複数回あっても、その回数だけ描画する', () => {
		const html = renderHtml([
			{ id: 'a', body: '同じ' },
			{ id: 'a', body: '同じ' }
		]);
		expect(html.match(/<p data-core-id="a"[^>]*>同じ<\/p>/g)).toHaveLength(2);
	});

	test('HTML として解釈させず、テキストとして出力する', () => {
		const html = renderHtml([{ id: 'x', body: '<script>alert(1)</script> & <b>太字</b>' }]);
		expect(html).not.toContain('<script>');
		expect(html).not.toContain('<b>');
		expect(html).toContain('&lt;script>alert(1)&lt;/script> &amp; &lt;b>太字&lt;/b>');
	});

	test('本文の文字列を改変しない(空白や改行を含めて出力する)', () => {
		const body = '一行目\n二行目  空白二つ';
		expect(renderHtml([{ id: 'x', body }])).toContain(`>${body}</p>`);
	});

	test('情報コアが空なら、段落を出力しない', () => {
		expect(renderHtml([])).not.toContain('<p');
	});
});
