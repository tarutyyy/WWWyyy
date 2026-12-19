import type { McpServer } from '@modelcontextprotocol/server';
import { describe, expect, test } from 'vitest';
import { isAuthorMode, registerTools, type ToolDefinition } from './permissions';
import { readTools } from './read-tools';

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

describe('readTools', () => {
	test('すべて、誰でも使える権限で、既存の 7 つが登録される', () => {
		expect(readTools.every((t) => t.permission === 'anyone')).toBe(true);
		const { server, names } = fakeServer();
		registerTools(server, readTools, { author: false });
		expect(names).toEqual([
			'list_nodes',
			'list_tags',
			'list_articles',
			'get_composition',
			'narrow',
			'exclude',
			'add'
		]);
	});
});
