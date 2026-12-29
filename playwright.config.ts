import { defineConfig } from '@playwright/test';

export default defineConfig({
	workers: 1,
	// 本番ビルドを `vite preview`(Cloudflare の実行環境 workerd)で配信してテストする。
	// テストはサンプルデータを前提にするので、ビルドに含める(本番のデプロイでは含めない)。
	webServer: { command: 'WWWYYY_SAMPLE=1 pnpm run build && pnpm run preview', port: 4173 },
	testMatch: '**/*.e2e.{ts,js}',
	// Playwright 同梱ブラウザをダウンロードせず、システムの Google Chrome を使う
	use: { channel: 'chrome' }
});
