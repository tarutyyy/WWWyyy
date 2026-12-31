/**
 * 複数の Node の間に、著者が見いだした関係(有向ハイパーエッジ)。
 * 始点(tail)と終点(head)は、それぞれ複数の Node を持てる(`{A, B} → {C}`)。
 * Node と同じく不変で、変更は同じ ID の新しい版として記録する。
 */
export type CombinationEdge = {
	/** 一意な識別子。版が違っても同じ。 */
	readonly id: string;
	/** 版。1 から始まる連番。 */
	readonly version: number;
	/** 始点の Node の ID。版は指定しない(Node の誤字修正の影響を受けないため)。 */
	readonly tail: readonly string[];
	/** 終点の Node の ID。版は指定しない。 */
	readonly head: readonly string[];
	/** 関係の種類(例: 「考察」)。当面は自由な文字列。 */
	readonly predicate: string;
	/** 結びつけた理由を書くコメント。解釈の本文は Node に置き、ここには置かない。 */
	readonly reason: string;
	/** 著者。 */
	readonly author: string;
	/** この版を作った日時(ISO 8601 の文字列)。 */
	readonly createdAt: string;
};
