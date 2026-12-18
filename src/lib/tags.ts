import sporeData from './data/spores.json';
import tagData from './data/tags.json';
import type { Spore } from './spore';
import { createSporeLookup } from './spore-lookup';
import type { Tag } from './tag';
import { assertTagIntegrity } from './tag-integrity';
import { createTagLookup, resolveTagSpores } from './tag-resolver';

const lookupSpore = createSporeLookup(sporeData);

// 壊れたデータは、読み込み時に止める(重複した ID や、存在しないスポアへの参照)。
assertTagIntegrity(tagData, lookupSpore);

/** 暫定のサンプルデータから作った、タグの一覧。 */
export const tags: readonly Tag[] = tagData;

const lookupTag = createTagLookup(tags);

/** タグの ID から、ID・名前・定義順のスポアを得る。存在しないタグなら `undefined`。 */
export function readTag(id: string): { id: string; name: string; spores: Spore[] } | undefined {
	const tag = lookupTag(id);
	if (tag === undefined) return undefined;
	return { id: tag.id, name: tag.name, spores: resolveTagSpores(tag, lookupSpore) };
}
