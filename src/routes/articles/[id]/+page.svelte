<script lang="ts">
	import { resolve } from '$app/paths';
	import ArticleBody from '#lib/components/ArticleBody.svelte';
	import { articles } from '#lib/articles.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{data.title} — WWWyyy</title>
</svelte:head>

<main class="page">
	<article>
		<h1>{data.title}</h1>
		<ArticleBody cores={data.cores} />
	</article>

	<nav aria-label="記事の一覧">
		<ul>
			<li><a href={resolve('/')}>扉ページ</a></li>
			{#each articles as article (article.id)}
				<li>
					<a
						href={resolve('/articles/[id]', { id: article.id })}
						aria-current={article.title === data.title ? 'page' : undefined}
					>
						{article.title}
					</a>
				</li>
			{/each}
		</ul>
	</nav>
</main>

<style>
	/* 本文の欄。行長は約 34 字に抑え、画面の中央に置く。 */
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

	/* 今読んでいる記事は、下線を外して示す。 */
	a[aria-current='page'] {
		text-decoration: none;
	}
</style>
