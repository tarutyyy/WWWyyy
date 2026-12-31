<script lang="ts">
	import { resolve } from '$app/paths';
	import { articles } from '../articles';
	import { tags } from '../tags';

	// 目次。1 行が 1 つの紙面。トップと、すべての紙面の終わりに、同じものを出す。
	type Props = {
		/** 今いる紙面(記事の ID か `tags`)。目次にない紙面では、指定しない。 */
		current?: string;
	};

	let { current }: Props = $props();

	// 「つ」は 9 までしか数えられないので、10 からは「個」にする
	const countLabel = (count: number) => `考え ${count} ${count < 10 ? 'つ' : '個'}`;

	const rows = [
		...articles.map((article) => ({
			key: article.id,
			title: article.title,
			href: resolve('/articles/[id]', { id: article.id }),
			// 同じ考えが 2 回出る記事でも、1 つと数える
			count: countLabel(
				new Set(article.order.flatMap((item) => (item.kind === 'node' ? [item.id] : []))).size
			)
		})),
		// タグがないうちは、行を出さない
		...(tags.length > 0
			? [{ key: 'tags', title: 'タグ', href: resolve('/tags'), count: `${tags.length} 個` }]
			: [])
	];
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- `href` は、解決済みの URL -->

<nav aria-label="目次">
	<ul>
		{#each rows as row (row.key)}
			<li>
				<a href={row.href} aria-current={row.key === current ? 'page' : undefined}>
					<span class={{ u: row.key !== current }} data-same={row.key}>{row.title}</span>
				</a>
				<span class="count">{row.key === current ? 'いまここ' : row.count}</span>
			</li>
		{/each}
	</ul>
</nav>

<style>
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 20px;
	}

	/* 指でも押しやすいように、行の左側の全体を、リンクにする。 */
	a {
		flex: 1;
		min-width: 0;
		padding: 7px 0;
		color: inherit;
		line-height: 1.6;
		text-decoration: none;
	}

	.count {
		font-size: 15px;
		white-space: nowrap;
	}
</style>
