// トップを直接開いたときの、活字棚からの登場。
// 活字棚のように並んだ字を「旧の紙面」にして、ふつうの組み変えと同じ仕組みで、紙面に組み上げる。
import { startTurn, type PageTurn } from './page-turn.ts';
import { captureGlyphs, mountReplica } from './replica.ts';

/** 棚を見せてから、字が動き出すまで(ミリ秒)。 */
const wait = 300;

/** `root` の紙面の字と、`spare` の字(使われずに消える)を、活字棚に並べる。 */
export function startIntro(root: Element, spare: string): PageTurn {
	/** 棚に並べる 1 字。`seat` は、紙面の席の番号(棚に残って消える字は `undefined`)。 */
	type Sort = { text: string; seat: number | undefined };
	const targets: Sort[] = captureGlyphs(root).map(({ text }, seat) => ({ text, seat }));
	const limit = innerWidth > 760 ? 260 : 170;
	const spares = [...new Set(spare.replace(/\s/gu, ''))]
		.slice(0, Math.max(0, limit - targets.length))
		.map((text): Sort => ({ text, seat: undefined }));
	const sorts = [...targets, ...spares].sort((a, b) =>
		a.text < b.text ? -1 : a.text > b.text ? 1 : 0
	);

	const width = document.documentElement.clientWidth;
	const height = innerHeight - 70;
	const pitch = Math.sqrt((width * height) / Math.max(1, sorts.length));
	const columns = Math.max(1, Math.floor(width / pitch));
	const rows = Math.ceil(sorts.length / columns);
	const shelf = document.createElement('div');
	Object.assign(shelf.style, {
		position: 'absolute',
		top: `${scrollY}px`,
		left: '0',
		fontSize: '15px',
		lineHeight: '1.5'
	});
	sorts.forEach(({ text }, i) => {
		const span = document.createElement('span');
		span.textContent = text;
		Object.assign(span.style, {
			position: 'absolute',
			left: `${(((i % columns) + 0.5) * width) / columns - 7}px`,
			top: `${((Math.floor(i / columns) + 0.3) * height) / rows}px`,
			whiteSpace: 'pre'
		});
		shelf.appendChild(span);
	});
	document.body.appendChild(shelf);
	const from = mountReplica(shelf);
	shelf.remove();

	// どの字も、棚の自分の場所から、紙面の席へ歩く
	const forced = sorts.flatMap(({ seat }, i): [number, number][] =>
		seat === undefined ? [] : [[i, seat]]
	);
	return startTurn(root, { from, forced, wait });
}
