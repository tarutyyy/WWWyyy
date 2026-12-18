import type { CombinationEdge } from './combination-edge';
import type { SprigNode } from './sprig-node';
import { createVersionedLookup, latestVersions, type VersionedLookup } from './version-integrity';

/** Edge が、存在しない Node を参照していることを表すエラー。 */
export class MissingEdgeNodeError extends Error {
	readonly edgeId: string;
	readonly missingIds: readonly string[];

	constructor(edgeId: string, missingIds: readonly string[]) {
		super(`Edge ${edgeId} が、存在しない Node を参照しています: ${missingIds.join(', ')}`);
		this.name = 'MissingEdgeNodeError';
		this.edgeId = edgeId;
		this.missingIds = missingIds;
	}
}

/** ID(と版)から Edge を引く関数。版を省略すると最新を返し、見つからなければ `undefined`。 */
export type CombinationEdgeLookup = VersionedLookup<CombinationEdge>;

/**
 * ID と版から Edge を引く関数を作る。
 * 版に問題があると、どれを返すべきか決められないので、問題をすべて示して例外にする。
 */
export function createCombinationEdgeLookup(
	edges: readonly CombinationEdge[]
): CombinationEdgeLookup {
	return createVersionedLookup(edges, 'Edge');
}

/**
 * Edge の tail と head の Node を、Edge に定義された順序で返す。入力は変更せず、新しい配列を返す。
 * 存在しない Node ID を含む場合は、すべての欠けた ID を示して `MissingEdgeNodeError` を投げる。
 */
export function resolveEdgeNodes(
	edge: CombinationEdge,
	lookup: (id: string) => SprigNode | undefined
): { tail: SprigNode[]; head: SprigNode[] } {
	const missingIds: string[] = [];
	const resolve = (ids: readonly string[]): SprigNode[] => {
		const resolved: SprigNode[] = [];
		for (const id of ids) {
			const node = lookup(id);
			if (node === undefined) missingIds.push(id);
			else resolved.push(node);
		}
		return resolved;
	};
	const tail = resolve(edge.tail);
	const head = resolve(edge.head);
	if (missingIds.length > 0) throw new MissingEdgeNodeError(edge.id, [...new Set(missingIds)]);
	return { tail, head };
}

/**
 * Node ID から、その Node を tail に持つ Edge と、head に持つ Edge を、区別して引く関数を作る。
 * Edge は、ID ごとの最新の版だけを対象にし、与えられた順序で返す。
 * どの Edge にも含まれない ID や、未知の ID には、空の配列を返す(例外にはしない)。
 */
export function createEdgesByNode(
	edges: readonly CombinationEdge[]
): (nodeId: string) => { asTail: CombinationEdge[]; asHead: CombinationEdge[] } {
	const asTail = new Map<string, CombinationEdge[]>();
	const asHead = new Map<string, CombinationEdge[]>();
	const add = (map: Map<string, CombinationEdge[]>, nodeId: string, edge: CombinationEdge) => {
		const list = map.get(nodeId);
		if (list === undefined) map.set(nodeId, [edge]);
		else list.push(edge);
	};
	for (const edge of latestVersions(edges)) {
		for (const nodeId of new Set(edge.tail)) add(asTail, nodeId, edge);
		for (const nodeId of new Set(edge.head)) add(asHead, nodeId, edge);
	}
	return (nodeId) => ({
		asTail: [...(asTail.get(nodeId) ?? [])],
		asHead: [...(asHead.get(nodeId) ?? [])]
	});
}

/**
 * 始点の Node から、Edge を tail から head へ辿って届く Node の ID を、見つけた順に返す(始点自身は含まない)。
 * Edge の tail に含まれていれば、その Edge の head の Node すべてへ辿る。Edge は、最新の版だけを対象にする。
 * 循環があっても、訪問済みの Node を管理するので、必ず終わる。
 */
export function findReachableNodeIds(edges: readonly CombinationEdge[], startId: string): string[] {
	const edgesByNode = createEdgesByNode(edges);
	const visited = new Set<string>([startId]);
	const reached: string[] = [];
	const queue = [startId];
	for (let i = 0; i < queue.length; i++) {
		for (const edge of edgesByNode(queue[i]).asTail) {
			for (const nodeId of edge.head) {
				if (visited.has(nodeId)) continue;
				visited.add(nodeId);
				reached.push(nodeId);
				queue.push(nodeId);
			}
		}
	}
	return reached;
}
