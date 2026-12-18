<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Tag } from '../tag';

	type Props = {
		/** タグと、その重み(結びつく Node の数)。 */
		items: readonly { readonly tag: Tag; readonly weight: number }[];
	};

	let { items }: Props = $props();

	/** 重みを 1〜4 の段階にする。仮の単純な対応で、本格的な見た目は Step 4 で作る。 */
	function levelOf(weight: number, max: number): number {
		return max === 0 ? 1 : 1 + Math.round((3 * weight) / max);
	}

	const max = $derived(Math.max(0, ...items.map((item) => item.weight)));
</script>

<!-- 普通のリンクなので、JavaScript がなくてもタグを選べる。 -->
<nav aria-label="タグ">
	<ul>
		{#each items as { tag, weight } (tag.id)}
			<li data-level={levelOf(weight, max)}>
				<a href={resolve('/tags/[id]', { id: tag.id })}>{tag.name}</a>
			</li>
		{/each}
	</ul>
</nav>

<style>
	ul {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: center;
		gap: 0.75rem 2rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	a {
		color: inherit;
		letter-spacing: 0.15em;
		text-decoration: underline;
		text-decoration-thickness: 1px;
		text-underline-offset: 0.35em;
	}

	li[data-level='1'] {
		font-size: 0.875rem;
	}

	li[data-level='2'] {
		font-size: 1.0625rem;
	}

	li[data-level='3'] {
		font-size: 1.3125rem;
	}

	li[data-level='4'] {
		font-size: 1.625rem;
	}
</style>
