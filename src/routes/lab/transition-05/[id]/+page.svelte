<script lang="ts">
	import { resolve } from '$app/paths';
	import ArticleBody from '#lib/components/ArticleBody.svelte';
	import type { PageProps } from './$types';

	// PoC 05 の 1 ページ。記事ページ(`src/routes/articles/[id]/+page.svelte`)と同じ組版。
	// ページを移るときの組み替えは、`../+layout.svelte` が受け持つ(紙面は `data-paper` の印で探す)。

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{data.title} — PoC 05 — WWWyyy</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="page" data-paper>
	<article>
		<h1>{data.title}</h1>
		<ArticleBody items={data.items} />
	</article>

	<nav aria-label="試作のページ">
		<ul>
			{#each data.pages as page (page.id)}
				<li>
					<a
						href={resolve('/lab/transition-05/[id]', { id: page.id })}
						aria-current={page.id === data.id ? 'page' : undefined}
					>
						{page.title}
					</a>
				</li>
			{/each}
			<li><a href={resolve('/')}>トップページ</a></li>
		</ul>
	</nav>
</main>

<style>
	/* 記事ページと同じ組版。 */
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

	ul {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem 2rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	a {
		color: inherit;
		font-size: 0.875rem;
		letter-spacing: 0.1em;
		text-decoration: underline;
		text-decoration-thickness: 1px;
		text-underline-offset: 0.35em;
	}

	a[aria-current='page'] {
		text-decoration: none;
	}
</style>
