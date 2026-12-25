/**
 * AI Agent が、読者の紙面に添えた補足。著者の文章でも Node でもなく、URL にも残らない。
 * 読者が画面を開き直すと消える。
 */
export interface AgentNote {
	readonly id: string;
	/** この Node の直後に見せる。 */
	readonly nodeId: string;
	readonly text: string;
}

/** 1 つの画面に添えられる補足の数と、1 つの長さ(字)・行数の上限。著者の文章を、補足で埋もれさせないため。 */
export const noteLimits = { count: 20, length: 400, lines: 10 } as const;

/**
 * 読者の画面と、読者の AI Agent が共有する、今の紙面。
 * `n` は `/compose` の URL と同じ書き方。`null` は、すべての Node の最新の版。
 */
export interface PaperState {
	readonly n: string | null;
	/** 変わるたびに 1 増える。 */
	readonly revision: number;
	/** 最後に変えたのは、読者(画面の移動)か、AI Agent か。 */
	readonly by: 'reader' | 'agent';
	/** 添えた順。 */
	readonly notes: readonly AgentNote[];
}
