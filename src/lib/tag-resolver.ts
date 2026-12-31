import type { SprigNode } from './sprig-node';
import { findDuplicateIds } from './sprig-node-lookup';
import type { Tag } from './tag';

/** タグが、存在しない Node を参照していることを表すエラー。 */
export class MissingTagSprigNodeError extends Error {
	readonly tagId: string;
	readonly missingIds: readonly string[];

	constructor(tagId: string, missingIds: readonly string[]) {
		super(`タグ ${tagId} が、存在しない Node を参照しています: ${missingIds.join(', ')}`);
		this.name = 'MissingTagSprigNodeError';
		this.tagId = tagId;
		this.missingIds = missingIds;
	}
}

/**
 * ID からタグを引く関数を作る。
 * ID が重複していると、どれを返すべきか決められないので例外にする。
 * 未知の ID には `undefined` を返す(例外にはしない)。
 */
export function createTagLookup(tags: readonly Tag[]): (id: string) => Tag | undefined {
	const duplicates = findDuplicateIds(tags);
	if (duplicates.length > 0) {
		throw new Error(`タグの ID が重複しています: ${duplicates.join(', ')}`);
	}
	const byId = new Map(tags.map((tag) => [tag.id, tag]));
	return (id) => byId.get(id);
}

/**
 * タグが結びつける Node を、タグに定義された順序で返す。入力は変更せず、新しい配列を返す。
 * 存在しない Node ID を含む場合は、すべての欠けた ID を示して `MissingTagSprigNodeError` を投げる。
 */
export function resolveTagNodes(
	tag: Tag,
	lookup: (id: string) => SprigNode | undefined
): SprigNode[] {
	const resolved: SprigNode[] = [];
	const missingIds: string[] = [];
	for (const nodeId of tag.nodeIds) {
		const node = lookup(nodeId);
		if (node === undefined) missingIds.push(nodeId);
		else resolved.push(node);
	}
	if (missingIds.length > 0) throw new MissingTagSprigNodeError(tag.id, missingIds);
	return resolved;
}

/**
 * Node ID から、その Node を結びつけるタグを引く関数を作る。タグは与えられた順序で返す。
 * どのタグにも結びつけられていない ID や、未知の ID には空の配列を返す(例外にはしない)。
 */
export function createTagsByNode(tags: readonly Tag[]): (nodeId: string) => Tag[] {
	const byNode = new Map<string, Tag[]>();
	for (const tag of tags) {
		for (const nodeId of new Set(tag.nodeIds)) {
			const list = byNode.get(nodeId);
			if (list === undefined) byNode.set(nodeId, [tag]);
			else list.push(tag);
		}
	}
	return (nodeId) => [...(byNode.get(nodeId) ?? [])];
}
