import trialEdges from 'virtual:trial-edges';
import trialNodes from 'virtual:trial-nodes';
import type { VersionPin } from './arrangement';
import { createSprigNodeLookup } from './sprig-node-lookup';
import { latestVersions } from './version-integrity';
import { site } from './site-data';

// サイトのデータ(`site-data.ts`)に、開発サーバーでは、MCP の著者モードが書いた試作用の Node(`.trial/`)を足す。
// ビルドとテストでは、試作用の Node は空(`vite.config.ts` の `trialNodes`)。
const nodes = [...site.nodes, ...trialNodes];

/** サイトのデータから作った、Node を引く関数。 */
export const lookupNode = createSprigNodeLookup(nodes);

/** 著者が見いだした関係の、最新の版。 */
export const edges = latestVersions([...site.edges, ...trialEdges]);

/** 紙面の出発点。すべての Node の最新の版を、データの順に並べたもの。 */
export const allPins: readonly VersionPin[] = latestVersions(nodes).map(({ id, version }) => ({
	id,
	version
}));
