import type { Arrangement } from '#lib/arrangement.ts';
import type { CombinationEdge } from '#lib/combination-edge.ts';
import type { SprigNode } from '#lib/sprig-node.ts';
import type { Tag } from '#lib/tag.ts';
import * as z from 'zod';
import { add, exclude, getComposition, narrow, siteUrl } from './composition-tools.ts';
import type { ToolDefinition } from './permissions.ts';
import { reply, respond } from './reply.ts';
import { getArticle, listArticles, listEdges, listNodes, listTags } from './tools.ts';

// 誰でも使える道具(権限 `anyone`)。読むか、紙面を組み替えるだけで、データは変更しない。

const compositionArg = z
	.string()
	.optional()
	.describe(
		'組み替え中の紙面。前の道具の結果の composition を、そのまま渡す(例: node-1@1,node-2@1)。省略すると、すべての Node の最新の版から始める。'
	);

/** サイトのデータを読む道具。一覧を渡すと、呼ばれるたびに、それを読む。省略すると、サイトのデータ。 */
export const createLibraryTools = (
	getNodes?: () => readonly SprigNode[],
	getArticles?: () => readonly Arrangement[],
	getEdges?: () => readonly CombinationEdge[],
	getTags?: () => readonly Tag[]
): ToolDefinition[] => [
	{
		permission: 'anyone',
		register: (server) => {
			server.registerTool(
				'list_nodes',
				{
					title: 'Node の一覧',
					description:
						'すべての Node(思考の単位)の最新の版を返す。ID・版・本文・結びつくタグを含む。データは変更しない。',
					annotations: { readOnlyHint: true, openWorldHint: false }
				},
				() => reply({ nodes: listNodes(getNodes?.(), getTags?.()) })
			);
		}
	},
	{
		permission: 'anyone',
		register: (server) => {
			server.registerTool(
				'list_tags',
				{
					title: 'タグの一覧',
					description:
						'すべてのタグを返す。ID・名前・別名・結びつく Node の ID を含む。データは変更しない。',
					annotations: { readOnlyHint: true, openWorldHint: false }
				},
				() => reply({ tags: listTags(getTags?.()) })
			);
		}
	},
	{
		permission: 'anyone',
		register: (server) => {
			server.registerTool(
				'list_articles',
				{
					title: '記事の一覧',
					description:
						'すべての記事を返す。ID・タイトル・主題(あれば)と、読み順(Node の ID と記事が固定した版、自前の文言)を含む。データは変更しない。',
					annotations: { readOnlyHint: true, openWorldHint: false }
				},
				() => reply({ articles: listArticles(getArticles?.()) })
			);
		}
	},
	{
		permission: 'anyone',
		register: (server) => {
			server.registerTool(
				'get_article',
				{
					title: '記事 1 本を読む',
					description:
						'記事 1 本の全体を返す。list_articles の内容に加えて、骨格(固定した Node と Edge の ID と版)、図を見せるか、本物のデータの記事(content)か、サンプルデータの記事(sample)か、試作用(trial)かを含む。データは変更しない。',
					inputSchema: z.object({ id: z.string().describe('記事の ID。') }),
					annotations: { readOnlyHint: true, openWorldHint: false }
				},
				({ id }) => {
					const article = getArticle(id, getArticles?.());
					return article === undefined
						? respond({ ok: false, message: `記事 ${id} は存在しません。` })
						: reply({ article });
				}
			);
		}
	},
	{
		permission: 'anyone',
		register: (server) => {
			server.registerTool(
				'list_edges',
				{
					title: '繋がりの一覧',
					description:
						'著者が見いだした、Node どうしの関係(Edge)の最新の版を返す。始点(tail)と終点(head)の Node の ID、関係の種類(predicate)、理由(reason)を含む。nodeId を指定すると、その Node が関わるものだけ。データは変更しない。',
					inputSchema: z.object({
						nodeId: z.string().optional().describe('この Node が、始点か終点にあるものだけを返す。')
					}),
					annotations: { readOnlyHint: true, openWorldHint: false }
				},
				({ nodeId }) => reply({ edges: listEdges(getEdges?.(), nodeId) })
			);
		}
	}
];

/**
 * 紙面の文字列を受け渡して、組み替える道具(手元の MCP で使う。画面とはつながらない)。
 * `getNodes` は、紙面を作る Node の一覧を、呼ばれるたびに返す。
 */
export const createCompositionTools = (
	getNodes: () => readonly SprigNode[],
	getTags?: () => readonly Tag[]
): ToolDefinition[] => [
	{
		permission: 'anyone',
		register: (server) => {
			server.registerTool(
				'get_composition',
				{
					title: '紙面を読む',
					description:
						'紙面(Node の ID と版の列)を読み、Node の本文と、ブラウザで開ける URL を返す。URL の先頭は、既定では開発サーバー。試作用の Node(著者モードで作ったもの)を含む紙面は、開発サーバーでだけ開ける。n を省略すると、すべての Node の最新の版。データは変更しない。',
					inputSchema: z.object({ n: compositionArg }),
					annotations: { readOnlyHint: true, openWorldHint: false }
				},
				({ n }) => respond(getComposition(n, siteUrl(), getNodes()))
			);
		}
	},
	{
		permission: 'anyone',
		register: (server) => {
			server.registerTool(
				'narrow',
				{
					title: 'タグで絞る',
					description:
						'紙面を、タグで絞る。そのタグが結びつける Node だけが残り、順序は変わらない。重ねて絞ると、両方のタグに含まれる Node だけが残る。結果の composition を、次の道具に渡せる。データは変更しない。',
					inputSchema: z.object({
						n: compositionArg,
						tagId: z.string().describe('絞るタグの ID。list_tags で調べられる。')
					}),
					annotations: { readOnlyHint: true, openWorldHint: false }
				},
				({ n, tagId }) => respond(narrow(n, tagId, siteUrl(), getNodes(), getTags?.()))
			);
		}
	},
	{
		permission: 'anyone',
		register: (server) => {
			server.registerTool(
				'exclude',
				{
					title: 'Node を除く',
					description:
						'紙面から、Node を 1 つ除く。順序は変わらない。紙面にない Node を除こうとすると、エラーになる。データは変更しない。',
					inputSchema: z.object({
						n: compositionArg,
						nodeId: z.string().describe('除く Node の ID。')
					}),
					annotations: { readOnlyHint: true, openWorldHint: false }
				},
				({ n, nodeId }) => respond(exclude(n, nodeId, siteUrl(), getNodes()))
			);
		}
	},
	{
		permission: 'anyone',
		register: (server) => {
			server.registerTool(
				'add',
				{
					title: 'Node を足す',
					description:
						'紙面に、既にある Node の最新の版を足す。新しい Node は作れない。after を指定すると、その Node の直後に置く。省略すると末尾に置く。すでに紙面にある Node は足せない。データは変更しない。',
					inputSchema: z.object({
						n: compositionArg,
						nodeId: z.string().describe('足す Node の ID。list_nodes で調べられる。'),
						after: z
							.string()
							.optional()
							.describe('この Node の直後に置く。紙面にある Node の ID。省略すると末尾。')
					}),
					annotations: { readOnlyHint: true, openWorldHint: false }
				},
				({ n, nodeId, after }) => respond(add(n, nodeId, after, siteUrl(), getNodes()))
			);
		}
	}
];
