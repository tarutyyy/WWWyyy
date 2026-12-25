<script lang="ts">
	import '../app.css';
	import { tick } from 'svelte';
	import { onNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import favicon from '#lib/assets/favicon.svg';
	import AgentLink from '#lib/components/AgentLink.svelte';
	import { startTurn, type PageTurn } from '#lib/transition/page-turn.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	/** 試作のページ(`/lab/`)は、それぞれが自分の動きを試すので、共通の動きと、AI Agent の欄を加えない。 */
	const isLab = (routeId: string | null | undefined) => routeId?.startsWith('/lab/') ?? false;

	let sheet: HTMLElement;
	/** 動いている組み変え。Svelte の外の要素なので、リアクティブにはしない。 */
	let turn: PageTurn | undefined;

	// ページを移ると、紙面の字が、次の紙面へ組み変わる(`docs/concept.md` の「世界観: 連続する空間」)。
	onNavigate((navigation) => {
		turn?.cancel();
		turn = undefined;
		const { from, to } = navigation;
		if (from === null || to === null || from.url.href === to.url.href) return;
		if (isLab(from.route.id) || isLab(to.route.id)) return;
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const current = startTurn(sheet);
		turn = current;
		// 移動が取りやめになったり、失敗したりしたら、元に戻す
		navigation.complete.catch(() => current.cancel());
		return () => {
			// 移った後に自分で中身を足す部品(検索欄、`/compose` の紙面)が、組み終わるのを待つ
			void tick()
				.then(tick)
				.then(() => current.arrive(sheet));
		};
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<!-- 画面の大きさが変わったら、座標が合わなくなるので、組み変えをすぐに終わらせる。 -->
<svelte:window onresize={() => turn?.cancel()} />

<div bind:this={sheet} data-sheet>
	{@render children()}
	{#if !isLab(page.route.id)}
		<AgentLink />
	{/if}
</div>

<style>
	/* 組み変えている間は、紙面を隠し、その複製(字、罫線、入力欄)だけを見せる。 */
	:global(html[data-turning] [data-sheet]) {
		visibility: hidden;
	}
</style>
