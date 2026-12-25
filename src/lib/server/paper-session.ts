import type { PaperState } from '../paper-state.ts';

// 読者の画面と、読者の AI Agent をつなぐ、一時的な置き場(D1)。
// 置くのは「今の紙面」(Node の ID と版の列)だけ。個人の情報も、著者のデータも置かない。
// 推測できない ID を知っていることが、そのまま、つながる権利になる(登録や認証は求めない)。

/** 最後に変わってから、これだけ経ったら消す(ミリ秒)。 */
const lifetime = 24 * 60 * 60 * 1000;

const fresh = () => Date.now() - lifetime;

/** 新しい置き場を作り、ID を返す。期限の切れたものは、このときに消す。 */
export async function createSession(db: D1Database, n: string | null): Promise<string> {
	const id = [...crypto.getRandomValues(new Uint8Array(16))]
		.map((byte) => byte.toString(16).padStart(2, '0'))
		.join('');
	await db.batch([
		db.prepare(
			`CREATE TABLE IF NOT EXISTS paper_sessions (
				id TEXT PRIMARY KEY, n TEXT, revision INTEGER NOT NULL, changed_by TEXT NOT NULL, updated_at INTEGER NOT NULL
			)`
		),
		db.prepare('DELETE FROM paper_sessions WHERE updated_at < ?').bind(fresh()),
		db
			.prepare(
				"INSERT INTO paper_sessions (id, n, revision, changed_by, updated_at) VALUES (?, ?, 1, 'reader', ?)"
			)
			.bind(id, n, Date.now())
	]);
	return id;
}

/** 今の紙面を読む。ID がない、または期限が切れていれば `undefined`。 */
export async function readSession(db: D1Database, id: string): Promise<PaperState | undefined> {
	const row = await db
		.prepare(
			'SELECT n, revision, changed_by AS "by" FROM paper_sessions WHERE id = ? AND updated_at >= ?'
		)
		.bind(id, fresh())
		.first<PaperState>();
	return row ?? undefined;
}

/**
 * `revision` のときから変わっていなければ、紙面を書き換えて、真を返す。
 * 読者と AI Agent が同時に変えたとき、後から来た方が、気づかずに相手の変更を消さないようにするため。
 */
export async function writeSession(
	db: D1Database,
	id: string,
	change: { n: string | null; by: PaperState['by']; revision: number }
): Promise<boolean> {
	const result = await db
		.prepare(
			'UPDATE paper_sessions SET n = ?, changed_by = ?, revision = revision + 1, updated_at = ? WHERE id = ? AND revision = ?'
		)
		.bind(change.n, change.by, Date.now(), id, change.revision)
		.run();
	return result.meta.changes > 0;
}

export async function deleteSession(db: D1Database, id: string): Promise<void> {
	await db.prepare('DELETE FROM paper_sessions WHERE id = ?').bind(id).run();
}
