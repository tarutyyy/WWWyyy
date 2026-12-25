import { noteLimits, type AgentNote, type PaperState } from '../paper-state.ts';

// 読者の画面と、読者の AI Agent をつなぐ、一時的な置き場(D1)。
// 置くのは「今の紙面」(Node の ID と版の列)と、AI Agent が添えた一時的な補足だけ。著者のデータは置かない。
// 補足は、読者が画面を開き直すか、つながりを切ると消す。
// 推測できない ID を知っていることが、そのまま、つながる権利になる(登録や認証は求めない)。

/** 最後に変わってから、これだけ経ったら消す(ミリ秒)。 */
const lifetime = 24 * 60 * 60 * 1000;

const fresh = () => Date.now() - lifetime;

let prepared = false;

/** 表がなければ作る。Worker が起きてから、最初の 1 回だけ。 */
async function prepare(db: D1Database): Promise<void> {
	if (prepared) return;
	await db.batch([
		db.prepare(
			`CREATE TABLE IF NOT EXISTS paper_sessions (
				id TEXT PRIMARY KEY, n TEXT, revision INTEGER NOT NULL, changed_by TEXT NOT NULL, updated_at INTEGER NOT NULL
			)`
		),
		db.prepare(
			`CREATE TABLE IF NOT EXISTS paper_notes (
				seq INTEGER PRIMARY KEY, id TEXT NOT NULL, session_id TEXT NOT NULL, node_id TEXT NOT NULL, text TEXT NOT NULL
			)`
		),
		db.prepare('CREATE INDEX IF NOT EXISTS paper_notes_session ON paper_notes (session_id)')
	]);
	prepared = true;
}

const randomId = (bytes: number) =>
	[...crypto.getRandomValues(new Uint8Array(bytes))]
		.map((byte) => byte.toString(16).padStart(2, '0'))
		.join('');

/** 新しい置き場を作り、ID を返す。期限の切れたものは、このときに消す。 */
export async function createSession(db: D1Database, n: string | null): Promise<string> {
	await prepare(db);
	const id = randomId(16);
	await db.batch([
		db.prepare('DELETE FROM paper_sessions WHERE updated_at < ?').bind(fresh()),
		db.prepare('DELETE FROM paper_notes WHERE session_id NOT IN (SELECT id FROM paper_sessions)'),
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
	if (!/^[0-9a-f]{32}$/.test(id)) return undefined; // この形の ID しか作らない
	await prepare(db);
	const row = await db
		.prepare(
			'SELECT n, revision, changed_by AS "by" FROM paper_sessions WHERE id = ? AND updated_at >= ?'
		)
		.bind(id, fresh())
		.first<Omit<PaperState, 'notes'>>();
	if (row === null) return undefined;
	const { results } = await db
		.prepare(
			'SELECT id, node_id AS "nodeId", text FROM paper_notes WHERE session_id = ? ORDER BY seq'
		)
		.bind(id)
		.all<AgentNote>();
	return { ...row, notes: results };
}

/** 補足を添えて、その ID を返す。上限に達しているか、つながりがなければ `undefined`。 */
export async function addNote(
	db: D1Database,
	sessionId: string,
	note: Omit<AgentNote, 'id'>
): Promise<string | undefined> {
	await prepare(db);
	const id = `note-${randomId(4)}`;
	const [added] = await db.batch([
		db
			.prepare(
				`INSERT INTO paper_notes (id, session_id, node_id, text) SELECT ?1, ?2, ?3, ?4
				WHERE EXISTS (SELECT 1 FROM paper_sessions WHERE id = ?2)
				AND (SELECT COUNT(*) FROM paper_notes WHERE session_id = ?2) < ?5`
			)
			.bind(id, sessionId, note.nodeId, note.text, noteLimits.count),
		db.prepare('UPDATE paper_sessions SET updated_at = ? WHERE id = ?').bind(Date.now(), sessionId)
	]);
	return added.meta.changes > 0 ? id : undefined;
}

/** 補足を 1 つ消す。なければ偽を返す。 */
export async function removeNote(db: D1Database, sessionId: string, id: string): Promise<boolean> {
	await prepare(db);
	const result = await db
		.prepare('DELETE FROM paper_notes WHERE session_id = ? AND id = ?')
		.bind(sessionId, id)
		.run();
	return result.meta.changes > 0;
}

/** 補足をすべて消す。 */
export async function clearNotes(db: D1Database, sessionId: string): Promise<void> {
	await prepare(db);
	await db.prepare('DELETE FROM paper_notes WHERE session_id = ?').bind(sessionId).run();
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
	await prepare(db);
	await db.batch([
		db.prepare('DELETE FROM paper_notes WHERE session_id = ?').bind(id),
		db.prepare('DELETE FROM paper_sessions WHERE id = ?').bind(id)
	]);
}
