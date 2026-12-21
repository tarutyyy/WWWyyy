<script lang="ts">
	import { beforeNavigate, onNavigate } from '$app/navigation';
	import { mountReplica, type Replica } from '#lib/transition/replica.ts';
	import { animatePlan, glyphKey, keywordMask, planUnits } from '#lib/transition/match.ts';
	import { keywords } from '../transition-03/texts.ts';
	import type { LayoutProps } from './$types';

	// PoC 05 — ページ遷移との統合。
	// この試作のページどうしを、リンク(SvelteKit のページ移動)で移るときに、字を組み替える。
	// 1. 移る直前(`onNavigate`): 旧のページの紙面から複製を作り、見えている位置のまま残す。どの字を動かすかの印も、ここで付ける
	//    (Svelte は、同じ要素とテキストノードを使い回して、中身だけを書き換えるので、書き換わる前に読む)。
	//    紙面(Content Layer)は、組み替えが終わるまで隠す(`data-transitioning`)。
	// 2. 移った直後(`onNavigate` が返した関数。スクロールの位置が決まった後に呼ばれる): 新のページの複製を作り、
	//    PoC 04 の部品で計画を立てて、動かす。
	// 3. 組み上がったら、複製を外し、新のページの紙面を見せる。
	// 動きの設定は、PoC 04 の最初の設定(見出しとキーワードだけ・段落ごと・見えている範囲から・キーワードのない段落は待たない)。
	// キーワードは、PoC 03 と同じ、手で指定した仮の一覧。動きを減らす設定(`prefers-reduced-motion`)のときは、組み替えない。

	let { children }: LayoutProps = $props();

	/** 紙面と見なす要素。 */
	const paperSelector = 'main[data-paper]';
	const blockSelector = 'h1, h2, h3, p, ul, ol, blockquote';
	const headingSelector = 'h1, h2, h3';
	/** この試作のページの、ルートの ID。ここから、ここへの移動だけを組み替える。 */
	const routeId = '/lab/transition-05/[id]';

	type Phase = 'idle' | 'moving' | 'done' | 'skipped';
	type Stats = {
		pairs: number;
		removed: number;
		added: number;
		focused: number;
		total: number;
		/** クリックしてから、新のページの字が動き出すまで(ミリ秒)。 */
		startDelay: number;
		/** 新のページの複製を作り、計画を立てるまで(ミリ秒)。 */
		planTime: number;
	};

	let phase: Phase = $state('idle');
	let stats: Stats | undefined = $state();
	/** 組み替えた回数(e2e で、次の組み替えを待つため)。 */
	let count = $state(0);

	// Svelte の外の要素と Animation なので、リアクティブにはしない。
	/** 動いている組み替え。途中で次の移動が始まったら、すぐに終わらせる。 */
	let running: { layers: HTMLElement[]; animations: Animation[] } | undefined;

	/** 動いている組み替えを、すぐに終わらせ、新のページの紙面を見せる。 */
	function settle() {
		if (running !== undefined) {
			for (const animation of running.animations) animation.cancel();
			for (const layer of running.layers) layer.remove();
			running = undefined;
		}
		delete document.documentElement.dataset.transitioning;
	}

	/** 字ごとに、旧の字から動かしてよいか(見出しの字と、キーワードに含まれる字)。 */
	function movableFlags(glyphs: Replica['glyphs']): boolean[] {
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

	/** 字を含む段落などに、番号を付ける(旧と新で、別の番号になるように、呼ぶたびに表を作る)。 */
	function blockNumbers(glyphs: Replica['glyphs'], first: number): number[] {
		const blocks = new WeakMap<Element, number>();
		let next = first;
		return glyphs.map((glyph) => {
			const element = glyph.run.element.closest(blockSelector) ?? glyph.run.element;
			let block = blocks.get(element);
			if (block === undefined) {
				block = next++;
				blocks.set(element, block);
			}
			return block;
		});
	}

	/** リンクを押した時刻(移る先のデータを読む前。`beforeNavigate` で記録する)。 */
	let clickedAt = 0;
	beforeNavigate(() => {
		clickedAt = performance.now();
	});

	onNavigate((navigation) => {
		settle();
		if (navigation.from?.route.id !== routeId || navigation.to?.route.id !== routeId) return;
		if (navigation.from.url.pathname === navigation.to.url.pathname) return;
		const root = document.querySelector(paperSelector);
		if (root === null) return;
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
			phase = 'skipped';
			count++;
			return;
		}
		const clicked = clickedAt;
		const from = mountReplica(root);
		const fromMovable = movableFlags(from.glyphs);
		const fromBlocks = blockNumbers(from.glyphs, 0);
		const scrolledFrom = window.scrollY;
		document.documentElement.dataset.transitioning = '';
		running = { layers: [from.layer], animations: [] };
		const current = running;
		phase = 'moving';
		stats = undefined;
		// 移動が取りやめになったり、失敗したりしたら、元に戻す
		navigation.complete.catch(() => {
			if (running === current) settle();
			phase = 'idle';
		});

		return () => {
			if (running !== current) return;
			const newRoot = document.querySelector(paperSelector);
			if (newRoot === null) return settle();
			const started = performance.now();
			const to = mountReplica(newRoot);
			current.layers.push(to.layer);
			// 旧の複製は、移る前に見えていた位置のまま見せる(スクロールの位置が変わった分だけ、ずらす)。
			// 新のページの方が長くても、旧の字が、箱の外で切り取られないように、箱を広げる。
			const shift = window.scrollY - scrolledFrom;
			const page = document.documentElement;
			from.layer.style.translate = `0 ${shift}px`;
			from.layer.style.width = `${Math.max(parseFloat(from.layer.style.width), page.scrollWidth)}px`;
			from.layer.style.height = `${Math.max(parseFloat(from.layer.style.height), page.scrollHeight - shift)}px`;
			const shifted = from.glyphs.map((glyph) => ({ ...glyph, y: glyph.y + shift }));

			const toMovable = movableFlags(to.glyphs);
			const toBlocks = blockNumbers(to.glyphs, fromBlocks.length);
			const plan = planUnits(
				shifted.map((glyph, index) => ({
					key: glyphKey(glyph),
					x: glyph.x,
					y: glyph.y,
					block: fromBlocks[index],
					movable: fromMovable[index]
				})),
				to.glyphs.map((glyph, index) => ({
					key: glyphKey(glyph),
					x: glyph.x,
					y: glyph.y,
					block: toBlocks[index],
					movable: toMovable[index]
				})),
				{
					unit: 'block',
					leftover: 'push',
					order: 'sequential',
					scope: 'region',
					timing: (index) =>
						index === 0 ? { move: 400, stagger: 30 } : { move: 200, stagger: 15 },
					appear: 200,
					skipEmpty: true,
					focus: { top: window.scrollY, bottom: window.scrollY + window.innerHeight }
				}
			);
			const planTime = performance.now() - started;
			current.animations = animatePlan({ layer: from.layer, glyphs: shifted }, to, plan);
			stats = {
				pairs: plan.pairs.length,
				removed: plan.removed.length,
				added: plan.added.length,
				focused: plan.units.filter((unit) => unit.end > 0).length,
				total: plan.total,
				startDelay: started - clicked,
				planTime
			};
			void Promise.all(current.animations.map((animation) => animation.finished))
				.then(() => {
					if (running !== current) return;
					settle();
					phase = 'done';
					count++;
				})
				.catch(() => {
					// 途中で次の移動が始まり、取り消した
				});
		};
	});

	$effect(() => {
		// ページの長さが変わってスクロールバーが出ても、紙面が横にずれないように、場所をいつも空けておく。
		const page = document.documentElement;
		const gutter = page.style.scrollbarGutter;
		page.style.scrollbarGutter = 'stable';
		// 画面の大きさが変わったら、座標が合わなくなるので、組み替えをすぐに終わらせる。
		const onresize = () => {
			if (running === undefined) return;
			settle();
			phase = 'idle';
		};
		window.addEventListener('resize', onresize);
		return () => {
			window.removeEventListener('resize', onresize);
			page.style.scrollbarGutter = gutter;
			settle();
		};
	});
