import nodeData from '#lib/data/sprig-nodes.json';
import { McpServer } from '@modelcontextprotocol/server';
import { authorTools } from './author-tools.ts';
import { registerTools } from './permissions.ts';
import { createReadTools } from './read-tools.ts';
import { nodesWithTrial } from './trial-data.ts';

/**
 * サーバーを作る。`author` が真のときだけ、著者の道具を登録する。
 * 著者モードでは、読む道具にも、試作用のデータで作った Node が見える。
 */
export function createServer(options: { author: boolean }) {
	const server = new McpServer(
		{ name: 'wwwyyy', version: '0.0.1' },
		{ capabilities: { tools: {} } }
	);
	const getNodes = options.author ? () => nodesWithTrial() : () => nodeData;
	registerTools(server, [...createReadTools(getNodes), ...authorTools], options);
	return server;
}
