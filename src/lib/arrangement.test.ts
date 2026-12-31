import { expect, test } from 'vitest';
import type { Arrangement } from './arrangement';

test('Arrangement は、骨格(Node と Edge の版の固定)と、読み順と、図の表示の有無を持つ', () => {
	const arrangement: Arrangement = {
		id: 'a',
		title: 'T',
		skeleton: { nodes: [{ id: 'n1', version: 1 }], edges: [] },
		order: [
			{ kind: 'text', text: '見出し' },
			{ kind: 'node', id: 'n1' }
		],
		showGraph: false
	};
	expect(arrangement.order).toHaveLength(2);
	expect(arrangement.showGraph).toBe(false);
});

// 型の拒否は実行時ではなく `pnpm run check` で検証される。
test('必須属性を欠いた値や、読み順に版を書いた値は型チェックで拒否される', () => {
	// @ts-expect-error skeleton がない
	const noSkeleton: Arrangement = { id: 'a', title: 'T', order: [], showGraph: false };
	// @ts-expect-error showGraph がない
	const noShowGraph: Arrangement = {
		id: 'a',
		title: 'T',
		skeleton: { nodes: [], edges: [] },
		order: []
	};
	const versionInOrder: Arrangement = {
		id: 'a',
		title: 'T',
		skeleton: { nodes: [], edges: [] },
		// @ts-expect-error 版は骨格だけで固定し、読み順には書かない
		order: [{ kind: 'node', id: 'n1', version: 1 }],
		showGraph: false
	};
	expect([noSkeleton, noShowGraph, versionInOrder]).toHaveLength(3);
});
