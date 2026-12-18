import type { ArticleComposition } from './article-composition';
import type { SprigNode } from './sprig-node';

/** 記事構成が、存在しない Node を参照していることを表すエラー。 */
export class MissingSprigNodeError extends Error {
	readonly articleId: string;
	readonly missingIds: readonly string[];

	constructor(articleId: string, missingIds: readonly string[]) {
		super(`記事 ${articleId} が、存在しない Node を参照しています: ${missingIds.join(', ')}`);
		this.name = 'MissingSprigNodeError';
		this.articleId = articleId;
		this.missingIds = missingIds;
	}
}

/**
 * 記事構成を、表示可能な Node の列に変換する。
 * 並び順は `nodeIds` の順序のまま。入力は変更せず、新しい配列を返す。
 * 存在しない Node ID を含む場合は、すべての欠けた ID を示して `MissingSprigNodeError` を投げる。
 */
export function resolveArticleComposition(
	article: ArticleComposition,
	lookup: (id: string) => SprigNode | undefined
): SprigNode[] {
	const resolved: SprigNode[] = [];
	const missingIds: string[] = [];
	for (const nodeId of article.nodeIds) {
		const node = lookup(nodeId);
		if (node === undefined) missingIds.push(nodeId);
		else resolved.push(node);
	}
	if (missingIds.length > 0) throw new MissingSprigNodeError(article.id, missingIds);
	return resolved;
}
