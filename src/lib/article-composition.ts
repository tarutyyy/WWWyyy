/**
 * 記事の構成。本文は持たず、スポアへの順序付き参照だけを持つ。
 * 記事はスポアの組み合わせ方のひとつにすぎない。
 */
export type ArticleComposition = {
	/** 一意な識別子。 */
	readonly id: string;
	/** 記事のタイトル。 */
	readonly title: string;
	/** 参照するスポアの ID。配列の順序が、記事内での並び順になる。 */
	readonly sporeIds: readonly string[];
};
