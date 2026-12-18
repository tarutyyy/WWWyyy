import type { Spore } from './spore';
import { findDuplicateIds } from './spore-lookup';
import type { Tag } from './tag';

/** タグが、存在しないスポアを参照していることを表すエラー。 */
export class MissingTagSporeError extends Error {
	readonly tagId: string;
	readonly missingIds: readonly string[];

	constructor(tagId: string, missingIds: readonly string[]) {
		super(`タグ ${tagId} が、存在しないスポアを参照しています: ${missingIds.join(', ')}`);
		this.name = 'MissingTagSporeError';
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
 * タグが結びつけるスポアを、タグに定義された順序で返す。入力は変更せず、新しい配列を返す。
 * 存在しないスポア ID を含む場合は、すべての欠けた ID を示して `MissingTagSporeError` を投げる。
 */
export function resolveTagSpores(tag: Tag, lookup: (id: string) => Spore | undefined): Spore[] {
	const resolved: Spore[] = [];
	const missingIds: string[] = [];
	for (const sporeId of tag.sporeIds) {
		const spore = lookup(sporeId);
		if (spore === undefined) missingIds.push(sporeId);
		else resolved.push(spore);
	}
	if (missingIds.length > 0) throw new MissingTagSporeError(tag.id, missingIds);
	return resolved;
}

/**
 * スポア ID から、そのスポアを結びつけるタグを引く関数を作る。タグは与えられた順序で返す。
 * どのタグにも結びつけられていない ID や、未知の ID には空の配列を返す(例外にはしない)。
 */
export function createTagsBySpore(tags: readonly Tag[]): (sporeId: string) => Tag[] {
	const bySpore = new Map<string, Tag[]>();
	for (const tag of tags) {
		for (const sporeId of new Set(tag.sporeIds)) {
			const list = bySpore.get(sporeId);
			if (list === undefined) bySpore.set(sporeId, [tag]);
			else list.push(tag);
		}
	}
	return (sporeId) => [...(bySpore.get(sporeId) ?? [])];
}
