<script lang="ts">
	import { onMount } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { compositionQuery, decodeComposition, encodeComposition } from '../composition';
	import type { PaperState } from '../paper-state';

	// 読者の AI Agent を、この画面につなぐ欄。
	// - つなぐと、この画面専用の MCP のアドレスができる。読者が、それを AI Agent に渡す。
	// - AI Agent が紙面を組み替えると、1 秒以内に気づいて `/compose` へ移る(字の組み変えは `+layout.svelte`)。
	// - 読者が画面を移ると、今の紙面を伝える(AI Agent は、読者が見ているものから組み替えられる)。

	const storageKey = 'wwwyyy-agent-session';
	const interval = 1000;

	// JavaScript で動くので、動くまで(使えない場合も)出さない。
	let ready = $state(false);
	let id = $state<string | null>(null);
	let message = $state('');
	/** `/compose` に移る前に読んでいたページ。いつでも戻れるようにする。 */
	let origin = $state<string | null>(null);

	/** 画面が知っている、紙面の版。 */
	let revision = 0;

	const address = $derived(id === null ? '' : `${page.url.origin}/session/${id}/mcp`);

	/** 今の画面の紙面。`null` は、すべての Node。`undefined` は、紙面として表せない画面。 */
	function currentPaper(): string | null | undefined {
		switch (page.route.id) {
			case '/':
				return null;
			case '/compose': {
				const n = page.url.searchParams.get('n');
				return n !== null && decodeComposition(n).problems.length > 0 ? undefined : n;
			}
			case '/articles/[id]':
				return encodeComposition(
					(page.data as import('../../routes/articles/[id]/$types').PageData).items.flatMap(
						(item) => (item.kind === 'node' ? [item.node] : [])
					)
				);
			case '/tags/[id]':
				return encodeComposition(
					(page.data as import('../../routes/tags/[id]/$types').PageData).nodes
				);
			default:
				return undefined;
		}
	}

	function forget(text: string) {
		id = null;
		sessionStorage.removeItem(storageKey);
		message = text;
	}

	/** 置き場から届いた紙面を受け取る。AI Agent が変えていたら、その紙面へ移る。 */
	async function receive(response: Response) {
		if (response.status === 404) return forget('つながりが切れました。');
		if (!response.ok) return;
		const state = await response.json<PaperState>();
		if (id === null || state.revision <= revision) return;
		revision = state.revision;
		if (state.by !== 'agent' || state.n === null || state.n === currentPaper()) return;
		message = 'AI Agent が、紙面を組み替えました。';
		await goto(resolve(`/compose?${compositionQuery(decodeComposition(state.n).pins)}`));
	}

	function send(path: string, method: string, body?: object) {
		return fetch(path, {
			method,
			headers: { 'content-type': 'application/json' },
			body: body && JSON.stringify(body)
		});
	}

	async function connect() {
		message = '';
		try {
			const response = await send('/session', 'POST', { n: currentPaper() ?? null });
			if (!response.ok) throw new Error(String(response.status));
			revision = 1;
			id = (await response.json<{ id: string }>()).id;
			sessionStorage.setItem(storageKey, id);
		} catch {
			message = 'つなげませんでした。しばらくしてから、もう一度お試しください。';
		}
	}

	async function disconnect() {
		const path = `/session/${id}`;
		forget('切り離しました。');
		await send(path, 'DELETE').catch(() => undefined);
	}

	async function copy() {
		await navigator.clipboard.writeText(address);
		message = 'アドレスを写しました。';
	}

	afterNavigate(({ from }) => {
		if (page.route.id !== '/compose') origin = null;
		else if (from !== null && from.route.id !== '/compose') origin = from.url.pathname;
		const n = currentPaper();
		if (id === null || n === undefined) return;
		void send(`/session/${id}`, 'PUT', { n, revision })
			.then(receive)
			.catch(() => undefined);
	});

	onMount(() => {
		id = sessionStorage.getItem(storageKey);
		ready = true;
	});

	// つながっている間、紙面が変わっていないかを見に行く。画面を見ていないときは、休む。
	$effect(() => {
		if (id === null) return;
		const path = `/session/${id}`;
		let timer: ReturnType<typeof setTimeout>;
		let stopped = false;
		const poll = async (): Promise<void> => {
			if (!document.hidden) {
				await fetch(path)
					.then(receive)
					.catch(() => undefined); // 一時的に届かないだけなら、次の機会に読む
			}
			if (!stopped) timer = setTimeout(() => void poll(), interval);
		};
		timer = setTimeout(() => void poll(), interval);
		return () => {
			stopped = true;
			clearTimeout(timer);
		};
	});
</script>

{#if ready}
	<aside aria-label="AI Agent">
		{#if id === null}
			<p><button type="button" onclick={connect}>AI Agent をつなぐ</button></p>
		{:else}
			<p>
				次のアドレスを、お使いの AI Agent に、MCP サーバーとして渡してください。 AI Agent
				が組み替えると、この画面が組み変わります。
			</p>
			<p class="address" data-testid="mcp-address">{address}</p>
			<p>
				アドレスを知っている人は、この画面を組み替えられます。使わないまま 1 日経つと、切れます。
			</p>
			<p class="actions">
				<button type="button" onclick={copy}>アドレスを写す</button>
				<button type="button" onclick={disconnect}>切り離す</button>
				{#if origin !== null}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- 実際に開いていたページの URL -->
					<a href={origin}>元のページに戻る</a>
				{/if}
			</p>
		{/if}
		<p aria-live="polite">{message}</p>
	</aside>
{/if}

<style>
	aside {
		max-width: 34em;
		margin: 0 auto;
		padding: 0 1.5rem 3rem;
		font-size: 0.8125rem;
		line-height: 1.9;
		letter-spacing: 0.06em;
	}

	button,
	a {
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		letter-spacing: inherit;
		text-decoration: underline;
		text-decoration-thickness: 1px;
		text-underline-offset: 0.35em;
		cursor: pointer;
	}

	.address {
		margin: 0.75rem 0;
		font-family: var(--font-mono);
		overflow-wrap: anywhere;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 2rem;
		margin-top: 0.75rem;
	}
</style>
