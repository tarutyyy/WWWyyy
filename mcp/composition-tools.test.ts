import { describe, expect, test, vi } from 'vitest';
import { site } from '#lib/site-data.ts';
import { add, exclude, getComposition, narrow, siteUrl, type Outcome } from './composition-tools';

vi.mock('#lib/site-data.ts', async () => {
	const { fixtureSite } = await import('../src/lib/test-fixtures');
	return { site: fixtureSite };
});

const base = 'http://example.test';
const allIds = [...new Set(site.nodes.map((node) => node.id))];
// 一部の Node にだけ結びつくタグ(絞ると、紙面が変わる)
const narrowing = site.tags.find((tag) => tag.nodeIds.length < allIds.length)!;

/** 成功を取り出す。失敗なら、説明つきでテストを落とす。 */
function ok<T>(outcome: Outcome<T>): T {
	if (!outcome.ok) throw new Error(outcome.message);
	return outcome.value;
}
const ids = (view: { nodes: { id: string }[] }) => view.nodes.map((node) => node.id);

describe('getComposition', () => {
	test('省略すると、すべての Node の最新の版が、データの順に並ぶ', () => {
		const view = ok(getComposition(undefined, base));
		expect(ids(view)).toEqual(allIds);
		expect(view.composition).toBe(allIds.map((id) => `${id}@1`).join(','));
	});

	test('結果に、本文と、/compose の URL(紙面の文字列つき)が含まれる', () => {
		const view = ok(getComposition(undefined, base));
		expect(view.nodes[0].body).toBe(site.nodes[0].body);
		expect(view.url).toBe(`${base}/compose?n=${view.composition}`);
	});

	test('渡した紙面の文字列を、そのまま読み取る(順序も保つ)', () => {
		const reversed = [...allIds]
			.reverse()
			.map((id) => `${id}@1`)
			.join(',');
		expect(ids(ok(getComposition(reversed, base)))).toEqual([...allIds].reverse());
	});

	test('読み取れない文字列は、理由つきで失敗する', () => {
		const outcome = getComposition('zzz', base);
		expect(outcome).toEqual({ ok: false, message: '読み取れない指定です: zzz' });
	});

	test('存在しない Node や版は、その ID を示して失敗する', () => {
		const outcome = getComposition(`${allIds[0]}@99,node-999@1`, base);
		expect(outcome.ok).toBe(false);
		expect(!outcome.ok && outcome.message).toContain(`${allIds[0]}, node-999`);
	});
});

describe('narrow', () => {
	test('タグが結びつける Node だけが残る', () => {
		expect(ids(ok(narrow(undefined, narrowing.id, base)))).toEqual(narrowing.nodeIds);
	});

	test('前の結果を渡して、重ねて絞れる', () => {
		const first = ok(narrow(undefined, narrowing.id, base));
		const other = site.tags.find((tag) => tag.id !== narrowing.id)!;
		const second = ok(narrow(first.composition, other.id, base));
		expect(ids(second)).toEqual(narrowing.nodeIds.filter((id) => other.nodeIds.includes(id)));
	});

	test('存在しないタグは、失敗する', () => {
		expect(narrow(undefined, 'tag-999', base)).toEqual({
			ok: false,
			message: '存在しないタグです: tag-999'
		});
	});
});

describe('exclude', () => {
	test('指定した Node が消え、順序は変わらない', () => {
		const view = ok(exclude(undefined, allIds[1], base));
		expect(ids(view)).toEqual(allIds.filter((id) => id !== allIds[1]));
	});

	test('紙面にない Node は、除けず、失敗する', () => {
		const once = ok(exclude(undefined, allIds[0], base));
		expect(exclude(once.composition, allIds[0], base)).toEqual({
			ok: false,
			message: `紙面にない Node は除けません: ${allIds[0]}`
		});
	});
});

describe('add', () => {
	test('除いた Node を、末尾に足せる', () => {
		const removed = ok(exclude(undefined, allIds[0], base));
		const view = ok(add(removed.composition, allIds[0], undefined, base));
		expect(ids(view)).toEqual([...allIds.slice(1), allIds[0]]);
	});

	test('after を指定すると、その Node の直後に置かれる', () => {
		const removed = ok(exclude(undefined, allIds[0], base));
		const view = ok(add(removed.composition, allIds[0], allIds[1], base));
		expect(ids(view).slice(0, 2)).toEqual([allIds[1], allIds[0]]);
	});

	test('すでにある Node、存在しない Node は、失敗する', () => {
		expect(add(undefined, allIds[0], undefined, base)).toEqual({
			ok: false,
			message: `すでに紙面にある Node です: ${allIds[0]}`
		});
		expect(add('', 'node-999', undefined, base)).toEqual({
			ok: false,
			message: '存在しない Node です: node-999'
		});
	});

	test('空の紙面(空の文字列)に、足せる', () => {
		expect(ids(ok(add('', allIds[0], undefined, base)))).toEqual([allIds[0]]);
	});
});

describe('siteUrl', () => {
	test('環境変数で変えられ、末尾のスラッシュは取り除く', () => {
		const before = process.env.WWWYYY_SITE_URL;
		try {
			process.env.WWWYYY_SITE_URL = 'https://example.test/';
			expect(siteUrl()).toBe('https://example.test');
			delete process.env.WWWYYY_SITE_URL;
			expect(siteUrl()).toBe('http://localhost:5173');
		} finally {
			if (before === undefined) delete process.env.WWWYYY_SITE_URL;
			else process.env.WWWYYY_SITE_URL = before;
		}
	});
});
