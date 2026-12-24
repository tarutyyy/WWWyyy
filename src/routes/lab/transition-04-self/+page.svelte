<script lang="ts">
	import type { Replica } from '#lib/transition/replica.ts';
	import { assemble, defaults } from '#lib/transition/gathering.ts';
	import { keywordMask } from '#lib/transition/match.ts';
	import TrialPaper from '../TrialPaper.svelte';
	import { keywords, texts } from '../transition-03/texts.ts';

	// 字が自分で動く。動きの本体は `gathering.ts` で、このページは、その設定を変えて見比べる。
	// 見えている範囲の字の一部が、いっせいに、それぞれ周りを見ながら席へ歩く。
	// 動く字は、文章の意味(キーワード)ではなく、字の都合で決める(`awaken`)。比べるために、キーワードでも選べる。
	// 「行頭に寄り合う」を選ぶと、着いた字は、まず行頭に寄り合って並び、その行の本文が来るときに、右端の字から順に間を空ける(`typeset.ts`)。
	// タイトルの字は、避け合わず、行の上と下に分かれて静かに入れ替わる。
	// ほかの本文は、行ごとに生成する。各行は、そこへ歩いてくる字がそろったら、ほかの行を待たずに、1 字ずつ高速に出し始める。
	// 試験用の文章とキーワードは、PoC 03 と同じ。

	const headingSelector = 'h1, h2, h3';

	let which: 'a' | 'b' = $state('a');
	let showing: 'content' | 'animation' = $state('content');
	// 初期値は、著者が見比べて選んだもの(`gathering.ts` の `defaults`)
	let avoid = $state(defaults.avoid);
	let compose = $state(defaults.compose);
	/** 動く字の決め方。'own' は、字の都合(近くに同じ形の席があり、気が向いた字)。'keywords' は、見出しとキーワード。 */
	let choice: 'own' | 'keywords' = $state('own');
	let reach = $state(defaults.reach);
	let share = $state(defaults.share * 100);
	/** 組み替えるたびに、違う集まり方をするか。 */
	let fresh = $state(true);
	let speed = $state(defaults.speed);
	let pace = $state(defaults.pace);
	let phase: 'idle' | 'moving' | 'done' = $state('idle');
	let result = $state('');

	const text = $derived(texts[which]);

	// Svelte の外の要素と Animation なので、リアクティブにはしない。
	let replica: Replica | undefined;
	let moving: HTMLElement | undefined;
	let animations: Animation[] = [];
	let pending: ((next: Replica) => void) | undefined;

	function onreplica(next: Replica) {
		replica = next;
		const start = pending;
		pending = undefined;
		if (start !== undefined) start(next);
		else if (phase === 'moving') stop('idle');
	}

	function stop(next: 'idle' | 'done') {
		for (const animation of animations) animation.cancel();
		animations = [];
		moving?.remove();
		moving = undefined;
		phase = next;
		showing = 'content';
	}

	/** 字ごとに、見出しかキーワードの字か。文章を書き換える前に呼ぶ。 */
	function keywordFlags(glyphs: Replica['glyphs']): boolean[] {
		const masks = new WeakMap<Text, boolean[]>();
		return glyphs.map(({ run, index }) => {
			if (run.element.closest(headingSelector) !== null) return true;
			let mask = masks.get(run.node);
			if (mask === undefined) {
				mask = keywordMask(run.node.data, keywords);
				masks.set(run.node, mask);
			}
			return mask[run.start + index] ?? false;
		});
	}

	function recompose() {
		if (replica === undefined || phase === 'moving') return;
		const from = replica;
		const fromMovable = keywordFlags(from.glyphs);
		const clone = from.layer.cloneNode(true) as HTMLElement;
		clone.style.visibility = '';
		document.body.appendChild(clone);
		moving = clone;
		phase = 'moving';
		pending = (to) => void run(from, fromMovable, clone, to);
		showing = 'animation';
		which = which === 'a' ? 'b' : 'a';
	}

	async function run(from: Replica, fromMovable: boolean[], clone: HTMLElement, to: Replica) {
		for (const side of ['width', 'height'] as const) {
			const size = Math.max(parseFloat(clone.style[side]), parseFloat(to.layer.style[side]));
			clone.style[side] = `${size}px`;
		}

		const gathering = assemble({ layer: clone, glyphs: from.glyphs }, to, {
			reach,
			share: share / 100,
			speed,
			pace,
			avoid,
			compose,
			seed: fresh ? undefined : 0,
			movable:
				choice === 'keywords' ? { from: fromMovable, to: keywordFlags(to.glyphs) } : undefined
		});
		animations = gathering.animations;
		const summary = `歩いた字 ${gathering.walked}、タイトルが組み上がるまで ${(gathering.headingEnd / 1000).toFixed(1)} 秒、すべて組み上がるまで ${(gathering.end / 1000).toFixed(1)} 秒。`;

		try {
			await Promise.all(animations.map((animation) => animation.finished));
		} catch {
			return; // 途中で止めた
		}
		stop('done');
		// 紙面の上の欄が伸びると、紙面がずれて複製を作り直すので、結果は終わってから書く
		result = summary;
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.key === 'r') recompose();
	}
</script>

<svelte:window {onkeydown} />

<svelte:head>
	<title>字が自分で動く — WWWyyy</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="controls" data-phase={phase}>
	<p>
		字が自分で動く。<kbd>r</kbd> か
		<button type="button" onclick={recompose} disabled={phase === 'moving'}>組み替える</button>
	</p>
	<fieldset>
		<legend>動く字</legend>
		<label>
			<input type="radio" bind:group={choice} value="own" /> 字の都合(近くに同じ形の席があり、気が向いた字)
		</label>
		<label>
			<input type="radio" bind:group={choice} value="keywords" /> 見出しとキーワード(これまで)
		</label>
	</fieldset>
	<label><input type="checkbox" bind:checked={fresh} /> 組み替えるたびに、違う集まり方をする</label>
	<label>
		席に気づく距離({reach} px)
		<input type="range" min="40" max="800" step="20" bind:value={reach} />
	</label>
	<label>
		気が向く字の割合({share} %)
		<input type="range" min="5" max="100" step="5" bind:value={share} />
	</label>
	<label>
		<input type="checkbox" bind:checked={avoid} /> ほかの字を避けて、待ったり回ったりする
	</label>
	<label>
		<input type="checkbox" bind:checked={compose} /> 行頭に寄り合ってから、間を空けて行を組む
	</label>
	<label>
		歩く速さの上限({speed} px/秒)
		<input type="range" min="80" max="800" step="20" bind:value={speed} />
	</label>
	<label>
		ほかの字が出る間隔({pace} ms)
		<input type="range" min="2" max="40" bind:value={pace} />
	</label>
	<p class="result">{result}</p>
</div>

<TrialPaper title={text.title} paragraphs={text.paragraphs} {showing} {onreplica} />

<style>
	.controls {
		max-width: 34em;
		margin: 0 auto;
		padding: 1.5rem 1.5rem 0;
		font-size: 0.8125rem;
		line-height: 1.8;
	}

	/* 結果の有無で、紙面の位置が変わらないように */
	.result {
		min-height: 3.6em;
	}

	.controls fieldset {
		margin: 0;
		padding: 0;
		border: 0;
	}

	.controls label {
		display: block;
	}

	.controls input[type='range'] {
		display: block;
		width: 100%;
		max-width: 20em;
	}

	.controls button {
		font: inherit;
	}
</style>
