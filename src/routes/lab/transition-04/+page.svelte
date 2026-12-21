<script lang="ts">
	import type { Replica } from '#lib/transition/replica.ts';
	import {
		animatePlan,
		glyphKey,
		keywordMask,
		planUnits,
		type Reveal,
		type UnitTiming
	} from '#lib/transition/match.ts';
	import TrialPaper from '../TrialPaper.svelte';
	import { keywords, texts } from '../transition-03/texts.ts';

	// PoC 04 — 整列アニメーション。
	// PoC 03 で著者が選んだ組み合わせ(見出しとキーワードだけを動かし、段落ごとに、上から順に組む)を土台に、
	// 動きを整える。比べられるように、次の項目を切り替えられる。
	// - 組み始める場所: 見えている範囲から(範囲の外の段落は、すぐに組み上がる) / ページの上から(PoC 03)
	// - キーワードのない段落: 待たない / 待つ(PoC 03)
	// - 動きの緩急と弧
	// - 動かさない字の現れ方: 段落ごとにまとめて(PoC 03) / 1 行ずつ / 1 字ずつ
	// - 速さ(スライダー)
	// 試験用の文章とキーワードは、PoC 03 と同じ(`../transition-03/texts.ts`)。紙面と複製の仕組みは `../TrialPaper.svelte`。

	/** 段落ごとに組むときの、ひとまとまりと見なす要素。 */
	const blockSelector = 'h1, h2, h3, p, ul, ol, blockquote';
	/** 見出しと見なす要素(見出しの字は、キーワードでなくても動かす)。 */
	const headingSelector = 'h1, h2, h3';

	/** 動きの緩急(CSS の easing)。 */
	const easings = {
		both: 'cubic-bezier(0.4, 0, 0.2, 1)',
		out: 'cubic-bezier(0.2, 0, 0, 1)',
		linear: 'linear'
	} as const;
	type Easing = keyof typeof easings;

	type Phase = 'idle' | 'moving' | 'done';
	type Stats = {
		pairs: number;
		pushed: number;
		removed: number;
		added: number;
		units: number;
		/** 見えている範囲に掛かって、順に組んだ段落の数。 */
		focused: number;
		/** 2 つ目の段落までが組み上がる時刻(e2e で、見出しが確定した後の様子を調べるため)。 */
		secondUnitEnd: number;
		total: number;
		planTime: number;
	};

	let which: 'a' | 'b' = $state('a');
	let showing: 'content' | 'animation' = $state('content');
	let tint = $state(false);
	let hold = $state(false);
	// 最初の設定は、PoC 03 の動きに、見えている範囲から組むことと、キーワードのない段落を待たないことを足したもの。
	let focus: 'view' | 'page' = $state('view');
	let skipEmpty = $state(true);
	let easing: Easing = $state('both');
	/** 弧の大きさ(移動の距離に対する %)。 */
	let arc = $state(0);
	let reveal: Reveal = $state('unit');
	/** 2 つ目からの段落の速さ(ミリ秒)。最初の段落は、`firstSlower` 倍ゆっくり組む。 */
	let move = $state(200);
	let stagger = $state(15);
	let glyphPace = $state(4);
	let rowPace = $state(120);
	let appear = $state(200);
	let firstSlower = $state(2);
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
	 * 字ごとに、旧の字から動かしてよいかを決める(見出しの字と、キーワードに含まれる字だけを動かす)。
	 * テキストノードの文字列を見るので、文章を書き換える前に呼ぶ
	 * (Svelte は、文章が変わると、同じテキストノードの中身を書き換えるため)。
	 */
	function movableFlags(glyphs: Replica['glyphs']): boolean[] {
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
		// 字を含む要素から、段落などのまとまりを探し、番号を付ける。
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
		const later: UnitTiming = {
			move,
			stagger,
			pace: reveal === 'glyph' ? glyphPace : rowPace
		};
		const first: UnitTiming = {
			move: later.move * firstSlower,
			stagger: later.stagger * firstSlower,
			pace: (later.pace ?? 0) * firstSlower
		};
		// 見えている範囲(複製の座標は、ページの左上から。新の紙面にしてから測る)
		const view = { top: window.scrollY, bottom: window.scrollY + window.innerHeight };
		const plan = planUnits(
			toPlan(from.glyphs, fromMovable),
			toPlan(to.glyphs, movableFlags(to.glyphs)),
			{
				unit: 'block',
				leftover: 'push',
				order: 'sequential',
				scope: 'region',
				timing: (index) => (index === 0 ? first : later),
				appear,
				reveal,
				skipEmpty,
				focus: focus === 'view' ? view : undefined
			}
		);
		const planTime = performance.now() - started;

		animations = animatePlan({ layer: clone, glyphs: from.glyphs }, to, plan, {
			easing: easings[easing],
			arc: arc / 100
		});
		const timed = plan.units.filter((unit) => unit.end > 0);
		stats = {
			pairs: plan.pairs.length,
			pushed: plan.pushed,
			removed: plan.removed.length,
			added: plan.added.length,
			units: plan.units.length,
			focused: timed.length,
			secondUnitEnd: timed[1]?.end ?? plan.total,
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

	/** 文字を打つ欄なら、キー操作を奪わない(チェックボックス・ラジオボタン・スライダーは、文字を打たないので、奪ってよい)。 */
	function isTextField(target: EventTarget | null) {
		return (
			target instanceof HTMLInputElement && !['checkbox', 'radio', 'range'].includes(target.type)
		);
	}

	function onkeydown(event: KeyboardEvent) {
		if (isTextField(event.target)) return;
		if (event.key === 't') toggle();
		if (event.key === 'r') recompose();
	}
</script>

<svelte:window {onkeydown} />

<svelte:head>
	<title>PoC 04 整列アニメーション — WWWyyy</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<!-- 操作欄は、複製の対象(下の main)の外に置く。 -->
<div class="controls" data-glyphs={glyphCount} data-phase={phase} data-text={which}>
	<p>
		PoC 04 — 整列アニメーション。<kbd>r</kbd> か
		<button type="button" onclick={recompose} disabled={phase === 'moving'}>組み替える</button>
		(いまは文章 {which === 'a' ? 'A' : 'B'})。<kbd>t</kbd> で、紙面と複製を入れ替える。 見出しとキーワードだけを動かし、段落ごとに、上から順に組む。
	</p>
	<fieldset disabled={phase === 'moving'}>
		<legend>組み始める場所</legend>
		<label>
			<input type="radio" bind:group={focus} value="view" /> 見えている範囲から(外の段落は、すぐに組み上がる)
		</label>
		<label><input type="radio" bind:group={focus} value="page" /> ページの上から</label>
	</fieldset>
	<fieldset disabled={phase === 'moving'}>
		<legend>動かさない字の現れ方</legend>
		<label>
			<input type="radio" bind:group={reveal} value="unit" /> 段落が組み上がるときに、まとめて
		</label>
		<label><input type="radio" bind:group={reveal} value="row" /> 1 行ずつ</label>
		<label><input type="radio" bind:group={reveal} value="glyph" /> 読む順に 1 字ずつ</label>
	</fieldset>
	<fieldset disabled={phase === 'moving' || reveal !== 'unit'}>
		<legend>キーワードのない段落(まとめて現すときだけ)</legend>
		<label><input type="radio" bind:group={skipEmpty} value={true} /> 待たずに、現れるだけ</label>
		<label><input type="radio" bind:group={skipEmpty} value={false} /> 1 段落分、待つ</label>
	</fieldset>
	<fieldset disabled={phase === 'moving'}>
		<legend>動きの緩急</legend>
		<label>
			<input type="radio" bind:group={easing} value="both" /> 出だしと着くときを、ゆっくり
		</label>
		<label>
			<input type="radio" bind:group={easing} value="out" /> 速く出て、着くときにゆっくり
		</label>
		<label><input type="radio" bind:group={easing} value="linear" /> 一定の速さ</label>
	</fieldset>
	<details>
		<summary>弧と速さ</summary>
		<fieldset disabled={phase === 'moving'}>
			<label>
				弧の膨らみ(距離の {arc}%)
				<input type="range" min="0" max="40" step="5" bind:value={arc} />
			</label>
			<label>
				1 字が動く時間({move} ms)
				<input type="range" min="50" max="800" step="50" bind:value={move} />
			</label>
			<label>
				動く字どうしの間隔({stagger} ms)
				<input type="range" min="0" max="60" step="5" bind:value={stagger} />
			</label>
			<label>
				1 字ずつ現すときの間隔({glyphPace} ms)
				<input type="range" min="1" max="20" step="1" bind:value={glyphPace} />
			</label>
			<label>
				1 行ずつ現すときの間隔({rowPace} ms)
				<input type="range" min="20" max="400" step="20" bind:value={rowPace} />
			</label>
			<label>
				現れきるまでの時間({appear} ms)
				<input type="range" min="0" max="600" step="50" bind:value={appear} />
			</label>
			<label>
				最初の段落の遅さ(× {firstSlower})
				<input type="range" min="1" max="3" step="0.5" bind:value={firstSlower} />
			</label>
		</fieldset>
	</details>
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
	data-focused={stats?.focused}
	data-total={stats?.total}
>
	{#if stats}
		直前の組み替え: {stats.units} 段落のうち、順に組んだ段落 {stats.focused}、{(
			stats.total / 1000
		).toFixed(1)} 秒。使い回した字 {stats.pairs}(うち押し出してから使った字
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

	.controls fieldset:disabled legend {
		opacity: 0.5;
	}

	.controls input[type='range'] {
		display: block;
		width: 100%;
		max-width: 20em;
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
