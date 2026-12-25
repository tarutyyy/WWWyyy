import { createMcpHandler } from '@modelcontextprotocol/server';
import { describe, expect, test } from 'vitest';
import { noteLimits, type AgentNote, type PaperState } from '#lib/paper-state.ts';
import { site } from '#lib/site-data.ts';
import { createReaderServer, recompose, type LivePaper } from './reader-server';

const base = 'https://example.test';
const [first, second] = site.nodes;

/** 記憶の中だけの紙面。 */
function memoryPaper(n: string | null = null) {
	let state: PaperState | undefined = { n, revision: 1, by: 'reader', notes: [] };
	let count = 0;
	const paper: LivePaper = {
		read: () => Promise.resolve(state),
		write: (next, revision) => {
			if (state?.revision !== revision) return Promise.resolve(false);
			state = { ...state, n: next, revision: revision + 1, by: 'agent' };
			return Promise.resolve(true);
		},
		addNote: (note) => {
			if (state === undefined || state.notes.length >= noteLimits.count)
				return Promise.resolve(undefined);
			const id = `note-${++count}`;
			state = { ...state, notes: [...state.notes, { id, ...note }] };
			return Promise.resolve(id);
		},
		removeNote: (id) => {
			const notes = state?.notes.filter((note) => note.id !== id) ?? [];
			const found = notes.length < (state?.notes.length ?? 0);
			if (state !== undefined) state = { ...state, notes };
			return Promise.resolve(found);
		}
	};
	return {
		paper,
		current: () => state,
		set: (next: PaperState | undefined) => void (state = next)
	};
}

/** AI Agent と同じように、HTTP で道具を呼ぶ。 */
async function rpc<T>(paper: LivePaper, method: string, params: object = {}): Promise<T> {
	const handler = createMcpHandler(() => createReaderServer(paper, base));
	const response = await handler.fetch(
		new Request(`${base}/mcp`, {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				accept: 'application/json, text/event-stream',
				'mcp-protocol-version': '2025-06-18'
			},
			body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
		})
	);
	const text = await response.text();
	const data = text.startsWith('{') ? text : /^data: (.+)$/m.exec(text)![1];
	return (JSON.parse(data) as { result: T }).result;
}
type ToolResult = {
	isError?: boolean;
	content: { text: string }[];
	structuredContent: { nodes: { id: string }[]; notes: AgentNote[]; id: string };
};
const call = (paper: LivePaper, name: string, args: object = {}) =>
	rpc<ToolResult>(paper, 'tools/call', { name, arguments: args });

describe('読者用の MCP', () => {
	test('著者の道具は、一覧に載らない', async () => {
		const { tools } = await rpc<{ tools: { name: string }[] }>(memoryPaper().paper, 'tools/list');
		expect(tools.map((tool) => tool.name)).toEqual([
			'list_nodes',
			'list_tags',
			'list_articles',
			'get_article',
			'list_edges',
			'get_current_paper',
			'show_paper',
			'narrow_paper',
			'exclude_from_paper',
			'add_to_paper',
			'add_note',
			'remove_note'
		]);
	});

	test('読者の今の紙面を読める', async () => {
		const { paper } = memoryPaper(`${second.id}@1`);
		const result = await call(paper, 'get_current_paper');
		expect(result.structuredContent.nodes.map((node) => node.id)).toEqual([second.id]);
	});

	test('指定した順に組むと、紙面が変わる', async () => {
		const { paper, current } = memoryPaper();
		await call(paper, 'show_paper', { nodeIds: [second.id, first.id] });
		expect(current()).toMatchObject({
			n: `${second.id}@1,${first.id}@1`,
			revision: 2,
			by: 'agent'
		});
	});

	test('除く・足すは、読者の今の紙面に対して行う', async () => {
		const { paper, current } = memoryPaper(`${first.id}@1,${second.id}@1`);
		await call(paper, 'exclude_from_paper', { nodeId: first.id });
		expect(current()?.n).toBe(`${second.id}@1`);
		await call(paper, 'add_to_paper', { nodeId: first.id });
		expect(current()?.n).toBe(`${second.id}@1,${first.id}@1`);
	});

	test('存在しない Node では、失敗し、紙面は変わらない', async () => {
		const { paper, current } = memoryPaper(`${first.id}@1`);
		const result = await call(paper, 'show_paper', { nodeIds: [first.id, 'node-999'] });
		expect(result.isError).toBe(true);
		expect(result.content[0].text).toContain('node-999');
		expect(current()?.revision).toBe(1);
	});

	test('補足を添えると、紙面はそのままで、今の紙面と一緒に読める。消すこともできる', async () => {
		const { paper, current } = memoryPaper(`${first.id}@1`);
		const added = await call(paper, 'add_note', { nodeId: first.id, text: ' 言葉の説明 ' });
		const { id } = added.structuredContent;
		expect(current()).toMatchObject({ n: `${first.id}@1`, revision: 1 });
		const seen = await call(paper, 'get_current_paper');
		expect(seen.structuredContent.notes).toEqual([{ id, nodeId: first.id, text: '言葉の説明' }]);

		await call(paper, 'remove_note', { noteId: id });
		expect(current()?.notes).toEqual([]);
		expect((await call(paper, 'remove_note', { noteId: id })).isError).toBe(true);
	});

	test('紙面にない Node、空や長すぎる文章、上限を超えた数の補足は、添えられない', async () => {
		const { paper, current } = memoryPaper(`${first.id}@1`);
		const note = (nodeId: string, text: string) => call(paper, 'add_note', { nodeId, text });
		expect((await note(second.id, '補足')).isError).toBe(true);
		expect((await note(first.id, '  ')).isError).toBe(true);
		expect((await note(first.id, 'あ'.repeat(noteLimits.length + 1))).isError).toBe(true);
		expect(current()?.notes).toEqual([]);
		for (let i = 0; i < noteLimits.count; i++) await note(first.id, `補足 ${i}`);
		const over = await note(first.id, '補足');
		expect(over.content[0].text).toContain('remove_note');
		expect(current()?.notes).toHaveLength(noteLimits.count);
	});

	test('つながりが切れていれば、そう伝える', async () => {
		const memory = memoryPaper();
		memory.set(undefined);
		const result = await call(memory.paper, 'get_current_paper');
		expect(result.isError).toBe(true);
		expect(result.content[0].text).toContain('つながりが切れています');
	});
});

describe('recompose', () => {
	test('読者が同時に紙面を変えたら、新しい紙面から、やり直す', async () => {
		const memory = memoryPaper('old');
		const seen: (string | undefined)[] = [];
		const result = await recompose(memory.paper, (n) => {
			seen.push(n);
			// 1 回目の計算の間に、読者が画面を移った
			if (seen.length === 1) memory.set({ n: 'new', revision: 2, by: 'reader', notes: [] });
			return { ok: true, value: { composition: `${n}+`, url: '', nodes: [] } };
		});
		expect(seen).toEqual(['old', 'new']);
		expect(result.ok && result.value.composition).toBe('new+');
		expect(memory.current()).toMatchObject({ n: 'new+', revision: 3, by: 'agent' });
	});
});
