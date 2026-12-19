import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import * as z from 'zod';
import {
	add,
	exclude,
	getComposition,
	narrow,
	siteUrl,
	type Outcome
} from './composition-tools.ts';
import { listArticles, listNodes, listTags } from './tools.ts';

// 手元の AI Agent が使う、読むだけの MCP サーバー(標準入出力で動く)。データは書き換えない。
// 標準出力は、MCP の通信に使われる。ログは、標準エラー出力(`console.error`)に出す。

/** 結果を、人にも読める文字列と、構造化された値の両方で返す。構造化された値は、オブジェクトでなければならない。 */
function reply<T extends Record<string, unknown>>(data: T) {
	return {
		content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }],
		structuredContent: data
	};
}

/** 道具の結果を返す。失敗は、AI Agent が直せるよう、説明つきのエラーにする。 */
function respond<T extends Record<string, unknown>>(outcome: Outcome<T>) {
	if (outcome.ok) return reply(outcome.value);
	return { content: [{ type: 'text' as const, text: outcome.message }], isError: true };
}

const compositionArg = z
	.string()
	.optional()
	.describe(
		'組み替え中の紙面。前の道具の結果の composition を、そのまま渡す(例: node-1@1,node-2@1)。省略すると、すべての Node の最新の版から始める。'
	);

function createServer() {
	const server = new McpServer(
		{ name: 'wwwyyy', version: '0.0.1' },
		{ capabilities: { tools: {} } }
	);

	server.registerTool(
		'list_nodes',
		{
			title: 'Node の一覧',
			description:
				'すべての Node(思考の単位)の最新の版を返す。ID・版・本文・結びつくタグを含む。データは変更しない。',
			annotations: { readOnlyHint: true }
		},
		() => reply({ nodes: listNodes() })
	);

	server.registerTool(
		'list_tags',
		{
			title: 'タグの一覧',
			description:
				'すべてのタグを返す。ID・名前・別名・結びつく Node の ID を含む。データは変更しない。',
			annotations: { readOnlyHint: true }
		},
		() => reply({ tags: listTags() })
	);

	server.registerTool(
		'list_articles',
		{
			title: '記事の一覧',
			description:
				'すべての記事を返す。ID・タイトルと、読み順(Node の ID と記事が固定した版、自前の文言)を含む。データは変更しない。',
			annotations: { readOnlyHint: true }
		},
		() => reply({ articles: listArticles() })
	);

	server.registerTool(
		'get_composition',
		{
			title: '紙面を読む',
			description:
				'紙面(Node の ID と版の列)を読み、Node の本文と、ブラウザで開ける URL を返す。n を省略すると、すべての Node の最新の版。データは変更しない。',
			inputSchema: z.object({ n: compositionArg }),
			annotations: { readOnlyHint: true }
		},
		({ n }) => respond(getComposition(n, siteUrl()))
	);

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
			annotations: { readOnlyHint: true }
		},
		({ n, tagId }) => respond(narrow(n, tagId, siteUrl()))
	);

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
			annotations: { readOnlyHint: true }
		},
		({ n, nodeId }) => respond(exclude(n, nodeId, siteUrl()))
	);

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
			annotations: { readOnlyHint: true }
		},
		({ n, nodeId, after }) => respond(add(n, nodeId, after, siteUrl()))
	);

	return server;
}

serveStdio(createServer, {
	onerror: (error) => {
		console.error(error);
	}
});
