// 文字遷移エンジンの検証(PoC 01 — 紙面の完全な複製)。
//
// Content Layer(通常の DOM の紙面)の文字を 1 字ずつ計測し(Capture)、
// Animation Layer に、同じ座標・同じ見た目の文字として並べ直す(複製)。
// 文字はまだ動かさない。PoC 02 以降で、ここで作った 1 字ずつの要素を Web Animations API で動かす。
//
// Svelte には依存しない。DOM の API(Range、getComputedStyle)だけを使う。

/**
 * 1 行の中の、1 つのテキストノードの文字の並び。ブラウザは、この並びをまとめて組む(字形を選ぶ)。
 * 座標は、ページの左上を原点とする(スクロールしても変わらない)。
 */
export interface Run {
	/** 並びの文字列。最初の字から最後の字まで(間の空白を含む)。 */
	readonly text: string;
	readonly x: number;
	readonly y: number;
	readonly width: number;
	readonly height: number;
	/** 文字を含む要素の、見た目に関わる計算済みのスタイル。 */
	readonly style: Readonly<Record<string, string>>;
	/** 下線などの装飾。祖先の要素(`a` など)から伝わるものを含む。なければ null。 */
	readonly decoration: Readonly<Record<string, string>> | null;
	/** 文字を含む要素(テキストノードの親)。段落ごとにまとめるときなどに使う。 */
	readonly element: Element;
	/** 「同じものを指す印」(`data-same`)と、印の付いた要素。測った時の値を持つ(要素は、次の紙面で使い回されることがある)。 */
	readonly same: { readonly name: string; readonly element: Element } | null;
	/** 並びを含むテキストノードと、その中での並びの始まりの位置(UTF-16 の位置)。語を探すときなどに使う。 */
	readonly node: Text;
	readonly start: number;
}

/** 計測した 1 字。 */
export interface Glyph {
	/** 書記素(見た目の 1 字)。結合文字や異体字セレクタを含むことがある。 */
	readonly text: string;
	readonly x: number;
	readonly y: number;
	/** 送り幅(次の字までの幅。字間を含む)。 */
	readonly width: number;
	readonly height: number;
	readonly run: Run;
	/** 並びの文字列の中での、この字の位置(UTF-16 の位置)。 */
	readonly index: number;
}

/**
 * 複製に写すスタイル。字形と色に関わるものだけを写す。
 * 位置は計測した座標で決めるので、行間・字下げ・行揃えなどの配置のスタイルは写さない。
 */
const glyphProperties = [
	'font-family',
	'font-size',
	'font-weight',
	'font-style',
	'font-stretch',
	'font-variant',
	'font-feature-settings',
	'font-variation-settings',
	'font-kerning',
	'font-optical-sizing',
	'letter-spacing',
	'text-spacing-trim',
	'text-autospace',
	'color',
	'text-rendering',
	'-webkit-font-smoothing'
] as const;

const decorationProperties = [
	'text-decoration-line',
	'text-decoration-style',
	'text-decoration-color',
	'text-decoration-thickness',
	'text-underline-offset',
	'text-underline-position'
] as const;

const segmenter = new Intl.Segmenter('ja', { granularity: 'grapheme' });

function pick(style: CSSStyleDeclaration, properties: readonly string[]): Record<string, string> {
	return Object.fromEntries(
		properties.map((property) => [property, style.getPropertyValue(property)])
	);
}

/**
 * 要素の中のテキストを 1 字ずつ計測する。空白は、描く墨がないので、字としては計測しない。
 * 見えない要素(`display: none` など)の文字は、矩形がないので、含まれない。`skip` に当てはまる要素の中も、計測しない。
 */
