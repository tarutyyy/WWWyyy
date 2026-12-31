<script lang="ts">
	import type { Replica } from '#lib/transition/replica.ts';
	import type { Path } from '#lib/transition/path.ts';
	import {
		animatePlan,
		glyphKey,
		keywordMask,
		planUnits,
		type UnitTiming
	} from '#lib/transition/match.ts';
	import TrialPaper from '../TrialPaper.svelte';
	import { keywords, texts } from '../transition-03/texts.ts';

	// PoC 04 の 2 回目 — 字の道筋。
	// 字は、跳ねたり揺れたりせず、一定の速さで、すっと動く。道筋を選んで比べる(`path.ts`)。
	// - 道筋: まっすぐ(最短の道筋) / 縦に動いてから横に動く / 横に動いてから縦に動く
	// - 順番を守る: 前の字が着いてから、次の字が動き出す
	// - 現れる字: 生成 AI のように 1 字ずつ高速に出る / その場で薄く現れる / 行の中で、左から滑り込む
	// - 動かす字: 見出しとキーワードだけ / すべての字
	// 組み方は、PoC 04 の最初の設定(段落ごと・見えている範囲から・キーワードのない段落は待たない)。
	// 試験用の文章とキーワードは、PoC 03 と同じ(`../transition-03/texts.ts`)。紙面と複製の仕組みは `../TrialPaper.svelte`。

	const blockSelector = 'h1, h2, h3, p, ul, ol, blockquote';
	const headingSelector = 'h1, h2, h3';

	const easings = {
		both: 'cubic-bezier(0.4, 0, 0.2, 1)',
		out: 'cubic-bezier(0.2, 0, 0, 1)',
		linear: 'linear'
	} as const;
	type Easing = keyof typeof easings;

	type Phase = 'idle' | 'moving' | 'done';
	type Stats = {
		pairs: number;
		removed: number;
		added: number;
		focused: number;
		/** 2 つ目の段落までが組み上がる時刻(e2e で、見出しが確定した後の様子を調べるため)。 */
		secondUnitEnd: number;
		total: number;
	};

	let which: 'a' | 'b' = $state('a');
	let showing: 'content' | 'animation' = $state('content');
	let tint = $state(false);
	let hold = $state(false);
	let movable: 'keywords' | 'all' = $state('keywords');
	let route: Path = $state('straight');
	let orderly = $state(false);
	let enter: 'stream' | 'fade' | 'slide' = $state('stream');
	/** 1 字ずつ出すときの、字の間隔(ミリ秒)。 */
	let pace = $state(8);
	let easing: Easing = $state('linear');
	/** 2 つ目からの段落の速さ(ミリ秒)。最初の段落は、`firstSlower` 倍ゆっくり組む。 */
	let move = $state(400);
	let stagger = $state(30);
	let appear = $state(200);
	let firstSlower = $state(1.5);
	let phase: Phase = $state('idle');
	let glyphCount = $state(0);
	let stats: Stats | undefined = $state();

	const text = $derived(texts[which]);

	// Svelte の外の要素と Animation なので、リアクティブにはしない。
	let replica: Replica | undefined;
	let moving: HTMLElement | undefined;
	let animations: Animation[] = [];
	let pending: ((next: Replica) => void) | undefined;

	function onreplica(next: Replica) {
		replica = next;
		glyphCount = next.glyphs.length;
		const start = pending;
		pending = undefined;
		if (start !== undefined) start(next);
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

	/** 字ごとに、旧の字から動かしてよいか。文章を書き換える前に呼ぶ(Svelte は、同じテキストノードの中身を書き換えるため)。 */
	function movableFlags(glyphs: Replica['glyphs']): boolean[] {
		if (movable === 'all') return glyphs.map(() => true);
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
		for (const side of ['width', 'height'] as const) {
			const size = Math.max(parseFloat(clone.style[side]), parseFloat(to.layer.style[side]));
			clone.style[side] = `${size}px`;
		}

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
		// 順番を守るときは、前の字が着いてから、次の字が動き出す
		const later: UnitTiming = { move, stagger: orderly ? move : stagger };
		const first: UnitTiming = {
			move: later.move * firstSlower,
			stagger: later.stagger * firstSlower
		};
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
				skipEmpty: true,
				stream: enter === 'stream' ? pace : undefined,
				focus: { top: window.scrollY, bottom: window.scrollY + window.innerHeight }
			}
		);
		animations = animatePlan({ layer: clone, glyphs: from.glyphs }, to, plan, {
			easing: easings[easing],
			path: route,
			enter: enter === 'slide' ? 'slide' : 'fade'
		});
		const timed = plan.units.filter((unit) => unit.end > 0);
		stats = {
			pairs: plan.pairs.length,
			removed: plan.removed.length,
			added: plan.added.length,
			focused: timed.length,
			secondUnitEnd: timed[1]?.end ?? plan.total,
			total: plan.total
		};

		try {
			await Promise.all(animations.map((animation) => animation.finished));
		} catch {
			return; // 途中で止めた
		}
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

	/** 文字を打つ欄なら、キー操作を奪わない(チェックボックス・ラジオボタン・スライダーは、奪ってよい)。 */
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
	<title>PoC 04 の 2 回目 字の道筋 — WWWyyy</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<!-- 操作欄は、複製の対象(下の main)の外に置く。 -->
