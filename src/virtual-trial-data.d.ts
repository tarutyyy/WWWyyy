// `vite.config.ts` の `trialData` が作る、試作用のデータの仮想モジュール。
declare module 'virtual:trial-nodes' {
	const nodes: import('#lib/sprig-node.ts').SprigNode[];
	export default nodes;
}
declare module 'virtual:trial-edges' {
	const edges: import('#lib/combination-edge.ts').CombinationEdge[];
	export default edges;
}
declare module 'virtual:trial-arrangements' {
	const arrangements: import('#lib/arrangement.ts').Arrangement[];
	export default arrangements;
}