export function captureGlyphs(root: Element, skip?: string): Glyph[] {
	const glyphs: Glyph[] = [];
	const range = document.createRange();
	const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
	for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
		const text = node as Text;
		const parent = text.parentElement;
		if (parent === null || (skip !== undefined && parent.closest(skip) !== null)) continue;
		const style = pick(getComputedStyle(parent), glyphProperties);
		const marked = parent.closest('[data-same]');
		const same = marked && { name: marked.getAttribute('data-same')!, element: marked };
		const decorated = findDecoratedAncestor(parent, root);
		const decoration = decorated && pick(getComputedStyle(decorated), decorationProperties);

		// まず 1 字ずつ測り、同じ行(上端が同じ)の字を、1 つの並びにまとめる。
		type Measured = { segment: string; index: number; rect: DOMRect };
		const lines: Measured[][] = [];
		for (const { segment, index } of segmenter.segment(text.data)) {
			if (/^\s+$/u.test(segment)) continue;
			range.setStart(text, index);
			range.setEnd(text, index + segment.length);
			// 1 字の矩形は、ふつうは 1 つ。念のため最初の矩形を使う。
			const rect = range.getClientRects()[0];
			if (rect === undefined) continue;
			const line = lines.at(-1);
			if (line !== undefined && Math.abs(line[0].rect.top - rect.top) < 0.5)
				line.push({ segment, index, rect });
			else lines.push([{ segment, index, rect }]);
		}

		for (const line of lines) {
			const first = line[0];
			const last = line[line.length - 1];
			const run: Run = {
				text: text.data.slice(first.index, last.index + last.segment.length),
				x: first.rect.left + window.scrollX,
				y: first.rect.top + window.scrollY,
				width: last.rect.right - first.rect.left,
				height: first.rect.height,
				style,
				decoration,
				element: parent,
				same,
				node: text,
				start: first.index
			};
			for (const { segment, index, rect } of line) {
				glyphs.push({
					text: segment,
					x: rect.left + window.scrollX,
					y: rect.top + window.scrollY,
					width: rect.width,
					height: rect.height,
					run,
					index: index - first.index
				});
			}
		}
	}
	return glyphs;
}

/** 入力欄。枠はそのまま写し、中の字は、ほかの字と同じように 1 字ずつ計測する。 */
const controlSelector = 'select, input, button';

/** 選ぶ欄(`select`)の字の左に、ブラウザが `padding` とは別に空ける幅(px)。計算済みのスタイルには出てこない。 */
const selectInset = 4;

/**
 * 入力欄に見えている字(選んだ項目、書いた文字、薄い案内)を計測する。
 * 入力欄の中の字は Range で測れないので、同じ場所・同じ書体の要素を一時的に置いて測る。
 */
function captureField(field: HTMLElement): Glyph[] {
	const style = getComputedStyle(field);
	const box = field.getBoundingClientRect();
	const input = field instanceof HTMLInputElement ? field : null;
	const hint = input !== null && input.value === '';
	const text = input
		? input.value || input.placeholder
		: (field.querySelector('option:checked')?.textContent.trim() ?? '');
	if (text === '' || box.width === 0) return [];
	const mirror = document.createElement('div');
	for (const property of glyphProperties)
		mirror.style.setProperty(property, style.getPropertyValue(property));
	if (hint) mirror.style.color = getComputedStyle(field, '::placeholder').color;
	const px = (property: string) => parseFloat(style.getPropertyValue(property));
	Object.assign(mirror.style, {
		position: 'absolute',
		left: `${box.left + window.scrollX + px('border-left-width') + px('padding-left') + (input ? 0 : selectInset)}px`,
		top: `${box.top + window.scrollY}px`,
		height: `${box.height}px`,
		lineHeight: `${box.height}px`,
		whiteSpace: 'pre'
	});
	mirror.textContent = text;
	document.body.appendChild(mirror);
	const glyphs = captureGlyphs(mirror);
	mirror.remove();
	// 測り終えた一時の要素ではなく、入力欄を、字のある場所とする
	const run = glyphs[0] && { ...glyphs[0].run, element: field };
	return glyphs.map((glyph) => ({ ...glyph, run }));
}

/** 紙面の罫線(要素の上の枠線。`hr` も、そう描いている)を写す。 */
function copyRule(element: Element): HTMLElement | null {
	const style = getComputedStyle(element);
	const thickness = parseFloat(style.borderTopWidth);
	const box = element.getBoundingClientRect();
	if (thickness === 0 || style.borderTopStyle === 'none' || box.width === 0) return null;
	const rule = document.createElement('div');
	Object.assign(rule.style, {
		position: 'absolute',
		left: `${box.left + window.scrollX}px`,
		top: `${box.top + window.scrollY}px`,
		width: `${box.width}px`,
		height: `${thickness}px`,
		background: style.borderTopColor
	});
	rule.dataset.fixture = 'rule';
	return rule;
}

