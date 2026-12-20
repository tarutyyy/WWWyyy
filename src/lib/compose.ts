import trialNodes from 'virtual:trial-nodes';
import type { VersionPin } from './arrangement';
import nodeData from './data/sprig-nodes.json';
import { createSprigNodeLookup } from './sprig-node-lookup';
import { latestVersions } from './version-integrity';

// 暫定のサンプルデータに、開発サーバーでは、MCP の著者モードが書いた試作用の Node(`.trial/`)を足す。
// ビルドとテストでは、試作用の Node は空(`vite.config.ts` の `trialNodes`)。
const nodes = [...nodeData, ...trialNodes];

/** 暫定のサンプルデータから作った、Node を引く関数。 */
export const lookupNode = createSprigNodeLookup(nodes);

/** 紙面の出発点。すべての Node の最新の版を、データの順に並べたもの。 */
export const allPins: readonly VersionPin[] = latestVersions(nodes).map(({ id, version }) => ({
	id,
	version
}));
