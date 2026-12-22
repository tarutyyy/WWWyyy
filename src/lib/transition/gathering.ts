// 文字遷移エンジンの検証 — 字が自分たちで紙面になる。
//
// 旧の紙面の字が、新の紙面へ組み変わる動きの全体。決め方は、著者が見比べて選んだもの(2026-12-23)を初期値にしている。
// 1. どの字が動くかを、文章の意味ではなく、字の都合で決める(`flock.ts` の `awaken`)。
// 2. 字は、それぞれ違う時に目を覚まし、自分の席へ歩く(`walk`)。見出しの字は、行の上と下に分かれて入れ替わる(`exchange`)。
// 3. 行へ歩いてくる字がそろったら、その行の残りの字を、1 字ずつ高速に出す。ほかの行は待たない。
// 動く範囲は、画面に見えている所だけ。見えていない所は、始めた瞬間に組み上がる。
import { awaken, walk, type Point } from './flock.ts';
import { glyphKey, planUnits } from './match.ts';
import type { Glyph, Replica } from './replica.ts';
import { exchange, gather, makeRoom } from './typeset.ts';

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
	compose: false
};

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
 * 旧の複製 `from` の字を動かして、新の複製 `to` の紙面にする。2 つの層は、重ねて見せておく。
 * 旧の字の座標は、今のページの座標に合わせておく(ページを移って、スクロールの位置が変わったときなど)。
 */
export function assemble(
	from: Pick<Replica, 'layer' | 'glyphs'>,
	to: Pick<Replica, 'layer' | 'glyphs'>,
	options: Partial<GatheringOptions> = {}
): Gathering {
	const { reach, share, speed, pace, avoid, compose, movable, ...rest } = {
		...defaults,
		...options
	};
	const seed = rest.seed ?? Math.floor(Math.random() * 1e6);
	const animations: Animation[] = [];
	const top = window.scrollY;
	const bottom = top + window.innerHeight;

	const blocks = new Map<Element, number>();
	const toGlyphs = to.glyphs.map((glyph, j) => {
		const element = glyph.run.element.closest(blockSelector) ?? glyph.run.element;
		const block = blocks.get(element) ?? blocks.size;
		blocks.set(element, block);
		return {
			key: glyphKey(glyph),
			x: glyph.x,
			y: glyph.y,
			block,
			movable: movable?.to[j] ?? true
		};
	});
	// どの字がどの席を目指すかの見当だけを借りる(時刻と道筋は使わない)。
	// 字の都合で決めるときは、画面の中にいる字だけが、席を見つけられる
	const { pairs: matches } = planUnits(
		from.glyphs.map((glyph, i) => ({
			key: glyphKey(glyph),
			x: glyph.x,
			y: glyph.y,
			movable: movable?.from[i] ?? (glyph.y >= top && glyph.y <= bottom)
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
	const pairs =
		movable !== undefined
			? matches
			: awaken(
					matches.map(([i, j]) => ({ from: from.glyphs[i], to: to.glyphs[j] })),
					{ reach, share, seed }
				).map((k) => matches[k]);
	const titlePairs = pairs.filter(([, j]) => inHeading(to.glyphs[j]));
	const bodyPairs = pairs.filter(([, j]) => !inHeading(to.glyphs[j]));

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
	const flock = walk(walkers, seats, { speed, avoid, seed });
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
	bodyPairs.forEach(([i, j], k) => {
		tracks[i] = [...flock.tracks[k]];
		seated[j] = true;
	});
	titlePairs.forEach(([i, j], k) => {
		tracks[i] = title.tracks[k];
		seated[j] = true;
	});

	// 本文は行ごとに生成する。その行へ歩いてくる字がそろったら、ほかの行を待たずに、間を空けて、残りの字を 1 字ずつ出す
	const births: number[] = [];
	for (const row of rows) {
		if (!visible(row.y)) continue; // 画面の外は、はじめから見せる
		const inTitle = inHeading(to.glyphs[row.members[0]]);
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

	const spans = (layer: HTMLElement) => [...layer.querySelectorAll<HTMLElement>('[data-glyph]')];
	const fromSpans = spans(from.layer);
	const toSpans = spans(to.layer);
	const total = Math.max(1, ...tracks.flatMap((track) => track?.at(-1)?.t ?? 0));
	const hidden: Keyframe[] = [{ opacity: 0 }, { opacity: 0 }];
	const whole: KeyframeAnimationOptions = { duration: total, fill: 'both' };

	fromSpans.forEach((span, i) => {
		const track = tracks[i];
		if (track === undefined) {
			animations.push(span.animate(hidden, whole));
			return;
		}
		const glyph = from.glyphs[i];
		const frames: Keyframe[] = track.map(({ t, x, y }) => ({
			offset: Math.min(1, t / total),
			transform: `translate(${x - glyph.x}px, ${y - glyph.y}px)`
		}));
		frames.push({ offset: 1, transform: frames[frames.length - 1].transform });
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
		end = Math.max(end, at + 1);
		animations.push(
			span.animate([{ opacity: 0 }, { opacity: 1 }], { delay: at, duration: 1, fill: 'both' })
		);
	});
	for (const line of from.layer.querySelectorAll<HTMLElement>('[data-decoration]'))
		animations.push(line.animate(hidden, whole));
	for (const line of to.layer.querySelectorAll<HTMLElement>('[data-decoration]'))
		animations.push(
			line.animate([{ opacity: 0 }, { opacity: 1 }], { delay: end - 1, duration: 1, fill: 'both' })
		);

	return {
		animations,
		walked: pairs.length,
		removed: from.glyphs.length - pairs.length,
		born: to.glyphs.length - pairs.length,
		headingEnd: title.end,
		end
	};
}
