import type { Arrangement } from './arrangement';
import type { CombinationEdge } from './combination-edge';
import contentArrangements from './data/content/arrangements.json';
import contentEdges from './data/content/combination-edges.json';
import contentNodes from './data/content/sprig-nodes.json';
import contentTags from './data/content/tags.json';
import type { SprigNode } from './sprig-node';
import type { Tag } from './tag';

// サイトのデータ(`data/content/`)を読む入り口。画面(`src/lib`)は、ここから読む。
// MCP(`mcp/`)は、書き換えた内容がすぐ見えるように、ファイルから直接読む(`mcp/data-store.ts`)。

/** データの 1 組。 */
export interface SiteData {
	nodes: readonly SprigNode[];
	edges: readonly CombinationEdge[];
	tags: readonly Tag[];
	arrangements: readonly Arrangement[];
}

/** JSON は `kind` を string と推論するので、記事の型を明示する(中身は、読み込み時の整合性の検証で確かめる)。 */
function asArrangements(data: readonly unknown[]): readonly Arrangement[] {
	return data as readonly Arrangement[];
}

/** 公開するデータ。 */
export const site: SiteData = {
	nodes: contentNodes,
	edges: contentEdges,
	tags: contentTags,
	arrangements: asArrangements(contentArrangements)
};
