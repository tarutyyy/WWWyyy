import { createContext } from 'svelte';
import type { AgentNote } from './paper-state';

/**
 * AI Agent が添えた補足のうち、この画面に見せているもの。
 * 受け取るのは `AgentLink.svelte`、見せるのは `Paper.svelte`。画面の中だけで持ち、どこにも保存しない。
 */
export class AgentNotes {
	list = $state.raw<readonly AgentNote[]>([]);
	/** 読者が、補足を 1 つ消す。`AgentLink.svelte` が用意する。 */
	remove: (id: string) => void = () => undefined;

	of(nodeId: string): AgentNote[] {
		return this.list.filter((note) => note.nodeId === nodeId);
	}
}

export const [getAgentNotes, setAgentNotes] = createContext<AgentNotes>();
