/**
 * スポアの解釈。スポアから分離した実体で、同じ解釈を共有するスポア同士を結びつける。
 * スポアの側はタグを知らない。結びつきはタグだけが持つ。
 */
export type Tag = {
	/** 一意な識別子。 */
	readonly id: string;
	/** 表示や検索に使う名前。 */
	readonly name: string;
	/** 別名(検索で名前と同じように扱う)。 */
	readonly aliases: readonly string[];
	/** 結びつけるスポアの ID。同じスポアを複数のタグが参照してよい。 */
	readonly sporeIds: readonly string[];
};
