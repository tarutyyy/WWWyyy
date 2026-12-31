<script lang="ts">
	import { resolve } from '$app/paths';
	import Contents from './Contents.svelte';

	// 紙面の終わり。本題との間に線を 1 本引き、トップへ戻る名前と、目次を置く。
	type Props = { current?: string };

	let { current }: Props = $props();
</script>

<footer>
	<p><a href={resolve('/')}><span class="u" data-same="site">WWWyyy</span></a></p>
	<Contents {current} />
</footer>

<style>
	footer {
		margin-top: 104px;
		padding-top: 44px;
		border-top: 1px solid var(--ink);
	}

	p {
		margin-bottom: 14px;
		font-size: 30px;
		line-height: 1.4;
	}

	a {
		display: inline-block;
		min-height: 48px;
		color: inherit;
		text-decoration: none;
	}
</style>
