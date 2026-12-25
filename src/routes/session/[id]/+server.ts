import { env } from 'cloudflare:workers';
import { error, json } from '@sveltejs/kit';
import { readPaperInput } from '#lib/server/paper-input.ts';
import { deleteSession, readSession, writeSession } from '#lib/server/paper-session.ts';
import { guard } from '#lib/server/rate-limit.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

/** 今の紙面。画面が、1 秒おきに読む。 */
export const GET: RequestHandler = async ({ params }) => {
	const state = await readSession(env.SESSIONS, params.id);
	if (state === undefined) error(404, 'つながりがありません');
	return json(state);
};

/** 読者が画面を移ったことを伝える。先に AI Agent が変えていたら、書かずに、その紙面を返す。 */
export const PUT: RequestHandler = async ({ params, request }) => {
	await guard(env.CHANGES, params.id);
	const { n, revision } = await readPaperInput(request);
	const state = await readSession(env.SESSIONS, params.id);
	if (state === undefined) error(404, 'つながりがありません');
	if (state.n !== n) await writeSession(env.SESSIONS, params.id, { n, by: 'reader', revision });
	return json((await readSession(env.SESSIONS, params.id)) ?? state);
};

/** つながりを切る。 */
export const DELETE: RequestHandler = async ({ params }) => {
	await deleteSession(env.SESSIONS, params.id);
	return new Response(null, { status: 204 });
};
