import type { McpServer } from '@modelcontextprotocol/server';

// MCP の道具の権限。データを変えるかどうかで、2 段階に分ける(`docs/model.md` の「13. URL と読者の組み替え」)。
//   anyone: 誰でも。変わるのは紙面(URL に残る結果)だけで、データは変えない。
//   author: 著者だけ。データが増える。
// 権限のない道具は、拒否するのではなく、そもそも登録しない(`tools/list` に載らない)。

export type Permission = 'anyone' | 'author';

/** 道具の定義。`register` が、サーバーに道具を登録する。 */
export type ToolDefinition = {
	permission: Permission;
	register: (server: McpServer) => void;
};

/** 環境変数 `WWWYYY_AUTHOR=1` で、著者モードにする。それ以外は、著者モードではない。 */
export function isAuthorMode(env: Record<string, string | undefined> = process.env): boolean {
	return env.WWWYYY_AUTHOR === '1';
}

/** 権限が許す道具だけを、サーバーに登録する。登録した数を返す。 */
export function registerTools(
	server: McpServer,
	tools: readonly ToolDefinition[],
	options: { author: boolean }
): number {
	const allowed = tools.filter((tool) => tool.permission === 'anyone' || options.author);
	for (const tool of allowed) tool.register(server);
	return allowed.length;
}
