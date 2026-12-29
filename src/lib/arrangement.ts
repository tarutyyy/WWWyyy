/** 版を固定した参照。公開時に、どの版を採用したかを固定する。 */
export type VersionPin = {
	readonly id: string;
	readonly version: number;
};

/** 読み順の要素。Node への参照(ID だけ。版は骨格から引く)か、Arrangement 自前の文言。 */
export type ArrangementItem =
	{ readonly kind: 'node'; readonly id: string } | { readonly kind: 'text'; readonly text: string };

/**
 * GardenGraph の外の人に見せるための構成。記事、トップページなどを、共通の型で表す。
 * 骨格(部分グラフ)と、提示(読み順、つなぎ)から成る。
 */
export type Arrangement = {
	/** 一意な識別子。 */
	readonly id: string;
	/** タイトル。 */
	readonly title: string;
	/**
	 * 主題。骨格の Node の ID。Article では問いの Node(「主題」と呼ぶのは、問いとは限らない Arrangement もあるため)。
	 * 必須かどうか、複数持てるかは未定なので、省略できる(`docs/model.md` の 7 章)。
	 */
	readonly subject?: string;
	/**
	 * 骨格。GardenGraph から選んだ部分グラフ。Node と Edge の版は、ここだけで固定する。
	 * Edge を入れるなら、その端点の Node も入れる(端点が欠けた Edge は持てない)。
	 * Node の間に Edge があっても、採用しなくてよい。
	 */
	readonly skeleton: {
		readonly nodes: readonly VersionPin[];
		readonly edges: readonly VersionPin[];
	};
	/** 読み順。骨格の Node はすべて現れ、骨格にない Node は現れない。同じ Node は 1 回だけ現れる。 */
	readonly order: readonly ArrangementItem[];
	/** 繋がりの図を見せるか。既定では見せない(`false`)。 */
	readonly showGraph: boolean;
};
