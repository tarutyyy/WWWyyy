import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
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

	return server;
}

serveStdio(createServer, {
	onerror: (error) => {
		console.error(error);
	}
});
