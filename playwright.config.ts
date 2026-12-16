import { defineConfig } from '@playwright/test';

export default defineConfig({
	// 本番ビルドを `vite preview`(Cloudflare の実行環境 workerd)で配信してテストする
	webServer: { command: 'pnpm run build && pnpm run preview', port: 4173 },
	testMatch: '**/*.e2e.{ts,js}',
	// Playwright 同梱ブラウザをダウンロードせず、システムの Google Chrome を使う
	use: { channel: 'chrome' }
});
