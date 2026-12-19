import type { Arrangement, VersionPin } from './arrangement';
import { resolveArrangement, MissingArrangementNodeError } from './arrangement-resolver';
import type { ResolvedItem } from './arrangement-resolver';
import type { SprigNodeLookup } from './sprig-node-lookup';
import type { Tag } from './tag';

/**
 * 読者が作る「紙面」の試作。Node の版つきの列(結果)で表す。
 * 操作(絞る・除く)は、結果の列を変えるだけで、操作の履歴は持たない。
 * URL の書き方は仮のもの(`node-1@1,node-2@1` のように、`ID@版` をコンマで並べる)。
 */
export type Composition = readonly VersionPin[];

/** 紙面を、URL に書く文字列にする。 */
export function encodeComposition(pins: Composition): string {
	return pins.map(({ id, version }) => `${id}@${version}`).join(',');
}

/** 紙面を、URL の問い合わせ部分(`n=…`)にする。`@` とコンマは、読みやすさのため、そのまま残す。 */
export function compositionQuery(pins: Composition): string {
	const value = encodeURIComponent(encodeComposition(pins))
		.replaceAll('%40', '@')
		.replaceAll('%2C', ',');
	return `n=${value}`;
}

/** URL の文字列を読み取った結果。問題があれば、すべて集めて返す(例外にしない)。 */
export type DecodedComposition = { pins: VersionPin[]; problems: string[] };

/**
 * URL に書かれた文字列を、紙面にする。空の文字列は、空の紙面。
 * 書式の誤り、同じ Node の重複を、すべて集めて返す。Node が存在するかは、ここでは見ない。
 */
export function decodeComposition(text: string): DecodedComposition {
	const pins: VersionPin[] = [];
	const problems: string[] = [];
	const seen = new Set<string>();
	const tokens = text === '' ? [] : text.split(',');
	for (const token of tokens) {
		const match = /^(.+)@(\d+)$/.exec(token);
		const version = match === null ? 0 : Number(match[2]);
		if (match === null || version < 1) {
			problems.push(`読み取れない指定です: ${token}`);
			continue;
		}
		const id = match[1];
		if (seen.has(id)) {
			problems.push(`同じ Node が複数回指定されています: ${id}`);
			continue;
		}
		seen.add(id);
		pins.push({ id, version });
	}
	return { pins, problems };
}

/** タグで絞る。紙面のうち、そのタグが結びつける Node だけを残す(積)。順序は変えない。 */
export function narrowByTag(pins: Composition, tag: Tag): VersionPin[] {
	const ids = new Set(tag.nodeIds);
	return pins.filter((pin) => ids.has(pin.id));
}

/** 紙面から、Node を 1 つ除く。順序は変えない。 */
export function excludeNode(pins: Composition, id: string): VersionPin[] {
	return pins.filter((pin) => pin.id !== id);
}

/** 紙面に Node を足した結果。足せないときは、例外にせず、理由を返す。 */
export type AddResult = { ok: true; pins: VersionPin[] } | { ok: false; message: string };

/**
 * 紙面に、既にある Node の最新の版を足す。`after` の Node の直後に置く。省略すると、末尾に置く。
 * 存在しない Node、すでに紙面にある Node、紙面にない `after` は、足さずに、理由を返す。
 */
export function addNode(
	pins: Composition,
	id: string,
	lookup: SprigNodeLookup,
	after?: string
): AddResult {
	const node = lookup(id);
	if (node === undefined) return { ok: false, message: `存在しない Node です: ${id}` };
	if (pins.some((pin) => pin.id === id)) {
		return { ok: false, message: `すでに紙面にある Node です: ${id}` };
	}
	const added = { id, version: node.version };
	if (after === undefined) return { ok: true, pins: [...pins, added] };
	const index = pins.findIndex((pin) => pin.id === after);
	if (index < 0) return { ok: false, message: `紙面にない Node の後ろには置けません: ${after}` };
	return { ok: true, pins: [...pins.slice(0, index + 1), added, ...pins.slice(index + 1)] };
}

/** 紙面を、Arrangement として表す。読者の紙面も、著者の記事と同じ型で書ける。 */
export function compositionToArrangement(pins: Composition): Arrangement {
	return {
		id: 'composition',
		title: '組み替えた紙面',
		skeleton: { nodes: pins, edges: [] },
		order: pins.map(({ id }) => ({ kind: 'node', id })),
		showGraph: false
	};
}

/** 紙面を解決した結果。存在しない Node(または版)があれば、その ID を返す。 */
export type ResolvedComposition =
	{ ok: true; items: ResolvedItem[] } | { ok: false; missingIds: string[] };

/** 紙面を、Node の本体に解決する。存在しない Node・版は、例外にせず、結果で知らせる。 */
export function resolveComposition(
	pins: Composition,
	lookup: SprigNodeLookup
): ResolvedComposition {
	try {
		return { ok: true, items: resolveArrangement(compositionToArrangement(pins), lookup) };
	} catch (error) {
		if (error instanceof MissingArrangementNodeError) {
			return { ok: false, missingIds: [...error.missingIds] };
		}
		throw error;
	}
}
