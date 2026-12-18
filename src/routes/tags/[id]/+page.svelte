<script lang="ts">
	import { resolve } from '$app/paths';
	import type { ResolvedItem } from '#lib/arrangement-resolver.ts';
	import ArticleBody from '#lib/components/ArticleBody.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// タグのページは、結びつく Node を、そのまま読み順の要素として並べる。
	const items = $derived<ResolvedItem[]>(data.nodes.map((node) => ({ kind: 'node', node })));
</script>

<svelte:head>
	<title>{data.name} — WWWyyy</title>
</svelte:head>

<main class="page">
	<section>
		<h1>{data.name}</h1>
		<ArticleBody {items} />
	</section>

	<nav aria-label="戻る">
		<a href={resolve('/')}>扉ページ</a>
	</nav>
</main>

<style>
	/* 本文の欄。記事のページと同じ組みにする。 */
	.page {
		max-width: 34em;
		margin: 0 auto;
		padding: 4rem 1.5rem;
	}

	h1 {
		margin-bottom: 2.5rem;
		font-size: clamp(1.375rem, 1.2rem + 1vw, 1.75rem);
		font-weight: 500;
		letter-spacing: 0.1em;
		line-height: 1.5;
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
