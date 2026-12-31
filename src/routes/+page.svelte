<script lang="ts">
	import Contents from '#lib/components/Contents.svelte';
</script>

<svelte:head>
	<title>WWWyyy</title>
	<meta name="description" content="たるてぃのウェブサイト" />
</svelte:head>

<main>
	<h1 data-same="site">WWWyyy</h1>
	<p class="subtitle">たるてぃのウェブサイト</p>
	<Contents />
</main>

<style>
	/* 名前と、短い目次だけ。画面の高さの余り(`+layout.svelte`)の中央に置く。 */
	main {
		flex: 1;
		display: flex;
		flex-direction: column;
		justify-content: center;
		width: var(--column);
		margin: 0 auto;
		padding: 40px 0;
	}

	h1 {
		margin-left: -0.03em;
		font-size: clamp(58px, 17vw, 88px);
		font-weight: 400;
		letter-spacing: 0.02em;
		line-height: 1.1;
	}

	.subtitle {
		margin: 14px 0 56px;
	}
</style>
