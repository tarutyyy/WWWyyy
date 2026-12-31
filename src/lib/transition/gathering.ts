// 文字遷移エンジンの検証 — 字が自分たちで紙面になる。
//
// 旧の紙面の字が、新の紙面へ組み変わる動きの全体。決め方は、著者が見比べて選んだもの(2026-12-23)を初期値にしている。
// 1. どの字が動くかを、文章の意味ではなく、字の都合で決める(`flock.ts` の `awaken`)。
// 2. 本物のページ(`autonomous`)では、字は周りを見て自分で動き出し、まっすぐ席へ移る(`settle.ts`)。残りの字は、その場に現れる。
//    試作では、それぞれ違う時に目を覚まし、ほかの字を避けながら席へ歩く(`walk`)。
// 動く範囲は、画面に見えている所だけ。見えていない所は、始めた瞬間に組み上がる。
import { awaken, walk, type Point } from './flock.ts';
import { glyphKey, planUnits } from './match.ts';
import type { Glyph, Replica } from './replica.ts';
import { pairSame, type MarkedGlyph } from './same.ts';
import { fill, settle } from './settle.ts';
import { exchange, follow, gather, makeRoom } from './typeset.ts';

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
	 * 本物のページの組み変え。歩く字は、周りを見て自分で動き出し、まっすぐ席へ移る(`settle.ts`)。
	 * 残りの字は、行の中で先に着いた字の隣から、その場に現れる。見出しも、ほかの字と同じように組む。
	 */
	readonly autonomous: boolean;
	/** 歩く字の数の上限。超えるときは、`share` を下げる(字の多い紙面が、やかましくならないように)。 */
	readonly crowd: number;
	/** 読者が押した要素。この中の印(`data-same`)の付いた字は、必ず歩く。 */
	readonly pressed?: Element;
	/** 必ず歩く字の組 `[旧の番号, 新の番号]`。書かなければ、印から決める(`same.ts`)。 */
	readonly forced?: readonly (readonly [number, number])[];
	/** 変わらない行を、行ごと送るか(書かなければ送る)。 */
	readonly keep?: boolean;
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
/** 新しい字が現れ始める時刻と、1 字が現れる時間(ミリ秒)。 */
const bornStart = 260;
const bornTime = 220;
/** 下の字を待たない線(罫線、入力欄の枠)を引き始める時刻(ミリ秒)。 */
const lineDelay = 280;
/** 使わない字が消える時間(ミリ秒)。 */
const leaveTime = 220;
/** 変わらない行を、行ごと送り始める時刻と、送る時間(ミリ秒)。使わない字が消えてから送る。 */
const feedStart = 300;
const feedTime = 460;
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
	const forced =
		rest.forced ??
		(autonomous ? pairSame(marked(from.glyphs, rest.pressed), marked(to.glyphs)) : []);
	const forcedFrom = new Set(forced.map(([i]) => i));
	const forcedTo = new Set(forced.map(([, j]) => j));

	/** 旧の字と、同じ行のまま送られる新の字の番号。 */
	const kept =
		autonomous && rest.keep !== false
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

	// 画面の中で組み直す行を、上から順に並べる。新しい字は、この順に現れ始める
	const inView = autonomous
		? rows
				.filter((row) => visible(row.y) && !row.members.every((j) => keptSeats.has(j)))
				.sort((a, b) => a.y - b.y)
		: [];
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
	// 最初に動くのは、読者が押した字。押していなければ、必ず歩く字(サイト名など)。
	// 活字棚からの登場(`rest.forced`)では、どの字にも触れていないので、それぞれの都合で動き出す
	const pressedSeats = bodyPairs.flatMap(([i], k) =>
		rest.pressed?.contains(from.glyphs[i].run.same?.element ?? null) ? [k] : []
	);
	const touched = pressedSeats.length
		? pressedSeats
		: bodyPairs.flatMap(([i], k) => (!rest.forced && forcedFrom.has(i) ? [k] : []));
	const local = autonomous ? settle(walkers, seats, touched) : undefined;
	const flock = local ?? walk(walkers, seats, { speed, avoid, seed });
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
	/** 旧の字ごとの、向かう新の字。 */
	const seatOf: number[] = [];
	for (const [i, j] of [...pairs, ...kept]) seatOf[i] = j;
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

	/** 新の字の run ごとの、下線を引き始める時刻。字が集まる途中から引く。 */
	const drawn = new Map<Glyph['run'], number>();
	if (local) {
		// 行の中では、落ち着いた字の隣から現れる。下線は、その下の字がそろったら引く
		const arrivalOf = new Map(bodyPairs.map(([, j], k) => [j, local.arrivals[k]]));
		let above = bornStart;
		for (const row of inView) {
			const settled = row.members.map((j) => arrivalOf.get(j));
			const times = fill(settled, above);
			row.members.forEach((j, n) => {
				if (!seated[j]) births[j] = times[n];
				const { run } = to.glyphs[j];
				drawn.set(run, Math.max(drawn.get(run) ?? 0, times[n]));
			});
			above = Math.min(...times) + 40;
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
			const { x, y } = from.glyphs[i];
			const noticed = local
				? Math.min(
						450,
						...walkers.map((w, k) => local.starts[k] + Math.hypot(w.x - x, w.y - y) * 0.9)
					)
				: 0;
			animations.push(
				autonomous
					? span.animate([{ opacity: 1 }, { opacity: 0 }], {
							delay: noticed,
							duration: leaveTime,
							easing: 'ease-in',
							fill: 'both'
						})
					: span.animate(hidden, whole)
			);
			return;
		}
		const glyph = from.glyphs[i];
		if (resize) release(span, glyph);
		const [first, second] = track;
		const start =
			second !== undefined && second.x === first.x && second.y === first.y ? second.t : first.t;
		const walking = Math.max(1, track[track.length - 1].t - start);
		const sizeAt = (t: number) =>
			1 + (scales[i] - 1) * Math.min(1, Math.max(0, (t - start) / walking));

		// 本物のページでは、動き出すときに、行き先の字へ持ち替えて、その字を歩かせる。旧の字を移動・拡大縮小したまま
		// 着くと、本来の大きさで置いた字と輪郭がわずかに違い、本物の紙面に切り替わる瞬間に、ずれて見える。
		const j = seatOf[i];
		const carrier = autonomous ? toSpans[j] : span;
		const base = autonomous ? to.glyphs[j] : glyph;
		const baseSize = autonomous ? scales[i] : 1;
		if (autonomous) {
			// 行き先の字は、描き方を変えない(前後の字に合わせて切り抜いた字を、1 字に描き直すと、位置がわずかに変わる)
			carrier.dataset.walker = glyph.text;
			const swap: KeyframeAnimationOptions = { delay: start, duration: 1, fill: 'both' };
			animations.push(
				span.animate([{ opacity: 1 }, { opacity: 0 }], swap),
				carrier.animate([{ opacity: 0 }, { opacity: 1 }], { ...swap, fill: 'backwards' })
			);
		}
		// 歩き出してから着くまでに、少しずつ席の大きさになる。字の左上を基準にする
		// (前後の字に合わせて切り抜いた字は、要素の左端が並びの左端なので、その分をずらす)
		if (scales[i] !== 1)
			carrier.style.transformOrigin = `${carrier.dataset.contextual === undefined ? 0 : base.x - parseFloat(carrier.style.left)}px 0`;
		// 本物のページでは、席に着いた瞬間に、動きを終える(後ろに値を残さない)。動きが残っている字は、
		// 置いただけの字と描き方が違うので、本物の紙面に切り替わる瞬間に、ずれて見える。
		const ownTime = autonomous ? Math.max(1, track[track.length - 1].t) : total;
		const frames: Keyframe[] = track.map(({ t, x, y }) => ({
			offset: Math.min(1, t / ownTime),
			transform:
				`translate(${x - base.x}px, ${y - base.y}px)` +
				(scales[i] === 1 ? '' : ` scale(${sizeAt(t) / baseSize})`)
		}));
		frames.push({ offset: 1, transform: frames[frames.length - 1].transform });
		// 色の違う席(入力欄の薄い案内など)へ歩く字は、歩きながら、席の色になる
		const [color, seatColor] = [glyph.run.style.color, colors[i]];
		if (autonomous && seatColor !== color) {
			frames[0].color = color;
			frames[frames.length - 1].color = seatColor;
		}
		animations.push(
			carrier.animate(frames, autonomous ? { duration: ownTime, fill: 'backwards' } : whole)
		);
	});

	let end = total;
	toSpans.forEach((span, j) => {
		if (seated[j]) {
			// 本物のページでは、歩いてくる字が、この字そのもの(上で動かしている)
			if (!autonomous) animations.push(span.animate(hidden, whole));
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
		// その場に、そのまま現れる。位置は動かさない
		end = Math.max(end, at + bornTime);
		animations.push(
			span.animate([{ opacity: 0 }, { opacity: 1 }], {
				delay: at,
				duration: bornTime,
				easing: 'ease-out',
				fill: 'both'
			})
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
	// 下線は、字が集まる途中から引く(`autonomous`)。そうでなければ、最後に引く
	const underlined = [...new Set(to.glyphs.map((glyph) => glyph.run))].filter(
		(run) => run.decoration !== null
	);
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
		const delay = drawn.get(underlined[n]) ?? lineDelay;
		end = Math.max(end, delay + spreadTime);
		animations.push(spread(line, delay));
	});
	// 罫線と枠も、同じように引く(字でないものは、`fixtures` を付けた複製にだけある)
	for (const line of lines(to.layer, '[data-fixture]')) {
		if (stays.has(line)) continue;
		end = Math.max(end, lineDelay + spreadTime);
		animations.push(spread(line, lineDelay));
	}

	return {
		animations,
		walked: pairs.length,
		removed: from.glyphs.length - pairs.length,
		born: to.glyphs.length - pairs.length,
		headingEnd: title.end,
		end
	};
}
