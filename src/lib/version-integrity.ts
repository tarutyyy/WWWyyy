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
