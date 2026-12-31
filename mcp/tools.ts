import type { Arrangement } from '#lib/arrangement.ts';
import type { CombinationEdge } from '#lib/combination-edge.ts';
import type { SprigNode } from '#lib/sprig-node.ts';
import { createTagsByNode } from '#lib/tag-resolver.ts';
import type { Tag } from '#lib/tag.ts';
import { tags as siteTags } from '#lib/tags.ts';
import { latestVersions } from '#lib/version-integrity.ts';
import { site } from '#lib/site-data.ts';

// MCP の道具の中身。サーバー(`server.ts`)から切り離した、読むだけの関数にしてある(データは変更しない)。
// 試作の `src/lib` と、サイトのデータ(`site-data.ts`)を、そのまま使う。
// 読者用の MCP は、サイトの Worker で動くので、ファイルを読むもの(`data-store.ts`)は import しない。
// `#lib/articles.ts` は Vite の仮想モジュールを読むので、`tsx` で動く MCP サーバーからは import しない。

/** すべての Node の最新の版。結びつくタグの ID と名前つき。データの順。 */
export function listNodes(
	nodes: readonly SprigNode[] = site.nodes,
	tags: readonly Tag[] = siteTags
) {
	const tagsByNode = createTagsByNode(tags);
	return latestVersions(nodes).map(({ id, version, body }) => ({
		id,
		version,
		body,
		tags: tagsByNode(id).map((tag) => ({ id: tag.id, name: tag.name }))
	}));
}

/** すべての Edge の最新の版。`nodeId` を指定すると、その Node が始点か終点にあるものだけ。 */
export function listEdges(source: readonly CombinationEdge[] = site.edges, nodeId?: string) {
	return latestVersions(source)
		.filter(({ tail, head }) => nodeId === undefined || [...tail, ...head].includes(nodeId))
		.map(({ id, version, tail, head, predicate, reason }) => ({
			id,
			version,
			tail,
			head,
			predicate,
			reason
		}));
}

/** すべてのタグ。名前、別名、結びつく Node の ID つき。 */
export function listTags(tags: readonly Tag[] = siteTags) {
	return tags.map(({ id, name, aliases, nodeIds }) => ({ id, name, aliases, nodeIds }));
}

/** すべての記事。読み順に、Node(ID と、記事が固定した版)と、自前の文言を並べる。 */
export function listArticles(source: readonly Arrangement[] = site.arrangements) {
	return source.map((article) => {
		const versionById = new Map(article.skeleton.nodes.map((pin) => [pin.id, pin.version]));
		return {
			id: article.id,
			title: article.title,
			subject: article.subject,
			order: article.order.map((item) =>
				item.kind === 'node'
					? { kind: 'node' as const, id: item.id, version: versionById.get(item.id) }
					: { kind: 'text' as const, text: item.text }
			)
		};
	});
}

/**
 * 記事 1 本の全体。`listArticles` にない、骨格(固定した Node と Edge の版)、図の表示、
 * 実データの記事か試作用かを含む。見つからなければ `undefined`。
 */
export function getArticle(id: string, source: readonly Arrangement[] = site.arrangements) {
	const article = source.find((candidate) => candidate.id === id);
	if (article === undefined) return undefined;
	const [listed] = listArticles([article]);
	return {
		...listed,
		skeleton: article.skeleton,
		showGraph: article.showGraph,
		origin: originOf(id)
	};
}

/** 記事がどこのデータか。ID の印で分かる(`docs/model.md`)。印なしは、本物のデータ(content)。 */
function originOf(id: string): 'content' | 'sample' | 'trial' {
	if (id.startsWith('sample-')) return 'sample';
	return id.startsWith('trial-') ? 'trial' : 'content';
}
