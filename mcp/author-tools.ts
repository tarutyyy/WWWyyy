import * as z from 'zod';
import { createNode } from './trial-data.ts';
import type { ToolDefinition } from './permissions.ts';
import { respond } from './reply.ts';

// 著者だけの道具(権限 `author`)。データを書き換える。書き込み先は、試作用のデータ(実データではない)。

export const authorTools: ToolDefinition[] = [
	{
		permission: 'author',
		register: (server) => {
			server.registerTool(
				'create_node',
				{
					title: 'Node を作る',
					description:
						'新しい Node(思考の単位。版 1)を、試作用のデータに書く。本文は、単体で読める 1 つの考えにする。ID は自動で付く。実データは変更しない。書いた Node は、list_nodes と、紙面の道具(n を省略した場合)に現れる。',
					inputSchema: z.object({ body: z.string().describe('Node の本文(プレーンテキスト)。') }),
					annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false }
				},
				({ body }) => respond(createNode(body, { author: process.env.WWWYYY_AUTHOR_NAME }))
			);
		}
	}
];
