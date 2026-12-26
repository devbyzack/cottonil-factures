import { useSyncExternalStore } from 'react'
import * as db from './db'
import { EN, T } from './i18n'
import { T2 } from './i18n2'
import { calc, docNum, r2, today, uid, type Client, type Doc, type Draft, type Lot, type PaperLang } from './core'
export type { Data } from './db'
import type { Data } from './db'

const ALL: Record<string, [string, string]> = { ...T, ...T2 }

export type Route = 'tableau' | 'ventes' | 'nouveau' | 'factures' | 'documents' | 'clients' | 'reglages'
interface UI { route: Route; sel: string | null; lot: string | null; fsel: string | null; filter: 'all' | 'un' | 'FA' | 'AV'; fkind: 'all' | 'main' | 'sale' | 'other'; q: string; pick: Record<string, number>; toast: string; ready: boolean; error: string }

let data: Data = { settings: db.defaultSettings(), clients: [], lots: [], docs: [], files: [], draft: null }
let ui: UI = { route: 'tableau', sel: null, lot: null, fsel: null, filter: 'all', fkind: 'all', q: '', pick: {}, toast: '', ready: false, error: '' }
let snap = { data, ui }
const subs = new Set<() => void>()
const emit = () => { snap = { data, ui }; subs.forEach(f => f()) }
export const useStore = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, () => snap)
export const getData = () => data
export const getUI = () => ui
export const setUI = (p: Partial<UI>) => { ui = { ...ui, ...p }; emit() }
let tm: ReturnType<typeof setTimeout> | undefined
export const say = (m: string) => { clearTimeout(tm); setUI({ toast: m }); tm = setTimeout(() => setUI({ toast: '' }), 4000) }

export const pick = (k: string, l: PaperLang) => (l === 'en' ? EN[k] ?? ALL[k]?.[0] ?? k : ALL[k]?.[l === 'ar' ? 1 : 0] ?? k)
export const t = (k: string) => pick(k, data.settings.lang)

function reload() { data = loadWithUsed(); emit() }
async function act<T>(p: Promise<T>) {
  try { const r = await p; reload(); await autoBackup(); return r } catch (e) { reload(); say(String((e as Error).message || e)); throw e }
}

let used: Record<string, number> = {}
function loadWithUsed(): Data {
  const d = db.loadAll()
  used = {}
  for (const doc of d.docs) {
    if (doc.void) continue
    const g = doc.type === 'AV' ? -1 : 1
    for (const l of doc.lines) if (l.ref) used[l.ref] = (used[l.ref] || 0) + g * (+l.q || 0)
  }
  return d
}

export async function init() {
  try {
    await db.openDb()
    data = loadWithUsed()
    document.documentElement.lang = data.settings.lang
    document.documentElement.dir = data.settings.lang === 'ar' ? 'rtl' : 'ltr'
    ui = { ...ui, ready: true, route: data.settings.co.name ? 'tableau' : 'reglages' }
    emit()
  } catch (e) {
    ui = { ...ui, error: String((e as Error).message || e) }
    emit()
  }
}

export const lotOf = (id: string | null) => data.lots.find(l => l.id === id)
export const docOf = (id: string | null) => data.docs.find(d => d.id === id)
export const clientOf = (id: string) => data.clients.find(c => c.id === id)
export const art = (ref: string) => { const [a, i] = ref.split(':'); return lotOf(a)?.lines[+i] }
export const usedOf = (ref: string) => used[ref] || 0
export const leftOf = (ref: string) => r2((art(ref)?.q || 0) - usedOf(ref))
export const sug = (c: number) => r2(c * (1 + (+data.settings.margin || 0) / 100))
export const totals = (d: Pick<Draft, 'lines' | 'rem' | 'pay' | 'type'>) => calc(d, data.settings.st)
export function lotStats(L: Lot) {
  let b = 0, s = 0, v = 0, sc = 0
  L.lines.forEach((x, i) => { const u = usedOf(L.id + ':' + i); b += x.q; s += u; v += (x.q - u) * x.cost; sc += u * x.cost })
  const sales = data.docs.filter(d => d.lines.some(l => l.ref.startsWith(L.id + ':')))
  return { b, s, v: r2(v), sc: r2(sc), pct: b ? Math.round((s / b) * 100) : 0, sales }
}

export const blank = (type: 'FA' | 'AV' = 'FA'): Draft => ({ type, client: '', date: today(), due: today(), pay: 'cash', rem: 0, x: {}, lines: [] })
export const draft = () => data.draft ?? blank()
let draftTimer: ReturnType<typeof setTimeout> | undefined
export function setDraft(d: Draft, now = false) {
  data = { ...data, draft: d }
  emit()
  clearTimeout(draftTimer)
  const save = () => db.saveSetting('draft', d)
  if (now) return save()
  draftTimer = setTimeout(save, 500)
}

const last = (type: 'FA' | 'AV', y: number) => data.docs.filter(d => d.type === type && d.y === y).sort((a, b) => b.n - a.n)[0]
export const nextNum = (d: Draft) => { const y = +d.date.slice(0, 4), z = last(d.type, y), n = (z ? z.n : 0) + 1; return { y, n, num: docNum(d.type, y, n) } }

