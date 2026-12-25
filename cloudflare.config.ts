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
			SESSIONS: bindings.d1({ name: 'wwwyyy-sessions' })
		}
	}
});
