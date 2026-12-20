import type { Arrangement } from './arrangement';
import type { CombinationEdgeLookup } from './combination-edge-resolver';
import type { SprigNodeLookup } from './sprig-node-lookup';

/** 一覧の中で、複数回出現する値を、重複なく、初めて重複した順に返す。 */
function duplicatesOf(values: readonly string[]): string[] {
	const seen = new Set<string>();
	const duplicates = new Set<string>();
	for (const value of values) {
		if (seen.has(value)) duplicates.add(value);
		seen.add(value);
	}
	return [...duplicates];
}

function findOneArrangementProblems(
	arrangement: Arrangement,
	lookupNode: SprigNodeLookup,
	lookupEdge: CombinationEdgeLookup
): string[] {
	const problems: string[] = [];
	const { nodes, edges } = arrangement.skeleton;

	for (const pin of nodes) {
		if (lookupNode(pin.id, pin.version) === undefined) {
			problems.push(`骨格の Node ${pin.id} (版 ${pin.version}) が存在しません`);
		}
	}
	const duplicateNodes = duplicatesOf(nodes.map((pin) => pin.id));
	if (duplicateNodes.length > 0) {
		problems.push(`骨格に同じ Node が複数あります: ${duplicateNodes.join(', ')}`);
	}

	const skeletonNodeIds = new Set(nodes.map((pin) => pin.id));
	for (const pin of edges) {
		const edge = lookupEdge(pin.id, pin.version);
		if (edge === undefined) {
			problems.push(`骨格の Edge ${pin.id} (版 ${pin.version}) が存在しません`);
			continue;
		}
		const lacking = [...new Set([...edge.tail, ...edge.head])].filter(
			(nodeId) => !skeletonNodeIds.has(nodeId)
		);
		if (lacking.length > 0) {
			problems.push(
				`骨格の Edge ${pin.id} の端点が、骨格の Node にありません: ${lacking.join(', ')}`
			);
		}
	}
	const duplicateEdges = duplicatesOf(edges.map((pin) => pin.id));
	if (duplicateEdges.length > 0) {
		problems.push(`骨格に同じ Edge が複数あります: ${duplicateEdges.join(', ')}`);
	}

	if (arrangement.subject !== undefined && !skeletonNodeIds.has(arrangement.subject)) {
		problems.push(`主題 ${arrangement.subject} が、骨格の Node にありません`);
	}

	const orderedNodeIds = new Set<string>();
	for (const item of arrangement.order) if (item.kind === 'node') orderedNodeIds.add(item.id);
	const duplicateOrdered = duplicatesOf(
		arrangement.order.flatMap((item) => (item.kind === 'node' ? [item.id] : []))
	);
	if (duplicateOrdered.length > 0) {
		problems.push(`読み順に同じ Node が複数回あります: ${duplicateOrdered.join(', ')}`);
	}
	const notInSkeleton = [...orderedNodeIds].filter((nodeId) => !skeletonNodeIds.has(nodeId));
	if (notInSkeleton.length > 0) {
		problems.push(`読み順の Node が、骨格にありません: ${notInSkeleton.join(', ')}`);
	}
	const notInOrder = [...skeletonNodeIds].filter((nodeId) => !orderedNodeIds.has(nodeId));
	if (notInOrder.length > 0) {
		problems.push(`骨格の Node が、読み順にありません: ${notInOrder.join(', ')}`);
	}

	return problems;
}

/**
 * Arrangement の一覧の問題を、すべて集めて返す(問題がなければ空配列)。
 * - Arrangement の ID が重複している
 * - 骨格の Node・Edge(と版)が存在しない、骨格に同じ Node や Edge が複数ある
 * - 骨格の Edge の端点が、骨格の Node にない(部分グラフの条件)
 * - 主題が、骨格の Node にない
 * - 読み順に、同じ Node が複数回ある
 * - 読み順と骨格の Node が、両方向で一致していない
 * 骨格の Node の間にある Edge を、すべて採用する必要はない。
 */
export function findArrangementProblems(
	arrangements: readonly Arrangement[],
	lookupNode: SprigNodeLookup,
	lookupEdge: CombinationEdgeLookup
): string[] {
	const problems: string[] = [];
	const duplicates = duplicatesOf(arrangements.map((arrangement) => arrangement.id));
	if (duplicates.length > 0) {
		problems.push(`Arrangement の ID が重複しています: ${duplicates.join(', ')}`);
	}
	for (const arrangement of arrangements) {
		for (const problem of findOneArrangementProblems(arrangement, lookupNode, lookupEdge)) {
			problems.push(`Arrangement ${arrangement.id}: ${problem}`);
		}
	}
	return problems;
}

/** Arrangement の一覧が壊れていれば、見つかった問題をすべて示して例外にする。 */
export function assertArrangementIntegrity(
	arrangements: readonly Arrangement[],
	lookupNode: SprigNodeLookup,
	lookupEdge: CombinationEdgeLookup
): void {
	const problems = findArrangementProblems(arrangements, lookupNode, lookupEdge);
	if (problems.length > 0) throw new Error(problems.join('\n'));
}
