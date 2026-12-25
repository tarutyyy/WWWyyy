import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { clearNotes, readSession, removeNote } from '#lib/server/paper-session.ts';
import { guard } from '#lib/server/rate-limit.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

/** 読者が、AI の補足を消す。`?note=` があればその 1 つ、なければすべて(画面を開き直したとき)。添えるのは MCP からだけ。 */
export const DELETE: RequestHandler = async ({ params, url }) => {
	await guard(env.CHANGES, params.id);
	if ((await readSession(env.SESSIONS, params.id)) === undefined)
		error(404, 'つながりがありません');
	const note = url.searchParams.get('note');
	if (note === null) await clearNotes(env.SESSIONS, params.id);
	else await removeNote(env.SESSIONS, params.id, note);
	return new Response(null, { status: 204 });
};
