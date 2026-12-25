// 文字遷移エンジンの検証 — 字が自分で動く。
//
// 時刻と道筋をあらかじめ割り振るのではなく、各字が、毎コマ、周りを見て、次の一歩を自分で決める。
// - 起きる時刻は、字ごとに違う。
// - 席の 1 行下の通り道を横へ歩いて、席の真下まで来てから、上がって席に着く。歩き出しは、少しずつ速くなる。
// - 行く手に別の字がいれば、もう一方の向きへ回る。どちらも塞がれていれば待ち、待っても空かなければ、脇へよける。
//   それでも進めないときは、すり抜ける(いつか必ず着くように)。
// DOM に依存しない純粋な計算にして、単体テストで確かめる。乱数は使わないので、同じ入力なら、同じ動きになる。

/** 1 字(1 人の歩き手)。 */
export interface Walker {
	/** 出発の位置(px。字の矩形の左上)。 */
	readonly x: number;
	readonly y: number;
	readonly width: number;
	readonly height: number;
}

export interface Seat {
	readonly x: number;
	readonly y: number;
}

export interface FlockOptions {
	/** 歩く速さの上限(px/秒)。 */
	readonly speed: number;
	/** 行く手の字を避けるか。 */
	readonly avoid: boolean;
	/** 起きる時刻のばらつきの種。同じ種なら、同じ動きになる(書かなければ 0)。 */
	readonly seed?: number;
}

export interface Point {
	/** 組み替えを始めてからの時刻(ミリ秒)。 */
	readonly t: number;
	readonly x: number;
	readonly y: number;
}

export interface Flock {
	/** 字ごとの足あと。点の間は、一定の速さで動く。最後の点が、着いた席。 */
	readonly tracks: readonly (readonly Point[])[];
	/** 字ごとの、着いた時刻。 */
	readonly arrivals: readonly number[];
}

const tick = 16;
/** 起きるまでの時間の幅。 */
const wakeSpread = 400;
/** 上限の速さになるまでの時間。 */
const ramp = 250;
/** これだけ待っても空かなければ、脇へよける / すり抜ける(ミリ秒)。 */
const sidestepAfter = 200;
const passAfter = 600;
/** すり抜け始めたら、続けてすり抜ける時間(1 歩ごとに待ち直さないように)。 */
const passFor = 400;
/** これを過ぎたら、避けるのをやめる(長引かせないため)。 */
const patience = 8000;

/** `glide` で、起きるまでの時間の幅と、歩く時間の下限・上限(ミリ秒)。 */
const glideWake = 260;
const glideMin = 420;
const glideMax = 900;

/** 番号から決まる、0 以上 1 未満のばらつき。 */
const scatter = (n: number) => ((n + 1) * 0.6180339887) % 1;

/** 種と番号から決まる、0 以上 1 未満の、規則の見えないばらつき。 */
export function chance(n: number, seed: number): number {
	let h = Math.imul(n + 1, 0x9e3779b1) ^ Math.imul(seed + 1, 0x85ebca6b);
	h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
	h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
	return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32;
}

/**
 * 動く字を、文章の意味ではなく、字の都合で決める。
 * 同じ形の席が `reach` px 以内に見えた字のうち、`share` の割合が、気が向いて動く。動く組の番号を返す。
 */
export function awaken(
	pairs: readonly { readonly from: Seat; readonly to: Seat }[],
	{ reach, share, seed }: { reach: number; share: number; seed: number }
): number[] {
	return pairs.flatMap(({ from, to }, k) =>
		Math.hypot(to.x - from.x, to.y - from.y) <= reach && chance(k, seed) < share ? [k] : []
	);
}

/**
 * `walkers` の字が、それぞれ、同じ番号の `seats` の席へ、滑らかな曲線で歩く。
 * `walk` と同じく、起きる時刻は字ごとに違い、席には下から着く。違うのは、角で曲がらず、出だしと着くときがゆっくりで、
 * 遠い字ほど速く歩くこと(遠い字だけが、いつまでも歩き続けないように)。
 */
export function glide(walkers: readonly Walker[], seats: readonly Seat[], seed: number): Flock {
	const tracks = walkers.map((from, i) => {
		const to = seats[i];
		const wake = Math.round(chance(i, seed) * glideWake);
		const dx = to.x - from.x;
		const dy = to.y - from.y;
		const far = Math.hypot(dx, dy);
		const duration = Math.min(glideMax, glideMin + far * 0.7);
		// 近い字が、大回りをしないように、下へ回り込む深さは、道のりに合わせる
		const below = Math.min(from.height, far * 0.4);
		const bend = (a: number, b: number, c: number, d: number, p: number) =>
			a * (1 - p) ** 3 + 3 * b * p * (1 - p) ** 2 + 3 * c * p ** 2 * (1 - p) + d * p ** 3;
		const track: Point[] = [{ t: 0, x: from.x, y: from.y }];
		if (wake > 0) track.push({ t: wake, x: from.x, y: from.y });
		for (let t = tick; t < duration; t += tick) {
			const p = (t / duration) ** 2 * (3 - (2 * t) / duration);
			track.push({
				t: wake + t,
				x: bend(from.x, from.x + dx * 0.1, to.x, to.x, p),
				y: bend(from.y, from.y + dy * 0.45, to.y + below, to.y, p)
			});
		}
		track.push({ t: wake + duration, x: to.x, y: to.y });
		return track;
	});
	return { tracks, arrivals: tracks.map((track) => track[track.length - 1].t) };
}

