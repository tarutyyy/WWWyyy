// 文字遷移エンジンの検証 — 字が自分たちで紙面になる。
//
// 旧の紙面の字が、新の紙面へ組み変わる動きの全体。決め方は、著者が見比べて選んだもの(2026-12-23)を初期値にしている。
// 1. どの字が動くかを、文章の意味ではなく、字の都合で決める(`flock.ts` の `awaken`)。
// 2. 字は、それぞれ違う時に目を覚まし、自分の席へ歩く(`walk`)。見出しの字は、行の上と下に分かれて入れ替わる(`exchange`)。
// 3. 行へ歩いてくる字がそろったら、その行の残りの字を、1 字ずつ高速に出す。ほかの行は待たない。
// 動く範囲は、画面に見えている所だけ。見えていない所は、始めた瞬間に組み上がる。
import { awaken, chance, roam, stir, walk, type Point } from './flock.ts';
import { glyphKey, planUnits } from './match.ts';
import type { Glyph, Replica } from './replica.ts';
import { pairSame, type MarkedGlyph } from './same.ts';
import {
	composeRow,
	exchange,
	follow,
	gather,
	insertTime,
	loosen,
	makeRoom,
	tightenTime,
	type ComposedRow
} from './typeset.ts';

const blockSelector = 'h1, h2, h3, p, ul, ol, blockquote';
const headingSelector = 'h1, h2, h3';

const inHeading = (glyph: Glyph) => glyph.run.element.closest(headingSelector) !== null;

export interface GatheringOptions {
	/** 席に気づく距離(px)。 */
	readonly reach: number;
	/** 席に気づいた字のうち、気が向いて動く割合(0〜1)。 */
	readonly share: number;
	/** 歩く速さの上限(px/秒)。 */
	readonly speed: number;
	/** 本文の字を出す間隔(ミリ秒)。 */
	readonly pace: number;
	/** ほかの字を避けて、待ったり回ったりするか。 */
	readonly avoid: boolean;
	/** 行頭に寄り合ってから、間を空けて行を組むか。 */
	readonly compose: boolean;
	/** 大きさの違う字どうしも、同じ字と見なすか。歩きながら、席の大きさになる。 */
	readonly resize: boolean;
	/**
	 * 字が、自分たちでひとりでに組み変わるか。周りの動きに気づいて動き出し、自分の道を歩き(`roam`)、
	 * 活字のように行へ入る。残りの字も行へ差し込まれ、そろった行から、字間を締めて固める(`composeRow`)。
	 * 見出しも、ほかの字と同じように組む。
	 */
	readonly autonomous: boolean;
	/** 歩く字の数の上限。超えるときは、`share` を下げる(字の多い紙面が、やかましくならないように)。 */
	readonly crowd: number;
	/** 読者が押した要素。この中の印(`data-same`)の付いた字は、必ず歩く。 */
	readonly pressed?: Element;
	/** 集まり方の種。書かなければ、毎回違う集まり方をする。 */
	readonly seed?: number;
	/** 動く字を、字の都合ではなく、この印で決める(比べるため)。 */
	readonly movable?: { readonly from: readonly boolean[]; readonly to: readonly boolean[] };
}

export const defaults: GatheringOptions = {
	reach: 360,
	share: 0.7,
	speed: 520,
	pace: 8,
	avoid: false,
	compose: false,
	resize: false,
	autonomous: false,
	crowd: Infinity
};

/** 画面の中に見えている字か、押した所の字かを添えて、印の組を決める形にする。 */
function marked(glyphs: readonly Glyph[], pressed?: Element): MarkedGlyph[] {
	const top = window.scrollY;
	const bottom = top + window.innerHeight;
	return glyphs.map(({ text, y, height, run: { same } }) => ({
		text,
		mark: same?.name ?? null,
		group: same?.element,
		visible: y + height > top && y < bottom,
		pressed: same !== null && (pressed?.contains(same.element) ?? false)
	}));
}

