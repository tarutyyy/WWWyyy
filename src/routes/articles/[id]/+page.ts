import { error } from '@sveltejs/kit';
import { articles, readArticle } from '#lib/articles.ts';
import type { EntryGenerator, PageLoad } from './$types';

// 記事は静的に生成する(ルートの `prerender = true` を受け継ぐ)。生成する記事をここで列挙する。
export const entries: EntryGenerator = () => articles.map(({ id }) => ({ id }));

export const load: PageLoad = ({ params }) => {
	const article = readArticle(params.id);
	if (article === undefined) error(404, '記事が見つかりません');
	return article;
};
