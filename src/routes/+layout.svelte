<script lang="ts">
	import '../app.css';
	import { onMount, tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { onNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { AgentNotes, setAgentNotes } from '#lib/agent-notes.svelte.ts';
	import favicon from '#lib/assets/favicon.svg';
	import AgentLink from '#lib/components/AgentLink.svelte';
	import { allPins, lookupNode } from '#lib/compose.ts';
	import { startIntro } from '#lib/transition/intro.ts';
	import { startTurn, type PageTurn } from '#lib/transition/page-turn.ts';
	import { setTurnSheet } from '#lib/transition/turn-context.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	/** 試作のページ(`/lab/`)は、それぞれが自分の動きを試すので、共通の動きと、AI Agent の欄を加えない。 */
	const isLab = (routeId: string | null | undefined) => routeId?.startsWith('/lab/') ?? false;

	setAgentNotes(new AgentNotes());

	let sheet: HTMLElement | undefined;
	/** 動いている組み変え。Svelte の外の要素なので、リアクティブにはしない。 */
	let turn: PageTurn | undefined;

	const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

	const arrive = (current: PageTurn) => {
		if (sheet === undefined) current.cancel();
		else void current.arrive(sheet);
	};

	// ページを移らずに、紙面の中身だけが変わるときも、同じように組み変える(`Paper.svelte`)。
	function turnSheet(change: () => void) {
		// すでに組み変わっている途中なら、その動きに任せる
		if (turn?.running || still() || sheet === undefined) return change();
		const current = startTurn(sheet, { keep: true });
		turn = current;
		change();
		void tick().then(() => arrive(current));
	}
	setTurnSheet((change) => {
		// 組み替えた URL を直接開いたときは、中の部品が先に動き始め、`sheet` がまだない。用意されるのを待つ
		if (sheet === undefined) void tick().then(() => turnSheet(change));
		else turnSheet(change);
	});

	// トップを直接開いたときは、活字棚から組み上がる。`static/intro.js` が、描かれる前に紙面を隠して、印を付けている。
	onMount(() => {
		void playIntro();
	});

	async function playIntro() {
		const html = document.documentElement;
		if (html.dataset.intro === undefined) return;
		// AI Agent の欄が現れ、書体が読み込まれるのを待つ(長くは待たない)
		await tick();
		await Promise.race([document.fonts.ready, new Promise((resolve) => setTimeout(resolve, 500))]);
		// 待つ間に、読者が何かを押したら、そのまま見せる
		if (html.dataset.intro === undefined || sheet === undefined) return;
		// 棚に足す字は、サイトの考えの本文から取る
		const spare = allPins.map(({ id, version }) => lookupNode(id, version)?.body ?? '').join('');
		turn = startIntro(sheet, spare);
		delete html.dataset.intro;
		arrive(turn);
	}

	// ページを移ると、紙面の字が、次の紙面へ組み変わる(`docs/concept.md` の「世界観: 連続する空間」)。
	onNavigate((navigation) => {
		turn?.cancel();
		turn = undefined;
		const { from, to } = navigation;
		if (from === null || to === null || from.url.href === to.url.href) return;
		if (isLab(from.route.id) || isLab(to.route.id)) return;
		if (still() || sheet === undefined) return;
		const target = navigation.type === 'link' ? navigation.event.target : null;
		const pressed = target instanceof Element ? (target.closest('a') ?? undefined) : undefined;
		// 同じ紙面の組み替え(URL の `?n=` が変わる)では、変わらない行を行ごと送る
		const keep = from.url.pathname === to.url.pathname;
		const current = startTurn(sheet, { pressed, keep });
		turn = current;
		// 移動が取りやめになったり、失敗したりしたら、元に戻す
		navigation.complete.catch(() => current.cancel());
		return () => {
			// 移った後に自分で中身を足す部品(検索欄、`/compose` の紙面)が、組み終わるのを待つ
			void tick()
				.then(tick)
				.then(() => arrive(current));
		};
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<!-- 画面の大きさが変わったら、座標が合わなくなるので、組み変えをすぐに終わらせる。 -->
<svelte:window onresize={() => turn?.cancel()} />

<div bind:this={sheet} data-sheet class={{ typeset: !isLab(page.route.id) }}>
	{#if page.route.id !== '/' && !isLab(page.route.id)}
		<header><a href={resolve('/')}><span class="u" data-same="site">WWWyyy</span></a></header>
	{/if}
	{@render children()}
	{#if !isLab(page.route.id)}
		<!-- AI Agent の欄は、JavaScript が動いてから現れる。紙面が後から動かないように、場所を先に取る。 -->
		<div class="agent">
			<AgentLink />
		</div>
	{/if}
</div>

<style>
	/* 短い紙面(トップ)が、1 画面に収まるように、紙面を画面の高さの縦並びにする。 */
	.typeset {
		display: flex;
		flex-direction: column;
		min-height: 100svh;
	}

	/* トップ以外の紙面の左上に、トップへ戻るサイト名を置く。固定せず、紙面と一緒に流れる。 */
	header {
		position: absolute;
		top: 18px;
		left: 24px;
		font-size: 20px;
		letter-spacing: 0.04em;
		line-height: 1.5;
	}

	header a {
		display: inline-block;
		min-height: 44px;
		color: inherit;
		text-decoration: none;
	}

	.agent {
		width: var(--column);
		min-height: 6rem;
		margin: 0 auto;
	}

	/* 組み変えている間は、紙面を隠し、その複製(字、罫線、入力欄)だけを見せる。 */
	:global(html[data-turning] [data-sheet]) {
		visibility: hidden;
	}
</style>
