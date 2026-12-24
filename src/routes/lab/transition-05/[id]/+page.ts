import { error } from '@sveltejs/kit';
import type { EntryGenerator, PageLoad } from './$types';
import { labPages, readLabPage } from '../pages.ts';

// 文字遷移エンジンの試作ページ(PoC 05)。試作なので、本番では出さない。
// サンプルデータと同じ印(`WWWYYY_SAMPLE`。`vite.config.ts` が文字列に置き換える)で決める。
// 本番のビルドでは '0' になり、このページは静的に生成されず、開いても 404 になる。
const enabled = process.env.WWWYYY_SAMPLE !== '0';

export const prerender = enabled;

export const entries: EntryGenerator = () => labPages.map(({ id }) => ({ id }));

export const load: PageLoad = ({ params }) => {
	const page = enabled ? readLabPage(params.id) : undefined;
	if (page === undefined) error(404, 'ページが見つかりません');
	return { ...page, pages: labPages };
};