</script>

{@render children()}

<!-- 組み替えの結果。紙面の下に出す(e2e も、ここを読む)。 -->
<p
	class="report"
	data-phase={phase}
	data-count={count}
	data-pairs={stats?.pairs}
	data-removed={stats?.removed}
	data-added={stats?.added}
	data-total={stats?.total}
	data-start-delay={stats?.startDelay}
>
	PoC 05 — ページ遷移との統合。上のリンクで移ると、字が組み変わる。
	{#if phase === 'skipped'}
		動きを減らす設定なので、組み替えずに移った。
	{:else if stats}
		直前の組み替え: 順に組んだ段落 {stats.focused}、{(stats.total / 1000).toFixed(1)} 秒。使い回した字
		{stats.pairs}、消えた字 {stats.removed}、現れた字 {stats.added}。押してから動き出すまで
		{stats.startDelay.toFixed(0)} ms(うち、新のページの複製を作って計画を立てる時間 {stats.planTime.toFixed(
			1
		)} ms)。
	{/if}
</p>

<style>
	/* 組み替えている間は、紙面を隠し、複製だけを見せる(組版は残るので、新のページの複製を作れる)。 */
	:global(html[data-transitioning] main[data-paper]) {
		visibility: hidden;
	}

	.report {
		max-width: 34em;
		margin: 0 auto;
		padding: 0 1.5rem 2rem;
		font-size: 0.8125rem;
		line-height: 1.8;
	}
</style>
