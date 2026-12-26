export type Lang = 'fr' | 'ar'
export type PaperLang = 'fr' | 'en' | 'ar'
export type Kind = 'pro' | 'con'

export interface Company {
  name: string; city: string; form: string; act: string; cap: string; adr: string; tel: string; fax: string; mail: string
  rc: string; nif: string; nis: string; ai: string; rib: string
}
export interface Client {
  id: string; kind: Kind; name: string; form: string; act: string; adr: string; tel: string; fax: string; mail: string
  rc: string; nif: string; nis: string; ai: string; x: Record<string, string>
}
export interface LotLine { n: number; d: string; q: number; cost: number; usd?: number }
export interface Lot { id: string; supplier: string; num: string; date: string; dref: string; cur: 'USD' | 'DA'; rate: number; fees: number; lines: LotLine[] }
export interface Line { ref: string; d: string; q: number | string; p: number | string; tva: number }
export type PayMode = 'cash' | 'cheque' | 'transfer' | 'card'
export interface Draft { type: 'FA' | 'AV'; client: string; date: string; due: string; pay: PayMode; rem: number | string; x: Record<string, string>; of?: string; lines: Line[] }
export interface Doc extends Draft { id: string; y: number; n: number; num: string; paid: boolean; void: boolean; cSnap: Client | null; coSnap: Company }
export interface Field { id: string; label: string; on: 'c' | 'd' }
export interface FileMeta { id: string; name: string; type: string; size: number; kind: 'main' | 'sale' | 'other'; link: string; note: string; at: string }
export interface Settings {
  co: Company; margin: number; st: [number, number, number]; fields: Field[]; lang: Lang; dl: PaperLang
  backupDir: string; lastBackup: string
}

export const COF: (keyof Company)[] = ['name', 'city', 'form', 'act', 'cap', 'adr', 'tel', 'fax', 'mail', 'rc', 'nif', 'nis', 'ai', 'rib']
export const CLF = ['name', 'kind', 'form', 'act', 'adr', 'tel', 'fax', 'mail', 'rc', 'nif', 'nis', 'ai'] as const
export const emptyCompany = (): Company => ({ name: '', city: '', form: '', act: '', cap: '', adr: '', tel: '', fax: '', mail: '', rc: '', nif: '', nis: '', ai: '', rib: '' })
export const emptyClient = (): Client => ({ id: '', kind: 'pro', name: '', form: '', act: '', adr: '', tel: '', fax: '', mail: '', rc: '', nif: '', nis: '', ai: '', x: {} })

export const pad = (n: number) => String(n).padStart(2, '0')
export const ymd = (d: Date) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
export const today = () => ymd(new Date())
export const uid = (p: string) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
export const r2 = (n: number) => Math.round(n * 100 + 1e-6) / 100
export const nf = (n: number, d = 2) => {
  const [a, b] = Math.abs(n).toFixed(d).split('.')
  return (n < 0 ? '-' : '') + a.replace(/\B(?=(\d{3})+$)/g, '\u202f') + (b ? ',' + b : '')
}
export const qn = (n: number) => nf(n, n % 1 ? 2 : 0)
export const kf = (n: number) => {
  const a = Math.abs(n)
  return (n < 0 ? '-' : '') + (a >= 1e6 ? nf(a / 1e6, a >= 1e7 ? 0 : 1) + ' M' : a >= 1e3 ? nf(a / 1e3, 0) + ' k' : nf(a, 0))
}
export const dmy = (s: string) => (s ? s.split('-').reverse().join('/') : '')
export const num = (v: unknown) => +String(v).replace(/[\s\u00a0\u202f]/g, '').replace(',', '.')

export const docNum = (type: 'FA' | 'AV', y: number, n: number) => (type === 'AV' ? 'AV ' : '') + pad(n) + '/' + y

export function stampOf(a: number, st: [number, number, number]) {
  if (a <= 300) return 0
  return Math.max(5, r2((a * (a <= 30000 ? st[0] : a <= 100000 ? st[1] : st[2])) / 100))
}

export interface Totals { ht: number; rem: number; net: number; rates: [number, number][]; tva: number; ttc: number; timbre: number; total: number }
export function calc(d: Pick<Draft, 'lines' | 'rem' | 'pay' | 'type'>, st: [number, number, number]): Totals {
  let ht = 0, rem = 0
  const b: Record<number, number> = {}
  for (const l of d.lines) {
    const a = r2((+l.q || 0) * (+l.p || 0)), x = (a * (+d.rem || 0)) / 100
    ht += a; rem += x; b[l.tva] = (b[l.tva] || 0) + a - x
  }
  ht = r2(ht); rem = r2(rem)
  const rates = Object.keys(b).map(Number).sort((a, z) => z - a).map((r): [number, number] => [r, r2((b[r] * r) / 100)])
  const tva = r2(rates.reduce((s, r) => s + r[1], 0)), net = r2(ht - rem), ttc = r2(net + tva)
  const timbre = d.pay === 'cash' && d.type === 'FA' ? stampOf(ttc, st) : 0
  return { ht, rem, net, rates, tva, ttc, timbre, total: r2(ttc + timbre) }
}

