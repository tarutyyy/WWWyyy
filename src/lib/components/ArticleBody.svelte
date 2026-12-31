<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ResolvedItem } from '../arrangement-resolver';
	import type { SprigNode } from '../sprig-node';

	type Props = {
		/** Arrangement を解決した、読み順の要素(Node と自前の文言)。 */
		items: readonly ResolvedItem[];
		/** 段落の終わりに添えるもの(組み替えの操作など)。 */
		after?: Snippet<[SprigNode]>;
		/** Node の段落の直後に置くもの(AI の補足など)。 */
		below?: Snippet<[SprigNode]>;
	};

	let { items, after, below }: Props = $props();
</script>

<!--
	本文と自前の文言は、テキストとして出力する(Svelte が HTML をエスケープする)。`{@html}` は使わない。
	同じ Node が 1 つの記事に複数回現れうるので、キーには ID ではなく位置を使う。
-->
<div class="article-body">
	{#each items as item, index (index)}
		{#if item.kind === 'node'}
			<p data-node-id={item.node.id}>{item.node.body}{@render after?.(item.node)}</p>
			{@render below?.(item.node)}
		{:else}
			<p data-text>{item.text}</p>
		{/if}
	{/each}
</div>

<style>
	/* 文字の大きさと行間は、紙面の指定(`app.css`)のまま。行長は、置き場所の柱が決める。 */

	/*
		段落は、字下げではなく、段落の間の余白で区切る(本文の中の改行と、段落の切れ目を見分けられるように)。
		本文の空白と改行は、そのまま表示し、両端を揃える。
	*/
	p {
		white-space: pre-wrap;
		overflow-wrap: break-word;
		text-align: justify;
	}

	p:not(:first-child) {
		margin-top: 2em;
	}
</style>
