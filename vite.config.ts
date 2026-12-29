import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vitest/config';
import adapter from '@sveltejs/adapter-cloudflare';
import { sveltekit } from '@sveltejs/kit/vite';

/** 試作用のデータの仮想モジュールと、その元のファイル。 */
const trialModules = {
	'virtual:trial-nodes': 'sprig-nodes.json',
	'virtual:trial-edges': 'combination-edges.json',
	'virtual:trial-arrangements': 'arrangements.json'
} as const;

/**
 * MCP の著者モードが書いた試作用のデータ(`.trial/` の Node・Edge・記事)を、開発サーバーの画面に出す。
 * `virtual:trial-nodes`、`virtual:trial-edges`、`virtual:trial-arrangements` として読み込める。
 * 開発サーバーのときだけ読み、ビルドとテストでは空にする
 * (本番の出力と、テストの結果が、手元の `.trial/` に左右されないようにするため)。
 * ファイルが変わると、ブラウザを再読み込みする。
 */
function trialData(): Plugin {
	const files = new Map<string, string>(); // 仮想モジュールの内部 ID → ファイルの場所
	let active = false;
	return {
		name: 'wwwyyy-trial-data',
		configResolved(config) {
			active = config.command === 'serve' && config.mode !== 'test';
			const dir = process.env.WWWYYY_TRIAL_DIR ?? join(config.root, '.trial');
			for (const [id, name] of Object.entries(trialModules)) {
				files.set(`\0${id}`, resolve(dir, name));
			}
		},
		resolveId: (source) => (source in trialModules ? `\0${source}` : undefined),
		load(loaded) {
			const file = files.get(loaded);
			if (file === undefined) return undefined;
			let text = '[]';
			if (active) {
				try {
					text = readFileSync(file, 'utf-8');
				} catch (error) {
					if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
				}
			}
			return `export default ${text};`;
		},
		configureServer(server) {
			for (const file of files.values()) server.watcher.add(file);
			const reload = (changed: string) => {
				const id = [...files].find(([, file]) => file === resolve(changed))?.[0];
				if (id === undefined) return;
				const module = server.moduleGraph.getModuleById(id);
				if (module) server.moduleGraph.invalidateModule(module);
				server.ws.send({ type: 'full-reload' });
			};
			server.watcher.on('add', reload).on('change', reload).on('unlink', reload);
		}
	};
}

/**
 * サンプルデータ(`src/lib/data/sample/`)を含めるか。`src/lib/site-data.ts` の `process.env.WWWYYY_SAMPLE` を置き換える。
 * ビルドでは、環境変数 `WWWYYY_SAMPLE=1` のときだけ含める(本番に、サンプルデータを出さないため)。
 * 開発サーバーとテストでは、`WWWYYY_SAMPLE=0` のときだけ含めない。
 */
function sampleFlag(command: 'build' | 'serve'): '0' | '1' {
	const value = process.env.WWWYYY_SAMPLE;
	if (command === 'build') return value === '1' ? '1' : '0';
	return value === '0' ? '0' : '1';
}

export default defineConfig(({ command }) => ({
	define: { 'process.env.WWWYYY_SAMPLE': JSON.stringify(sampleFlag(command)) },
	plugins: [
		trialData(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter(),
			// 読み込んでよいのは、このサイトのものだけ。AI の補足などから、よそのスクリプトが動いたり、
			// よそへデータが送られたりしないようにする(補足は文字としてしか出さないが、二重に守る)。
			csp: {
				mode: 'hash',
				directives: {
					'default-src': ['none'],
					'script-src': ['self'],
					// 字を 1 つずつ置く動きと、タグの大きさが、要素の style を使う
					'style-src': ['self', 'unsafe-inline'],
					'img-src': ['self', 'data:'],
					'connect-src': ['self'],
					'base-uri': ['none'],
					'form-action': ['self']
				}
			},
			prerender: {
				// 記事とタグのページは、データの分だけ生成する。データがないとき(本番のビルドで、本物のデータが
				// まだ空のとき)は、1 ページも生成されない。それは正常なので、この 2 つに限って許す。
				handleUnseenRoutes: ({ routes, message }) => {
					const allowed = ['/articles/[id]', '/tags/[id]'];
					if (routes.some((route) => !allowed.includes(route))) throw new Error(message);
				}
			}
		})
	],
	test: {
		maxWorkers: 2,
		expect: { requireAssertions: true },
		// 現時点では単体テストの対象となる純粋なロジックがない(文字遷移エンジンの着手時に追加する)
		passWithNoTests: true,
		projects: [
			{
				extends: './vite.config.ts',
				test: {
					name: 'server',
					environment: 'node',
					include: ['src/**/*.{test,spec}.{js,ts}', 'mcp/**/*.{test,spec}.{js,ts}'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			}
		]
	}
}));
