import type { ArticleComposition } from './article-composition';
import { resolveArticleComposition } from './article-resolver';
import articleCompositions from './data/article-compositions.json';
import informationCores from './data/information-cores.json';
import type { InformationCore } from './information-core';
import { createInformationCoreLookup } from './information-core-lookup';

/** 暫定のサンプルデータから作った、記事構成の一覧。 */
export const articles: readonly ArticleComposition[] = articleCompositions;

const lookupCore = createInformationCoreLookup(informationCores);

/** ID から記事構成を引く。存在しなければ `undefined`。 */
export function getArticle(id: string): ArticleComposition | undefined {
	return articles.find((article) => article.id === id);
}

/** 記事の ID から、タイトルと表示順の情報コアを得る。存在しない記事なら `undefined`。 */
export function readArticle(id: string): { title: string; cores: InformationCore[] } | undefined {
	const article = getArticle(id);
	if (article === undefined) return undefined;
	return { title: article.title, cores: resolveArticleComposition(article, lookupCore) };
}
