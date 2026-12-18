<script lang="ts">
	import SearchBox from '#lib/components/SearchBox.svelte';
	import TagCloud from '#lib/components/TagCloud.svelte';
	import { tags } from '#lib/tags.ts';
	import { calculateTagWeights } from '#lib/tag-weight.ts';

	const items = calculateTagWeights(tags);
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

		<div class="search"><SearchBox {tags} /></div>
		<div class="cloud"><TagCloud {items} /></div>
	</div>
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

	/* 3 行目。サブタイトルの下に、検索欄とタグクラウドを置く。 */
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

	.search {
		margin-top: 2.5rem;
	}

	.cloud {
		margin-top: 2.5rem;
		padding-bottom: 3rem;
	}
</style>
