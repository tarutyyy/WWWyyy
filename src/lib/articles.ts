import type { ArticleComposition } from './article-composition';
import { resolveArticleComposition } from './article-resolver';
import articleCompositions from './data/article-compositions.json';
import informationCores from './data/information-cores.json';
import type { InformationCore } from './information-core';
import { createInformationCoreLookup, findDuplicateIds } from './information-core-lookup';

/** 記事 ID が重複していると、ID から記事を一意に決められないので例外にする。 */
export function assertUniqueArticleIds(list: readonly ArticleComposition[]): void {
	const duplicates = findDuplicateIds(list);
	if (duplicates.length > 0) {
		throw new Error(`記事の ID が重複しています: ${duplicates.join(', ')}`);
	}
}

assertUniqueArticleIds(articleCompositions);

/** 暫定のサンプルデータから作った、記事構成の一覧。 */
export const articles: readonly ArticleComposition[] = articleCompositions;

const lookupCore = createInformationCoreLookup(informationCores);

/** ID から記事構成を引く。存在しなければ `undefined`。 */
export function getArticle(id: string): ArticleComposition | undefined {
	return articles.find((article) => article.id === id);
}

/** 記事の ID から、ID・タイトル・表示順の情報コアを得る。存在しない記事なら `undefined`。 */
export function readArticle(
	id: string
): { id: string; title: string; cores: InformationCore[] } | undefined {
	const article = getArticle(id);
	if (article === undefined) return undefined;
	return {
		id: article.id,
		title: article.title,
		cores: resolveArticleComposition(article, lookupCore)
	};
}
