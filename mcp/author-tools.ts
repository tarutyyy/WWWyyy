import * as z from 'zod';
import { createEdge, createNode } from './trial-data.ts';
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
	},
	{
		permission: 'author',
		register: (server) => {
			server.registerTool(
				'create_edge',
				{
					title: 'Node を繋げる',
					description:
						'既にある Node どうしを結ぶ新しい Edge(関係。版 1)を、試作用のデータに書く。始点(tail)から終点(head)への、著者が見いだした関係だけを書く。存在しない Node は結べない。実データは変更しない。',
					inputSchema: z.object({
						tail: z.array(z.string()).describe('始点の Node の ID(1 つ以上)。'),
						head: z.array(z.string()).describe('終点の Node の ID(1 つ以上)。'),
						predicate: z.string().describe('関係の種類(例: 考察、帰結)。自由な文字列。'),
						reason: z.string().optional().describe('結びつけた理由のコメント。省略できる。')
					}),
					annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false }
				},
				(input) => respond(createEdge(input, { author: process.env.WWWYYY_AUTHOR_NAME }))
			);
		}
	}
];
