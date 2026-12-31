<script lang="ts">
	import type { Replica } from '#lib/transition/replica.ts';
	import { animateGlyphs, planScatter, type ScatterTiming } from '#lib/transition/scatter.ts';
	import TrialPaper from '../TrialPaper.svelte';

	// PoC 02 — 文字の分離と移動。
	// PoC 01 の複製(Animation Layer)の字を、1 字ずつ別々の向きへ散らし、元の位置へ戻す。
	// 戻った後は、Content Layer に切り替える(見た目は変わらないはず)。紙面と複製の仕組みは `../TrialPaper.svelte`。

	const title = '文字を一字ずつ動かすための文章';
	const paragraphs = [
		'クリーム色の空間に、文字がある。その配置が変わることで、新しい紙面ができる。ここでは、文字を一字ずつ散らし、また元の場所へ戻す。どの字も、ほかの字とは関係なく、自分の向きへ動く。',
		'約物(「」『』、。・…——)、数字の 2026 年 12 月 21 日、英字の SvelteKit や Web Animations API も、同じように動く。前後の字に合わせて切り抜いた字が、ほかの字と同じように動くかも、ここで確かめる。',
		'戻ったあとの紙面が、動かす前と見分けがつかなければ、成功だ。'
	];

	/** 散らす → 止まる → 戻る、の時間(ミリ秒)。 */
	const timing: ScatterTiming = { out: 700, hold: 400, back: 900 };
	/** 字ごとの動き出しの遅れの最大(ミリ秒)。 */
	const stagger = 300;

	type Phase = 'idle' | 'moving' | 'returned';

	let showing: 'content' | 'animation' = $state('content');
	let tint = $state(false);
	let hold = $state(false);
	let phase: Phase = $state('idle');
	let glyphCount = $state(0);
	let stats: { frames: number; median: number; max: number; late: number } | undefined = $state();

	// 今の複製と、動かしている Animation。Svelte の外の要素なので、リアクティブにはしない。
	let replica: Replica | undefined;
	let animations: Animation[] = [];
	// 乱数の種。動かすたびに変える(1 回目は、いつも同じ動き)。
	let seed = 1;

	function onreplica(next: Replica) {
		// 複製を作り直したら、動いている途中のものは止める(前の複製は、もう文書から外れている)。
		for (const animation of animations) animation.cancel();
		animations = [];
		replica = next;
		glyphCount = next.glyphs.length;
		if (phase === 'moving') phase = 'idle';
	}

	async function scatter() {
		if (replica === undefined || phase === 'moving') return;
		const { layer } = replica;
		showing = 'animation';
		phase = 'moving';
		stats = undefined;

		const glyphs = [...layer.querySelectorAll<HTMLElement>('[data-glyph]')];
		const moves = planScatter(glyphs.length, {
			distance: 120,
			rotation: 25,
			stagger,
			seed: seed++
		});
		const moving = animateGlyphs(glyphs, moves, timing);
		// 下線は字と一緒に動かせない(並びごとに 1 本)ので、動いている間は消しておく。
		const total = timing.out + timing.hold + timing.back + stagger;
		const fading = [...layer.querySelectorAll<HTMLElement>('[data-decoration]')].map((line) =>
			line.animate(
				[{ opacity: 1 }, { opacity: 0, offset: 0.1 }, { opacity: 0, offset: 0.85 }, { opacity: 1 }],
				{ duration: total }
			)
		);
		animations = [...moving, ...fading];
		const intervals = measureFrames(() => phase === 'moving');

		try {
			await Promise.all(animations.map((animation) => animation.finished));
		} catch {
			return; // 途中で止めた(複製を作り直した)
		}
		phase = 'returned';
		stats = summarize(intervals);
		if (!hold) showing = 'content';
	}

	/** 動いている間の、コマとコマの間隔(ミリ秒)を記録する。 */
	function measureFrames(running: () => boolean): number[] {
		const intervals: number[] = [];
		let last: number | undefined;
		const step = (time: number) => {
			if (last !== undefined) intervals.push(time - last);
			last = time;
			if (running()) requestAnimationFrame(step);
		};
		requestAnimationFrame(step);
		return intervals;
	}

	/** 間隔の中央値の 1.5 倍を超えたコマを、遅れたコマとして数える。 */
	function summarize(intervals: readonly number[]) {
		const sorted = [...intervals].sort((a, b) => a - b);
		const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
		return {
			frames: intervals.length,
			median,
			max: sorted.at(-1) ?? 0,
			late: intervals.filter((interval) => interval > median * 1.5).length
		};
	}

	function toggle() {
		if (phase === 'moving') return;
		showing = showing === 'content' ? 'animation' : 'content';
	}

	/** 文字を打つ欄なら、キー操作を奪わない(チェックボックスは、文字を打たないので、奪ってよい)。 */
	function isTextField(target: EventTarget | null) {
		return target instanceof HTMLInputElement && target.type !== 'checkbox';
	}

	function onkeydown(event: KeyboardEvent) {
		if (isTextField(event.target)) return;
		if (event.key === 't') toggle();
		if (event.key === 's') void scatter();
	}
</script>

<svelte:window {onkeydown} />

<svelte:head>
	<title>PoC 02 文字の分離と移動 — WWWyyy</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<!-- 操作欄は、複製の対象(下の main)の外に置く。 -->
<div class="controls" data-glyphs={glyphCount} data-phase={phase}>
	<p>
		PoC 02 — 文字の分離と移動。<kbd>s</kbd> か
		<button type="button" onclick={scatter} disabled={phase === 'moving'}>散らして戻す</button>。
		<kbd>t</kbd> で、紙面と複製を入れ替える。
	</p>
	<label>
		<input type="checkbox" bind:checked={hold} /> 戻った後も、複製のまま止める(見比べ用)
	</label>
	<label><input type="checkbox" bind:checked={tint} /> 複製を赤で表示(確認用)</label>
	<p>{glyphCount} 字。</p>
</div>

<TrialPaper {title} {paragraphs} {showing} {tint} {onreplica} />

<!-- 動きの計測は、紙面の下に出す(上に出すと、行が増えたときに、紙面が押し下げられて動くため)。 -->
<p class="report">
	{#if stats}
		直前の動き: {stats.frames} コマ、間隔の中央値 {stats.median.toFixed(1)} ms、最大
		{stats.max.toFixed(1)} ms、遅れたコマ {stats.late}。
	{/if}
</p>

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

	.report {
		max-width: 34em;
		margin: 0 auto;
		padding: 0 1.5rem 2rem;
		font-size: 0.8125rem;
		line-height: 1.8;
	}
</style>