const need = { pro: ['name', 'adr', 'rc', 'nif', 'ai'], con: ['name', 'adr'] } as const
const rec = { pro: ['form', 'act', 'nis'], con: [] } as const
const coNeed = ['name', 'adr', 'rc', 'nif'] as const
const coRec = ['form', 'act', 'cap', 'nis', 'ai'] as const
const want = (d: Draft) => { const w: Record<string, number> = {}; for (const l of d.lines) if (l.ref) w[l.ref] = (w[l.ref] || 0) + (+l.q || 0) * (d.type === 'AV' ? -1 : 1); return w }
export const wantOf = want
export function lack(d: Draft) {
  const o: string[] = [], c = clientOf(d.client), co = data.settings.co, w = want(d)
  const z = d.date ? last(d.type, +d.date.slice(0, 4)) : undefined
  for (const k of coNeed) if (!co[k]) o.push(t('mCo') + ' : ' + t(k))
  if (!c) o.push(t('choose'))
  else for (const k of need[c.kind]) if (!c[k as keyof Client]) o.push(t('mCl') + ' : ' + t(k))
  if (!d.date) o.push(t('date'))
  if (!d.due) o.push(t('due'))
  if (z && d.date < z.date) o.push(t('mLate') + ' (' + z.num + ')')
  if (!d.lines.length || d.lines.some(l => !l.d.trim() || !(+l.q > 0) || !(+l.p > 0))) o.push(t('mLine'))
  for (const r in w) if (w[r] > leftOf(r)) o.push(`${art(r)?.d} : ${t('mOver')} (${t('left')} ${leftOf(r)})`)
  return o
}
export function soon(d: Draft) {
  const o: string[] = [], c = clientOf(d.client), co = data.settings.co
  for (const k of coRec) if (!co[k]) o.push(t('mCo') + ' : ' + t(k))
  if (c) for (const k of rec[c.kind]) if (!c[k as keyof Client]) o.push(t('mCl') + ' : ' + t(k))
  return o
}
export const clientIncomplete = (c: Client) => [...need[c.kind], ...rec[c.kind]].some(k => !c[k as keyof Client])

export async function validate() {
  const d = draft()
  if (lack(d).length) { say(t('missing')); return null }
  const k = nextNum(d), c = clientOf(d.client)!
  const doc: Doc = { ...structuredClone(d), ...k, id: uid('D'), paid: false, void: false, cSnap: { ...c }, coSnap: { ...data.settings.co }, lines: d.lines.map(l => ({ ...l, q: +l.q, p: +l.p })) }
  await act(db.insertDoc(doc))
  await setDraft(blank(), true)
  setUI({ sel: doc.id, filter: 'all', q: '', route: 'ventes' })
  say(t('done') + ' : ' + doc.num)
  return doc
}

export const saveSettings = (patch: Partial<Data['settings']>) => {
  data = { ...data, settings: { ...data.settings, ...patch } }
  if (patch.lang) { document.documentElement.lang = patch.lang; document.documentElement.dir = patch.lang === 'ar' ? 'rtl' : 'ltr' }
  emit()
  return Promise.all(Object.entries(patch).map(([k, v]) => db.saveSetting(k, v))).catch(e => say(String(e)))
}
export const saveClient = (c: Client) => act(db.saveClient(c))
export const saveLot = (L: Lot) => act(db.saveLot(L))
export const deleteLot = (id: string) => act(db.deleteLot(id))
export const setPaid = (id: string, v: boolean) => act(db.setPaid(id, v))
export const setVoid = (id: string) => act(db.setVoid(id))
export const saveFileMeta = (f: Data['files'][number]) => act(db.saveFileMeta(f))
export const deleteFileMeta = (id: string) => act(db.deleteFileMeta(id))

export const backupName = () => 'cottonil-factures-' + today() + '.sqlite'
let backingUp = false
async function autoBackup() {
  const s = data.settings
  if (!s.backupDir || s.lastBackup === today() || backingUp) return
  backingUp = true
  try {
    const { storage } = await import('./storage')
    await (await storage).backupTo(s.backupDir, backupName(), db.exportBytes(), data.files)
    await saveSettings({ lastBackup: today() })
  } catch (e) {
    say(t('bkFail') + ' ' + String((e as Error).message || e))
  } finally { backingUp = false }
}
export const backupNow = async () => {
  const { storage } = await import('./storage')
  const s = data.settings
  if (s.backupDir) {
    await (await storage).backupTo(s.backupDir, backupName(), db.exportBytes(), data.files)
    await saveSettings({ lastBackup: today() })
    say(t('bkDone'))
  } else if (await (await storage).saveAs(backupName(), db.exportBytes(), 'sqlite')) say(t('bkDone'))
}
export async function restoreFrom(bytes: Uint8Array, path?: string) {
  if (!db.isSqlite(bytes)) { say(t('bkBad')); return false }
  await db.openDb(bytes)
  await db.persist()
  if (path) await (await (await import('./storage')).storage).restoreFiles(path).catch(e => say(String(e)))
  reload()
  say(t('bkRestored'))
  return true
}
