import type { ArticleComposition } from './article-composition';
import type { InformationCore } from './information-core';

/** 記事構成が、存在しない情報コアを参照していることを表すエラー。 */
export class MissingInformationCoreError extends Error {
	readonly articleId: string;
	readonly missingIds: readonly string[];

	constructor(articleId: string, missingIds: readonly string[]) {
		super(`記事 ${articleId} が、存在しない情報コアを参照しています: ${missingIds.join(', ')}`);
		this.name = 'MissingInformationCoreError';
		this.articleId = articleId;
		this.missingIds = missingIds;
	}
}

/**
 * 記事構成を、表示可能な情報コアの列に変換する。
 * 並び順は `coreIds` の順序のまま。入力は変更せず、新しい配列を返す。
 * 存在しない情報コア ID を含む場合は、すべての欠けた ID を示して `MissingInformationCoreError` を投げる。
 */
export function resolveArticleComposition(
	article: ArticleComposition,
	lookup: (id: string) => InformationCore | undefined
): InformationCore[] {
	const resolved: InformationCore[] = [];
	const missingIds: string[] = [];
	for (const coreId of article.coreIds) {
		const core = lookup(coreId);
		if (core === undefined) missingIds.push(coreId);
		else resolved.push(core);
	}
	if (missingIds.length > 0) throw new MissingInformationCoreError(article.id, missingIds);
	return resolved;
}
