<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import type { Tag } from '../tag';
	import { exploreTags } from '../tag-explore';

	type Props = {
		tags: readonly Tag[];
	};

	let { tags }: Props = $props();

	// 検索は JavaScript で動く。JavaScript が動くまで(使えない場合も)、検索欄は出さない。
	// タグクラウドのリンクは、これとは別に使える。
	let ready = $state(false);
	onMount(() => {
		ready = true;
	});

	let tagId = $state('');
	let query = $state('');
	/** `null` は、まだ検索していない状態。 */
	let results = $state<Tag[] | null>(null);

	function search(event: SubmitEvent) {
		event.preventDefault();
		results = exploreTags(tags, { tagId, query });
	}
</script>

{#if ready}
	<form role="search" aria-label="タグの検索" onsubmit={search}>
		<select aria-label="タグ" bind:value={tagId}>
			<option value="">タグを選ぶ</option>
			{#each tags as tag (tag.id)}
				<option value={tag.id}>{tag.name}</option>
			{/each}
		</select>
		<input type="search" aria-label="自由記述" placeholder="自由記述" bind:value={query} />
		<button type="submit">検索</button>
	</form>

	<div aria-live="polite">
		{#if results !== null}
			{#if results.length === 0}
				<p class="none">見つかりませんでした。</p>
			{:else}
				<ul aria-label="検索結果">
					{#each results as tag (tag.id)}
						<li><a href={resolve('/tags/[id]', { id: tag.id })}>{tag.name}</a></li>
					{/each}
				</ul>
			{/if}
		{/if}
	</div>
{/if}

<style>
	form {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.75rem;
	}

	select,
	input,
	button {
		padding: 0.4rem 0.75rem;
		border: 1px solid var(--ink);
		border-radius: 0;
		background: transparent;
		color: inherit;
		font: inherit;
		font-size: 0.875rem;
		letter-spacing: 0.1em;
	}

	button {
		cursor: pointer;
	}

	div {
		margin-top: 1.25rem;
		min-height: 2.5rem;
	}

	ul {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.75rem 2rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	a {
		color: inherit;
		font-size: 0.9375rem;
		letter-spacing: 0.1em;
		text-decoration: underline;
		text-decoration-thickness: 1px;
		text-underline-offset: 0.35em;
	}

	.none {
		font-size: 0.875rem;
		letter-spacing: 0.1em;
	}
</style>
