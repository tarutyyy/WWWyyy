<script lang="ts">
	import { resolve } from '$app/paths';
	import SearchBox from '#lib/components/SearchBox.svelte';
	import TagCloud from '#lib/components/TagCloud.svelte';
	import { articles } from '#lib/articles.ts';
	import { tags } from '#lib/tags.ts';
	import { calculateTagWeights } from '#lib/tag-weight.ts';

	const items = calculateTagWeights(tags);

	// 初めて来た人の入口。サイトの紹介の記事は、副題のすぐ下に置き、下の一覧には重ねて出さない。
	const about = articles.find((article) => article.id === 'article-1');
	const others = articles.filter((article) => article !== about);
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

		{#if about}
			<p class="entry">
				<a href={resolve('/articles/[id]', { id: about.id })}>{about.title}</a>
			</p>
		{/if}

		<div class="search"><SearchBox {tags} /></div>
		<div class="cloud"><TagCloud {items} /></div>

		<nav class="articles" aria-label="記事">
			<ul>
				{#each others as article (article.id)}
					<li><a href={resolve('/articles/[id]', { id: article.id })}>{article.title}</a></li>
				{/each}
			</ul>
		</nav>
	</div>
</main>

<style>
	/* 書籍のトップページ。罫線を画面の縦中央に置き、その上に見出し、下にサブタイトルを置く。
	   1 行目を画面の高さの半分(罫線の太さの半分を引く)に固定することで、下に並ぶものが増えて
	   画面より長くなっても、罫線は最初に見える画面の中央に留まる。 */
	.titlepage {
		position: relative;
		min-height: 100svh;
		display: grid;
		grid-template-rows: calc(50svh - 0.5px) auto 1fr;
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

	/* 3 行目。サブタイトルの下に、検索欄、タグクラウド、記事の題名の一覧を置く。 */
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

	.entry {
		margin-top: 1.25rem;
	}

	.search {
		margin-top: 2.5rem;
	}

	.cloud {
		margin-top: 2.5rem;
	}

	.articles {
		margin-top: 2.5rem;
		padding-bottom: 3rem;
	}

	.articles ul {
		display: grid;
		gap: 0.75rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.entry a,
	.articles a {
		color: inherit;
		font-size: 0.9375rem;
		letter-spacing: 0.1em;
		text-decoration: underline;
		text-decoration-thickness: 1px;
		text-underline-offset: 0.35em;
	}
</style>
