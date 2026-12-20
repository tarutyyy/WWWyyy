import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vitest/config';
import adapter from '@sveltejs/adapter-cloudflare';
import { sveltekit } from '@sveltejs/kit/vite';

/**
 * MCP の著者モードが書いた試作用の Node(`.trial/sprig-nodes.json`)を、開発サーバーの画面に出す。
 * `virtual:trial-nodes` として読み込める。開発サーバーのときだけ読み、ビルドとテストでは空にする
 * (本番の出力と、テストの結果が、手元の `.trial/` に左右されないようにするため)。
 * ファイルが変わると、ブラウザを再読み込みする。
 */
function trialNodes(): Plugin {
	const id = 'virtual:trial-nodes';
	let file = '';
	let active = false;
	return {
		name: 'wwwyyy-trial-nodes',
		configResolved(config) {
			active = config.command === 'serve' && config.mode !== 'test';
			const dir = process.env.WWWYYY_TRIAL_DIR ?? join(config.root, '.trial');
			file = resolve(dir, 'sprig-nodes.json');
		},
		resolveId: (source) => (source === id ? `\0${id}` : undefined),
		load(loaded) {
			if (loaded !== `\0${id}`) return undefined;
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
			server.watcher.add(file);
			const reload = (changed: string) => {
				if (resolve(changed) !== file) return;
				const module = server.moduleGraph.getModuleById(`\0${id}`);
				if (module) server.moduleGraph.invalidateModule(module);
				server.ws.send({ type: 'full-reload' });
			};
			server.watcher.on('add', reload).on('change', reload).on('unlink', reload);
		}
	};
}

export default defineConfig({
	plugins: [
		trialNodes(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter()
		})
	],
	test: {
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
});
