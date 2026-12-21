// 文字遷移エンジンの検証(PoC 02 — 文字の分離と移動)。
//
// 各字を、ばらばらの向き・距離へ散らし、少し止めてから元の位置へ戻す動きを計画する(Planning)。
// DOM に依存しない純粋な処理にして、単体テストで確かめる(docs/architecture.md の「文字遷移エンジン」)。
// 実際に動かすのは `animateGlyphs`(Web Animations API)。

/** 1 字の動き。散らした先の位置と、動き出すまでの遅れ。 */
export interface ScatterMove {
	/** 散らした先の、元の位置からのずれ(px)。 */
	readonly dx: number;
	readonly dy: number;
	/** 散らした先での回転(度)。 */
	readonly rotate: number;
	/** 動き出すまでの遅れ(ミリ秒)。 */
	readonly delay: number;
}

export interface ScatterOptions {
	/** 散らす距離の最大(px)。 */
	readonly distance: number;
	/** 回転の最大(度)。 */
	readonly rotation: number;
	/** 遅れの最大(ミリ秒)。 */
	readonly stagger: number;
	/** 乱数の種。同じ種なら、同じ動きになる(テストと、見比べのため)。 */
	readonly seed: number;
}

/**
 * 種から、0 以上 1 未満の数を順に返す関数を作る(mulberry32)。
 * `Math.random` は種を指定できないので、同じ動きを再現できるように、自前で持つ。
 */
export function seededRandom(seed: number): () => number {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** `count` 字の動きを計画する。向きは全方位に一様、距離は最大の 3 割から最大まで。 */
export function planScatter(count: number, options: ScatterOptions): ScatterMove[] {
	const random = seededRandom(options.seed);
	return Array.from({ length: count }, () => {
		const angle = random() * Math.PI * 2;
		const distance = options.distance * (0.3 + 0.7 * random());
		return {
			dx: Math.cos(angle) * distance,
			dy: Math.sin(angle) * distance,
			rotate: (random() * 2 - 1) * options.rotation,
			delay: random() * options.stagger
		};
	});
}

/** 動きの時間配分。散らす → 止まる → 戻る、の 3 つ。 */
export interface ScatterTiming {
	readonly out: number;
	readonly hold: number;
	readonly back: number;
}

/**
 * 字の要素を、計画どおりに動かす。返した Animation がすべて終わると、字は元の位置にある。
 * `fill` は指定しない(既定の 'none')。終わると、動きの効果が外れ、要素は動かす前と全く同じ状態に戻る。
 * 動かすのは `transform` だけにする(組版をやり直さずに、ブラウザが合成だけで動かせるため)。
 */
export function animateGlyphs(
	elements: readonly HTMLElement[],
	moves: readonly ScatterMove[],
	timing: ScatterTiming
): Animation[] {
	const total = timing.out + timing.hold + timing.back;
	const outEnd = timing.out / total;
	const holdEnd = (timing.out + timing.hold) / total;
	return elements.flatMap((element, index) => {
		const move = moves[index];
		if (move === undefined) return [];
		const away = `translate(${move.dx}px, ${move.dy}px) rotate(${move.rotate}deg)`;
		return [
			element.animate(
				[
					{ transform: 'none', offset: 0, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
					{ transform: away, offset: outEnd },
					{ transform: away, offset: holdEnd, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' },
					{ transform: 'none', offset: 1 }
				],
				{ duration: total, delay: move.delay }
			)
		];
	});
}
