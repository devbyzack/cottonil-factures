import initSqlJs, { type Database, type SqlValue } from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url'
import { storage } from './storage'
import { emptyCompany, type Client, type Doc, type Draft, type FileMeta, type Lot, type Settings } from './core'

const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS clients (id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, form TEXT, act TEXT, adr TEXT, tel TEXT, fax TEXT, mail TEXT, rc TEXT, nif TEXT, nis TEXT, ai TEXT, x TEXT NOT NULL DEFAULT '{}');
CREATE TABLE IF NOT EXISTS lots (id TEXT PRIMARY KEY, supplier TEXT NOT NULL, num TEXT NOT NULL, date TEXT NOT NULL, dref TEXT, cur TEXT NOT NULL, rate REAL NOT NULL DEFAULT 0, fees REAL NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS lot_lines (lot_id TEXT NOT NULL REFERENCES lots(id), idx INTEGER NOT NULL, n INTEGER NOT NULL, d TEXT NOT NULL, q REAL NOT NULL, cost REAL NOT NULL, usd REAL, PRIMARY KEY (lot_id, idx));
CREATE TABLE IF NOT EXISTS docs (id TEXT PRIMARY KEY, type TEXT NOT NULL, y INTEGER NOT NULL, n INTEGER NOT NULL, num TEXT NOT NULL, date TEXT NOT NULL, due TEXT NOT NULL, client_id TEXT NOT NULL, pay TEXT NOT NULL, rem REAL NOT NULL DEFAULT 0, x TEXT NOT NULL DEFAULT '{}', of_num TEXT, paid INTEGER NOT NULL DEFAULT 0, void INTEGER NOT NULL DEFAULT 0, c_snap TEXT, co_snap TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE (type, y, n));
CREATE TABLE IF NOT EXISTS doc_lines (doc_id TEXT NOT NULL REFERENCES docs(id), idx INTEGER NOT NULL, ref TEXT NOT NULL, d TEXT NOT NULL, q REAL NOT NULL, p REAL NOT NULL, tva REAL NOT NULL, PRIMARY KEY (doc_id, idx));
CREATE TABLE IF NOT EXISTS files (id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, size INTEGER NOT NULL, kind TEXT NOT NULL, link TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS journal (at TEXT NOT NULL, action TEXT NOT NULL, ref TEXT NOT NULL);
CREATE TRIGGER IF NOT EXISTS docs_no_delete BEFORE DELETE ON docs BEGIN SELECT RAISE(ABORT, 'Une facture validée ne peut pas être supprimée'); END;
CREATE TRIGGER IF NOT EXISTS docs_locked BEFORE UPDATE ON docs WHEN NEW.num IS NOT OLD.num OR NEW.date IS NOT OLD.date OR NEW.client_id IS NOT OLD.client_id OR NEW.rem IS NOT OLD.rem OR NEW.pay IS NOT OLD.pay OR NEW.c_snap IS NOT OLD.c_snap OR NEW.co_snap IS NOT OLD.co_snap OR (OLD.void = 1 AND NEW.void = 0) BEGIN SELECT RAISE(ABORT, 'Une facture validée ne peut pas être modifiée'); END;
CREATE TRIGGER IF NOT EXISTS doc_lines_no_update BEFORE UPDATE ON doc_lines BEGIN SELECT RAISE(ABORT, 'Une facture validée ne peut pas être modifiée'); END;
CREATE TRIGGER IF NOT EXISTS doc_lines_no_delete BEFORE DELETE ON doc_lines BEGIN SELECT RAISE(ABORT, 'Une facture validée ne peut pas être modifiée'); END;
`

let db: Database
let SQL: Awaited<ReturnType<typeof initSqlJs>>

export async function openDb(bytes?: Uint8Array | null) {
  SQL ??= await initSqlJs({ locateFile: () => wasmUrl })
  const st = await storage
  const b = bytes === undefined ? await st.readDb() : bytes
  db = b ? new SQL.Database(b) : new SQL.Database()
  db.exec('PRAGMA foreign_keys = ON;' + SCHEMA)
}

export function isSqlite(b: Uint8Array) {
  return new TextDecoder().decode(b.slice(0, 15)) === 'SQLite format 3'
}

const rows = <T = Record<string, SqlValue>>(sql: string, p: SqlValue[] = []): T[] => {
  const s = db.prepare(sql)
  s.bind(p)
  const o: T[] = []
  while (s.step()) o.push(s.getAsObject() as T)
  s.free()
  return o
}
const run = (sql: string, p: SqlValue[] = []) => db.run(sql, p)
const J = (v: unknown) => JSON.stringify(v ?? null)
const P = <T>(s: unknown, d: T): T => { try { return s == null ? d : (JSON.parse(String(s)) as T) } catch { return d } }

let queue = Promise.resolve()
export function persist() {
  const bytes = db.export()
  queue = queue.then(async () => (await storage).writeDb(bytes)).catch(e => { console.error(e); throw e })
  return queue
}
export const exportBytes = () => db.export()

function tx(f: () => void) {
  db.exec('BEGIN')
  try { f(); db.exec('COMMIT') } catch (e) { db.exec('ROLLBACK'); throw e }
  return persist()
}
const log = (action: string, ref: string) => run('INSERT INTO journal VALUES (?,?,?)', [new Date().toISOString(), action, ref])

export const defaultSettings = (): Settings => ({
  co: emptyCompany(), margin: 0, st: [1, 1.5, 2], fields: [], lang: 'fr', dl: 'fr', backupDir: '', lastBackup: '',
})

export interface Data { settings: Settings; clients: Client[]; lots: Lot[]; docs: Doc[]; files: FileMeta[]; draft: Draft | null }

export function loadAll(): Data {
  const kv = Object.fromEntries(rows<{ key: string; value: string }>('SELECT key, value FROM settings').map(r => [r.key, r.value]))
  const d = defaultSettings()
  const settings: Settings = {
    co: { ...d.co, ...P(kv.co, {}) }, margin: P(kv.margin, d.margin), st: P(kv.st, d.st), fields: P(kv.fields, d.fields),
    lang: P(kv.lang, d.lang), dl: P(kv.dl, d.dl), backupDir: P(kv.backupDir, ''), lastBackup: P(kv.lastBackup, ''),
  }
  const clients = rows<any>('SELECT * FROM clients ORDER BY name COLLATE NOCASE').map(r => ({ ...r, x: P(r.x, {}) })) as Client[]
  const ll = rows<any>('SELECT * FROM lot_lines ORDER BY lot_id, idx')
  const lots = rows<any>('SELECT * FROM lots ORDER BY date').map(r => ({
    ...r, lines: ll.filter(x => x.lot_id === r.id).map(x => ({ n: x.n, d: x.d, q: x.q, cost: x.cost, ...(x.usd == null ? {} : { usd: x.usd }) })),
  })) as Lot[]
  const dl = rows<any>('SELECT * FROM doc_lines ORDER BY doc_id, idx')
  const docs = rows<any>('SELECT * FROM docs ORDER BY date, created_at').map(r => ({
    id: r.id, type: r.type, y: r.y, n: r.n, num: r.num, date: r.date, due: r.due, client: r.client_id, pay: r.pay, rem: r.rem,
    x: P(r.x, {}), of: r.of_num || undefined, paid: !!r.paid, void: !!r.void, cSnap: P(r.c_snap, null), coSnap: P(r.co_snap, d.co),
    lines: dl.filter(x => x.doc_id === r.id).map(x => ({ ref: x.ref, d: x.d, q: x.q, p: x.p, tva: x.tva })),
  })) as Doc[]
  const files = rows<FileMeta>('SELECT * FROM files ORDER BY at DESC')
  return { settings, clients, lots, docs, files, draft: P(kv.draft, null) }
}

export const saveSetting = (key: string, value: unknown) => tx(() => run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, J(value)]))

export const saveClient = (c: Client) => tx(() => {
  run(`INSERT INTO clients (id, kind, name, form, act, adr, tel, fax, mail, rc, nif, nis, ai, x) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET kind=excluded.kind, name=excluded.name, form=excluded.form, act=excluded.act, adr=excluded.adr, tel=excluded.tel, fax=excluded.fax, mail=excluded.mail, rc=excluded.rc, nif=excluded.nif, nis=excluded.nis, ai=excluded.ai, x=excluded.x`,
  [c.id, c.kind, c.name, c.form, c.act, c.adr, c.tel, c.fax, c.mail, c.rc, c.nif, c.nis, c.ai, J(c.x)])
})

export const saveLot = (L: Lot) => tx(() => {
  run('INSERT INTO lots (id, supplier, num, date, dref, cur, rate, fees) VALUES (?,?,?,?,?,?,?,?)', [L.id, L.supplier, L.num, L.date, L.dref, L.cur, L.rate, L.fees])
  L.lines.forEach((x, i) => run('INSERT INTO lot_lines (lot_id, idx, n, d, q, cost, usd) VALUES (?,?,?,?,?,?,?)', [L.id, i, x.n, x.d, x.q, x.cost, x.usd ?? null]))
  log('lot', L.num)
})

export const deleteLot = (id: string) => tx(() => {
  run('DELETE FROM lot_lines WHERE lot_id = ?', [id])
  run('DELETE FROM lots WHERE id = ?', [id])
  log('lot-supprimé', id)
})

export const insertDoc = (d: Doc) => tx(() => {
  run(`INSERT INTO docs (id, type, y, n, num, date, due, client_id, pay, rem, x, of_num, paid, void, c_snap, co_snap, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [d.id, d.type, d.y, d.n, d.num, d.date, d.due, d.client, d.pay, +d.rem || 0, J(d.x), d.of ?? null, d.paid ? 1 : 0, 0, J(d.cSnap), J(d.coSnap), new Date().toISOString()])
  d.lines.forEach((l, i) => run('INSERT INTO doc_lines (doc_id, idx, ref, d, q, p, tva) VALUES (?,?,?,?,?,?,?)', [d.id, i, l.ref, l.d, +l.q || 0, +l.p || 0, l.tva]))
  log('validée', d.num)
})

export const setPaid = (id: string, paid: boolean) => tx(() => { run('UPDATE docs SET paid = ? WHERE id = ?', [paid ? 1 : 0, id]); log(paid ? 'payée' : 'non-payée', id) })
export const setVoid = (id: string) => tx(() => { run('UPDATE docs SET void = 1 WHERE id = ?', [id]); log('annulée', id) })

export const saveFileMeta = (f: FileMeta) => tx(() => run(`INSERT INTO files (id, name, type, size, kind, link, note, at) VALUES (?,?,?,?,?,?,?,?)
  ON CONFLICT(id) DO UPDATE SET kind=excluded.kind, link=excluded.link, note=excluded.note`, [f.id, f.name, f.type, f.size, f.kind, f.link, f.note, f.at]))
export const deleteFileMeta = (id: string) => tx(() => { run('DELETE FROM files WHERE id = ?', [id]); log('document-supprimé', id) })
