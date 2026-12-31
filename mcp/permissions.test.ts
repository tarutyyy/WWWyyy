import type { McpServer } from '@modelcontextprotocol/server';
import { describe, expect, test } from 'vitest';
import { isAuthorMode, registerTools, type ToolDefinition } from './permissions';
import { createCompositionTools, createLibraryTools } from './read-tools';
import { authorTools } from './author-tools';

/** 登録された道具の名前を記録するだけの、偽のサーバー。 */
function fakeServer() {
	const names: string[] = [];
	const server = { registerTool: (name: string) => void names.push(name) } as unknown as McpServer;
	return { server, names };
}

const tool = (permission: ToolDefinition['permission'], name: string): ToolDefinition => ({
	permission,
	register: (server) => void server.registerTool(name, {}, () => ({ content: [] }))
});
const tools = [tool('anyone', 'read'), tool('author', 'write')];

describe('registerTools', () => {
	test('著者でないとき、著者の道具は登録されない', () => {
		const { server, names } = fakeServer();
		expect(registerTools(server, tools, { author: false })).toBe(1);
		expect(names).toEqual(['read']);
	});

	test('著者のとき、著者の道具も登録される', () => {
		const { server, names } = fakeServer();
		expect(registerTools(server, tools, { author: true })).toBe(2);
		expect(names).toEqual(['read', 'write']);
	});
});

describe('isAuthorMode', () => {
	test('WWWYYY_AUTHOR=1 のときだけ、著者モード', () => {
		expect(isAuthorMode({ WWWYYY_AUTHOR: '1' })).toBe(true);
		expect(isAuthorMode({})).toBe(false);
		expect(isAuthorMode({ WWWYYY_AUTHOR: '0' })).toBe(false);
		expect(isAuthorMode({ WWWYYY_AUTHOR: 'true' })).toBe(false);
	});
});

const readTools = [...createLibraryTools(), ...createCompositionTools(() => [])];

describe('readTools', () => {
	test('すべて、誰でも使える権限で、9 つが登録される', () => {
		expect(readTools.every((t) => t.permission === 'anyone')).toBe(true);
		const { server, names } = fakeServer();
		registerTools(server, readTools, { author: false });
		expect(names).toEqual([
			'list_nodes',
			'list_tags',
			'list_articles',
			'get_article',
			'list_edges',
			'get_composition',
			'narrow',
			'exclude',
			'add'
		]);
	});
});

describe('authorTools', () => {
	test('すべて、著者だけの権限で、通常モードでは登録されない', () => {
		expect(authorTools.every((t) => t.permission === 'author')).toBe(true);
		const normal = fakeServer();
		registerTools(normal.server, [...readTools, ...authorTools], { author: false });
		expect(normal.names).not.toContain('create_node');
		expect(normal.names).not.toContain('create_edge');
		expect(normal.names).not.toContain('create_article');
		const author = fakeServer();
		registerTools(author.server, [...readTools, ...authorTools], { author: true });
		expect(author.names).toContain('create_node');
		expect(author.names).toContain('create_edge');
		expect(author.names).toContain('create_article');
		expect(author.names).toContain('set_tag');
	});
});
