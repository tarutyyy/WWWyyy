import type { VersionPin } from '#lib/arrangement.ts';
import { createSprigNodeLookup, type SprigNodeLookup } from '#lib/sprig-node-lookup.ts';
import type { SprigNode } from '#lib/sprig-node.ts';
import { latestVersions } from '#lib/version-integrity.ts';
import {
	addNode,
	compositionQuery,
	decodeComposition,
	encodeComposition,
	excludeNode,
	narrowByTag,
	resolveComposition,
	type Composition
} from '#lib/composition.ts';
import { createTagLookup } from '#lib/tag-resolver.ts';
import type { Tag } from '#lib/tag.ts';
import { tags as siteTags } from '#lib/tags.ts';
import { site } from '#lib/site-data.ts';

// 紙面を読んで、組み替える道具の中身。サーバー(`server.ts`)から切り離した関数にしてある。
// 状態は持たない。紙面は、`/compose` の URL と同じ書き方の文字列(`node-1@1,node-2@1`)で受け渡す。
// データは変更しない。
// 紙面を作る Node の一覧は、省略すると、サイトのデータ(`site-data.ts`)。著者モードでは、試作用のデータを足した一覧を渡す。

/** 道具の結果。失敗は、例外にせず、AI Agent に伝えるための説明を返す。 */
export type Outcome<T> = { ok: true; value: T } | { ok: false; message: string };

/** 組み替えた紙面。次の道具に渡せる文字列、Node の本文、人が開ける URL を含む。 */
export type CompositionView = {
	/** 紙面を表す文字列。次の道具の `n` に、そのまま渡せる。 */
	composition: string;
	/** この紙面を `/compose` で開く URL。 */
	url: string;
	/** 紙面の Node。読み順。 */
	nodes: { id: string; version: number; body: string }[];
};

/** サイトの URL の先頭。環境変数 `WWWYYY_SITE_URL` で変えられる(既定は、開発サーバー)。 */
export function siteUrl(): string {
	return (process.env.WWWYYY_SITE_URL ?? 'http://localhost:5173').replace(/\/+$/, '');
}

const fail = (message: string): { ok: false; message: string } => ({ ok: false, message });

/** `n` を、紙面にする。省略すると、すべての Node の最新の版から始める。 */
function readComposition(
	n: string | undefined,
	nodes: readonly SprigNode[]
): Outcome<VersionPin[]> {
	const lookupNode = createSprigNodeLookup(nodes);
	if (n === undefined) {
		return {
			ok: true,
			value: latestVersions(nodes).map(({ id, version }) => ({ id, version }))
		};
	}
	const decoded = decodeComposition(n);
	if (decoded.problems.length > 0) return fail(decoded.problems.join('\n'));
	const resolved = resolveComposition(decoded.pins, lookupNode);
	if (!resolved.ok) {
		return fail(`存在しない Node(または版)が含まれています: ${resolved.missingIds.join(', ')}`);
	}
	return { ok: true, value: decoded.pins };
}

function present(
	pins: Composition,
	baseUrl: string,
	lookupNode: SprigNodeLookup
): Outcome<CompositionView> {
	const resolved = resolveComposition(pins, lookupNode);
	if (!resolved.ok)
		return fail(`存在しない Node が含まれています: ${resolved.missingIds.join(', ')}`);
	return {
		ok: true,
		value: {
			composition: encodeComposition(pins),
			url: `${baseUrl}/compose?${compositionQuery(pins)}`,
			nodes: resolved.items.flatMap((item) =>
				item.kind === 'node'
					? [{ id: item.node.id, version: item.node.version, body: item.node.body }]
					: []
			)
		}
	};
}

/** 紙面を読む。`n` を省略すると、すべての Node の最新の版。 */
export function getComposition(
	n: string | undefined,
	baseUrl: string,
	nodes: readonly SprigNode[] = site.nodes
): Outcome<CompositionView> {
	const read = readComposition(n, nodes);
	return read.ok ? present(read.value, baseUrl, createSprigNodeLookup(nodes)) : read;
}

/** タグで絞る(積)。そのタグが結びつける Node だけが残る。順序は変わらない。 */
export function narrow(
	n: string | undefined,
	tagId: string,
	baseUrl: string,
	nodes: readonly SprigNode[] = site.nodes,
	tags: readonly Tag[] = siteTags
): Outcome<CompositionView> {
	const read = readComposition(n, nodes);
	if (!read.ok) return read;
	const tag = createTagLookup(tags)(tagId);
	if (tag === undefined) return fail(`存在しないタグです: ${tagId}`);
	return present(narrowByTag(read.value, tag), baseUrl, createSprigNodeLookup(nodes));
}

/** Node を除く。順序は変わらない。紙面にない Node を除こうとすると、失敗にする。 */
export function exclude(
	n: string | undefined,
	nodeId: string,
	baseUrl: string,
	nodes: readonly SprigNode[] = site.nodes
): Outcome<CompositionView> {
	const read = readComposition(n, nodes);
	if (!read.ok) return read;
	if (!read.value.some((pin) => pin.id === nodeId)) {
		return fail(`紙面にない Node は除けません: ${nodeId}`);
	}
	return present(excludeNode(read.value, nodeId), baseUrl, createSprigNodeLookup(nodes));
}

/** 既にある Node の最新の版を足す。`after` の直後に置く。省略すると末尾。 */
export function add(
	n: string | undefined,
	nodeId: string,
	after: string | undefined,
	baseUrl: string,
	nodes: readonly SprigNode[] = site.nodes
): Outcome<CompositionView> {
	const read = readComposition(n, nodes);
	if (!read.ok) return read;
	const lookupNode = createSprigNodeLookup(nodes);
	const added = addNode(read.value, nodeId, lookupNode, after);
	return added.ok ? present(added.pins, baseUrl, lookupNode) : fail(added.message);
}
