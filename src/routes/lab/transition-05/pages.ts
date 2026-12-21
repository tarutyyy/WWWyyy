// PoC 05 の試作のページ群。サンプル記事(実際のサンプルデータから読む)と、PoC 03 の長い試験用の文章 A・B。
// ページどうしを、SvelteKit のページ移動(リンク)で行き来して、文字遷移を確かめる。
// ファイル名が `+` で始まらないので、SvelteKit はこれをページとしては扱わない。

import type { ResolvedItem } from '#lib/arrangement-resolver.ts';
import { readArticle } from '#lib/articles.ts';
import { sample } from '#lib/site-data.ts';
import { texts } from '../transition-03/texts.ts';

export interface LabPage {
	readonly id: string;
	readonly title: string;
	readonly items: readonly ResolvedItem[];
}

const trials: readonly LabPage[] = (['a', 'b'] as const).map((which) => ({
	id: `trial-${which}`,
	title: texts[which].title,
	items: texts[which].paragraphs.map((text) => ({ kind: 'text', text }))
}));

/** ページの一覧(ID と題)。サンプルデータを含めないビルドでは、試験用の文章だけ。 */
export const labPages: readonly { readonly id: string; readonly title: string }[] = [
	...sample.arrangements.map(({ id, title }) => ({ id, title })),
	...trials.map(({ id, title }) => ({ id, title }))
];

/** ID からページを読む。なければ `undefined`。 */
export function readLabPage(id: string): LabPage | undefined {
	const trial = trials.find((page) => page.id === id);
	if (trial !== undefined) return trial;
	if (!sample.arrangements.some((article) => article.id === id)) return undefined;
	return readArticle(id);
}
