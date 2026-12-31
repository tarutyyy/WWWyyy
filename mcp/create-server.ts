import { McpServer } from '@modelcontextprotocol/server';
import { authorTools } from './author-tools.ts';
import { registerTools } from './permissions.ts';
import { createCompositionTools, createLibraryTools } from './read-tools.ts';
import { currentData } from './data-store.ts';

/**
 * サーバーを作る。`author` が真のときだけ、著者の道具を登録する。
 * 著者モードでは、読む道具にも、試作用のデータで作った Node と記事が見える。
 */
export function createServer(options: { author: boolean }) {
	const server = new McpServer(
		{ name: 'wwwyyy', version: '0.0.1' },
		{ capabilities: { tools: {} } }
	);
	// 本物のデータは、著者の道具が書き換えるので、呼ばれるたびに読み直す。試作用のデータは、著者モードでだけ見える。
	const data = () => currentData({ includeTrial: options.author });
	const getNodes = () => data().nodes;
	const getArticles = () => data().arrangements;
	const getEdges = () => data().edges;
	const getTags = () => data().tags;
	registerTools(
		server,
		[
			...createLibraryTools(getNodes, getArticles, getEdges, getTags),
			...createCompositionTools(getNodes, getTags),
			...authorTools
		],
		options
	);
	return server;
}
