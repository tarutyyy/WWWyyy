<script lang="ts">
	import type { Replica } from '#lib/transition/replica.ts';
	import {
		animatePlan,
		glyphKey,
		keywordMask,
		planUnits,
		type Leftover,
		type Order,
		type Scope,
		type UnitKind,
		type UnitTiming
	} from '#lib/transition/match.ts';
	import TrialPaper from '../TrialPaper.svelte';
	import { keywords, texts } from './texts.ts';

	// PoC 03 — 文字の対応付け。
	// 紙面の文章を、旧(A)から新(B)へ組み替える。読む人は上から読むので、新の紙面を、上から 1 行ずつ(または 1 段落ずつ)組み上げる。
	// 各区切りの字は、まだ確定していない領域から、同じ字で、いちばん近い旧の字を取ってくる(`planUnits`)。
	// 区切りにいて使わない旧の字は、押し出して待たせるか、その場で消す(画面で選ぶ)。動きの細部は仮のもの(美しくするのは PoC 04)。
	// 比べるために、動かす字(すべて / 見出しとキーワードだけ)、字を取ってくる範囲(領域 / 対になる段落)、
	// 区切りの進め方(上から順に / すべて同時に)を切り替えられる。
	// 試験用の文章とキーワードは `./texts.ts`。
	// 紙面と複製の仕組みは `../TrialPaper.svelte`。

	/**
	 * 字の動かし方(ミリ秒)。区切り(行か段落)は、完全に順番に処理する。区切りの中では、読む順に、少しずつ重ねて動かす。
	 * 最初の区切りは、読み始める場所なので、ゆっくり組む。2 つ目からは、その倍の速さで組む。
	 */
	const firstUnit: UnitTiming = { move: 400, stagger: 30 };
	const laterUnits: UnitTiming = { move: 200, stagger: 15 };
	const timing = (index: number) => (index === 0 ? firstUnit : laterUnits);
	/** 段落ごとに組むときの、ひとまとまりと見なす要素。 */
	const blockSelector = 'h1, h2, h3, p, ul, ol, blockquote';
	/** 見出しとキーワードだけを動かすときの、見出しと見なす要素。 */
	const headingSelector = 'h1, h2, h3';

	type Movable = 'all' | 'keywords';
	/** 現れる字が、現れきるまでの時間(ミリ秒)。 */
	const appear = 200;

	type Phase = 'idle' | 'moving' | 'done';
	type Stats = {
		pairs: number;
		pushed: number;
		removed: number;
		added: number;
		unit: UnitKind;
		order: Order;
		units: number;
		/** 2 つ目の区切りまでが組み上がる時刻(e2e で、見出しが確定した後の様子を調べるため)。 */
		secondUnitEnd: number;
		total: number;
		planTime: number;
	};

	let which: 'a' | 'b' = $state('a');
	let showing: 'content' | 'animation' = $state('content');
	let tint = $state(false);
	let hold = $state(false);
	let leftover: Leftover = $state('push');
	// 最初の設定は、比べた中で、著者がいちばん良いと感じた組み合わせ(見出しとキーワードだけ・段落ごと・上から順に)。
	let unit: UnitKind = $state('block');
	let order: Order = $state('sequential');
	let scope: Scope = $state('region');
	let movable: Movable = $state('keywords');
	let phase: Phase = $state('idle');
	let glyphCount = $state(0);
	let stats: Stats | undefined = $state();

	const text = $derived(texts[which]);

	// Svelte の外の要素と Animation なので、リアクティブにはしない。
	let replica: Replica | undefined;
	/** 動かしている、旧の紙面の複製(TrialPaper の複製を写したもの)。 */
	let moving: HTMLElement | undefined;
	let animations: Animation[] = [];
	/** 文章を変えた後、新の複製ができたら呼ぶ。 */
	let pending: ((next: Replica) => void) | undefined;

	function onreplica(next: Replica) {
		replica = next;
		glyphCount = next.glyphs.length;
		const start = pending;
		pending = undefined;
		if (start !== undefined) start(next);
		// 動いている途中に、画面の大きさが変わって作り直したときは、止める(座標が合わなくなるため)。
		else if (phase === 'moving') abort();
	}

	function abort() {
		for (const animation of animations) animation.cancel();
		animations = [];
		moving?.remove();
		moving = undefined;
		phase = 'idle';
		showing = 'content';
	}

	/**
	 * 字ごとに、旧の字から動かしてよいかを決める。見出しとキーワードだけを動かすときは、見出しの字と、
	 * キーワードに含まれる字だけを動かす。テキストノードの文字列を見るので、文章を書き換える前に呼ぶ
	 * (Svelte は、文章が変わると、同じテキストノードの中身を書き換えるため)。
	 */
	function movableFlags(glyphs: Replica['glyphs']): boolean[] {
		if (movable === 'all') return glyphs.map(() => true);
		// テキストノードごとの、キーワードの位置の印(その場限りの表)
		const masks = new WeakMap<Text, boolean[]>();
		return glyphs.map((glyph) => {
			const { run } = glyph;
			if (run.element.closest(headingSelector) !== null) return true;
			let mask = masks.get(run.node);
			if (mask === undefined) {
				mask = keywordMask(run.node.data, keywords);
				masks.set(run.node, mask);
			}
			return mask[run.start + glyph.index] ?? false;
		});
	}

	function recompose() {
		if (replica === undefined || phase === 'moving') return;
		const from = replica;
		const fromMovable = movableFlags(from.glyphs);
		// 旧の複製を写して残す(TrialPaper は、文章が変わると、旧の複製を外して新しく作るため)。
		const clone = from.layer.cloneNode(true) as HTMLElement;
		clone.style.visibility = '';
		document.body.appendChild(clone);
		moving = clone;
		phase = 'moving';
		stats = undefined;
		pending = (to) => void run(from, fromMovable, clone, to);
		showing = 'animation';
		which = which === 'a' ? 'b' : 'a';
	}

	async function run(from: Replica, fromMovable: boolean[], clone: HTMLElement, to: Replica) {
		// 新の紙面の方が長いとき、旧の複製の箱の外へ動いた字が切り取られないように、箱を広げる。
		for (const side of ['width', 'height'] as const) {
			const size = Math.max(parseFloat(clone.style[side]), parseFloat(to.layer.style[side]));
			clone.style[side] = `${size}px`;
		}

		const started = performance.now();
		// 段落ごとに組むときは、字を含む要素から、段落などのまとまりを探し、番号を付ける。
		// (要素をキーにした、その場限りの表。画面の状態ではないので、リアクティブにはしない)
		const blocks = new WeakMap<Element, number>();
		let blockCount = 0;
		const blockOf = (glyph: Replica['glyphs'][number]) => {
			const element = glyph.run.element.closest(blockSelector) ?? glyph.run.element;
			if (!blocks.has(element)) blocks.set(element, blockCount++);
			return blocks.get(element);
		};
		const toPlan = (glyphs: Replica['glyphs'], flags: boolean[]) =>
			glyphs.map((glyph, index) => ({
				key: glyphKey(glyph),
				x: glyph.x,
				y: glyph.y,
				block: blockOf(glyph),
				movable: flags[index]
			}));
		const plan = planUnits(
			toPlan(from.glyphs, fromMovable),
			toPlan(to.glyphs, movableFlags(to.glyphs)),
			{ unit, leftover, order, scope, timing, appear }
		);
		const planTime = performance.now() - started;

		animations = animatePlan({ layer: clone, glyphs: from.glyphs }, to, plan);
		stats = {
			pairs: plan.pairs.length,
			pushed: plan.pushed,
			removed: plan.removed.length,
			added: plan.added.length,
			unit,
			order,
			units: plan.units.length,
			secondUnitEnd: plan.units[1]?.end ?? plan.total,
			total: plan.total,
			planTime
		};

		try {
			await Promise.all(animations.map((animation) => animation.finished));
		} catch {
			return; // 途中で止めた
		}
		// 動いてきた字の代わりに、新の複製の字を見せる(同じ位置にあるので、見た目は変わらないはず)。
		clone.remove();
		moving = undefined;
		for (const animation of animations) animation.cancel();
		animations = [];
		phase = 'done';
		if (!hold) showing = 'content';
	}

	function toggle() {
		if (phase === 'moving') return;
		showing = showing === 'content' ? 'animation' : 'content';
	}

	/** 文字を打つ欄なら、キー操作を奪わない(チェックボックスとラジオボタンは、文字を打たないので、奪ってよい)。 */
	function isTextField(target: EventTarget | null) {
		return target instanceof HTMLInputElement && !['checkbox', 'radio'].includes(target.type);
	}

	function onkeydown(event: KeyboardEvent) {
		if (isTextField(event.target)) return;
		if (event.key === 't') toggle();
		if (event.key === 'r') recompose();
	}
