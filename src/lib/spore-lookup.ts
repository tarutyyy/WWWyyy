import type { Spore } from './spore';

/** 一覧のうち、複数回出現する ID を重複なく返す。スポアにも記事構成にも使える。 */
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
 * ID からスポアを引く関数を作る。
 * ID が重複していると、どれを返すべきか決められないので例外にする。
 * 未知の ID には `undefined` を返す(例外にはしない)。
 */
export function createSporeLookup(spores: readonly Spore[]): (id: string) => Spore | undefined {
	const duplicates = findDuplicateIds(spores);
	if (duplicates.length > 0) {
		throw new Error(`スポアの ID が重複しています: ${duplicates.join(', ')}`);
	}
	const byId = new Map(spores.map((spore) => [spore.id, spore]));
	return (id) => byId.get(id);
}
