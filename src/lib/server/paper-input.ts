import { error } from '@sveltejs/kit';
import { decodeComposition, resolveComposition } from '../composition.ts';
import { site } from '../site-data.ts';
import { createSprigNodeLookup } from '../sprig-node-lookup.ts';

const lookupNode = createSprigNodeLookup(site.nodes);

/** 画面から届いた紙面を確かめる。サイトにある Node だけを通し、自由な文字列は置かせない。 */
export async function readPaperInput(
	request: Request
): Promise<{ n: string | null; revision: number }> {
	const body: unknown = await request.json().catch(() => undefined);
	if (typeof body !== 'object' || body === null || !('n' in body)) error(400, '紙面がありません');
	const { n } = body;
	const revision = 'revision' in body ? Number(body.revision) : 0;
	if (n === null) return { n, revision };
	if (typeof n !== 'string') error(400, '紙面を読み取れません');
	const { pins, problems } = decodeComposition(n);
	if (problems.length > 0 || !resolveComposition(pins, lookupNode).ok)
		error(400, '紙面を読み取れません');
	return { n, revision };
}
