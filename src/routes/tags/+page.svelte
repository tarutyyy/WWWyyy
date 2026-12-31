<script lang="ts">
	import PaperEnd from '#lib/components/PaperEnd.svelte';
	import SearchBox from '#lib/components/SearchBox.svelte';
	import TagCloud from '#lib/components/TagCloud.svelte';
	import { tags } from '#lib/tags.ts';
	import { calculateTagWeights } from '#lib/tag-weight.ts';

	// タグの入口。検索欄とタグクラウドを置く。
	const items = calculateTagWeights(tags);
</script>

<svelte:head>
	<title>タグ — WWWyyy</title>
</svelte:head>

<main class="column">
	<h1 class="title" data-same="tags">タグ</h1>
	{#if tags.length > 0}
		<SearchBox {tags} />
		<TagCloud {items} />
	{:else}
		<p>タグは、まだありません。</p>
	{/if}
	<PaperEnd current="tags" />
</main>
