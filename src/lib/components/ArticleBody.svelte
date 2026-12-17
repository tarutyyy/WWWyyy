<script lang="ts">
	import type { InformationCore } from '../information-core';

	type Props = {
		/** 記事構成を解決した、表示順の情報コア。 */
		cores: readonly InformationCore[];
	};

	let { cores }: Props = $props();
</script>

<!--
	本文は `{core.body}` でテキストとして出力する(Svelte が HTML をエスケープする)。`{@html}` は使わない。
	同じ情報コアが 1 つの記事に複数回現れうるので、キーには ID ではなく位置を使う。
-->
<div class="article-body">
	{#each cores as core, index (index)}
		<p data-core-id={core.id}>{core.body}</p>
	{/each}
</div>

<style>
	/* 書籍の組版を意識する。行長は 1 行 34 字ほどに抑え、行間を広く、字間をわずかに開ける。 */
	.article-body {
		max-width: 34em;
		margin: 0 auto;
		padding: 4rem 1.5rem;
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
