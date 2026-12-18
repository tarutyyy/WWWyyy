import type { ArticleComposition } from './article-composition';
import type { Spore } from './spore';

/** 記事構成が、存在しないスポアを参照していることを表すエラー。 */
export class MissingSporeError extends Error {
	readonly articleId: string;
	readonly missingIds: readonly string[];

	constructor(articleId: string, missingIds: readonly string[]) {
		super(`記事 ${articleId} が、存在しないスポアを参照しています: ${missingIds.join(', ')}`);
		this.name = 'MissingSporeError';
		this.articleId = articleId;
		this.missingIds = missingIds;
	}
}

/**
 * 記事構成を、表示可能なスポアの列に変換する。
 * 並び順は `sporeIds` の順序のまま。入力は変更せず、新しい配列を返す。
 * 存在しないスポア ID を含む場合は、すべての欠けた ID を示して `MissingSporeError` を投げる。
 */
export function resolveArticleComposition(
	article: ArticleComposition,
	lookup: (id: string) => Spore | undefined
): Spore[] {
	const resolved: Spore[] = [];
	const missingIds: string[] = [];
	for (const sporeId of article.sporeIds) {
		const spore = lookup(sporeId);
		if (spore === undefined) missingIds.push(sporeId);
		else resolved.push(spore);
	}
	if (missingIds.length > 0) throw new MissingSporeError(article.id, missingIds);
	return resolved;
}
