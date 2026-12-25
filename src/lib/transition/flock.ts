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

/** `stir` で、近くの字が動き出したことに気づく速さ(px/ミリ秒)。 */
const noticeSpeed = 1.6;
/** `roam` で、歩き始めてから、これを過ぎたら席に着く(秒)。ふつうは、その前に着く。 */
const roamLimit = 2.4;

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
 * 目を覚ます時刻。何人かが、ふと動き出し、それに気づいた近くの字が、つられて動き出す(全員に、いっせいに合図を出さない)。
 */
export function stir(places: readonly Seat[], seed: number): number[] {
	if (places.length === 0) return [];
	const first = Array.from({ length: Math.min(4, places.length) }, (_, n) => ({
		...places[Math.floor(chance(n, seed + 11) * places.length)],
		t: n * 70 * chance(n, seed + 12)
	}));
	return places.map(({ x, y }, i) => {
		const noticed = Math.min(...first.map((f) => f.t + Math.hypot(x - f.x, y - f.y) / noticeSpeed));
		return Math.round(Math.min(noticed, 320) + chance(i, seed + 13) ** 2 * 240);
	});
}

/**
 * `walkers` の字が、それぞれ、自分の意思で、同じ番号の `seats` の席へ歩く。
 *
 * 道筋も、着く時刻も、あらかじめ決めない。各字は毎コマ、席の向きと、周りの字を見て、行きたい速さを決め、体がそれに少し遅れてついてくる。
 * 速さ、向きを変える身軽さ、最初に向かう方角、ふらつき方、途中で足をゆるめる癖が、字ごとに違う。
 * 近くに来た字とは、少し間を空ける。席が近づくと、迷いがなくなり、静かに止まる(跳ねない)。
 */
export function roam(
	walkers: readonly Walker[],
	seats: readonly Seat[],
	wakes: readonly number[],
	seed: number
): Flock {
	const agents = walkers.map((walker, i) => {
		const trait = (n: number) => chance(i, seed + 20 + n);
		const far = Math.hypot(seats[i].x - walker.x, seats[i].y - walker.y);
		return {
			x: walker.x,
			y: walker.y,
			vx: 0,
			vy: 0,
			size: Math.min(walker.width, walker.height),
			goal: seats[i],
			wake: wakes[i],
			far,
			/** 歩く速さ(px/秒)。遠くへ行く字は急ぎ、近い字はゆっくり歩く。 */
			speed: Math.max(90, far / (0.42 + 0.4 * trait(0))),
			/** 動き出すまでの、ためらいの長さ(秒)。 */
			hesitation: 0.12 + 0.26 * trait(1),
			/** 向きを変えるときの、体の遅れ(秒)。 */
			lag: 0.05 + 0.11 * trait(2),
			/** 最初に向かう方角の、席の向きからのずれ(ラジアン)。 */
			whim: (trait(3) - 0.5) * 2.4,
			sway: 0.15 + 0.35 * trait(4),
			rhythm: 5 + 5 * trait(5),
			phase: trait(6) * Math.PI * 2,
			/** 道の途中で、足をゆるめて周りを見る時刻(秒)。そうしない字もいる。 */
			pause: trait(7) < 0.35 ? 0.3 + 0.35 * trait(8) : Infinity,
			arrival: far < 0.5 ? 0 : -1,
			track: [{ t: 0, x: walker.x, y: walker.y }] as Point[]
		};
	});

	for (let t = tick; agents.some((a) => a.arrival < 0); t += tick) {
		for (const a of agents) {
			if (a.arrival >= 0 || t < a.wake) continue;
			const age = (t - a.wake) / 1000;
			const dx = a.goal.x - a.x;
			const dy = a.goal.y - a.y;
			const left = Math.hypot(dx, dy);
			if ((left < 0.4 && Math.hypot(a.vx, a.vy) < 40) || age > roamLimit) {
				a.arrival = t;
				record(a.track, { t, x: a.goal.x, y: a.goal.y });
				continue;
			}
			// 席が近いほど、また、長く歩いているほど、迷いがなくなる
			const free = Math.min(1, left / 90) * Math.max(0, 1 - age / 1.1);
			const ready = Math.min(1, age / a.hesitation);
			const glance = 1 - 0.75 * Math.exp(-(((age - a.pause) / 0.07) ** 2)) * free;
			const pace =
				Math.min(a.speed, Math.sqrt(2 * (a.speed / 0.34) * left), left / 0.06) *
				ready ** 2 *
				glance;
			const heading =
				Math.atan2(dy, dx) +
				(a.whim * Math.exp(-age / 0.28) + a.sway * Math.sin(age * a.rhythm + a.phase)) * free;
			let wantX = Math.cos(heading) * pace;
			let wantY = Math.sin(heading) * pace;
			if (free > 0.05)
				for (const b of agents) {
					if (b === a || t < b.wake) continue;
					const gap = Math.hypot(a.x - b.x, a.y - b.y);
					const room = a.size * 1.5;
					if (gap >= room || gap < 0.01) continue;
					const push = (1 - gap / room) * 160 * free * ready;
					wantX += ((a.x - b.x) / gap) * push;
					wantY += ((a.y - b.y) / gap) * push;
				}
			const follow = Math.min(1, tick / 1000 / (0.02 + a.lag * free));
			a.vx += (wantX - a.vx) * follow;
			a.vy += (wantY - a.vy) * follow;
			a.x += (a.vx * tick) / 1000;
			a.y += (a.vy * tick) / 1000;
			record(a.track, { t, x: a.x, y: a.y });
		}
	}
	return { tracks: agents.map((a) => a.track), arrivals: agents.map((a) => a.arrival) };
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
