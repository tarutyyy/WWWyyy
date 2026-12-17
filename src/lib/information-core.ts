/** 記事から独立して存在する、情報の単位。 */
export type InformationCore = {
	/** 一意な識別子。 */
	readonly id: string;
	/** 本文(プレーンテキスト)。 */
	readonly body: string;
};
