<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { allPins, lookupNode } from '#lib/compose.ts';
	import {
		compositionQuery,
		decodeComposition,
		excludeNode,
		narrowByTag,
		resolveComposition
	} from '#lib/composition.ts';
	import { tags } from '#lib/tags.ts';

	// 試作。URL の `?` 以降は、ビルド時には存在しないので、ブラウザで読み取って紙面を組み立てる。
	// 読み取るのは `$effect` の中だけ(`$effect` は、静的生成のときには動かない)。
	let ready = $state(false);
	let search = $state('');
	$effect(() => {
		search = page.url.search;
		ready = true;
	});

	/** `n` がなければ、すべての Node の最新の版から始める。 */
	const decoded = $derived.by(() => {
		const raw = new URLSearchParams(search).get('n');
		return raw === null ? { pins: [...allPins], problems: [] } : decodeComposition(raw);
	});
	const resolved = $derived(
		decoded.problems.length > 0 ? null : resolveComposition(decoded.pins, lookupNode)
	);
</script>

<svelte:head>
	<title>組み替え(試作) — WWWyyy</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="page">
	<h1>組み替え(試作)</h1>
	<p class="note">
		URL の設計を確かめるための試作です。URL の書き方は仮のもので、あとで変わります。
	</p>

	<noscript><p class="note">この試作は、JavaScript がないと動きません。</p></noscript>

	{#if ready}
		{#if decoded.problems.length > 0}
			<section aria-label="URL の問題">
				<p>この URL は、読み取れませんでした。</p>
				<ul class="problems">
					{#each decoded.problems as problem (problem)}
						<li>{problem}</li>
					{/each}
				</ul>
			</section>
		{:else if resolved !== null && !resolved.ok}
			<section aria-label="URL の問題">
				<p>この URL が指す Node が、見つかりません。</p>
				<ul class="problems">
					{#each resolved.missingIds as id (id)}
						<li>{id}</li>
					{/each}
				</ul>
			</section>
		{:else if resolved !== null}
			<section aria-label="紙面">
				{#if resolved.items.length === 0}
					<p class="empty">該当する Node がありません。</p>
				{:else}
					<ol class="sheet">
						{#each resolved.items as item (item.kind === 'node' ? item.node.id : '')}
							{#if item.kind === 'node'}
								<li data-node-id={item.node.id}>
									<p>{item.node.body}</p>
									<a
										class="op"
										href={resolve(
											`/compose?${compositionQuery(excludeNode(decoded.pins, item.node.id))}`
										)}
									>
										除く
									</a>
								</li>
							{/if}
						{/each}
					</ol>
				{/if}
			</section>

			<nav aria-label="絞る">
				<h2>絞る</h2>
				<ul>
					{#each tags as tag (tag.id)}
						{@const narrowed = narrowByTag(decoded.pins, tag)}
						<li>
							<a href={resolve(`/compose?${compositionQuery(narrowed)}`)}>{tag.name}</a>
							<span class="count">{narrowed.length}</span>
						</li>
					{/each}
				</ul>
			</nav>

			<section aria-label="この紙面の URL">
				<h2>この紙面の URL</h2>
				<p class="url" data-testid="url">{page.url.href}</p>
				<p class="note">
					保存しておくと、あとで同じ紙面に戻れます。人に渡すと、同じ紙面を読んでもらえます。
					<code>n</code> がないときは、すべての Node の最新の版です。
				</p>
			</section>
		{/if}

		<nav aria-label="戻る">
			<a href={resolve('/compose')}>最初の紙面に戻す</a>
			<a href={resolve('/')}>扉ページ</a>
		</nav>
	{/if}
</main>

<style>
	/* 本文の欄。記事のページと同じ組みにする。 */
	.page {
		max-width: 34em;
		margin: 0 auto;
		padding: 4rem 1.5rem;
	}

	h1 {
		margin-bottom: 1rem;
		font-size: clamp(1.375rem, 1.2rem + 1vw, 1.75rem);
		font-weight: 500;
		letter-spacing: 0.1em;
		line-height: 1.5;
	}

	h2 {
		margin: 0 0 0.75rem;
		font-size: 0.875rem;
		font-weight: 500;
		letter-spacing: 0.1em;
	}

	.note,
	.empty,
	.problems {
		font-size: 0.875rem;
		letter-spacing: 0.06em;
		line-height: 1.9;
	}

	.note {
		margin-bottom: 2.5rem;
	}

	section,
	nav {
		margin-top: 2.5rem;
	}

	nav,
	section[aria-label='この紙面の URL'] {
		padding-top: 1.5rem;
		border-top: 1px solid var(--ink);
	}

	.sheet {
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: clamp(1rem, 0.95rem + 0.25vw, 1.0625rem);
		line-height: 2;
		letter-spacing: 0.04em;
	}

	.sheet li {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 0 1rem;
	}

	.sheet p {
		flex: 1 1 18em;
		text-indent: 1em;
		white-space: pre-wrap;
		overflow-wrap: break-word;
	}

	nav ul {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem 2rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.count {
		margin-left: 0.4em;
		font-size: 0.75rem;
		letter-spacing: 0.1em;
	}

	.url {
		font-family: var(--font-mono);
		font-size: 0.8125rem;
		line-height: 1.7;
		overflow-wrap: anywhere;
	}

	a {
		color: inherit;
		font-size: 0.875rem;
		letter-spacing: 0.1em;
		text-decoration: underline;
		text-decoration-thickness: 1px;
		text-underline-offset: 0.35em;
	}

	nav[aria-label='戻る'] {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem 2rem;
	}

	.op {
		font-size: 0.75rem;
	}
</style>
