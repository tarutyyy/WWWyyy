import { createContext } from 'svelte';

/** 紙面の中身を変える処理を渡すと、字が組み変わって、新しい紙面になる。`+layout.svelte` が用意する。 */
export type TurnSheet = (change: () => void) => void;

export const [getTurnSheet, setTurnSheet] = createContext<TurnSheet>();
