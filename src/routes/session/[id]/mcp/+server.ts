import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { addNote, readSession, removeNote, writeSession } from '#lib/server/paper-session.ts';
import { guard } from '#lib/server/rate-limit.ts';
import { createReaderServer } from '../../../../../mcp/reader-server.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

/** 読者の AI Agent がつながる、MCP サーバー(Streamable HTTP)。著者の道具は、コードごと含まない。 */
const handle: RequestHandler = async ({ params, request, url }) => {
	const { id } = params;
	await guard(env.CHANGES, id);
	if ((await readSession(env.SESSIONS, id)) === undefined) error(404, 'つながりがありません');
	const paper = {
		read: () => readSession(env.SESSIONS, id),
		write: (n: string, revision: number) =>
			writeSession(env.SESSIONS, id, { n, by: 'agent', revision }),
		addNote: (note: { nodeId: string; text: string }) => addNote(env.SESSIONS, id, note),
		removeNote: (noteId: string) => removeNote(env.SESSIONS, id, noteId)
	};
	const handler = createMcpHandler(() => createReaderServer(paper, url.origin), {
		maxRequestBodySize: 64 * 1024
	});
	return handler.fetch(request);
};

export const GET = handle;
export const POST = handle;
export const DELETE = handle;