const U = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf']
const X = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt']
const f99 = (n: number): string => {
  if (n < 20) return U[n]
  const a = Math.floor(n / 10), u = a === 7 || a === 9 ? n - a * 10 + 10 : n % 10
  return !u ? X[a] + (a === 8 ? 's' : '') : X[a] + ((u === 1 || u === 11) && a < 8 ? ' et ' : '-') + U[u]
}
const f999 = (n: number) => {
  const h = Math.floor(n / 100), r = n % 100
  return [h ? (h > 1 ? U[h] + ' ' : '') + 'cent' + (h > 1 && !r ? 's' : '') : '', r ? f99(r) : ''].filter(Boolean).join(' ')
}
const frW = (n: number) => {
  if (!n) return U[0]
  const o: string[] = [], g = Math.floor(n / 1e9), m = Math.floor(n / 1e6) % 1000, k = Math.floor(n / 1e3) % 1000, r = n % 1000
  if (g) o.push(f999(g) + ' milliard' + (g > 1 ? 's' : ''))
  if (m) o.push(f999(m) + ' million' + (m > 1 ? 's' : ''))
  if (k) o.push(k === 1 ? 'mille' : f999(k).replace(/(cent|vingt)s$/, '$1') + ' mille')
  if (r) o.push(f999(r))
  return o.join(' ')
}
const A1 = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر']
const A10 = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون']
const A100 = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة']
const a999 = (n: number) => {
  const h = Math.floor(n / 100), r = n % 100
  return [A100[h], r < 20 ? A1[r] : [A1[r % 10], A10[Math.floor(r / 10)]].filter(Boolean).join(' و')].filter(Boolean).join(' و')
}
const cut = (s: string) => s.replace(/(مائت|ألف|مليون|مليار)ان$/, '$1ا').replace(/(ألف|مليون|مليار)اً$/, '$1')
const noun = (n: number, w: string, one: string, few: string, many: string) => {
  const r = n % 100
  return n === 1 ? one + ' واحد' : cut(w) + ' ' + (r > 2 && r < 11 ? few : r > 10 ? many : one)
}
const aK = (n: number, one: string, two: string, few: string, many: string) => (n === 1 ? one : n === 2 ? two : noun(n, a999(n), one, few, many))
const arW = (n: number) => {
  if (!n) return 'صفر'
  const o: string[] = [], g = Math.floor(n / 1e9), m = Math.floor(n / 1e6) % 1000, k = Math.floor(n / 1e3) % 1000, r = n % 1000
  if (g) o.push(aK(g, 'مليار', 'ملياران', 'ملايير', 'ملياراً'))
  if (m) o.push(aK(m, 'مليون', 'مليونان', 'ملايين', 'مليوناً'))
  if (k) o.push(aK(k, 'ألف', 'ألفان', 'آلاف', 'ألفاً'))
  if (r) o.push(a999(r))
  return o.join(' و')
}
const EO = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const ET = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
const e99 = (n: number) => (n < 20 ? EO[n] : ET[Math.floor(n / 10)] + (n % 10 ? '-' + EO[n % 10] : ''))
const e999 = (n: number) => {
  const h = Math.floor(n / 100), r = n % 100
  return [h ? EO[h] + ' hundred' : '', r ? e99(r) : ''].filter(Boolean).join(' ')
}
const enW = (n: number) => {
  if (!n) return 'zero'
  const o: string[] = []
  for (const [v, w] of [[1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']] as const) {
    const k = Math.floor(n / v) % 1000
    if (k) o.push(e999(k) + ' ' + w)
  }
  if (n % 1000) o.push(e999(n % 1000))
  return o.join(' ')
}
export function words(v: number, l: PaperLang) {
  const c = Math.round(v * 100), n = Math.floor(c / 100), z = c % 100
  if (l === 'ar') return (n === 2 ? 'ديناران جزائريان' : noun(n, arW(n), 'دينار جزائري', 'دنانير جزائرية', 'ديناراً جزائرياً')) + (z ? ' و' + noun(z, arW(z), 'سنتيم', 'سنتيمات', 'سنتيماً') : '')
  if (l === 'en') {
    const w = enW(n)
    return w[0].toUpperCase() + w.slice(1) + (n === 1 ? ' Algerian dinar' : ' Algerian dinars') + (z ? ' and ' + enW(z) + (z === 1 ? ' centime' : ' centimes') : '')
  }
  const w = frW(n)
  return w[0].toUpperCase() + w.slice(1) + (/(million|milliard)s?$/.test(w) ? ' de' : '') + (n > 1 ? ' dinars algériens' : ' dinar algérien') + (z ? ' et ' + frW(z) + (z > 1 ? ' centimes' : ' centime') : '')
}

export function csvCell(v: unknown) {
  const s = String(v ?? '')
  return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
}
