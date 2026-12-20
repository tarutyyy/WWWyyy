import trialArrangements from 'virtual:trial-arrangements';
import trialEdges from 'virtual:trial-edges';
import trialNodes from 'virtual:trial-nodes';
import type { Arrangement } from './arrangement';
import { assertArrangementIntegrity } from './arrangement-integrity';
import { resolveArrangement, type ResolvedItem } from './arrangement-resolver';
import { createCombinationEdgeLookup } from './combination-edge-resolver';
import { createSprigNodeLookup } from './sprig-node-lookup';
import { site } from './site-data';

// サイトのデータ(`site-data.ts`)に、開発サーバーでは、MCP の著者モードが書いた試作用のデータ(`.trial/`)を足す。
// ビルドとテストでは、試作用のデータは空(`vite.config.ts` の `trialData`)。
const lookupNode = createSprigNodeLookup([...site.nodes, ...trialNodes]);
const lookupEdge = createCombinationEdgeLookup([...site.edges, ...trialEdges]);

// JSON は `kind` を string と推論するので、型を明示する。壊れたデータは、読み込み時に止める
// (存在しない Node・Edge・版、端点が欠けた Edge、読み順と骨格のずれ、ID の重複)。
const data = [...site.arrangements, ...trialArrangements];
assertArrangementIntegrity(data, lookupNode, lookupEdge);

/** サイトのデータから作った、記事の Arrangement の一覧。 */
export const articles: readonly Arrangement[] = data;

/** ID から記事の Arrangement を引く。存在しなければ `undefined`。 */
export function getArticle(id: string): Arrangement | undefined {
	return articles.find((article) => article.id === id);
}

/** 記事の ID から、ID・タイトル・読み順の要素を得る。存在しない記事なら `undefined`。 */
export function readArticle(
	id: string
): { id: string; title: string; items: ResolvedItem[] } | undefined {
	const article = getArticle(id);
	if (article === undefined) return undefined;
	return {
		id: article.id,
		title: article.title,
		items: resolveArrangement(article, lookupNode)
	};
}
