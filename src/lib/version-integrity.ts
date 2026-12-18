/**
 * 版つきの実体(Node、Edge)の一覧の、版の問題をすべて集めて返す(問題がなければ空配列)。
 * - 同じ ID と版の組が重複している
 * - ある ID の版が、1 から始まる連番になっていない(欠番、0 や負の数、小数)
 * `label` は、メッセージに使う実体の名前(例: 'Node')。
 */
export function findVersionProblems(
	items: readonly { readonly id: string; readonly version: number }[],
	label: string
): string[] {
	const problems: string[] = [];
	const versionsById = new Map<string, number[]>();
	for (const { id, version } of items) {
		const versions = versionsById.get(id);
		if (versions === undefined) versionsById.set(id, [version]);
		else versions.push(version);
	}
	for (const [id, versions] of versionsById) {
		const duplicated = versions.filter((v, i) => versions.indexOf(v) !== i);
		if (duplicated.length > 0) {
			problems.push(`${label} ${id} の版が重複しています: ${[...new Set(duplicated)].join(', ')}`);
		}
		const sorted = [...new Set(versions)].sort((a, b) => a - b);
		if (!sorted.every((v, i) => v === i + 1)) {
			problems.push(`${label} ${id} の版が、1 から始まる連番ではありません: ${sorted.join(', ')}`);
		}
	}
	return problems;
}

/** ID(と版)から実体を引く関数。版を省略すると最新を返し、見つからなければ `undefined`。 */
export type VersionedLookup<T> = (id: string, version?: number) => T | undefined;

/**
 * 版つきの実体の一覧から、ID と版で引く関数を作る。
 * 版に問題があると、どれを返すべきか決められないので、問題をすべて示して例外にする。
 * 未知の ID や存在しない版には `undefined` を返す(例外にはしない)。
 */
export function createVersionedLookup<T extends { readonly id: string; readonly version: number }>(
	items: readonly T[],
	label: string
): VersionedLookup<T> {
	const problems = findVersionProblems(items, label);
	if (problems.length > 0) throw new Error(problems.join('\n'));
	const byId = new Map<string, T[]>();
	for (const item of items) {
		const versions = byId.get(item.id);
		if (versions === undefined) byId.set(item.id, [item]);
		else versions.push(item);
	}
	for (const versions of byId.values()) versions.sort((a, b) => a.version - b.version);
	return (id, version) => {
		const versions = byId.get(id);
		if (versions === undefined) return undefined;
		if (version === undefined) return versions[versions.length - 1];
		return versions.find((item) => item.version === version);
	};
}

/** 版つきの実体の一覧から、ID ごとの最新の版だけを、一覧の順に返す。入力は変更しない。 */
export function latestVersions<T extends { readonly id: string; readonly version: number }>(
	items: readonly T[]
): T[] {
	const latest = new Map<string, T>();
	for (const item of items) {
		const current = latest.get(item.id);
		if (current === undefined || item.version > current.version) latest.set(item.id, item);
	}
	return [...latest.values()];
}
