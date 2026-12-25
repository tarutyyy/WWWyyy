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
}
