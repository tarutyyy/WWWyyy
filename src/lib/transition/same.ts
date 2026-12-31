// 「同じものを指す印」(`data-same`)で、旧と新の字を組にする。
// 読者が押した題名と、サイト名は、字の都合ではなく、この印で必ず歩かせる(`docs/concept.md`)。
// DOM に依存しない純粋な計算にして、単体テストで確かめる。

export interface MarkedGlyph {
	readonly text: string;
	/** 印の値。印のない字は `null`。 */
	readonly mark: string | null;
	/** 印の付いた要素。同じ印が 1 つの紙面に 2 か所あるとき(左上と紙面の終わりの名前など)を、区別する。 */
	readonly group: unknown;
	/** 画面の中に見えているか。 */
	readonly visible: boolean;
	/** 読者が押した所の字か。 */
	readonly pressed: boolean;
}

/** 印ごとに、字を、要素ごとのまとまりに分ける。 */
function groupsOf(glyphs: readonly MarkedGlyph[]) {
	const marks = new Map<string, Map<unknown, number[]>>();
	glyphs.forEach(({ mark, group }, i) => {
		if (mark === null) return;
		const groups = marks.get(mark) ?? new Map<unknown, number[]>();
		marks.set(mark, groups);
		const members = groups.get(group) ?? [];
		groups.set(group, members);
		members.push(i);
	});
	return new Map([...marks].map(([mark, groups]) => [mark, [...groups.values()]]));
}

/**
 * 必ず歩く字の組 `[旧の番号, 新の番号]`。同じ印の、同じ順番の字どうしを組にする。
 * 旧は、押した所を優先し、なければ見えている所。新は、見えている所だけ(見えない所へ、歩かせない)。
 */
export function pairSame(
	from: readonly MarkedGlyph[],
	to: readonly MarkedGlyph[]
): [number, number][] {
	const targets = groupsOf(to);
	return [...groupsOf(from)].flatMap(([mark, sources]) => {
		const source =
			sources.find((group) => group.some((i) => from[i].pressed)) ??
			sources.find((group) => group.some((i) => from[i].visible)) ??
			sources[0];
		const target = targets.get(mark)?.find((group) => group.some((j) => to[j].visible));
		if (target === undefined) return [];
		return source.flatMap((i, n): [number, number][] => {
			const j = target[n];
			return j !== undefined && from[i].text === to[j].text ? [[i, j]] : [];
		});
	});
}
