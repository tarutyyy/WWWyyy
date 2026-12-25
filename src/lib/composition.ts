import type { Arrangement, VersionPin } from './arrangement';
import { resolveArrangement, MissingArrangementNodeError } from './arrangement-resolver';
import type { ResolvedItem } from './arrangement-resolver';
import type { CombinationEdge } from './combination-edge';
import type { SprigNode } from './sprig-node';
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

/** 2 つの紙面が、同じ Node の同じ版を、同じ順に並べているか。 */
export function isSameComposition(a: Composition, b: Composition): boolean {
	return encodeComposition(a) === encodeComposition(b);
}

/** 紙面のもとになる読み順から、Node だけを取り出す。 */
export function pinsOf(items: readonly ResolvedItem[]): VersionPin[] {
	return items.flatMap((item) =>
		item.kind === 'node' ? [{ id: item.node.id, version: item.node.version }] : []
	);
}

/**
 * もとの読み順(記事など)を組み替えた紙面。題名と組版だけでなく、著者のつなぎの文言も、できるだけ残す。
 * つなぎは、その前後の Node が、もとと同じく隣り合っているときだけ残す
 * (著者が書いたのとは違う流れの中に、著者の言葉を置かないため)。書き出しと結びも、最初と最後の Node が同じときだけ残す。
 */
export function recompose(
	original: readonly ResolvedItem[],
	pins: Composition,
	lookup: SprigNodeLookup
): ResolvedComposition {
	const resolved = resolveComposition(pins, lookup);
	if (!resolved.ok || resolved.items.length === 0) return resolved;

	const between = new Map<string, ResolvedItem[]>();
	const place = (before: string, after: string) => `${before}>${after}`;
	const nameOf = (item: ResolvedItem) =>
		item.kind === 'node' ? `${item.node.id}@${item.node.version}` : '';
	let before = '';
	let texts: ResolvedItem[] = [];
	for (const item of original) {
		if (item.kind === 'text') texts.push(item);
		else {
			between.set(place(before, nameOf(item)), texts);
			before = nameOf(item);
			texts = [];
		}
	}
	between.set(place(before, ''), texts);

	const names = resolved.items.map(nameOf);
	const items = resolved.items.flatMap((item, n) => [
		...(between.get(place(names[n - 1] ?? '', names[n])) ?? []),
		item
	]);
	return {
		ok: true,
		items: [...items, ...(between.get(place(names[names.length - 1], '')) ?? [])]
	};
}

/** 紙面に足せる Node と、足した後の紙面。`why` は、足せる理由(著者が書いた関係の理由か、タグの名前)。 */
export interface Suggestion {
	readonly node: SprigNode;
	readonly why: string;
	readonly pins: Composition;
}

/**
 * 今の紙面に足せる Node を選ぶ。もとの紙面から除いた Node、著者が関係を見いだした Node、同じタグの Node の順。
 * 除いた Node は、もとの場所に戻す。ほかは、繋がりのある Node の直後に置く。新しい関係は作らない。
 */
export function suggestNodes(
	pins: Composition,
	original: Composition,
	source: {
		readonly lookup: SprigNodeLookup;
		readonly edges: readonly CombinationEdge[];
		readonly tags: readonly Tag[];
	},
	limit = 5
): Suggestion[] {
	const found = new Map<string, Suggestion>();
	const position = (id: string) => pins.findIndex((pin) => pin.id === id);
	const suggest = (id: string, why: string, after: number, version?: number) => {
		if (found.has(id) || position(id) >= 0) return;
		const node = source.lookup(id, version);
		if (node === undefined) return;
		const pin = { id, version: node.version };
		found.set(id, {
			node,
			why,
			pins: [...pins.slice(0, after + 1), pin, ...pins.slice(after + 1)]
		});
	};

	original.forEach(({ id, version }, n) => {
		const earlier = original.slice(0, n).findLast((pin) => position(pin.id) >= 0);
		suggest(id, '除いたもの', earlier === undefined ? -1 : position(earlier.id), version);
	});
	for (const { tail, head, reason } of source.edges) {
		const ends = [...tail, ...head];
		const after = Math.max(...ends.map(position));
		if (after >= 0) for (const id of ends) suggest(id, reason, after);
	}
	for (const { name, nodeIds } of source.tags) {
		const after = Math.max(-1, ...nodeIds.map(position));
		if (after >= 0) for (const id of nodeIds) suggest(id, name, after);
	}
	return [...found.values()].slice(0, limit);
}
