import { error } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';

// Worker が応えるのは、読者の画面と AI Agent をつなぐ `/session` だけ。ほかのページは静的に配る(ヘッダーは `_headers`)。

export const handle: Handle = async ({ event, resolve }) => {
	const { request, url } = event;
	if (!url.pathname.startsWith('/session')) return resolve(event);

	// ブラウザは、よそのサイトのページから送るとき、そのサイトを Origin に書く。手元の AI Agent は書かない
	const origin = request.headers.get('origin');
	if (origin !== null && origin !== url.origin) error(403, 'よそのサイトからは使えません');

	const response = await resolve(event);
	const headers = new Headers(response.headers);
	headers.set('cache-control', 'no-store');
	headers.set('x-content-type-options', 'nosniff');
	headers.set('referrer-policy', 'no-referrer');
	headers.set('content-security-policy', "default-src 'none'; frame-ancestors 'none'");
	return new Response(response.body, { status: response.status, headers });
};
