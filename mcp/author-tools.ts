import * as z from 'zod';
import { createArticle, createEdge, createNode, setTag, updateArticle } from './data-store.ts';
import type { ToolDefinition } from './permissions.ts';
import { respond } from './reply.ts';

const articleSchema = z.object({
	title: z.string().describe('記事のタイトル。'),
	items: z
		.array(
			z.union([
				z.object({ nodeId: z.string().describe('読み順に置く Node の ID。') }),
				z.object({ text: z.string().describe('自前の文言(見出し、つなぎの文)。') })
			])
		)
		.describe('読み順。上から順に読まれる。'),
	subject: z
		.string()
		.optional()
		.describe('主題の Node の ID。items に現れる Node であること。省略できる。'),
	edgeIds: z
		.array(z.string())
		.optional()
		.describe(
			'骨格に採用する Edge の ID。端点の Node がすべて items にあること。省略すると、Edge は採用しない。'
		),
	showGraph: z.boolean().optional().describe('繋がりの図を見せるか。既定は見せない。')
});

// 著者だけの道具(権限 `author`)。データを書き換える。書き込み先は、既定は本物のデータ(`src/lib/data/content/`)。
// 環境変数 `WWWYYY_WRITE_TO=trial` なら、試作用のデータ(`.trial/`)。詳しくは `data-store.ts`。

export const authorTools: ToolDefinition[] = [
	{
		permission: 'author',
		register: (server) => {
			server.registerTool(
				'create_node',
				{
					title: 'Node を作る',
					description:
						'新しい Node(思考の単位。版 1)を、著者の書き込み先(既定は、本番で公開する本物のデータ)に書く。本文は、単体で読める 1 つの考えにする。ID は自動で付く。サンプルデータは変更しない。書いた Node は、list_nodes と、紙面の道具(n を省略した場合)に現れる。',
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
						'既にある Node どうしを結ぶ新しい Edge(関係。版 1)を、著者の書き込み先に書く。始点(tail)から終点(head)への、著者が見いだした関係だけを書く。存在しない Node は結べない。本物のデータに書くときは、本物のデータの Node だけを結べる(サンプルデータの Node は本番に出ないため)。',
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
	},
	{
		permission: 'author',
		register: (server) => {
			server.registerTool(
				'set_tag',
				{
					title: 'タグを付ける',
					description:
						'名前で指したタグを、著者の書き込み先に書く。同じ名前のタグがあれば、結びつける Node を nodeIds で置き換える(追加ではない。今の Node も残すときは、list_tags で調べて、全部を渡す)。なければ作る。nodeIds を空の配列にすると、そのタグを消す。タグの名前は著者が決めたものだけを使う。サンプルデータは変更しない。',
					inputSchema: z.object({
						name: z.string().describe('タグの名前。'),
						nodeIds: z.array(z.string()).describe('このタグを付ける Node の ID の全部。'),
						aliases: z
							.array(z.string())
							.optional()
							.describe('別名(検索で名前と同じように扱う)。省略すると、今の別名を残す。')
					}),
					annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true }
				},
				(input) => respond(setTag(input))
			);
		}
	},
	{
		permission: 'author',
		register: (server) => {
			server.registerTool(
				'create_article',
				{
					title: '記事に整える',
					description:
						'Node を読み順に並べ、見出しやつなぎの文言を添えて、記事(Arrangement)として、著者の書き込み先に書く。items は読み順で、{ nodeId } か { text }(自前の文言。見出しとつなぎは区別しない)を並べる。同じ Node は 1 回だけ。骨格の Node は、items に現れる Node の最新の版を固定する。Node を並べて繋げただけのものは記事ではない。公開する前に、文章として整えること。本物のデータに書くときは、本物のデータの Node と Edge だけを使える。',
					inputSchema: articleSchema,
					annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false }
				},
				({ title, items, subject, edgeIds, showGraph }) =>
					respond(createArticle({ title, items, subject, edgeIds, showGraph }))
			);
		}
	},
	{
		permission: 'author',
		register: (server) => {
			server.registerTool(
				'update_article',
				{
					title: '記事を書き直す',
					description:
						'著者の書き込み先の記事を書き直す(文言の推敲、読み順の入れ替え、Node や Edge の差し替え)。指定しなかった項目は、今のまま残る。items を指定するときは、読み順の全体を渡す(一部の差分ではない)。骨格は読み順から作り直し、Node と Edge はそのときの最新の版を固定する。ID は変わらない。書き直す前の版は残らない。サンプルデータの記事など、書き込み先にない記事は書き直せない。',
					inputSchema: z.object({
						id: z.string().describe('書き直す記事の ID(書き込み先の記事)。'),
						...articleSchema.partial().shape,
						// 作るときの説明(省略すると採用しない)とは、動きが違う。
						edgeIds: articleSchema.shape.edgeIds.describe(
							'骨格に採用する Edge の ID。端点の Node がすべて items にあること。省略すると、今の Edge をそのまま採用し続ける。空の配列を渡すと、すべて外す。'
						)
					}),
					annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false }
				},
				({ id, ...changes }) => respond(updateArticle(id, changes))
			);
		}
	}
];