/** `walkers` の字が、それぞれ、同じ番号の `seats` の席へ歩く。 */
export function walk(
	walkers: readonly Walker[],
	seats: readonly Seat[],
	options: FlockOptions
): Flock {
	const agents = walkers.map((walker, i) => ({
		walker,
		x: walker.x,
		y: walker.y,
		goal: seats[i],
		/** よけるときに、先に試す側。 */
		side: scatter(i) < 0.5 ? 1 : -1,
		wake: Math.round(
			(options.seed === undefined ? scatter(i) : chance(i, options.seed)) * wakeSpread
		),
		pace: 0,
		waited: 0,
		/** いちばん席に近づいたときの道のり。これを縮めたときだけ、進めたと見なす。 */
		best: Infinity,
		passUntil: 0,
		arrival: -1,
		track: [{ t: 0, x: walker.x, y: walker.y }]
	}));
	type Agent = (typeof agents)[number];

	/** 2 つの字の重なりの深さ(px²)。縁が触れる程度は、重なりと見なさない。 */
	const overlap = (a: Agent, x: number, y: number, b: Agent) => {
		const w =
			Math.min(x + a.walker.width, b.x + b.walker.width) - Math.max(x, b.x) - a.walker.width * 0.1;
		const h =
			Math.min(y + a.walker.height, b.y + b.walker.height) -
			Math.max(y, b.y) -
			a.walker.height * 0.1;
		return w > 0 && h > 0 ? w * h : 0;
	};
	// すでに重なっている相手からは、離れる向き(重なりが深くならない向き)になら動ける
	const blocked = (a: Agent, x: number, y: number) =>
		agents.some((b) => b !== a && overlap(a, x, y, b) > overlap(a, a.x, a.y, b) + 0.01);

	const distance = ({ goal, x, y }: Agent) => Math.abs(goal.x - x) + Math.abs(goal.y - y);

	for (let t = tick; agents.some((a) => a.arrival < 0); t += tick) {
		for (const a of agents) {
			if (a.arrival >= 0 || t < a.wake) continue;
			const { goal } = a;
			const dx = goal.x - a.x;
			const dy = goal.y - a.y;
			if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) {
				a.arrival = t - tick;
				continue;
			}
			a.pace = Math.min(1, a.pace + tick / ramp);
			const stride = (options.speed * a.pace * tick) / 1000;
			const toward = (d: number) => Math.sign(d) * Math.min(Math.abs(d), stride);
			const moves: [number, number][] = [];
			const across = Math.abs(dx) >= 0.01;
			const upright = Math.abs(dy) >= 0.01;
			// 横にずれている間は、席の 1 行下の通り道を歩く(席に着いた字の列に、横から割り込まないように)
			const below = goal.y + a.walker.height - a.y;
			if (across && below > 0.01) moves.push([0, toward(below)]);
			if (across) moves.push([toward(dx), 0]);
			if (upright) moves.push([0, toward(dy)]);
			if (a.waited >= sidestepAfter) {
				// 進みたい向きと直角に、どちらかへよける
				const side = a.side * stride;
				if (Math.abs(dy) < 0.01) moves.push([0, side], [0, -side]);
				if (Math.abs(dx) < 0.01) moves.push([side, 0], [-side, 0]);
			}
			if (a.waited >= passAfter) {
				a.passUntil = t + passFor;
				a.waited = 0;
			}
			const free = !options.avoid || t < a.passUntil || t >= patience;
			const move = moves.find(([mx, my]) => free || !blocked(a, a.x + mx, a.y + my));
			if (move === undefined) {
				a.pace = 0;
			} else {
				a.x += move[0];
				a.y += move[1];
				if (Math.abs(goal.x - a.x) < 0.01 && Math.abs(goal.y - a.y) < 0.01) {
					a.x = goal.x;
					a.y = goal.y;
					a.arrival = t;
				}
			}
			// 脇へよけるだけでは、進めたことにしない(行ったり来たりを続けないため)
			const left = distance(a);
			if (left < a.best - 0.5) {
				a.best = left;
				a.waited = 0;
			} else a.waited += tick;
			record(a.track, { t, x: a.x, y: a.y });
		}
	}

	return {
		tracks: agents.map((a) => a.track),
		arrivals: agents.map((a) => Math.max(0, a.arrival))
	};
}

/** 足あとに点を足す。直前の区間と同じ速度なら、区間を伸ばすだけにする。 */
function record(track: Point[], next: Point) {
	const last = track[track.length - 1];
	// 眠っていた間(起きる前、到着の後)は、その場の点を置いて、歩き出しを分ける
	if (next.t - last.t > tick) track.push({ t: next.t - tick, x: last.x, y: last.y });
	const [a, b] = track.slice(-2);
	if (b !== undefined) {
		const before = (b.t - a.t) / (next.t - a.t);
		if (
			Math.abs(a.x + (next.x - a.x) * before - b.x) < 0.01 &&
			Math.abs(a.y + (next.y - a.y) * before - b.y) < 0.01
		)
			track.pop();
	}
	track.push(next);
}
