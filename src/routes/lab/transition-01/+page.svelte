<script lang="ts">
	import { measureOffsets, type Replica } from '#lib/transition/replica.ts';
	import TrialPaper from '../TrialPaper.svelte';

	// PoC 01 — 紙面の完全な複製。
	// 試験用の紙面(Content Layer)と、その文字を 1 字ずつ複製した Animation Layer を、交互に切り替える。
	// 文字は動かさない。紙面と複製の仕組みは `../TrialPaper.svelte`。

	const title = '紙面の複製を確かめるための文章';
	const paragraphs = [
		'クリーム色の空間に、文字がある。その配置が変わることで、新しい紙面ができる。ここでは、まだ何も動かさない。いま見えている紙面と、文字を一字ずつ置き直した複製とを、入れ替えるだけである。',
		'見分けがつかなければ、成功だ。漢字、ひらがな、カタカナ、約物(「」『』、。・…——)、数字の 2026 年 12 月 21 日、そして英字の SvelteKit や Web Animations API を、同じ段落に混ぜてある。',
		'行の終わりで折り返す位置、字下げ、字間と行間、下線のあるリンク。どれか一つでもずれると、切り替えたときに、文字がわずかに揺れて見えるはずだ。'
	];

	let showing: 'content' | 'animation' = $state('content');
	let auto = $state(false);
	let tint = $state(false);
	// 複製を作るたびに更新する。切り替えでは変わらないので、両方の層で同じ表示になる。
	let summary = $state({ glyphs: 0, contextual: 0, maxX: 0, maxY: 0 });

	function onreplica({ layer, glyphs, contextual }: Replica) {
		summary = { glyphs: glyphs.length, contextual, ...measureOffsets(layer, glyphs) };
	}

	function toggle() {
		showing = showing === 'content' ? 'animation' : 'content';
	}

	// 0.5 秒ごとに入れ替える。差があれば、その部分がちらついて見える。
	$effect(() => {
		if (!auto) return;
		const id = setInterval(toggle, 500);
		return () => clearInterval(id);
	});

	/** 文字を打つ欄なら、キー操作を奪わない(チェックボックスは、文字を打たないので、奪ってよい)。 */
	function isTextField(target: EventTarget | null) {
		return target instanceof HTMLInputElement && target.type !== 'checkbox';
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.key !== 't' || isTextField(event.target)) return;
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

<TrialPaper {title} {paragraphs} {showing} {tint} {onreplica} />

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
</style>
