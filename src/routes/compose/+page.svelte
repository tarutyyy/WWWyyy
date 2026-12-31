<script lang="ts">
	import { resolve } from '$app/paths';
	import Paper from '#lib/components/Paper.svelte';
	import PaperEnd from '#lib/components/PaperEnd.svelte';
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

<main class="column">
	<Paper title="組み替えた紙面" {items} path={resolve('/compose')} />

	<PaperEnd />
</main>
