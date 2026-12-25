import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { readPaperInput } from '#lib/server/paper-input.ts';
import { createSession } from '#lib/server/paper-session.ts';
import { guard } from '#lib/server/rate-limit.ts';
import type { RequestHandler } from './$types';

// ビルド時には作れない(読者がつなぐたびに変わる)ので、ここだけ動的に応答する。
export const prerender = false;

/** 読者が、AI Agent をつなぎ始める。 */
export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	await guard(env.CONNECTS, getClientAddress());
	const { n } = await readPaperInput(request);
	return json({ id: await createSession(env.SESSIONS, n) }, { status: 201 });
};