/** 入力欄の枠を、字を抜いて写す。 */
function copyControl(element: HTMLElement): HTMLElement {
	const box = element.getBoundingClientRect();
	const copy = element.cloneNode(true) as HTMLElement;
	copy.removeAttribute('id');
	copy.setAttribute('tabindex', '-1');
	if (copy.tagName === 'SELECT') copy.replaceChildren();
	if (copy instanceof HTMLInputElement) {
		copy.value = '';
		copy.placeholder = '';
	}
	if (copy instanceof HTMLButtonElement) copy.style.color = 'transparent';
	Object.assign(copy.style, {
		position: 'absolute',
		left: `${box.left + window.scrollX}px`,
		top: `${box.top + window.scrollY}px`,
		width: `${box.width}px`,
		height: `${box.height}px`,
		margin: '0'
	});
	copy.dataset.fixture = 'control';
	return copy;
}

/** 字でないもの(罫線と、入力欄の枠)を写す。 */
function copyFixtures(root: Element): HTMLElement[] {
	return [...root.querySelectorAll<HTMLElement>('*')].flatMap((element) => {
		const copy = element.matches(controlSelector) ? copyControl(element) : copyRule(element);
		return copy === null ? [] : [copy];
	});
}

function findDecoratedAncestor(element: Element, root: Element): Element | null {
	for (let current: Element | null = element; current !== null; current = current.parentElement) {
		if (getComputedStyle(current).textDecorationLine !== 'none') return current;
		if (current === root) break;
	}
	return null;
}

/** 文字を置く要素を作る。位置は、ページの左上からの座標。 */
function place(
	text: string,
	x: number,
	y: number,
	height: number,
	style: Readonly<Record<string, string>>
) {
	const span = document.createElement('span');
	span.textContent = text;
	for (const [property, value] of Object.entries(style)) {
		span.style.setProperty(property, value);
	}
	// 行の高さを、計測した文字の矩形の高さ(字面の上端から下端まで)に合わせる。
	// こうすると、行間の余白(half-leading)が 0 になり、箱の上端が、元の文字の矩形の上端と揃う。
	Object.assign(span.style, {
		position: 'absolute',
		left: `${x}px`,
		top: `${y}px`,
		lineHeight: `${height}px`,
		whiteSpace: 'pre'
	});
	return span;
}

/** 1 字の送り幅が、元の紙面と、これだけ以上違えば、前後の字の影響を受けていると見なす。 */
const widthTolerance = 0.05;

/**
 * 計測した文字を、1 字ずつ絶対配置した Animation Layer を作る。
 * 支援技術からは隠す(Content Layer の文章を、二重に読み上げさせないため)。
 * 呼び出し側が、`document.body` などに加える(加えた後に `settleAnimationLayer` を呼ぶ)。
 */
export function createAnimationLayer(glyphs: readonly Glyph[]): HTMLElement {
	const layer = document.createElement('div');
	layer.setAttribute('aria-hidden', 'true');
	layer.dataset.animationLayer = '';
	// ページの左上に、ページと同じ大きさの箱を置き、文字はそこからの座標で並べる。
	// 字がページの外へ動いても、ページの高さやスクロールの量を変えないように、箱の外は切り取る
	// (`overflow: clip` は、`hidden` と違って、箱をスクロールできる領域にしない)。
	const page = document.documentElement;
	Object.assign(layer.style, {
		position: 'absolute',
		top: '0',
		left: '0',
		width: `${page.scrollWidth}px`,
		height: `${page.scrollHeight}px`,
		overflow: 'clip',
		pointerEvents: 'none',
		userSelect: 'none'
	});

	// 下線は、字ごとに引くと継ぎ目ができるので、並びごとに 1 本で引く(字は透明にして、下線だけを見せる)。
	const runs = new Set(glyphs.map((glyph) => glyph.run));
	for (const run of runs) {
		if (run.decoration === null) continue;
		const underline = place(run.text, run.x, run.y, run.height, {
			...run.style,
			...run.decoration,
			color: 'transparent'
		});
		underline.dataset.decoration = '';
		layer.appendChild(underline);
	}

	for (const glyph of glyphs) {
		const span = place(glyph.text, glyph.x, glyph.y, glyph.height, glyph.run.style);
		span.dataset.glyph = '';
		layer.appendChild(span);
	}
	return layer;
}

/**
 * 文書に加えた Animation Layer の字を、元の紙面と見比べて直す。直した字の数を返す。
 *
 * ブラウザは、前後の字を見て字形を変えることがある(続く約物の間を半角に詰める、
 * 「——」を前後の字に合わせた幅にする、など)。1 字だけを切り離して置くと、その変化がなくなる。
 * そこで、1 字だけで置いた送り幅が元と違う字は、その字を含む並び全体を置き、その字の部分だけを切り抜いて見せる。
 * 切り抜いても、要素は 1 字ごとに分かれたままなので、PoC 02 以降で 1 字ずつ動かせる。
 */
