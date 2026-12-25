<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { getAgentNotes } from '../agent-notes.svelte';
	import type { ResolvedItem } from '../arrangement-resolver';
	import { edges, lookupNode } from '../compose';
	import {
		compositionQuery,
		decodeComposition,
		excludeNode,
		isSameComposition,
		narrowByTag,
		pinsOf,
		recompose,
		suggestNodes,
		type Composition
	} from '../composition';
	import { tags } from '../tags';
	import { getTurnSheet } from '../transition/turn-context';
	import ArticleBody from './ArticleBody.svelte';

	// 読む紙面。記事・タグ・自由に組んだ紙面(`/compose`)で共通。
	// 読者は、読んでいる紙面のまま、段落を除いたり足したりできる。結果は URL の `n` に残る(書き方は仮。docs/model.md の 13 章)。
	// 著者のデータは変わらず、いつでも元の紙面に戻れる。
	type Props = {
		title: string;
		/** 著者が決めた(または、出発点の)読み順。 */
		items: readonly ResolvedItem[];
		/** このページの URL(`resolve` を通したもの)。組み替えた紙面の URL は、これに `n` を足す。 */
		path: string;
	};

	let { title, items, path }: Props = $props();

	const turnSheet = getTurnSheet();
	const notes = getAgentNotes();

	// `?` 以降は、静的に生成するときには存在しないので、ブラウザで読む。それまでは、元の紙面を見せる。
	let n = $state<string | null>(null);
	let ready = $state(false);
	onMount(() => {
		ready = true;
	});
	$effect(() => {
		const next = page.url.searchParams.get('n');
		// 組み替えた URL を直接開いたときは、元の紙面が、目の前で組み変わる
		if (next !== n) turnSheet(() => (n = next));
	});

	/** 組み替えの操作を出しているページ。別のページへ移ると、読むだけの紙面に戻る。 */
	let editing = $state<string | null>(null);
	const isEditing = $derived(ready && editing === path);

	const original = $derived(pinsOf(items));
	const paper = $derived.by(() => {
		const unchanged = { pins: original, items, broken: false };
		if (n === null) return unchanged;
		const { pins, problems } = decodeComposition(n);
		const result = problems.length > 0 ? undefined : recompose(items, pins, lookupNode);
		return result?.ok
			? { pins, items: result.items, broken: false }
			: { ...unchanged, broken: true };
	});
	const isRecomposed = $derived(!isSameComposition(paper.pins, original));

	const href = (pins: Composition) =>
		isSameComposition(pins, original) ? path : `${path}?${compositionQuery(pins)}`;

	const suggestions = $derived(
		isEditing ? suggestNodes(paper.pins, original, { lookup: lookupNode, edges, tags }) : []
	);
	const narrowings = $derived(
		isEditing
			? tags
					.map((tag) => ({ tag, pins: narrowByTag(paper.pins, tag) }))
					.filter(({ pins }) => pins.length > 0 && pins.length < paper.pins.length)
			: []
	);

	const opening = (body: string) => {
		const [line] = body.split(/(?<=。)|\n/u);
		return line.length > 40 ? `${line.slice(0, 40)}…` : line;
	};
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- `path` は、解決済みの URL -->

<article>
	<h1>{title}</h1>

	{#if paper.broken}
		<p class="note" role="status">
			この URL の紙面は、読み取れませんでした。元の紙面を表示しています。
		</p>
	{:else if isRecomposed}
		<p class="note">
			組み替えた紙面です。<a href={path}>元の紙面に戻る</a>
		</p>
	{/if}

	{#if paper.items.length === 0}
		<p class="note">この紙面には、何もありません。</p>
	{/if}

	{#snippet operation(node: { id: string; body: string })}
		<a
			class="exclude"
			href={href(excludeNode(paper.pins, node.id))}
			aria-label="除く: {opening(node.body)}"
			data-sveltekit-reset="false"
		>
			除く
		</a>
	{/snippet}
	{#snippet agentNotes(node: { id: string })}
		{#each notes.of(node.id) as note (note.id)}
			<aside class="agent-note" aria-label="AI の補足" data-note-id={note.id}>
				<p class="by">
					AI の補足<button type="button" onclick={() => notes.remove(note.id)}>消す</button>
				</p>
				<p class="text">{note.text}</p>
			</aside>
		{/each}
	{/snippet}
	<ArticleBody
		items={paper.items}
		below={agentNotes}
		after={isEditing && paper.pins.length > 1 ? operation : undefined}
	/>
</article>

{#if ready}
	<section class="recompose" aria-label="組み替え">
		{#if isEditing}
			{#if suggestions.length > 0}
				<h2>足せる考え</h2>
				<ul class="suggestions" aria-label="足せる考え">
					{#each suggestions as { node, why, pins } (node.id)}
						<li>
							<a href={href(pins)} data-sveltekit-reset="false">{opening(node.body)}</a>
							<span>{why}</span>
						</li>
					{/each}
				</ul>
			{/if}
			{#if narrowings.length > 0}
				<h2>絞る</h2>
				<ul class="narrowings" aria-label="絞る">
					{#each narrowings as { tag, pins } (tag.id)}
						<li><a href={href(pins)} data-sveltekit-reset="false">{tag.name}</a></li>
					{/each}
				</ul>
			{/if}
		{/if}
		<button type="button" onclick={() => turnSheet(() => (editing = isEditing ? null : path))}>
			{isEditing ? '組み替えを終える' : 'この紙面を組み替える'}
		</button>
	</section>
{/if}

<style>
	h1 {
		margin-bottom: 2.5rem;
		font-size: clamp(1.375rem, 1.2rem + 1vw, 1.75rem);
		font-weight: 500;
		letter-spacing: 0.1em;
		line-height: 1.5;
	}

	.note {
		margin-bottom: 2rem;
		font-size: 0.8125rem;
		line-height: 1.9;
		letter-spacing: 0.06em;
	}

	a,
	button {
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

	/* 段落の終わりに、本文の流れのまま、小さく添える。 */
	.exclude {
		display: inline-block;
		margin-left: 0.75em;
		font-size: 0.75rem;
		text-indent: 0;
	}

	/* AI の補足。著者の文章は明朝なので、ゴシックの小さい字で、字下げして分ける。 */
	.agent-note {
		margin: 0.75rem 0 1rem;
		padding-left: 2em;
		font-family: var(--font-sans);
		font-size: 0.8125rem;
		line-height: 1.8;
		letter-spacing: 0.04em;
	}

	.agent-note .by {
		font-size: 0.75rem;
		letter-spacing: 0.1em;
	}

	.agent-note button {
		margin-left: 1em;
	}

	.agent-note .text {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	.recompose {
		margin-top: 2.5rem;
		font-size: 0.8125rem;
		line-height: 1.9;
		letter-spacing: 0.06em;
	}

	h2 {
		margin: 0 0 0.5rem;
		font-size: inherit;
		font-weight: 500;
		letter-spacing: 0.1em;
	}

	ul {
		margin: 0 0 2rem;
		padding: 0;
		list-style: none;
	}

	.suggestions li {
		margin-bottom: 0.75rem;
	}

	/* 足せる理由。著者が書いた関係の理由か、タグの名前。 */
	.suggestions span {
		display: block;
		padding-left: 1em;
		font-size: 0.75rem;
	}

	.narrowings {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 2rem;
	}
</style>
