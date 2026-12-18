import type { Arrangement } from './arrangement';
import type { SprigNode } from './sprig-node';
import type { SprigNodeLookup } from './sprig-node-lookup';

/** 読み順を解決した要素。Node は本体に、自前の文言はそのまま。 */
export type ResolvedItem =
	| { readonly kind: 'node'; readonly node: SprigNode }
	| { readonly kind: 'text'; readonly text: string };

/** Arrangement が、存在しない Node(または版)を参照していることを表すエラー。 */
export class MissingArrangementNodeError extends Error {
	readonly arrangementId: string;
	readonly missingIds: readonly string[];

	constructor(arrangementId: string, missingIds: readonly string[]) {
		super(
			`Arrangement ${arrangementId} が、存在しない Node を参照しています: ${missingIds.join(', ')}`
		);
		this.name = 'MissingArrangementNodeError';
		this.arrangementId = arrangementId;
		this.missingIds = missingIds;
	}
}

/**
 * Arrangement を、読み順どおりの要素の列に解決する。入力は変更せず、新しい配列を返す。
 * Node の版は、骨格で固定された版を使う。同じ Node を複数回置くと、その回数だけ並ぶ。
 * 骨格にない Node や、存在しない Node・版を含む場合は、すべての ID を示して
 * `MissingArrangementNodeError` を投げる。
 */
export function resolveArrangement(
	arrangement: Arrangement,
	lookup: SprigNodeLookup
): ResolvedItem[] {
	const versionById = new Map(arrangement.skeleton.nodes.map((pin) => [pin.id, pin.version]));
	const resolved: ResolvedItem[] = [];
	const missingIds: string[] = [];
	for (const item of arrangement.order) {
		if (item.kind === 'text') {
			resolved.push(item);
			continue;
		}
		const version = versionById.get(item.id);
		const node = version === undefined ? undefined : lookup(item.id, version);
		if (node === undefined) missingIds.push(item.id);
		else resolved.push({ kind: 'node', node });
	}
	if (missingIds.length > 0) {
		throw new MissingArrangementNodeError(arrangement.id, [...new Set(missingIds)]);
	}
	return resolved;
}
