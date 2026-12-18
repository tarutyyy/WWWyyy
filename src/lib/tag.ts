/**
 * Node の解釈。Node から分離した実体で、同じ解釈を共有する Node 同士を結びつける。
 * Node の側はタグを知らない。結びつきはタグだけが持つ。
 */
export type Tag = {
	/** 一意な識別子。 */
	readonly id: string;
	/** 表示や検索に使う名前。 */
	readonly name: string;
	/** 別名(検索で名前と同じように扱う)。 */
	readonly aliases: readonly string[];
	/** 結びつける Node の ID。同じ Node を複数のタグが参照してよい。 */
	readonly nodeIds: readonly string[];
};
