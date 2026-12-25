import { error } from '@sveltejs/kit';
import { decodeComposition, resolveComposition } from '../composition.ts';
import { site } from '../site-data.ts';
import { createSprigNodeLookup } from '../sprig-node-lookup.ts';

/** 紙面を表す文字列は短いので、これより大きいものは、読まずに断る(バイト)。 */
const maxBytes = 16 * 1024;

const lookupNode = createSprigNodeLookup(site.nodes);

/** 画面から届いた紙面を確かめる。サイトにある Node だけを通し、自由な文字列は置かせない。 */
export async function readPaperInput(
	request: Request
): Promise<{ n: string | null; revision: number }> {
	const size = request.headers.get('content-length');
	if (size === null) error(411, '大きさが分かりません');
	if (Number(size) > maxBytes) error(413, '大きすぎます');
	const body: unknown = await request.json().catch(() => undefined);
	if (typeof body !== 'object' || body === null || !('n' in body)) error(400, '紙面がありません');
	const { n } = body;
	const revision = 'revision' in body ? Number(body.revision) : 0;
	if (!Number.isSafeInteger(revision) || revision < 0) error(400, '紙面の版を読み取れません');
	if (n === null) return { n, revision };
	if (typeof n !== 'string') error(400, '紙面を読み取れません');
	const { pins, problems } = decodeComposition(n);
	if (problems.length > 0 || !resolveComposition(pins, lookupNode).ok)
		error(400, '紙面を読み取れません');
	return { n, revision };
}
