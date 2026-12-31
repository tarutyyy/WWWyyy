<script lang="ts">
	import { resolve } from '$app/paths';
	import type { ResolvedItem } from '#lib/arrangement-resolver.ts';
	import Paper from '#lib/components/Paper.svelte';
	import PaperEnd from '#lib/components/PaperEnd.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// タグのページは、結びつく Node を、そのまま読み順の要素として並べる。
	const items = $derived<ResolvedItem[]>(data.nodes.map((node) => ({ kind: 'node', node })));
</script>

<svelte:head>
	<title>{data.name} — WWWyyy</title>
</svelte:head>

<main class="column">
	<Paper
		title={data.name}
		{items}
		path={resolve('/tags/[id]', { id: data.id })}
		same={`tag:${data.id}`}
	/>

	<PaperEnd />
</main>
