import { bindings, defineConfig } from 'cf/config';

export default defineConfig({
	worker: {
		name: 'wwwyyy',
		compatibilityDate: '2026-12-08',
		// 独自ドメインで公開する。workers.dev のアドレスは使わない。
		domains: ['www.tarutyyy.boo'],
		workersDev: false,
		env: {
			// 読者の画面と AI Agent が共有する、組み替え中の紙面(`src/lib/server/paper-session.ts`)。
			// ID を書かないと、デプロイのときに自動で作られる。
			SESSIONS: bindings.d1({ name: 'wwwyyy-sessions' }),
			// 使いすぎの制限(`src/lib/server/rate-limit.ts`)。つなぎ始めるのは、接続元ごとに 1 分 20 回まで。
			CONNECTS: bindings.rateLimit({ namespace: '7001', simple: { limit: 20, period: 60 } }),
			// つながった後の、読み取り以外の操作と、AI Agent の呼び出しは、1 つの画面につき 1 分 120 回まで。
			CHANGES: bindings.rateLimit({ namespace: '7002', simple: { limit: 120, period: 60 } })
		}
	}
});
