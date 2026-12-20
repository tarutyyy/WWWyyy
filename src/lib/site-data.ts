import type { Arrangement } from './arrangement';
import type { CombinationEdge } from './combination-edge';
import contentArrangements from './data/content/arrangements.json';
import contentEdges from './data/content/combination-edges.json';
import contentNodes from './data/content/sprig-nodes.json';
import contentTags from './data/content/tags.json';
import sampleArrangements from './data/sample/arrangements.json';
import sampleEdges from './data/sample/combination-edges.json';
import sampleNodes from './data/sample/sprig-nodes.json';
import sampleTags from './data/sample/tags.json';
import type { SprigNode } from './sprig-node';
import type { Tag } from './tag';

// サイトのデータを読む入り口。画面(`src/lib`)も MCP(`mcp/`)も、ここから読む。
//
// - 本物のデータ(`data/content/`): 本番で公開する。
// - サンプルデータ(`data/sample/`): 試すためのもの。本番では公開しない。
//
// サンプルデータを含めるかは、`process.env.WWWYYY_SAMPLE` で決める(`'0'` なら含めない)。
// Vite(開発サーバー、ビルド、テスト)では、`vite.config.ts` の `define` が、この式を文字列に置き換える。
// 本番のビルドでは `'0'` になり、サンプルデータは出力に入らない。
// MCP(`tsx` で動く)では、実際の環境変数を読む。指定がなければ含める。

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

/** 本物のデータ。 */
export const content: SiteData = {
	nodes: contentNodes,
	edges: contentEdges,
	tags: contentTags,
	arrangements: asArrangements(contentArrangements)
};

/** サンプルデータ。含めないときは、空。 */
export const sample: SiteData =
	process.env.WWWYYY_SAMPLE !== '0'
		? {
				nodes: sampleNodes,
				edges: sampleEdges,
				tags: sampleTags,
				arrangements: asArrangements(sampleArrangements)
			}
		: { nodes: [], edges: [], tags: [], arrangements: [] };

/** 本物のデータに、サンプルデータを足したもの。サイトと MCP は、これを読む。 */
export const site: SiteData = {
	nodes: [...content.nodes, ...sample.nodes],
	edges: [...content.edges, ...sample.edges],
	tags: [...content.tags, ...sample.tags],
	arrangements: [...content.arrangements, ...sample.arrangements]
};
