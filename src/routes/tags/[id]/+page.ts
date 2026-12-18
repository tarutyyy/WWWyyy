import { error } from '@sveltejs/kit';
import { readTag, tags } from '#lib/tags.ts';
import type { EntryGenerator, PageLoad } from './$types';

// タグのページは静的に生成する(ルートの `prerender = true` を受け継ぐ)。生成するタグをここで列挙する。
// URL(`/tags/[id]`)は仮のもので、Step 3 で見直す。
export const entries: EntryGenerator = () => tags.map(({ id }) => ({ id }));

export const load: PageLoad = ({ params }) => {
	const tag = readTag(params.id);
	if (tag === undefined) error(404, 'タグが見つかりません');
	return tag;
};
