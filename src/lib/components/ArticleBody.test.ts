import { render } from 'svelte/server';
import { describe, expect, test } from 'vitest';
import type { ResolvedItem } from '../arrangement-resolver';
import { makeNode } from '../sprig-node.fixture';
import ArticleBody from './ArticleBody.svelte';

const nodeItem = (id: string, body: string): ResolvedItem => ({
	kind: 'node',
	node: makeNode(id, body)
});

function renderHtml(items: ResolvedItem[]): string {
	// Svelte が、あとで動かすために入れる目印(コメント)は、読者に見えないので除く。本文の `<` は書き換えられるので、本文は消えない
	return render(ArticleBody, { props: { items } }).body.replace(/<!--.*?-->/g, '');
}

describe('ArticleBody', () => {
	test('Node を、渡された順に段落として描画する', () => {
		const html = renderHtml([nodeItem('b', '二番目に書く'), nodeItem('a', '一番目に書く')]);
		expect(html).toMatch(/<p data-node-id="b"[^>]*>二番目に書く<\/p>/);
		expect(html).toMatch(/<p data-node-id="a"[^>]*>一番目に書く<\/p>/);
		expect(html.indexOf('二番目に書く')).toBeLessThan(html.indexOf('一番目に書く'));
	});

	test('自前の文言を、Node と同じ流れの中で、順に描画する', () => {
		const html = renderHtml([
			nodeItem('a', '前提'),
			{ kind: 'text', text: 'したがって、' },
			nodeItem('b', '結論')
		]);
		expect(html).toMatch(/<p data-text[^>]*>したがって、<\/p>/);
		expect(html.indexOf('前提')).toBeLessThan(html.indexOf('したがって、'));
		expect(html.indexOf('したがって、')).toBeLessThan(html.indexOf('結論'));
		expect(html.match(/data-node-id/g)).toHaveLength(2);
	});

	test('同じ Node が複数回あっても、その回数だけ描画する', () => {
		const html = renderHtml([nodeItem('a', '同じ'), nodeItem('a', '同じ')]);
		expect(html.match(/<p data-node-id="a"[^>]*>同じ<\/p>/g)).toHaveLength(2);
	});

	test('HTML として解釈させず、テキストとして出力する', () => {
		const html = renderHtml([
			nodeItem('x', '<script>alert(1)</script> & <b>太字</b>'),
			{ kind: 'text', text: '<i>斜体</i>' }
		]);
		expect(html).not.toContain('<script>');
		expect(html).not.toContain('<b>');
		expect(html).not.toContain('<i>');
		expect(html).toContain('&lt;script>alert(1)&lt;/script> &amp; &lt;b>太字&lt;/b>');
		expect(html).toContain('&lt;i>斜体&lt;/i>');
	});

	test('本文の文字列を改変しない(空白や改行を含めて出力する)', () => {
		const body = '一行目\n二行目  空白二つ';
		expect(renderHtml([nodeItem('x', body)])).toContain(`>${body}</p>`);
	});

	test('要素が空なら、段落を出力しない', () => {
		expect(renderHtml([])).not.toContain('<p');
	});
});
