import type { SprigNode } from './sprig-node';
import { createSprigNodeLookup } from './sprig-node-lookup';
import type { Tag } from './tag';
import { assertTagIntegrity } from './tag-integrity';
import { createTagLookup, resolveTagNodes } from './tag-resolver';
import { site } from './site-data';

const lookupNode = createSprigNodeLookup(site.nodes);

// 壊れたデータは、読み込み時に止める(重複した ID や、存在しない Node への参照)。
assertTagIntegrity(site.tags, lookupNode);

/** サイトのデータから作った、タグの一覧。 */
export const tags: readonly Tag[] = site.tags;

const lookupTag = createTagLookup(tags);

/** タグの ID から、ID・名前・定義順の Node を得る。存在しないタグなら `undefined`。 */
export function readTag(id: string): { id: string; name: string; nodes: SprigNode[] } | undefined {
	const tag = lookupTag(id);
	if (tag === undefined) return undefined;
	return { id: tag.id, name: tag.name, nodes: resolveTagNodes(tag, lookupNode) };
}
