import { McpServer } from '@modelcontextprotocol/server';
import type { PaperState } from '#lib/paper-state.ts';
import * as z from 'zod';
import {
	add,
	exclude,
	getComposition,
	narrow,
	type CompositionView,
	type Outcome
} from './composition-tools.ts';
import { registerTools, type ToolDefinition } from './permissions.ts';
import { createLibraryTools } from './read-tools.ts';
import { respond } from './reply.ts';

// 読者の AI Agent が使う、MCP サーバー。サイトの Worker で動く(`src/routes/session/[id]/mcp/`)。
// 手元の MCP(`server.ts`)との違いは、紙面が、読者の開いている画面とつながっていること。
// 紙面を組み替えると、画面の字が、その場で組み変わる。著者のデータは変えない。
// 公開するものなので、著者の道具(`author-tools.ts`、`data-store.ts`)は import しない。

/** 読者の画面とつながった、今の紙面。 */
export interface LivePaper {
	/** つながりが切れていれば `undefined`。 */
	read(): Promise<PaperState | undefined>;
	/** `revision` のときから変わっていなければ書き換えて、真を返す。 */
	write(n: string, revision: number): Promise<boolean>;
}

const disconnected = {
	ok: false as const,
	message: '読者の画面とのつながりが切れています。読者に、つなぎ直してもらってください。'
};

/** 今の紙面を組み替えて、画面に出す。同時に変わったときは、新しい紙面から、やり直す。 */
export async function recompose(
	paper: LivePaper,
	change: (n: string | undefined) => Outcome<CompositionView>
): Promise<Outcome<CompositionView>> {
	for (let attempt = 0; attempt < 5; attempt++) {
		const state = await paper.read();
		if (state === undefined) return disconnected;
		const changed = change(state.n ?? undefined);
		if (!changed.ok || changed.value.composition === state.n) return changed;
		if (await paper.write(changed.value.composition, state.revision)) return changed;
	}
	return { ok: false, message: '紙面が続けて変わっているため、組み替えられませんでした。' };
}

const createPaperTools = (paper: LivePaper, baseUrl: string): ToolDefinition[] => [
	{
		permission: 'anyone',
		register: (server) => {
			server.registerTool(
				'get_current_paper',
				{
					title: '読者の紙面を読む',
					description:
						'読者が今、画面で開いている紙面を返す。Node の ID・版・本文(読み順)と、同じ紙面を開き直せる URL を含む。組み替える前に、まずこれを読む。',
					annotations: { readOnlyHint: true }
				},
				async () => {
					const state = await paper.read();
					return respond(
						state === undefined ? disconnected : getComposition(state.n ?? undefined, baseUrl)
					);
				}
			);
		}
	},
	{
		permission: 'anyone',
		register: (server) => {
			server.registerTool(
				'show_paper',
				{
					title: '紙面を組む',
					description:
						'指定した Node を、指定した順に並べた紙面を、読者の画面に出す。並べ替えや、大きな組み替えに使う。既にある Node だけを使える。著者のデータは変わらず、読者は、いつでも元の紙面に戻れる。',
					inputSchema: z.object({
						nodeIds: z
							.array(z.string())
							.max(200)
							.describe('紙面に置く Node の ID。上から順に読まれる。同じ Node は 1 回だけ。')
					}),
					annotations: { readOnlyHint: false, destructiveHint: false }
				},
				async ({ nodeIds }) =>
					respond(
						await recompose(paper, () => {
							let view = getComposition('', baseUrl);
							for (const nodeId of nodeIds) {
								if (!view.ok) break;
								view = add(view.value.composition, nodeId, undefined, baseUrl);
							}
							return view;
						})
					)
			);
		}
	},
	{
		permission: 'anyone',
		register: (server) => {
			server.registerTool(
				'narrow_paper',
				{
					title: '紙面をタグで絞る',
					description:
						'読者の紙面を、タグで絞り、画面に出す。そのタグが結びつける Node だけが残り、順序は変わらない。',
					inputSchema: z.object({
						tagId: z.string().describe('絞るタグの ID。list_tags で調べられる。')
					}),
					annotations: { readOnlyHint: false, destructiveHint: false }
				},
				async ({ tagId }) => respond(await recompose(paper, (n) => narrow(n, tagId, baseUrl)))
			);
		}
	},
	{
		permission: 'anyone',
		register: (server) => {
			server.registerTool(
				'exclude_from_paper',
				{
					title: '紙面から Node を除く',
					description: '読者の紙面から、Node を 1 つ除き、画面に出す。順序は変わらない。',
					inputSchema: z.object({ nodeId: z.string().describe('除く Node の ID。') }),
					annotations: { readOnlyHint: false, destructiveHint: false }
				},
				async ({ nodeId }) => respond(await recompose(paper, (n) => exclude(n, nodeId, baseUrl)))
			);
		}
	},
	{
		permission: 'anyone',
		register: (server) => {
			server.registerTool(
				'add_to_paper',
				{
					title: '紙面に Node を足す',
					description:
						'読者の紙面に、既にある Node の最新の版を足し、画面に出す。新しい Node は作れない。',
					inputSchema: z.object({
						nodeId: z.string().describe('足す Node の ID。list_nodes で調べられる。'),
						after: z.string().optional().describe('この Node の直後に置く。省略すると末尾。')
					}),
					annotations: { readOnlyHint: false, destructiveHint: false }
				},
				async ({ nodeId, after }) =>
					respond(await recompose(paper, (n) => add(n, nodeId, after, baseUrl)))
			);
		}
	}
];

export function createReaderServer(paper: LivePaper, baseUrl: string) {
	const server = new McpServer(
		{ name: 'wwwyyy-reader', version: '0.0.1' },
		{
			capabilities: { tools: {} },
			instructions:
				'WWWyyy は、著者の考え(Node)と、その繋がり(Edge)からなるサイト。読者は今、このサイトを画面で開いている。' +
				'紙面を組み替える道具を使うと、読者の画面が、その場で組み変わる。' +
				'新しい Node や関係は作れない。著者が書いていない関係を、著者のものとして説明しない。'
		}
	);
	registerTools(server, [...createLibraryTools(), ...createPaperTools(paper, baseUrl)], {
		author: false
	});
	return server;
}
