import type { Tag } from './tag';

/** 検索結果の 1 件。`score` は 0 より大きく 1 以下で、大きいほど近い。 */
export type TagSearchResult = {
	readonly tag: Tag;
	readonly score: number;
	/** 最も近かった名前または別名。 */
	readonly matched: string;
};

/** これ未満の類似度は、別の言葉とみなして結果に含めない。 */
const MIN_SIMILARITY = 0.6;

/**
 * 比べる前の正規化。
 * - NFKC: 全角英数・半角カナなどの表記ゆれをそろえる
 * - 小文字化: 英字の大文字小文字を区別しない
 * - カタカナをひらがなにする: 「スポア」と「すぽあ」を同じ扱いにする
 */
export function normalize(text: string): string {
	return text
		.normalize('NFKC')
		.toLowerCase()
		.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
		.trim();
}

/** 2 つの文字列の編集距離(挿入・削除・置換を 1 とする)。サロゲートペアは 1 文字として数える。 */
export function editDistance(a: string, b: string): number {
	const x = Array.from(a);
	const y = Array.from(b);
	let previous = Array.from({ length: y.length + 1 }, (_, j) => j);
	for (let i = 1; i <= x.length; i++) {
		const current = [i];
		for (let j = 1; j <= y.length; j++) {
			const cost = x[i - 1] === y[j - 1] ? 0 : 1;
			current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
		}
		previous = current;
	}
	return previous[y.length];
}

/**
 * 正規化済みの検索語と候補の近さ。一致しなければ 0。
 * 完全一致 1、前方一致 0.9、部分一致 0.8、それ以外は編集距離による類似度(0.7 を上限、誤字を許す)。
 */
function similarity(query: string, candidate: string): number {
	if (candidate === query) return 1;
	if (candidate.startsWith(query)) return 0.9;
	if (candidate.includes(query)) return 0.8;
	const longest = Math.max(Array.from(query).length, Array.from(candidate).length);
	const ratio = 1 - editDistance(query, candidate) / longest;
	return ratio >= MIN_SIMILARITY ? ratio * 0.7 : 0;
}

/**
 * タグの名前と別名を、あいまいに検索する。
 * - 検索語が空(空白のみを含む)なら、空の配列を返す。
 * - 各タグは、名前と別名のうち最も近いものの点数で評価する。
 * - 点数の高い順に返す。同点なら、与えられた順序を保つ。
 * - 入力は変更しない。
 */
export function searchTags(tags: readonly Tag[], query: string): TagSearchResult[] {
	const normalizedQuery = normalize(query);
	if (normalizedQuery === '') return [];

	const results: TagSearchResult[] = [];
	for (const tag of tags) {
		let best: TagSearchResult | undefined;
		for (const name of [tag.name, ...tag.aliases]) {
			const score = similarity(normalizedQuery, normalize(name));
			if (score > 0 && (best === undefined || score > best.score)) {
				best = { tag, score, matched: name };
			}
		}
		if (best !== undefined) results.push(best);
	}
	return results.sort((a, b) => b.score - a.score);
}