/** 線が縮む時間と、広がる時間(ミリ秒)。 */
const shrinkTime = 340;
const spreadTime = 360;
/** 最初の行を組み始める時刻と、次の行までの間(行が多いときは、`composeSpan` に収まるように詰める)(ミリ秒)。 */
const composeStart = 480;
const rowInterval = 60;
const composeSpan = 720;
/** 変わらない行を、行ごと送り始める時刻と、送る時間(ミリ秒)。使わない字が消えてから送る。 */
const feedStart = 300;
const feedTime = 460;
/** 差し込みと締めの緩急。すっと入って、ぴたりと止まる(跳ねない)。 */
const press = 'cubic-bezier(0.2, 0.7, 0.2, 1)';

export interface Gathering {
	readonly animations: Animation[];
	/** 歩いた字、消えた字、生まれた字の数。 */
	readonly walked: number;
	readonly removed: number;
	readonly born: number;
	/** 見出しが組み上がる時刻と、すべてが組み上がる時刻(ミリ秒)。 */
	readonly headingEnd: number;
	readonly end: number;
}

/**
 * 字間の詰め(カーニング)だけで切り抜きになった文字を、1 字に戻す。切り抜いたまま動くと、隣の字の切れ端が見えるため。
 * 約物は、前後の字で字形そのものが変わるので、切り抜いたままにする。
 */
function release(span: HTMLElement, glyph: Glyph) {
	if (span.dataset.contextual === undefined || !/^\p{L}/u.test(glyph.text)) return;
	span.textContent = glyph.text;
	span.style.left = `${glyph.x}px`;
	span.style.clipPath = '';
	delete span.dataset.contextual;
}

/** 線(下線、罫線、入力欄の枠)が、左から右へ抜けて消える(右端を基準に縮む)。 */
const shrink = (line: HTMLElement, delay: number) => {
	line.style.transformOrigin = '100% 50%';
	return line.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], {
		delay,
		duration: shrinkTime,
		easing: 'ease-in-out',
		fill: 'both'
	});
};

/** 線が、左から右へ引かれて現れる(左端を基準に広がる)。 */
const spread = (line: HTMLElement, delay: number) => {
	line.style.transformOrigin = '0 50%';
	return line.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], {
		delay,
		duration: spreadTime,
		easing: 'ease-out',
		fill: 'both'
	});
};

/** 2 本の線が、同じ位置に、同じ長さであるか。 */
const samePlace = (a: DOMRect, b: DOMRect) =>
	Math.abs(a.left - b.left) < 1 && Math.abs(a.top - b.top) < 1 && Math.abs(a.width - b.width) < 1;

/**
 * 旧と新で、字も字間も同じ行を探し、字の番号を対にする。並びの順は変えない(入れ替わった行は、組み直す)。
 * どちらの行も見えていなければ、対にしない(動かす必要がないため)。
 */
function keepRows(
	from: readonly Glyph[],
	to: readonly Glyph[],
	{ top, bottom }: { top: number; bottom: number }
): Map<number, number> {
	const rowsOf = (glyphs: readonly Glyph[]) => {
		const rows: { name: string; y: number; members: number[] }[] = [];
		glyphs.forEach((glyph, i) => {
			const last = rows[rows.length - 1];
			const row =
				last !== undefined && Math.abs(last.y - glyph.y) < 1
					? last
					: { name: '', y: glyph.y, members: [] };
			if (row !== last) rows.push(row);
			row.members.push(i);
			row.name += `${glyph.text}${glyph.x.toFixed(0)} `;
		});
		return rows.map((row) => ({
			...row,
			name: `${row.name}${glyphKey(glyphs[row.members[0]])}`
		}));
	};
	const visible = (y: number) => y >= top - 40 && y <= bottom;
	const kept = new Map<number, number>();
	const old = rowsOf(from);
	let next = 0;
	for (const row of rowsOf(to)) {
		if (row.members.length < 3) continue;
		const found = old.findIndex((other, k) => k >= next && other.name === row.name);
		if (found < 0) continue;
		next = found + 1;
		if (!visible(row.y) && !visible(old[found].y)) continue;
		row.members.forEach((j, n) => kept.set(old[found].members[n], j));
	}
	return kept;
}

/**
 * 旧の複製 `from` の字を動かして、新の複製 `to` の紙面にする。2 つの層は、重ねて見せておく。
 * 旧の字の座標は、今のページの座標に合わせておく(ページを移って、スクロールの位置が変わったときなど)。
 */
