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
