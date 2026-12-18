<script lang="ts">
	import type { Spore } from '../spore';

	type Props = {
		/** 記事構成を解決した、表示順のスポア。 */
		spores: readonly Spore[];
	};

	let { spores }: Props = $props();
</script>

<!--
	本文は `{spore.body}` でテキストとして出力する(Svelte が HTML をエスケープする)。`{@html}` は使わない。
	同じスポアが 1 つの記事に複数回現れうるので、キーには ID ではなく位置を使う。
-->
<div class="article-body">
	{#each spores as spore, index (index)}
		<p data-spore-id={spore.id}>{spore.body}</p>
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
