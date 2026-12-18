import type { InformationCore } from './information-core';

/** 一覧のうち、複数回出現する ID を重複なく返す。情報コアにも記事構成にも使える。 */
export function findDuplicateIds(items: readonly { readonly id: string }[]): string[] {
	const seen = new Set<string>();
	const duplicates = new Set<string>();
	for (const { id } of items) {
		if (seen.has(id)) duplicates.add(id);
		seen.add(id);
	}
	return [...duplicates];
}

/**
 * ID から情報コアを引く関数を作る。
 * ID が重複していると、どれを返すべきか決められないので例外にする。
 * 未知の ID には `undefined` を返す(例外にはしない)。
 */
export function createInformationCoreLookup(
	cores: readonly InformationCore[]
): (id: string) => InformationCore | undefined {
	const duplicates = findDuplicateIds(cores);
	if (duplicates.length > 0) {
		throw new Error(`情報コアの ID が重複しています: ${duplicates.join(', ')}`);
	}
	const byId = new Map(cores.map((core) => [core.id, core]));
	return (id) => byId.get(id);
}
