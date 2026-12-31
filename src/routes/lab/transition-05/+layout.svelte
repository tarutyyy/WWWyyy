<script lang="ts">
	import { beforeNavigate, onNavigate } from '$app/navigation';
	import { mountReplica } from '#lib/transition/replica.ts';
	import { assemble } from '#lib/transition/gathering.ts';
	import type { LayoutProps } from './$types';

	// PoC 05 — ページ遷移との統合。
	// この試作のページどうしを、リンク(SvelteKit のページ移動)で移るときに、字を組み替える。
	// 1. 移る直前(`onNavigate`): 旧のページの紙面から複製を作り、見えている位置のまま残す。
	//    紙面(Content Layer)は、組み替えが終わるまで隠す(`data-transitioning`)。
	// 2. 移った直後(`onNavigate` が返した関数。スクロールの位置が決まった後に呼ばれる): 新のページの複製を作り、
	//    見えている字が、自分たちで新の紙面になる(`gathering.ts`。設定は、著者が選んだ初期値のまま)。
	// 3. 組み上がったら、複製を外し、新のページの紙面を見せる。
	// 動きを減らす設定(`prefers-reduced-motion`)のときは、組み替えない。

	let { children }: LayoutProps = $props();

	/** 紙面と見なす要素。 */
	const paperSelector = 'main[data-paper]';
	/** この試作のページの、ルートの ID。ここから、ここへの移動だけを組み替える。 */
	const routeId = '/lab/transition-05/[id]';

	type Phase = 'idle' | 'moving' | 'done' | 'skipped';
	type Stats = {
		walked: number;
		removed: number;
		born: number;
		/** すべてが組み上がるまで(ミリ秒)。 */
		end: number;
		/** クリックしてから、新のページの字が動き出すまで(ミリ秒)。 */
		startDelay: number;
		/** 新のページの複製を作り、動きを決めるまで(ミリ秒)。 */
		planTime: number;
	};

	let phase: Phase = $state('idle');
	let stats: Stats | undefined = $state();
	/** 組み替えた回数(e2e で、次の組み替えを待つため)。 */
	let count = $state(0);
	/**
	 * ページが動かせる状態になったか(ハイドレーションの後)。それより前にリンクを押すと、ふつうのページの読み込みになり、
	 * 組み替えない(e2e は、これを待ってから押す)。
	 */
	let ready = $state(false);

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

			const gathering = assemble({ layer: from.layer, glyphs: shifted }, to);
			current.animations = gathering.animations;
			const { walked, removed, born, end } = gathering;
			stats = {
				walked,
				removed,
				born,
				end,
				startDelay: started - clicked,
				planTime: performance.now() - started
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
		ready = true;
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
	data-ready={ready}
	data-count={count}
	data-walked={stats?.walked}
	data-removed={stats?.removed}
	data-born={stats?.born}
	data-end={stats?.end}
	data-start-delay={stats?.startDelay}
>
	PoC 05 — ページ遷移との統合。上のリンクで移ると、字が組み変わる。
	{#if phase === 'skipped'}
		動きを減らす設定なので、組み替えずに移った。
	{:else if stats}
		直前の組み替え: {(stats.end / 1000).toFixed(1)} 秒。歩いた字 {stats.walked}、消えた字 {stats.removed}、生まれた字
		{stats.born}。押してから移り終えるまで {stats.startDelay.toFixed(0)} ms、そこから動き出すまで {stats.planTime.toFixed(
			0
		)} ms。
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
