import type { Arrangement } from '#lib/arrangement.ts';
import arrangementData from '#lib/data/arrangements.json';
import nodeData from '#lib/data/sprig-nodes.json';
import type { SprigNode } from '#lib/sprig-node.ts';
import { createTagsByNode } from '#lib/tag-resolver.ts';
import { tags } from '#lib/tags.ts';
import { latestVersions } from '#lib/version-integrity.ts';

// MCP の道具の中身。サーバー(`server.ts`)から切り離した、読むだけの関数にしてある(データは変更しない)。
// 試作の `src/lib` と、サンプルデータを、そのまま使う。
// `#lib/articles.ts` は Vite の仮想モジュールを読むので、`tsx` で動く MCP サーバーからは import しない。

const tagsByNode = createTagsByNode(tags);

/** すべての Node の最新の版。結びつくタグの ID と名前つき。データの順。 */
export function listNodes(nodes: readonly SprigNode[] = nodeData) {
	return latestVersions(nodes).map(({ id, version, body }) => ({
		id,
		version,
		body,
		tags: tagsByNode(id).map((tag) => ({ id: tag.id, name: tag.name }))
	}));
}

/** すべてのタグ。名前、別名、結びつく Node の ID つき。 */
export function listTags() {
	return tags.map(({ id, name, aliases, nodeIds }) => ({ id, name, aliases, nodeIds }));
}

/** すべての記事。読み順に、Node(ID と、記事が固定した版)と、自前の文言を並べる。 */
export function listArticles(
	source: readonly Arrangement[] = arrangementData as readonly Arrangement[]
) {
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
