<script lang="ts">
	import { resolve } from '$app/paths';
	import Paper from '#lib/components/Paper.svelte';
	import PaperEnd from '#lib/components/PaperEnd.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{data.title} — WWWyyy</title>
</svelte:head>

<main class="column">
	<Paper
		title={data.title}
		items={data.items}
		path={resolve('/articles/[id]', { id: data.id })}
		same={data.id}
	/>
	<PaperEnd current={data.id} />
</main>
