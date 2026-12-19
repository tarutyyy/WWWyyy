import { McpServer } from '@modelcontextprotocol/server';
import { readTools } from './read-tools.ts';
import { registerTools, type ToolDefinition } from './permissions.ts';

/** 著者だけの道具。書き込みの道具は、ここに足す(Node を作る、繋げる)。 */
const authorTools: ToolDefinition[] = [];

/** サーバーを作る。`author` が真のときだけ、著者の道具を登録する。 */
export function createServer(options: { author: boolean }) {
	const server = new McpServer(
		{ name: 'wwwyyy', version: '0.0.1' },
		{ capabilities: { tools: {} } }
	);
	registerTools(server, [...readTools, ...authorTools], options);
	return server;
}
