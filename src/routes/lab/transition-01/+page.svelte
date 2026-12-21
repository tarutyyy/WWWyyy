<script lang="ts">
	import { resolve } from '$app/paths';
	import { untrack } from 'svelte';
	import ArticleBody from '#lib/components/ArticleBody.svelte';
	import type { ResolvedItem } from '#lib/arrangement-resolver.ts';
	import {
		captureGlyphs,
		createAnimationLayer,
		measureOffsets,
		settleAnimationLayer
	} from '#lib/transition/replica.ts';

	// PoC 01 — 紙面の完全な複製。
	// 記事ページと同じ部品・同じ組版で、試験用の文章を表示し(Content Layer)、
	// その文字を 1 字ずつ複製した Animation Layer と、交互に切り替える。文字は動かさない。
	// 試験用の文章はこのファイルに置く(サイトのデータではない)。

	const title = '紙面の複製を確かめるための文章';
	const items: ResolvedItem[] = [
		'クリーム色の空間に、文字がある。その配置が変わることで、新しい紙面ができる。ここでは、まだ何も動かさない。いま見えている紙面と、文字を一字ずつ置き直した複製とを、入れ替えるだけである。',
		'見分けがつかなければ、成功だ。漢字、ひらがな、カタカナ、約物(「」『』、。・…——)、数字の 2026 年 12 月 21 日、そして英字の SvelteKit や Web Animations API を、同じ段落に混ぜてある。',
		'行の終わりで折り返す位置、字下げ、字間と行間、下線のあるリンク。どれか一つでもずれると、切り替えたときに、文字がわずかに揺れて見えるはずだ。'
	].map((text) => ({ kind: 'text', text }));

	type Layer = 'content' | 'animation';

	let root: HTMLElement | undefined = $state();
	let showing: Layer = $state('content');
	let auto = $state(false);
	let tint = $state(false);
	// 複製を作るたびに更新する。切り替えでは変わらないので、両方の層で同じ表示になる。
	let summary = $state({ glyphs: 0, contextual: 0, maxX: 0, maxY: 0 });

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

	function rebuild() {
		if (root === undefined) return;
		layer?.remove();
		placedAt = placement(root);
		// Content Layer は、隠していても(`visibility: hidden`)組版が残るので、そのまま計測できる。
		const glyphs = captureGlyphs(root);
		layer = createAnimationLayer(glyphs);
		document.body.appendChild(layer);
		const contextual = settleAnimationLayer(layer, glyphs);
		summary = { glyphs: glyphs.length, contextual, ...measureOffsets(layer, glyphs) };
		untrack(apply);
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

	function toggle() {
		showing = showing === 'content' ? 'animation' : 'content';
	}

	// 書体の読み込みを待ってから複製する(読み込みの前後で、字形と座標が変わるため)。
	// 紙面(main)の位置か大きさが変わると、文字の座標が変わるので、作り直す。
	// - 大きさの変化は ResizeObserver で見る。`observe` を始めると最初に一度呼ばれ、それが最初の複製になる。
	// - 位置の変化は、画面の resize で見る。紙面の幅は最大 34em なので、広い画面では、画面の幅が変わっても
	//   紙面の大きさは変わらず、中央に寄せる左右の余白(位置)だけが変わる。
	// 画面の高さだけが変わったとき(紙面の位置も大きさも同じ)は、作り直さない。
	$effect(() => {
		if (root === undefined) return;
		const target = root;
		let cancelled = false;
		const observer = new ResizeObserver(refresh);
		void document.fonts.ready.then(() => {
			if (!cancelled) observer.observe(target);
		});
		window.addEventListener('resize', refresh);
		return () => {
			cancelled = true;
			observer.disconnect();
			window.removeEventListener('resize', refresh);
			placedAt = '';
			layer?.remove();
			layer = undefined;
			target.style.visibility = '';
			delete document.documentElement.dataset.layer;
		};
	});

	$effect(apply);

	// 0.5 秒ごとに入れ替える。差があれば、その部分がちらついて見える。
	$effect(() => {
		if (!auto) return;
		const id = setInterval(toggle, 500);
		return () => clearInterval(id);
	});

	function onkeydown(event: KeyboardEvent) {
		if (event.key !== 't' || event.target instanceof HTMLInputElement) return;
		toggle();
	}
</script>

<svelte:window {onkeydown} />

<svelte:head>
	<title>PoC 01 紙面の複製 — WWWyyy</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<!-- 操作欄は、複製の対象(下の main)の外に置く。切り替えても、表示は変わらない。 -->
<div class="controls" data-glyphs={summary.glyphs}>
	<p>
		PoC 01 — 紙面の複製。<kbd>t</kbd> か
		<button type="button" onclick={toggle}>入れ替える</button> で切り替え。
	</p>
	<label><input type="checkbox" bind:checked={auto} /> 自動で交互に切り替える</label>
	<label><input type="checkbox" bind:checked={tint} /> 複製を赤で表示(確認用)</label>
	<p>
		{summary.glyphs} 字(うち前後の字に合わせて切り抜いた字 {summary.contextual})。位置のずれは最大で、横
		{summary.maxX.toFixed(3)} px、縦
		{summary.maxY.toFixed(3)} px。
	</p>
</div>

<main class="page" bind:this={root}>
	<article>
		<h1>{title}</h1>
		<ArticleBody {items} />
	</article>

	<nav aria-label="試作のリンク">
		<ul>
			<li><a href={resolve('/')}>扉ページ</a></li>
			<li><a href={resolve('/compose')}>組み替えの試作</a></li>
		</ul>
	</nav>
</main>

<style>
	.controls {
		max-width: 34em;
		margin: 0 auto;
		padding: 1.5rem 1.5rem 0;
		font-size: 0.8125rem;
		line-height: 1.8;
	}

	.controls label {
		display: block;
	}

	.controls button {
		font: inherit;
	}

	/* ここから下は、記事ページ(`src/routes/articles/[id]/+page.svelte`)と同じ組版。罫線は除く。 */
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
