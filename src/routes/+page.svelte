<script lang="ts">
	import { resolve } from '$app/paths';
	import { articles } from '#lib/articles.ts';
</script>

<svelte:head>
	<title>WWWyyy</title>
	<meta name="description" content="たるてぃのウェブサイト" />
</svelte:head>

<main class="titlepage">
	<h1>WWWyyy</h1>
	<hr />
	<div class="below">
		<p class="subtitle">たるてぃのウェブサイト</p>

		<nav class="articles" aria-label="記事">
			<ul>
				{#each articles as article (article.id)}
					<li><a href={resolve('/articles/[id]', { id: article.id })}>{article.title}</a></li>
				{/each}
			</ul>
		</nav>
	</div>

	<nav aria-label="外部リンク">
		<ul>
			<li><a href="https://x.com/tarutyyy">X</a></li>
			<li><a href="https://github.com/tarutyyy">GitHub</a></li>
		</ul>
	</nav>
</main>

<style>
	/* 書籍の扉ページ。罫線を画面の縦中央に置き、その上に見出し、下にサブタイトルを置く。
	   1fr / auto / 1fr の3行にすることで、見出しとサブタイトルの高さが違っても罫線は中央に留まる。 */
	.titlepage {
		position: relative;
		min-height: 100svh;
		display: grid;
		grid-template-rows: 1fr auto 1fr;
		justify-items: center;
		padding: 0 1.5rem;
		text-align: center;
	}

	h1 {
		align-self: end;
		margin-bottom: 1.75rem;
		font-size: clamp(2.25rem, 1.5rem + 4vw, 3.75rem);
		font-weight: 500;
		letter-spacing: 0.14em;
		/* letter-spacing は文字の右側にも付くので、左に同量を足して視覚的に中央へ寄せる */
		padding-left: 0.14em;
		line-height: 1.2;
	}

	hr {
		width: min(16rem, 60vw);
		margin: 0;
		border: 0;
		border-top: 1px solid var(--ink);
	}

	/* 3 行目。サブタイトルの下に記事への入口を、控えめに置く。 */
	.below {
		align-self: start;
		margin-top: 1.75rem;
	}

	.subtitle {
		font-size: clamp(0.875rem, 0.8rem + 0.4vw, 1rem);
		letter-spacing: 0.3em;
		padding-left: 0.3em;
		line-height: 1.8;
	}

	.articles {
		margin-top: 2.5rem;
	}

	/* 外部リンクは紙面の下部に小さく置く */
	nav:not(.articles) {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 2.5rem;
	}

	ul {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.75rem 2.5rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	a {
		color: inherit;
		font-size: 0.8125rem;
		letter-spacing: 0.2em;
		text-decoration: underline;
		text-decoration-thickness: 1px;
		text-underline-offset: 0.35em;
	}
</style>
