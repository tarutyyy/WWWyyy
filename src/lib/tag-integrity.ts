import type { Spore } from './spore';
import { findDuplicateIds } from './spore-lookup';
import type { Tag } from './tag';

/**
 * タグの一覧が壊れていないことを確かめる。壊れていれば、見つかった問題をすべて示して例外にする。
 * - タグ ID が重複している(ID からタグを一意に決められない)
 * - 存在しないスポア ID を参照している
 */
export function assertTagIntegrity(
	tags: readonly Tag[],
	lookup: (id: string) => Spore | undefined
): void {
	const problems: string[] = [];

	const duplicates = findDuplicateIds(tags);
	if (duplicates.length > 0) {
		problems.push(`タグの ID が重複しています: ${duplicates.join(', ')}`);
	}

	for (const tag of tags) {
		const missingIds = tag.sporeIds.filter((sporeId) => lookup(sporeId) === undefined);
		if (missingIds.length > 0) {
			problems.push(
				`タグ ${tag.id} が、存在しないスポアを参照しています: ${missingIds.join(', ')}`
			);
		}
	}

	if (problems.length > 0) throw new Error(problems.join('\n'));
}
