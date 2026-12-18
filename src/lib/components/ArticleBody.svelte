<script lang="ts">
	import type { SprigNode } from '../sprig-node';

	type Props = {
		/** 記事構成を解決した、表示順の Node。 */
		nodes: readonly SprigNode[];
	};

	let { nodes }: Props = $props();
</script>

<!--
	本文は `{node.body}` でテキストとして出力する(Svelte が HTML をエスケープする)。`{@html}` は使わない。
	同じ Node が 1 つの記事に複数回現れうるので、キーには ID ではなく位置を使う。
-->
<div class="article-body">
	{#each nodes as node, index (index)}
		<p data-node-id={node.id}>{node.body}</p>
	{/each}
</div>

<style>
	/* 書籍の組版を意識する。行間を広く、字間をわずかに開ける。行長は置き場所の欄が決める。 */
	.article-body {
		font-size: clamp(1rem, 0.95rem + 0.25vw, 1.0625rem);
		line-height: 2;
		letter-spacing: 0.04em;
	}

	/* 段落は空行で区切らず、字下げで示す。本文の空白と改行は、そのまま表示する。 */
	p {
		text-indent: 1em;
		white-space: pre-wrap;
		overflow-wrap: break-word;
	}
</style>