export function assemble(
	from: Pick<Replica, 'layer' | 'glyphs'>,
	to: Pick<Replica, 'layer' | 'glyphs'>,
	options: Partial<GatheringOptions> = {}
): Gathering {
	const { reach, share, speed, pace, avoid, compose, resize, autonomous, crowd, movable, ...rest } =
		{
			...defaults,
			...options
		};
	const seed = rest.seed ?? Math.floor(Math.random() * 1e6);
	const animations: Animation[] = [];
	const keyOf = (glyph: Glyph) =>
		resize ? `${glyph.text}\u0000${glyph.run.style['font-family']}` : glyphKey(glyph);
	const top = window.scrollY;
	const bottom = top + window.innerHeight;

	// 必ず歩く字。数の上限(`crowd`)で間引かず、ほかの字の席の取り合いにも、入れない
	const forced = autonomous ? pairSame(marked(from.glyphs, rest.pressed), marked(to.glyphs)) : [];
	const forcedFrom = new Set(forced.map(([i]) => i));
	const forcedTo = new Set(forced.map(([, j]) => j));

	/** 旧の字と、同じ行のまま送られる新の字の番号。 */
	const kept = autonomous
		? keepRows(from.glyphs, to.glyphs, { top, bottom })
		: new Map<number, number>();
	for (const [i, j] of kept) if (forcedFrom.has(i) || forcedTo.has(j)) kept.delete(i);
	const keptSeats = new Set(kept.values());

	const blocks = new Map<Element, number>();
	const toGlyphs = to.glyphs.map((glyph, j) => {
		const element = glyph.run.element.closest(blockSelector) ?? glyph.run.element;
		const block = blocks.get(element) ?? blocks.size;
		blocks.set(element, block);
		return {
			key: keyOf(glyph),
			x: glyph.x,
			y: glyph.y,
			block,
			movable: movable?.to[j] ?? (!keptSeats.has(j) && !forcedTo.has(j))
		};
	});
	// どの字がどの席を目指すかの見当だけを借りる(時刻と道筋は使わない)。
	// 字の都合で決めるときは、画面の中にいる字だけが、席を見つけられる
	const { pairs: matches } = planUnits(
		from.glyphs.map((glyph, i) => ({
			key: keyOf(glyph),
			x: glyph.x,
			y: glyph.y,
			movable:
				movable?.from[i] ??
				(glyph.y >= top && glyph.y <= bottom && !kept.has(i) && !forcedFrom.has(i))
		})),
		toGlyphs,
		{
			unit: 'block',
			leftover: 'drop',
			order: 'parallel',
			scope: 'region',
			timing: () => ({ move: 1, stagger: 0 }),
			appear: 1,
			focus: { top, bottom }
		}
	);
	const chosen =
		movable !== undefined
			? matches
			: awaken(
					matches.map(([i, j]) => ({ from: from.glyphs[i], to: to.glyphs[j] })),
					{ reach, share: Math.min(share, crowd / Math.max(1, matches.length)), seed }
				).map((k) => matches[k]);
	const pairs = [...chosen, ...forced];
	const titlePairs = pairs.filter(([, j]) => !autonomous && inHeading(to.glyphs[j]));
	const bodyPairs = pairs.filter(([, j]) => autonomous || !inHeading(to.glyphs[j]));

	// 行ごとに、読む順の字と、そのうち歩いてくる字(席)をまとめる
	type Row = { block: number; y: number; members: number[]; seats: number[] };
	const rows: Row[] = [];
	const rowOf: Row[] = [];
	toGlyphs.forEach((glyph, j) => {
		let row = rows.find((row) => row.block === glyph.block && Math.abs(row.y - glyph.y) < 1);
		if (row === undefined) {
			row = { block: glyph.block, y: glyph.y, members: [], seats: [] };
			rows.push(row);
		}
		row.members.push(j);
		rowOf[j] = row;
	});
	const visible = (y: number) => y >= top - 40 && y <= bottom;
	const seats = bodyPairs.map(([, j]) => ({ x: toGlyphs[j].x, y: toGlyphs[j].y }));
	bodyPairs.forEach(([, j], seat) => rowOf[j].seats.push(seat));
	for (const row of rows) {
		row.seats.sort((a, b) => toGlyphs[bodyPairs[a][1]].x - toGlyphs[bodyPairs[b][1]].x);
		if (!compose || !visible(row.y)) continue;
		// 本文がまだないうちは、行頭に詰めて並ぶ
		const left = Math.min(...row.members.map((j) => toGlyphs[j].x));
		const places = gather(
			row.seats.map((seat) => to.glyphs[bodyPairs[seat][1]]),
			left
		);
		row.seats.forEach((seat, n) => (seats[seat] = { x: places[n], y: row.y }));
	}

	/** 行を締める基準の位置。中央揃えの行は中央、ほかは行頭。 */
	const anchorOf = (row: Row) => {
		const first = to.glyphs[row.members[0]];
		const last = to.glyphs[row.members[row.members.length - 1]];
		return getComputedStyle(first.run.element).textAlign === 'center'
			? (first.x + last.x + last.width) / 2
			: first.x;
	};
	if (autonomous)
		bodyPairs.forEach(([, j], seat) => {
			// 字は、行のすぐ下まで歩き、そこから行の空きへ、まっすぐ入る
			const { x, y, height } = to.glyphs[j];
			seats[seat] = { x: loosen(x, anchorOf(rowOf[j])), y: y + height * 0.6 };
		});

	const walkers = bodyPairs.map(([i]) => {
		const glyph = from.glyphs[i];
		return {
			x: glyph.x,
			// 画面の外にいる字は、画面の縁から歩いてくる
			y: Math.min(Math.max(glyph.y, top - glyph.height), bottom),
			width: glyph.width,
			height: glyph.height
		};
	});
	/** 旧の字ごとの、目を覚ます時刻。去る字も、歩く字も、同じ気配に気づく。見えていない字は、待たない。 */
	const wakes = from.glyphs.map(() => 0);
	if (autonomous) {
		const seen = from.glyphs.flatMap((glyph, i) => (visible(glyph.y) ? [i] : []));
		stir(
			seen.map((i) => from.glyphs[i]),
			seed
		).forEach((wake, k) => (wakes[seen[k]] = wake));
	}
	const flock = autonomous
		? roam(
				walkers,
				seats,
				bodyPairs.map(([i]) => wakes[i]),
				seed
			)
		: walk(walkers, seats, { speed, avoid, seed });
	const title = exchange(
		titlePairs.map(([i, j]) => ({
			from: from.glyphs[i],
			to: to.glyphs[j],
			height: to.glyphs[j].height
		}))
	);

	/** 旧の字ごとの足あと。 */
	const tracks: Point[][] = [];
	const seated: boolean[] = [];
	/** 旧の字ごとの、席に着いたときの大きさ(元の大きさを 1 とする)。 */
	const scales: number[] = [];
	/** 旧の字ごとの、席の色。 */
	const colors: string[] = [];
	for (const [i, j] of pairs) colors[i] = to.glyphs[j].run.style.color;
	for (const [i, j] of pairs) scales[i] = to.glyphs[j].height / from.glyphs[i].height;
	bodyPairs.forEach(([i, j], k) => {
		tracks[i] = [...flock.tracks[k]];
		seated[j] = true;
	});
	titlePairs.forEach(([i, j], k) => {
		tracks[i] = title.tracks[k];
		seated[j] = true;
	});

	// 変わらない行の字は、ばらさずに、行ごと送る
	for (const [i, j] of kept) {
		const [a, b] = [from.glyphs[i], to.glyphs[j]];
		scales[i] = 1;
		colors[i] = b.run.style.color;
		seated[j] = true;
		tracks[i] =
			Math.hypot(a.x - b.x, a.y - b.y) < 0.5
				? [{ t: 0, x: b.x, y: b.y }]
				: [{ t: 0, x: a.x, y: a.y }, ...follow([a, b], feedStart, feedTime)];
	}

	// 本文は行ごとに生成する。その行へ歩いてくる字がそろったら、ほかの行を待たずに、間を空けて、残りの字を 1 字ずつ出す
	const births: number[] = [];
	for (const row of rows) {
		if (autonomous || !visible(row.y)) continue; // 画面の外は、はじめから見せる
		const inTitle = !autonomous && inHeading(to.glyphs[row.members[0]]);
		let cursor = inTitle
			? title.end
			: Math.max(0, ...row.seats.map((seat) => flock.arrivals[seat]));
		if (compose && row.seats.length > 0) {
			const room = makeRoom(
				row.seats.map((seat) => seats[seat].x),
				row.seats.map((seat) => toGlyphs[bodyPairs[seat][1]].x),
				row.y,
				cursor
			);
			row.seats.forEach((seat, n) => {
				tracks[bodyPairs[seat][0]].push(...room.tracks[n]);
			});
			cursor = room.end;
		}
		for (const j of row.members) {
			if (seated[j]) continue;
			births[j] = cursor;
			cursor += pace;
		}
	}

	/** 新の字ごとの、その字がいる行の組み方と、行の中での番号。 */
	const composed: { row: ComposedRow; n: number }[] = [];
	/** 旧の字ごとの、席に入り終える時刻。 */
	const inserted: number[] = [];
	if (autonomous) {
		const inView = rows
			.filter((row) => visible(row.y) && !row.members.every((j) => keptSeats.has(j)))
			.sort((a, b) => a.y - b.y);
		const interval = Math.min(rowInterval, composeSpan / Math.max(1, inView.length));
		const seatOf = new Map(bodyPairs.map(([, j], seat) => [j, seat]));
		rows.forEach((row) => {
			const rank = inView.indexOf(row);
			if (rank < 0 && row.seats.length === 0) return;
			const arrivals = row.members.map((j) => {
				const seat = seatOf.get(j);
				return seat === undefined ? undefined : flock.arrivals[seat];
			});
			const done = composeRow(
				row.members.map((j) => toGlyphs[j].x),
				arrivals,
				row.members.map((j) => chance(j, seed + 43)),
				anchorOf(row),
				composeStart + Math.max(0, rank) * interval + 90 * chance(rank + 1, seed + 44)
			);
			row.members.forEach((j, n) => {
				composed[j] = { row: done, n };
				if (!seated[j] && rank >= 0) births[j] = done.at[n];
			});
		});
		for (const [i, j] of bodyPairs) {
			const { row, n } = composed[j];
			const { x, y } = toGlyphs[j];
			const track = tracks[i];
			const from = track[track.length - 1];
			inserted[i] = from.t + insertTime;
			track.push(...follow([from, { x: row.loose[n], y }], from.t, insertTime).slice(1));
			track.push({ t: row.lock, x: row.loose[n], y });
			track.push(
				...follow(
					[
						{ x: row.loose[n], y },
						{ x, y }
					],
					row.lock,
					tightenTime
				).slice(1)
			);
		}
	}

	const spans = (layer: HTMLElement) => [...layer.querySelectorAll<HTMLElement>('[data-glyph]')];
	const fromSpans = spans(from.layer);
	const toSpans = spans(to.layer);
	const total = Math.max(1, ...tracks.flatMap((track) => track?.at(-1)?.t ?? 0));
	const hidden: Keyframe[] = [{ opacity: 0 }, { opacity: 0 }];
	const whole: KeyframeAnimationOptions = { duration: total, fill: 'both' };

	fromSpans.forEach((span, i) => {
		const track = tracks[i];
		if (track === undefined) {
			if (autonomous) release(span, from.glyphs[i]);
			animations.push(
				autonomous
					? span.animate([{ opacity: 1 }, { opacity: 0 }], {
							delay: wakes[i] * 0.7,
							duration: 160 + 120 * chance(i, seed + 33),
							easing: 'ease-in',
							fill: 'both'
						})
					: span.animate(hidden, whole)
			);
			return;
		}
		const glyph = from.glyphs[i];
		if (resize) release(span, glyph);
		// 歩き出してから着くまでに、少しずつ席の大きさになる。字の左上を基準にする
		// (前後の字に合わせて切り抜いた字は、要素の左端が並びの左端なので、その分をずらす)
		const [first, second] = track;
		const start =
			second !== undefined && second.x === first.x && second.y === first.y ? second.t : first.t;
		const walking = Math.max(1, (inserted[i] ?? track[track.length - 1].t) - start);
		const sizeAt = (t: number) =>
			1 + (scales[i] - 1) * Math.min(1, Math.max(0, (t - start) / walking));
		if (scales[i] !== 1)
			span.style.transformOrigin = `${span.dataset.contextual === undefined ? 0 : glyph.x - glyph.run.x}px 0`;
		const frames: Keyframe[] = track.map(({ t, x, y }) => ({
			offset: Math.min(1, t / total),
			transform:
				`translate(${x - glyph.x}px, ${y - glyph.y}px)` +
				(scales[i] === 1 ? '' : ` scale(${sizeAt(t)})`)
		}));
		frames.push({ offset: 1, transform: frames[frames.length - 1].transform });
		// 色の違う席(入力欄の薄い案内など)へ歩く字は、歩きながら、席の色になる
		const [color, seatColor] = [glyph.run.style.color, colors[i]];
		if (autonomous && seatColor !== color) {
			frames[0].color = color;
			frames[frames.length - 1].color = seatColor;
		}
		animations.push(span.animate(frames, whole));
	});

	let end = total;
	toSpans.forEach((span, j) => {
		if (seated[j]) {
			animations.push(span.animate(hidden, whole));
			return;
		}
		const at = births[j];
		if (at === undefined) return;
		if (!autonomous) {
			end = Math.max(end, at + 1);
			animations.push(
				span.animate([{ opacity: 0 }, { opacity: 1 }], { delay: at, duration: 1, fill: 'both' })
			);
			return;
		}
		release(span, to.glyphs[j]);
		// ベースラインに沿って、行へ差し込まれる。行がそろうと、締まって固まる
		const { row, n } = composed[j];
		const drift = row.loose[n] - to.glyphs[j].x;
		const duration = row.lock + tightenTime - at;
		end = Math.max(end, at + duration);
		const slid = (x: number) => `translate(${x}px, 0)`;
		animations.push(
			span.animate(
				[
					{ opacity: 0, transform: slid(drift + to.glyphs[j].width * 0.5), easing: press },
					{ opacity: 1, transform: slid(drift), offset: insertTime / duration },
					{ opacity: 1, transform: slid(drift), offset: (row.lock - at) / duration, easing: press },
					{ opacity: 1, transform: slid(0) }
				],
				{ delay: at, duration, fill: 'both' }
			)
		);
	});
	const lines = (layer: HTMLElement, selector: string) => [
		...layer.querySelectorAll<HTMLElement>(selector)
	];
	const oldLines = lines(from.layer, '[data-decoration], [data-fixture]');
	const newLines = lines(to.layer, '[data-decoration], [data-fixture]');
	// 場所の変わらない線は、引き直さない。旧の線を消し、新の線を、はじめから見せる
	const stays = new Set<HTMLElement>();
	const gone = new Set<HTMLElement>();
	if (autonomous) {
		const places = oldLines.map((line) => line.getBoundingClientRect());
		for (const line of newLines) {
			const place = line.getBoundingClientRect();
			const k = places.findIndex((old, k) => !gone.has(oldLines[k]) && samePlace(old, place));
			if (k < 0) continue;
			stays.add(line);
			gone.add(oldLines[k]);
		}
	}
	for (const line of oldLines)
		animations.push(autonomous && !gone.has(line) ? shrink(line, 0) : line.animate(hidden, whole));
	// 下線は、行が固まってから引く(`autonomous`)。そうでなければ、最後に引く
	const underlined = [...new Set(to.glyphs.map((glyph) => glyph.run))].filter(
		(run) => run.decoration !== null
	);
	const ready = new Map<Glyph['run'], number>();
	composed.forEach(({ row }, j) => {
		const { run } = to.glyphs[j];
		ready.set(run, Math.max(ready.get(run) ?? 0, row.lock + tightenTime * 0.6));
	});
	const finish = end;
	lines(to.layer, '[data-decoration]').forEach((line, n) => {
		if (!autonomous) {
			animations.push(
				line.animate([{ opacity: 0 }, { opacity: 1 }], {
					delay: finish - 1,
					duration: 1,
					fill: 'both'
				})
			);
			return;
		}
		if (stays.has(line)) return;
		const delay = ready.get(underlined[n]) ?? 0;
		end = Math.max(end, delay + spreadTime);
		animations.push(spread(line, delay));
	});
	// 罫線と枠は、旧の線が縮みきってから引く(字でないものは、`fixtures` を付けた複製にだけある)
	lines(to.layer, '[data-fixture]').forEach((line, n) => {
		if (!stays.has(line)) animations.push(spread(line, shrinkTime + 260 * chance(n, seed + 63)));
	});

	return {
		animations,
		walked: pairs.length,
		removed: from.glyphs.length - pairs.length,
		born: to.glyphs.length - pairs.length,
		headingEnd: title.end,
		end
	};
}
