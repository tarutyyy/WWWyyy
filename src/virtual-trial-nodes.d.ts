// `vite.config.ts` の `trialNodes` が作る、試作用の Node の仮想モジュール。
declare module 'virtual:trial-nodes' {
	const nodes: import('#lib/sprig-node.ts').SprigNode[];
	export default nodes;
}