</script>

<svelte:window {onkeydown} />

<svelte:head>
	<title>PoC 03 文字の対応付け — WWWyyy</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<!-- 操作欄は、複製の対象(下の main)の外に置く。 -->
<div class="controls" data-glyphs={glyphCount} data-phase={phase} data-text={which}>
	<p>
		PoC 03 — 文字の対応付け。<kbd>r</kbd> か
		<button type="button" onclick={recompose} disabled={phase === 'moving'}>組み替える</button>
		(いまは文章 {which === 'a' ? 'A' : 'B'})。<kbd>t</kbd> で、紙面と複製を入れ替える。
	</p>
	<fieldset disabled={phase === 'moving'}>
		<legend>動かす字</legend>
		<label><input type="radio" bind:group={movable} value="all" /> すべての字</label>
		<label>
			<input type="radio" bind:group={movable} value="keywords" /> 見出しとキーワードだけ(ほかの字は、消して現す)
		</label>
	</fieldset>
	<fieldset disabled={phase === 'moving'}>
		<legend>字を取ってくる範囲</legend>
		<label>
			<input type="radio" bind:group={scope} value="region" /> まだ組んでいない領域のどこからでも
		</label>
		<label>
			<input type="radio" bind:group={scope} value="block" /> 対になる旧の段落からだけ(共通の字がいちばん多い段落)
		</label>
	</fieldset>
	<fieldset disabled={phase === 'moving'}>
		<legend>区切りの進め方</legend>
		<label><input type="radio" bind:group={order} value="sequential" /> 上から順に</label>
		<label><input type="radio" bind:group={order} value="parallel" /> すべて同時に</label>
	</fieldset>
	<fieldset disabled={phase === 'moving'}>
		<legend>組む区切り</legend>
		<label><input type="radio" bind:group={unit} value="row" /> 行ごと</label>
		<label><input type="radio" bind:group={unit} value="block" /> 段落ごと</label>
	</fieldset>
	<fieldset disabled={phase === 'moving'}>
		<legend>区切りにいて、その区切りでは使わない字を(上から順に組むときだけ)</legend>
		<label>
			<input type="radio" bind:group={leftover} value="push" /> (a) 次の区切りへ押し出して、待たせる
		</label>
		<label><input type="radio" bind:group={leftover} value="drop" /> (b) その場で消す</label>
	</fieldset>
	<label>
		<input type="checkbox" bind:checked={hold} /> 組み替えた後も、複製のまま止める(見比べ用)
	</label>
	<label><input type="checkbox" bind:checked={tint} /> 複製を赤で表示(確認用)</label>
	<p>{glyphCount} 字。</p>
</div>

<TrialPaper title={text.title} paragraphs={text.paragraphs} {showing} {tint} {onreplica} />

<!-- 対応の結果は、紙面の下に出す(上に出すと、行が増えたときに、紙面が押し下げられて動くため)。 -->
<p
	class="report"
	data-pairs={stats?.pairs}
	data-pushed={stats?.pushed}
	data-second-unit-end={stats?.secondUnitEnd}
	data-removed={stats?.removed}
	data-added={stats?.added}
>
	{#if stats}
		直前の組み替え: {stats.units}
		{stats.unit === 'row' ? '行' : '段落'}({stats.order === 'sequential'
			? '上から順に'
			: 'すべて同時に'})、{(stats.total / 1000).toFixed(1)} 秒。使い回した字 {stats.pairs}(うち押し出してから使った字
		{stats.pushed})、消えた字 {stats.removed}、現れた字 {stats.added}。計画にかかった時間
		{stats.planTime.toFixed(1)} ms。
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

	.controls fieldset {
		margin: 0.5rem 0;
		padding: 0;
		border: 0;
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
