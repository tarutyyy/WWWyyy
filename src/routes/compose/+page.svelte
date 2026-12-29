<script lang="ts">
	import { resolve } from '$app/paths';
	import Paper from '#lib/components/Paper.svelte';
	import { allPins, lookupNode } from '#lib/compose.ts';
	import { resolveComposition } from '#lib/composition.ts';

	// どの記事にも属さない紙面。トップページから AI Agent が組んだときなどに使う。
	// 組み方は記事と同じで、出発点が、すべての Node であることだけが違う。
	const everything = resolveComposition(allPins, lookupNode);
	const items = everything.ok ? everything.items : [];
</script>

<svelte:head>
	<title>組み替えた紙面 — WWWyyy</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="page">
	<Paper title="組み替えた紙面" {items} path={resolve('/compose')} />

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
