/**
 * 記事から独立して存在する、情報の単位。不変で、書き換えない。
 * 誤字の修正を含め、変更は同じ ID の新しい版として記録する(版は 1 から始まる連番)。
 * 意味が変わる改訂は、同じ ID の版にはせず、新しい Node にする。
 */
export type SprigNode = {
	/** 一意な識別子。版が違っても同じ。 */
	readonly id: string;
	/** 版。1 から始まる連番。 */
	readonly version: number;
	/** 本文(プレーンテキスト)。この版の全文。 */
	readonly body: string;
	/** 著者。 */
	readonly author: string;
	/** この版を作った日時(ISO 8601 の文字列)。 */
	readonly createdAt: string;
};
