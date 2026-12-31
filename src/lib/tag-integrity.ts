import type { SprigNode } from './sprig-node';
import { findDuplicateIds } from './sprig-node-lookup';
import type { Tag } from './tag';

/**
 * タグの一覧が壊れていないことを確かめる。壊れていれば、見つかった問題をすべて示して例外にする。
 * - タグ ID が重複している(ID からタグを一意に決められない)
 * - 存在しない Node ID を参照している
 */
export function assertTagIntegrity(
	tags: readonly Tag[],
	lookup: (id: string) => SprigNode | undefined
): void {
	const problems: string[] = [];

	const duplicates = findDuplicateIds(tags);
	if (duplicates.length > 0) {
		problems.push(`タグの ID が重複しています: ${duplicates.join(', ')}`);
	}

	for (const tag of tags) {
		const missingIds = tag.nodeIds.filter((nodeId) => lookup(nodeId) === undefined);
		if (missingIds.length > 0) {
			problems.push(
				`タグ ${tag.id} が、存在しない Node を参照しています: ${missingIds.join(', ')}`
			);
		}
	}

	if (problems.length > 0) throw new Error(problems.join('\n'));
}
