// ページを移るとき(または、同じページの紙面が組み替わるとき)に、旧の紙面の字を、新の紙面へ組み変える。
// 試作(`/lab/transition-05`)で確かめた仕組みを、本物のページで使える部品にしたもの。
// 1. `startTurn`: 旧の紙面の複製を、見えている位置のまま残し、本物の紙面を隠す(`html[data-turning]`)。
// 2. `arrive`: 新の紙面の複製を作り、字が自分たちで組み変わる(`gathering.ts`)。
// 3. 組み上がるか、`cancel` を呼ぶと、複製を外し、本物の紙面を見せる。
import { assemble } from './gathering.ts';
import { mountReplica, type Replica } from './replica.ts';

/**
 * どの紙面(トップ・記事・タグ・組み替え)も、同じ決まりで組み変える。紙面の種類や字の数で、動きを変えない。
 * 字は、どれだけ遠い席にも気づく。字の多い紙面では、歩く字の数を `crowd` までに抑える。
 */
const manner = { autonomous: true, resize: true, reach: Infinity, share: 1, crowd: 80 };

export interface PageTurn {
	/** まだ終わっていないか。 */
	readonly running: boolean;
	/** 新の紙面ができたら呼ぶ。組み上がると、解決する。 */
	arrive(root: Element): Promise<void>;
	/** すぐに終わらせて、本物の紙面を見せる。何度呼んでもよい。 */
	cancel(): void;
}

export interface TurnOptions {
	/** 旧の紙面の代わりにする複製(活字棚。`intro.ts`)。書かなければ、`root` の今の紙面を写す。 */
	readonly from?: Replica;
	/** 読者が押した要素。この中の題名の字は、必ず歩く。 */
	readonly pressed?: Element;
	/** 変わらない行を、行ごと送るか。同じ紙面の中の組み替えだけで使う(ページを移るときは、どの字も 1 字ずつ動く)。 */
	readonly keep?: boolean;
	/** 必ず歩く字の組(`gathering.ts`)。 */
	readonly forced?: readonly (readonly [number, number])[];
	/** 動き出すまで、旧の紙面を見せておく時間(ミリ秒)。 */
	readonly wait?: number;
}

export function startTurn(root: Element, options: TurnOptions = {}): PageTurn {
	const page = document.documentElement;
	const from = options.from ?? mountReplica(root, document.body, { fixtures: true });
	const { pressed, forced, keep = false, wait = 0 } = options;
	const scrolledFrom = window.scrollY;
	const layers = [from.layer];
	let animations: Animation[] = [];
	let over = false;
	page.dataset.turning = '';

	// 読者を待たせない。押す、キーを打つ、スクロールしようとすると、すぐに組み上がる。
	const inputs = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
	const listening = new AbortController();
	for (const type of inputs) {
		addEventListener(type, cancel, { capture: true, passive: true, signal: listening.signal });
	}

	function cancel() {
		if (over) return;
		over = true;
		listening.abort();
		for (const animation of animations) animation.cancel();
		for (const layer of layers) layer.remove();
		delete page.dataset.turning;
	}

	async function arrive(newRoot: Element) {
		if (over) return;
		try {
			const to = mountReplica(newRoot, document.body, { fixtures: true });
			layers.push(to.layer);
			// 旧の複製は、移る前に見えていた位置のまま見せる(スクロールの位置が変わった分だけ、ずらす)。
			// 新の紙面の方が長くても、旧の字が、箱の外で切り取られないように、箱を広げる。
			const shift = window.scrollY - scrolledFrom;
			const { style } = from.layer;
			style.translate = `0 ${shift}px`;
			style.width = `${Math.max(parseFloat(style.width), page.scrollWidth)}px`;
			style.height = `${Math.max(parseFloat(style.height), page.scrollHeight - shift)}px`;
			// 歩く字は新の複製にあり、旧の席から出発するので、こちらの箱も同じだけ広げる
			to.layer.style.width = style.width;
			to.layer.style.height = `${parseFloat(style.height) + shift}px`;
			const glyphs = from.glyphs.map((glyph) => ({ ...glyph, y: glyph.y + shift }));
			animations = assemble({ layer: from.layer, glyphs }, to, {
				...manner,
				pressed,
				forced,
				keep
			}).animations;
			if (wait > 0)
				for (const { effect } of animations)
					effect?.updateTiming({ delay: (effect.getTiming().delay ?? 0) + wait });
			// 途中で取り消すと、`finished` は失敗になる。それは異常ではない。
			await Promise.allSettled(animations.map((animation) => animation.finished));
		} finally {
			cancel();
		}
	}

	return {
		get running() {
			return !over;
		},
		arrive,
		cancel
	};
}
