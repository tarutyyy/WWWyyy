import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { createServer } from './create-server.ts';
import { isAuthorMode } from './permissions.ts';

// 手元の AI Agent が使う、MCP サーバー(標準入出力で動く)。
// 既定は、データを書き換えない。環境変数 `WWWYYY_AUTHOR=1` で起動したときだけ、著者の道具が加わる。
// 標準出力は、MCP の通信に使われる。ログは、標準エラー出力(`console.error`)に出す。

const author = isAuthorMode();
console.error(author ? '著者モードで起動しました。' : '読む道具だけで起動しました。');

serveStdio(() => createServer({ author }), {
	onerror: (error) => {
		console.error(error);
	}
});
