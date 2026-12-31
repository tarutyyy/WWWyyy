// 文字遷移エンジンの検証(PoC 04 の 2 回目 — 字の道筋)。
//
// 1 字の 1 回の移動の、道筋を決める。字は、跳ねたり揺れたりせず、すっと動く。
// - 'straight': 行き先へ、まっすぐ(最短の道筋)。
// - 'vertical-first': まず縦に動いて、行き先の行の高さへ移り、そこから横に動いて、席に着く。
// - 'horizontal-first': まず横に動き、そこから縦に動いて、席に着く。
// 縦横に動くときは、曲がり角で止まらず、同じ速さのまま向きを変える(角までの時間は、道のりの長さに比例する)。
// DOM に依存しない純粋な処理にして、単体テストで確かめる。

export type Path = 'straight' | 'vertical-first' | 'horizontal-first';

/** 道筋の上の 1 点。 */
export interface Waypoint {
	/** 移動の時間の中での位置(0 が動き出し、1 が着いたとき)。 */
	readonly at: number;
	readonly x: number;
	readonly y: number;
}

/** 縦か横の動きが、これより小さければ、その向きには動かないと見なす(px。計測の誤差で、無駄な角を作らないように)。 */
const negligible = 0.5;

/** `from` から `to` への道筋。最初の点は `from`、最後の点は `to`。 */
export function waypoints(
	from: { readonly x: number; readonly y: number },
	to: { readonly x: number; readonly y: number },
	path: Path
): Waypoint[] {
	const ends = [
		{ at: 0, x: from.x, y: from.y },
		{ at: 1, x: to.x, y: to.y }
	];
	const width = Math.abs(to.x - from.x);
	const height = Math.abs(to.y - from.y);
	// まっすぐ動くときと、縦か横の一方にしか動かないときは、角がない
	if (path === 'straight' || width < negligible || height < negligible) return ends;
	const corner =
		path === 'vertical-first'
			? { at: height / (width + height), x: from.x, y: to.y }
			: { at: width / (width + height), x: to.x, y: from.y };
	return [ends[0], corner, ends[1]];
}
