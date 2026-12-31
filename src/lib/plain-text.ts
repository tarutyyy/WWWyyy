// 文章に紛れた「人には見えないが、AI には読める文字」への備え。
// 見えない字に命令を隠すと、人が気づかないまま AI Agent が従ってしまうことがある(プロンプトインジェクション)。
// 文字の並ぶ向きを変える字は、見えている文章と、実際の文章を食い違わせる。

/**
 * 見えない字。制御文字、書式文字(ゼロ幅・向きの指定・タグ文字)、私用領域、異体字の指定、空白に見える字。
 * 改行とタブ、絵文字をつなぐ字(前後が絵文字のとき)、絵文字の見た目の指定(1 つだけ)は、ふつうの文章に現れるので除く。
 */
const hidden =
	/(?<=\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)\u200D(?=\p{Extended_Pictographic})|(?<=[\p{Extended_Pictographic}0-9#*])\uFE0F|[\t\n]|([\p{C}\u115F\u1160\u2800\u3164\uFFA0]|[\uFE00-\uFE0F]|[\u{E0100}-\u{E01EF}])/gu;

/** 見えない字を、`U+200B` の形で、重複なく返す。著者のデータの検査に使う(黙って直さず、知らせる)。 */
export function findHiddenCharacters(text: string): string[] {
	const found = [...text.matchAll(hidden)].flatMap(([, character]) => character ?? []);
	return [...new Set(found)].map(
		(character) => `U+${character.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`
	);
}

/**
 * AI の書いた文章を、見たままの文字だけにする。見えない字を除き、
 * 紙面を崩す書き方(続く空行、1 字に重ねた大量の記号)を詰める。
 */
export function toPlainText(text: string): string {
	return text
		.replace(/\r\n?|[\u2028\u2029]/gu, '\n')
		.replace(hidden, (match, character?: string) => (character === undefined ? match : ''))
		.replace(/(\p{M}{2})\p{M}+/gu, '$1')
		.replace(/\n[^\S\n]*(?:\n[^\S\n]*)+/gu, '\n\n')
		.trim();
}
