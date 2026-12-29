<script lang="ts">
	import { resolve } from '$app/paths';
	import type { ResolvedItem } from '#lib/arrangement-resolver.ts';
	import Paper from '#lib/components/Paper.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// タグのページは、結びつく Node を、そのまま読み順の要素として並べる。
	const items = $derived<ResolvedItem[]>(data.nodes.map((node) => ({ kind: 'node', node })));
</script>

<svelte:head>
	<title>{data.name} — WWWyyy</title>
</svelte:head>

<main class="page">
	<Paper title={data.name} {items} path={resolve('/tags/[id]', { id: data.id })} />

	<nav aria-label="戻る">
		<a href={resolve('/')}>トップページ</a>
	</nav>
</main>

<style>
	/* 本文の欄。記事のページと同じ組みにする。 */
	.page {
		max-width: 34em;
		margin: 0 auto;
		padding: 4rem 1.5rem;
	}

	nav {
		margin-top: 4rem;
		padding-top: 1.5rem;
		border-top: 1px solid var(--ink);
	}

	a {
		color: inherit;
		font-size: 0.875rem;
		letter-spacing: 0.1em;
		text-decoration: underline;
		text-decoration-thickness: 1px;
		text-underline-offset: 0.35em;
	}
</style>
