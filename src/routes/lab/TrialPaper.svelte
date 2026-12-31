<script lang="ts">
	// 文字遷移エンジンの試作ページ(`/lab/…`)で共有する紙面。
	// 記事ページと同じ部品・同じ組版で、試験用の文章を表示し(Content Layer)、
	// その文字を 1 字ずつ複製した Animation Layer を作って、どちらを見せるかを切り替える。
	// ファイル名が `+` で始まらないので、SvelteKit はこれをページとしては扱わない(部品として読み込む)。
	import { resolve } from '$app/paths';
	import { untrack } from 'svelte';
	import ArticleBody from '#lib/components/ArticleBody.svelte';
	import type { ResolvedItem } from '#lib/arrangement-resolver.ts';
	import { mountReplica, type Replica } from '#lib/transition/replica.ts';

	type Props = {
		title: string;
		/** 段落の文章。試験用で、サイトのデータではない。 */
		paragraphs: readonly string[];
		/** どちらの層を見せるか。 */
		showing: 'content' | 'animation';
		/** 確認用。複製を赤で表示する。 */
		tint?: boolean;
		/** 複製を作り直すたびに呼ばれる(前の複製は、もう文書から外れている)。文章が変わったときも作り直す。 */
		onreplica?: (replica: Replica) => void;
	};

	let { title, paragraphs, showing, tint = false, onreplica }: Props = $props();

	const items: ResolvedItem[] = $derived(paragraphs.map((text) => ({ kind: 'text', text })));

	let root: HTMLElement | undefined = $state();
	// Animation Layer の要素。Svelte の外(`document.body`)に置くので、リアクティブにはしない。
	let layer: HTMLElement | undefined;
	// 複製を作ったときの、紙面(main)の位置と大きさ。変わったら作り直す。
	let placedAt = '';

	/** 紙面の、ページの左上からの位置と大きさ。 */
	function placement(element: HTMLElement) {
		const rect = element.getBoundingClientRect();
		return [rect.left + window.scrollX, rect.top + window.scrollY, rect.width, rect.height].join();
	}

	/** 紙面の位置か大きさが、複製を作ったときと違えば、作り直す。 */
	function refresh() {
		if (root !== undefined && placement(root) !== placedAt) rebuild();
	}

	/** 大きさや位置の変化が、これだけ続けて止まってから、作り直す(ミリ秒)。 */
	const settleDelay = 200;
	let settleTimer: ReturnType<typeof setTimeout> | undefined;

	/**
	 * 大きさや位置の変化を受け取る。最初の複製はすぐに作り、その後の変化は、落ち着くまで待ってから見る。
	 * 画面の端をつまんで大きさを変えている間は、変化が続けて起きるので、そのたびには作り直さない。
	 * また、一瞬だけ大きさが変わって元に戻ったとき(e2e の、ページ全体のスクリーンショットを撮るときなど)は、
	 * 作り直さずに済む(動いている途中の組み替えを、止めずに済む)。
	 */
	function onresize() {
		if (placedAt === '') return refresh();
		clearTimeout(settleTimer);
		settleTimer = setTimeout(refresh, settleDelay);
	}

	function rebuild() {
		if (root === undefined) return;
		layer?.remove();
		placedAt = placement(root);
		const replica = mountReplica(root);
		layer = replica.layer;
		untrack(apply);
		onreplica?.(replica);
	}

	function apply() {
		// `$effect` が `showing` と `tint` の変化を追えるように、早めに戻る前に読む。
		const onAnimation = showing === 'animation';
		const tinted = tint;
		if (root === undefined || layer === undefined) return;
		// どちらの層も、組版を保ったまま、見せるか隠すかだけを切り替える。
		root.style.visibility = onAnimation ? 'hidden' : '';
		layer.style.visibility = onAnimation ? '' : 'hidden';
		layer.toggleAttribute('data-tint', tinted);
		document.documentElement.dataset.layer = showing;
	}

	// 書体の読み込みを待ってから複製する(読み込みの前後で、字形と座標が変わるため)。
	// 紙面(main)の位置か大きさが変わると、文字の座標が変わるので、作り直す。
	// - 大きさの変化は ResizeObserver で見る。`observe` を始めると最初に一度呼ばれ、それが最初の複製になる。
	// - その後の変化は、落ち着いてから見る(`onresize`)。
	// - 位置の変化は、画面の resize で見る。紙面の幅は最大 34em なので、広い画面では、画面の幅が変わっても
	//   紙面の大きさは変わらず、中央に寄せる左右の余白(位置)だけが変わる。
	// - ページ(html)の大きさの変化も見る。ページが画面より高くなってスクロールバーが出ると、画面の大きさは同じでも、
	//   ページの幅が狭まり、紙面が横にずれる(紙面の大きさは変わらないので、紙面だけを見ていると気づけない)。
	// 画面の高さだけが変わったとき(紙面の位置も大きさも同じ)は、作り直さない。
	$effect(() => {
		if (root === undefined) return;
		const target = root;
		const page = document.documentElement;
		let cancelled = false;
		const observer = new ResizeObserver(onresize);
		void document.fonts.ready.then(() => {
			if (cancelled) return;
			observer.observe(target);
			observer.observe(page);
		});
		window.addEventListener('resize', onresize);
		// スクロールバーの場所を、いつも空けておく。組み替えの途中に、ページの高さが変わってスクロールバーが出ても、
		// 紙面が横にずれないようにするため(ずれると、動いている字の行き先が合わなくなる)。
		// 試作ページの間だけ設定し、離れるときに戻す。
		const gutter = page.style.scrollbarGutter;
		page.style.scrollbarGutter = 'stable';
		return () => {
			cancelled = true;
			observer.disconnect();
			window.removeEventListener('resize', onresize);
			page.style.scrollbarGutter = gutter;
			clearTimeout(settleTimer);
			placedAt = '';
			layer?.remove();
			layer = undefined;
			target.style.visibility = '';
			delete document.documentElement.dataset.layer;
		};
	});

	// 文章が変わったら、作り直す(紙面の大きさが同じままなら、ResizeObserver は呼ばれないため)。
	// `$effect` は、DOM が新しい文章に書き換わった後に動く。最初の複製を作る前(書体の読み込み待ち)は、何もしない。
	$effect(() => {
		void title;
		void paragraphs;
		untrack(() => {
			if (placedAt !== '') rebuild();
		});
	});

	$effect(apply);
</script>

<main class="page" bind:this={root}>
	<article>
		<h1>{title}</h1>
		<ArticleBody {items} />
	</article>

	<nav aria-label="試作のリンク">
		<ul>
			<li><a href={resolve('/')}>トップページ</a></li>
			<li><a href={resolve('/compose')}>組み替えの試作</a></li>
		</ul>
	</nav>
</main>

<style>
	/* 記事ページ(`src/routes/articles/[id]/+page.svelte`)と同じ組版。罫線は除く。 */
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

	/* 確認用。Animation Layer が実際に表示されていることを、目で確かめるため。 */
	:global([data-animation-layer][data-tint] [data-glyph]) {
		color: #b3261e !important;
	}
</style>
