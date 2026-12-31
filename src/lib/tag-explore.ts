import type { Tag } from './tag';
import { searchTags } from './tag-search';

/** 選んだタグと、Node を共有するタグ(選んだタグ自身は含まない)。共有する Node が多い順。 */
export function relatedTags(tags: readonly Tag[], tagId: string): Tag[] {
	const selected = tags.find((tag) => tag.id === tagId);
	if (selected === undefined) return [];
	const selectedNodes = new Set(selected.nodeIds);
	return tags
		.filter((tag) => tag.id !== tagId)
		.map((tag) => ({
			tag,
			shared: new Set(tag.nodeIds.filter((id) => selectedNodes.has(id))).size
		}))
		.filter(({ shared }) => shared > 0)
		.sort((a, b) => b.shared - a.shared)
		.map(({ tag }) => tag);
}

/**
 * 検索欄の動き。タグの選択と自由記述は、どちらか片方だけでも使える。
 * - 選択だけ: 選んだタグと、それと Node を共有するタグ。
 * - 自由記述だけ: すべてのタグから、名前と別名のあいまい検索。
 * - 両方: 選んだタグと、それと Node を共有するタグの中から、あいまい検索。
 * - どちらも空: 空の配列。存在しないタグの選択も、空の配列。
 */
export function exploreTags(
	tags: readonly Tag[],
	input: { readonly tagId?: string; readonly query?: string }
): Tag[] {
	const tagId = input.tagId ?? '';
	const query = input.query ?? '';
	const hasQuery = query.trim() !== '';

	if (tagId === '') {
		return hasQuery ? searchTags(tags, query).map(({ tag }) => tag) : [];
	}

	const selected = tags.find((tag) => tag.id === tagId);
	if (selected === undefined) return [];
	const candidates = [selected, ...relatedTags(tags, tagId)];
	return hasQuery ? searchTags(candidates, query).map(({ tag }) => tag) : candidates;
}
