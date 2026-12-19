import type { VersionPin } from './arrangement';
import nodeData from './data/sprig-nodes.json';
import { createSprigNodeLookup } from './sprig-node-lookup';
import { latestVersions } from './version-integrity';

/** 暫定のサンプルデータから作った、Node を引く関数。 */
export const lookupNode = createSprigNodeLookup(nodeData);

/** 紙面の出発点。すべての Node の最新の版を、データの順に並べたもの。 */
export const allPins: readonly VersionPin[] = latestVersions(nodeData).map(({ id, version }) => ({
	id,
	version
}));