<div class="controls" data-glyphs={glyphCount} data-phase={phase} data-text={which}>
	<p>
		PoC 04 の 2 回目 — 字の道筋。<kbd>r</kbd> か
		<button type="button" onclick={recompose} disabled={phase === 'moving'}>組み替える</button>
		(いまは文章 {which === 'a' ? 'A' : 'B'})。<kbd>t</kbd> で、紙面と複製を入れ替える。 段落ごとに、見えている範囲から組む。
	</p>
	<fieldset disabled={phase === 'moving'}>
		<legend>動かす字</legend>
		<label>
			<input type="radio" bind:group={movable} value="keywords" /> 見出しとキーワードだけ
		</label>
		<label><input type="radio" bind:group={movable} value="all" /> すべての字</label>
	</fieldset>
	<fieldset disabled={phase === 'moving'}>
		<legend>道筋</legend>
		<label><input type="radio" bind:group={route} value="straight" /> まっすぐ(最短の道筋)</label>
		<label>
			<input type="radio" bind:group={route} value="vertical-first" /> 縦に動いてから、横に動く
		</label>
		<label>
			<input type="radio" bind:group={route} value="horizontal-first" /> 横に動いてから、縦に動く
		</label>
	</fieldset>
	<fieldset disabled={phase === 'moving'}>
		<legend>順番</legend>
		<label>
			<input type="checkbox" bind:checked={orderly} /> 順番を守る(前の字が着いてから、次の字が動き出す)
		</label>
	</fieldset>
	<fieldset disabled={phase === 'moving'}>
		<legend>新しく現れる字</legend>
		<label>
			<input type="radio" bind:group={enter} value="stream" /> 生成 AI のように、1 字ずつ高速に出る
		</label>
		<label>
			字の間隔({pace} ms)
			<input
				type="range"
				min="2"
				max="40"
				step="1"
				bind:value={pace}
				disabled={enter !== 'stream'}
			/>
		</label>
		<label><input type="radio" bind:group={enter} value="fade" /> その場で薄く現れる</label>
		<label><input type="radio" bind:group={enter} value="slide" /> 行の中で、左から滑り込む</label>
	</fieldset>
	<details>
		<summary>緩急と速さ</summary>
		<fieldset disabled={phase === 'moving'}>
			<label>
				<input type="radio" bind:group={easing} value="both" /> 出だしと着くときを、ゆっくり
			</label>
			<label>
				<input type="radio" bind:group={easing} value="out" /> 速く出て、着くときにゆっくり
			</label>
			<label><input type="radio" bind:group={easing} value="linear" /> 一定の速さ</label>
			<label>
				1 字が動く時間({move} ms)
				<input type="range" min="100" max="1000" step="50" bind:value={move} />
			</label>
			<label>
				動く字どうしの間隔({stagger} ms。順番を守るときは使わない)
				<input type="range" min="0" max="100" step="5" bind:value={stagger} />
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

<p
	class="report"
	data-pairs={stats?.pairs}
	data-second-unit-end={stats?.secondUnitEnd}
	data-removed={stats?.removed}
	data-added={stats?.added}
	data-total={stats?.total}
>
	{#if stats}
		直前の組み替え: 順に組んだ段落 {stats.focused}、{(stats.total / 1000).toFixed(1)} 秒。使い回した字
		{stats.pairs}、消えた字 {stats.removed}、現れた字 {stats.added}。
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
