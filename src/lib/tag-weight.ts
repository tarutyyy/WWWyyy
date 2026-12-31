import type { Tag } from './tag';

/**
 * タグの重み。結びつける Node の数(同じ ID の重複は 1 つと数える)。
 * Node を持たないタグの重みは 0。例外にはしない。
 * 重要度はデータに持たせず、結びつきから毎回計算する。
 */
export function calculateTagWeight(tag: Tag): number {
	return new Set(tag.nodeIds).size;
}

/** タグごとの重みを、与えられた順序のまま返す。入力は変更しない。 */
export function calculateTagWeights(
	tags: readonly Tag[]
): { readonly tag: Tag; readonly weight: number }[] {
	return tags.map((tag) => ({ tag, weight: calculateTagWeight(tag) }));
}
