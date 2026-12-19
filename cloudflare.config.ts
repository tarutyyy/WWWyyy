import { defineConfig } from 'cf/config';

export default defineConfig({
	worker: {
		name: 'wwwyyy',
		compatibilityDate: '2026-12-08',
		// 独自ドメインで公開する。workers.dev のアドレスは使わない。
		domains: ['www.tarutyyy.boo'],
		workersDev: false
	}
});
