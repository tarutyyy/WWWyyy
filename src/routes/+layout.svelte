<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import favicon from '#lib/assets/favicon.svg';
	import AgentLink from '#lib/components/AgentLink.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	/** 試作のページ(`/lab/`)は、それぞれが自分の動きを試すので、AI Agent の欄を加えない。 */
	const isLab = (routeId: string | null | undefined) => routeId?.startsWith('/lab/') ?? false;
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{@render children()}
{#if !isLab(page.route.id)}
	<AgentLink />
{/if}