export function settleAnimationLayer(layer: HTMLElement, glyphs: readonly Glyph[]): number {
	const spans = [...layer.querySelectorAll<HTMLElement>('[data-glyph]')];
	// 先にすべての幅を読んでから書き換える(読み書きを交互にすると、そのたびに組版をやり直すため)。
	const widths = spans.map((span) => span.getBoundingClientRect().width);
	const suspects = spans.flatMap((span, index) => {
		const glyph = glyphs[index];
		if (glyph === undefined || Math.abs(widths[index] - glyph.width) < widthTolerance) return [];
		span.textContent = glyph.run.text;
		return [{ span, glyph, single: widths[index] }];
	});

	// 並び全体を置いた中で、その字がどこにあるかを測る。元の紙面は、両端揃えで字の間を広げていることがあるので、
	// 元の座標の差は使えない。
	const range = document.createRange();
	const measured = suspects.map((suspect) => {
		const { span, glyph } = suspect;
		const text = span.firstChild!;
		range.setStart(text, glyph.index);
		range.setEnd(text, glyph.index + glyph.text.length);
		const box = span.getBoundingClientRect();
		const rect = range.getBoundingClientRect();
		return {
			...suspect,
			left: rect.left - box.left,
			right: box.right - rect.right,
			width: rect.width
		};
	});

	let contextual = 0;
	for (const { span, glyph, single, left, right, width } of measured) {
		// 並びの中でも 1 字だけのときと同じ幅なら、違いは両端揃えの広がりだけなので、1 字に戻す。
		if (Math.abs(single - width) < widthTolerance) {
			span.textContent = glyph.text;
			continue;
		}
		span.style.left = `${glyph.x - left}px`;
		// 横は、その字の送り幅で切り抜く。縦は、はみ出す墨(字面の外の部分)を切らないように、広めに取る。
		span.style.clipPath = `inset(-1em ${right}px -1em ${left}px)`;
		span.dataset.contextual = '';
		contextual++;
	}
	return contextual;
}

/** Animation Layer の各文字が、元の文字から、どれだけずれて描かれたか(検証用)。複製の字を、Range で測り直す。 */
export function measureOffsets(
	layer: HTMLElement,
	glyphs: readonly Glyph[]
): { maxX: number; maxY: number } {
	const range = document.createRange();
	let maxX = 0;
	let maxY = 0;
	layer.querySelectorAll<HTMLElement>('[data-glyph]').forEach((span, index) => {
		const glyph = glyphs[index];
		const text = span.firstChild;
		if (glyph === undefined || text === null) return;
		// 切り抜いた字は、要素の中に並び全体があるので、その字の位置を測る。
		const start = span.dataset.contextual === undefined ? 0 : glyph.index;
		range.setStart(text, start);
		range.setEnd(text, start + glyph.text.length);
		const rect = range.getClientRects()[0];
		if (rect === undefined) return;
		maxX = Math.max(maxX, Math.abs(rect.left + window.scrollX - glyph.x));
		maxY = Math.max(maxY, Math.abs(rect.top + window.scrollY - glyph.y));
	});
	return { maxX, maxY };
}

/** 紙面から作った Animation Layer と、その元の計測。 */
export interface Replica {
	readonly layer: HTMLElement;
	readonly glyphs: readonly Glyph[];
	/** 前後の字に合わせて切り抜いた字の数。 */
	readonly contextual: number;
}

/**
 * 紙面(`root`)を計測し、Animation Layer を作って `parent` に加え、元の紙面と見比べて直す。
 * `fixtures` を付けると、罫線や入力欄も含めて、紙面のすべてを写す。
 * Content Layer は、隠していても(`visibility: hidden`)組版が残るので、そのまま計測できる。
 */
export function mountReplica(
	root: Element,
	parent: HTMLElement = document.body,
	options: { readonly skip?: string; readonly fixtures?: boolean } = {}
): Replica {
	const glyphs = options.fixtures
		? [
				...captureGlyphs(root, 'select, input'),
				...[...root.querySelectorAll<HTMLElement>('select, input')].flatMap(captureField)
			]
		: captureGlyphs(root, options.skip);
	const layer = createAnimationLayer(glyphs);
	const { firstChild } = layer;
	if (options.fixtures) for (const copy of copyFixtures(root)) layer.insertBefore(copy, firstChild); // 字の下に敷く
	parent.appendChild(layer);
	const contextual = settleAnimationLayer(layer, glyphs);
	return { layer, glyphs, contextual };
}
