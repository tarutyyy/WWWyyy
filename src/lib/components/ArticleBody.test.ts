import { render } from 'svelte/server';
import { describe, expect, test } from 'vitest';
import type { SprigNode } from '../sprig-node';
import { makeNode } from '../sprig-node.fixture';
import ArticleBody from './ArticleBody.svelte';

function renderHtml(nodes: SprigNode[]): string {
	return render(ArticleBody, { props: { nodes } }).body;
}

describe('ArticleBody', () => {
	test('Node を、渡された順に段落として描画する', () => {
		const html = renderHtml([makeNode('b', '二番目に書く'), makeNode('a', '一番目に書く')]);
		expect(html).toMatch(/<p data-node-id="b"[^>]*>二番目に書く<\/p>/);
		expect(html).toMatch(/<p data-node-id="a"[^>]*>一番目に書く<\/p>/);
		expect(html.indexOf('二番目に書く')).toBeLessThan(html.indexOf('一番目に書く'));
	});

	test('同じ Node が複数回あっても、その回数だけ描画する', () => {
		const html = renderHtml([makeNode('a', '同じ'), makeNode('a', '同じ')]);
		expect(html.match(/<p data-node-id="a"[^>]*>同じ<\/p>/g)).toHaveLength(2);
	});

	test('HTML として解釈させず、テキストとして出力する', () => {
		const html = renderHtml([makeNode('x', '<script>alert(1)</script> & <b>太字</b>')]);
		expect(html).not.toContain('<script>');
		expect(html).not.toContain('<b>');
		expect(html).toContain('&lt;script>alert(1)&lt;/script> &amp; &lt;b>太字&lt;/b>');
	});

	test('本文の文字列を改変しない(空白や改行を含めて出力する)', () => {
		const body = '一行目\n二行目  空白二つ';
		expect(renderHtml([makeNode('x', body)])).toContain(`>${body}</p>`);
	});

	test('Node が空なら、段落を出力しない', () => {
		expect(renderHtml([])).not.toContain('<p');
	});
});
