import { useEffect, useRef, useState } from 'react'
import { Banner, Button } from '@primer/react'
import { calc, kf, nf, pad, today } from '../lib/core'
import { art, clientOf, getData, lotStats, setUI, t, useStore } from '../lib/store'
import { Meter, Money } from '../components/ui'

const BLUE = '#0969da', PINK = '#8250df', LINE = '#d1d9e0b3'
const COLS = ['#0969da', '#54aeff', '#8250df', '#c297ff', '#d1d9e0']

function months() {
  const d = getData(), ds = d.docs.map(x => x.date.slice(0, 7)).sort(), a = ds[0] || today().slice(0, 7)
  const z = [ds.at(-1) || a, today().slice(0, 7)].sort().at(-1)!, o: string[] = []
  let [y, m] = a.split('-').map(Number)
  while (o.length < 120) { const k = y + '-' + pad(m); o.push(k); if (k >= z) break; if (++m > 12) { m = 1; y++ } }
  return o.slice(-12)
}

function dashData() {
  const d = getData(), ms = months(), sales = ms.map(() => 0), tv = ms.map(() => 0)
  const stock = ms.map(k => d.lots.reduce((s, L) => (L.date.slice(0, 7) <= k ? s + L.lines.reduce((a, x) => a + x.q * x.cost, 0) : s), 0))
  let paid = 0, un = 0
  const by: Record<string, number> = {}
  for (const doc of d.docs) {
    if (doc.void) continue
    const i = ms.indexOf(doc.date.slice(0, 7)), g = doc.type === 'AV' ? -1 : 1, c = calc(doc, d.settings.st)
    const lc = doc.lines.reduce((s, l) => s + (l.ref && art(l.ref) ? (+l.q || 0) * art(l.ref)!.cost : 0), 0)
    ms.forEach((k, j) => { if (doc.date.slice(0, 7) <= k) stock[j] -= g * lc })
    if (i >= 0) { sales[i] += g * c.net; tv[i] += g * c.tva }
    if (doc.type === 'FA') { if (doc.paid) paid += c.total; else un += c.total }
    by[doc.client] = (by[doc.client] || 0) + g * c.total
  }
  let sc = 0, v = 0
  for (const L of d.lots) { const s = lotStats(L); sc += s.sc; v += s.v }
  const top = Object.entries(by).sort((a, b) => b[1] - a[1])
  const head: [string, number][] = top.slice(0, 4).map(([id, n]) => [clientOf(id)?.name || '—', n])
  const rest = top.slice(4).reduce((s, x) => s + x[1], 0)
  if (rest > 0) head.push([t('others'), rest])
  return { ms, sales, stock, tv, paid, un, sc, v, top: head }
}

const axis = (mx: number, mn: number) => {
  const span = mx - mn || 1, st = Math.pow(10, Math.floor(Math.log10(span / 4))), s = [1, 2, 2.5, 5, 10].map(x => x * st).find(x => span / x <= 4.5)!
  const lo = Math.floor(mn / s) * s, hi = Math.ceil(mx / s) * s, o: number[] = []
  for (let v = lo; v <= hi + 1e-9; v += s) o.push(v)
  return o
}

function useWidth() {
  const ref = useRef<SVGSVGElement>(null)
  const [w, setW] = useState(600)
  useEffect(() => {
    const e = ref.current
    if (!e) return
    const ro = new ResizeObserver(() => setW(e.clientWidth || 600))
    ro.observe(e)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

function LineChart({ labels, series, label }: { labels: string[]; series: [number[], string][]; label: string }) {
  const [ref, w] = useWidth(), h = 250, L = 52, B = 26, Tp = 8, R = 8, n = labels.length
  const ys = axis(Math.max(1, ...series.flatMap(s => s[0])), 0), top = ys.at(-1)!
  const X = (i: number) => L + (n < 2 ? 0 : (i * (w - L - R)) / (n - 1)), Y = (v: number) => Tp + (1 - v / top) * (h - Tp - B)
  return (
    <svg ref={ref} className="chart" height={h} role="img" aria-label={label}>
      <defs>{series.map((s, k) => <linearGradient key={k} id={'gl' + k} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={s[1]} stopOpacity=".28" /><stop offset="1" stopColor={s[1]} stopOpacity="0" /></linearGradient>)}</defs>
      {ys.map(v => <g key={v}><line x1={L} x2={w - R} y1={Y(v)} y2={Y(v)} stroke={LINE} /><text x={L - 8} y={Y(v) + 4} textAnchor="end">{kf(v)}</text></g>)}
      {labels.map((m, i) => <text key={i} x={X(i)} y={h - 6} textAnchor="middle">{m}</text>)}
      {series.map((s, k) => {
        const pts = s[0].map((v, i) => X(i) + ',' + Y(v)).join(' ')
        return (
          <g key={k}>
            <polygon points={`${X(0)},${Y(0)} ${pts} ${X(n - 1)},${Y(0)}`} fill={`url(#gl${k})`} />
            <polyline points={pts} fill="none" stroke={s[1]} strokeWidth="2.5" strokeLinejoin="round" />
            {s[0].map((v, i) => <circle key={i} cx={X(i)} cy={Y(v)} r="3.5" fill="#fff" stroke={s[1]} strokeWidth="2"><title>{labels[i]} : {nf(v)} DA</title></circle>)}
          </g>
        )
      })}
    </svg>
  )
}

function BarChart({ labels, vals, label }: { labels: string[]; vals: number[]; label: string }) {
  const [ref, w] = useWidth(), h = 230, L = 52, B = 26, Tp = 8, R = 8, n = labels.length
  const ys = axis(Math.max(1, ...vals), Math.min(0, ...vals)), top = ys.at(-1)!, bot = ys[0]
  const Y = (v: number) => Tp + ((top - v) / (top - bot)) * (h - Tp - B), cw = (w - L - R) / n, bw = Math.min(22, cw * 0.5)
  return (
    <svg ref={ref} className="chart" height={h} role="img" aria-label={label}>
      {ys.map(v => <g key={v}><line x1={L} x2={w - R} y1={Y(v)} y2={Y(v)} stroke={LINE} /><text x={L - 8} y={Y(v) + 4} textAnchor="end">{kf(v)}</text></g>)}
      {vals.map((v, i) => {
        const x = L + cw * i + cw / 2, y0 = Y(0), y1 = Y(v)
        return <g key={i}><rect x={x - bw / 2} y={Math.min(y0, y1)} width={bw} height={Math.max(1, Math.abs(y1 - y0))} rx={Math.min(6, bw / 2)} fill={v < 0 ? PINK : BLUE}><title>{labels[i]} : {nf(v)} DA</title></rect><text x={x} y={h - 6} textAnchor="middle">{labels[i]}</text></g>
      })}
    </svg>
  )
}

export function Dashboard() {
  const { data } = useStore()
  if (!data.lots.length && !data.docs.length)
    return (
      <div className="pad">
        <Banner title={t('dash')} hideTitle description={t('noLots')} primaryAction={<Button onClick={() => setUI({ route: 'factures' })}>{t('newPur')}</Button>} />
      </div>
    )
  const D = dashData(), mName = (k: string) => new Date(+k.slice(0, 4), +k.slice(5) - 1, 1).toLocaleDateString(data.settings.lang === 'ar' ? 'ar-DZ' : 'fr-FR', { month: 'short' })
  const labels = D.ms.map(mName), tt = D.top.reduce((s, x) => s + x[1], 0), C = 2 * Math.PI * 72
  let acc = 0
  return (
    <div className="dash">
      <section className="card w">
        <div className="ch"><h2>{t('cSales')}</h2><div className="leg"><span><i style={{ background: BLUE }} />{t('lSales')}</span><span><i style={{ background: PINK }} />{t('lCost')}</span></div></div>
        <LineChart labels={labels} series={[[D.sales, BLUE], [D.stock, PINK]]} label={t('cSales')} />
      </section>
      <section className="card">
        <div className="ch"><h2>{t('cInv')}</h2></div>
        <div className="two2"><span><b><Money v={D.paid} /></b> {t('paid')}</span><span><b><Money v={D.un} /></b> {t('unpaid')}</span></div>
        <Meter big pct={D.paid + D.un ? (D.paid / (D.paid + D.un)) * 100 : 0} />
      </section>
      <section className="card">
        <div className="ch"><h2>{t('cStock')}</h2></div>
        <div className="two2"><span><b><Money v={D.sc} /></b> {t('soldC')}</span><span><b><Money v={D.v} /></b> {t('leftC')}</span></div>
        <Meter big tone="p" pct={D.sc + D.v ? (D.sc / (D.sc + D.v)) * 100 : 0} />
      </section>
      <section className="card">
        <div className="ch"><h2>{t('cMargin')}</h2></div>
        <BarChart labels={labels} vals={D.tv} label={t('cMargin')} />
      </section>
      <section className="card">
        <div className="ch"><h2>{t('cTop')}</h2></div>
        <div className="don">
          <ul>{D.top.map(([n, v], i) => <li key={i}><span><i style={{ background: COLS[i] }} /><bdi>{n}</bdi></span><b><Money v={v} /></b></li>)}</ul>
          <svg width="190" height="190" viewBox="0 0 190 190" role="img" aria-label={t('cTop')}>
            {D.top.map(([, v], i) => {
              const s = tt ? (v / tt) * C : 0, o = <circle key={i} cx="95" cy="95" r="72" fill="none" stroke={COLS[i]} strokeWidth="24" strokeDasharray={`${Math.max(0, s - 2)} ${C}`} strokeDashoffset={-acc} transform="rotate(-90 95 95)" />
              acc += s
              return o
            })}
            <text x="95" y="92" textAnchor="middle" style={{ fontSize: 15, fontWeight: 600, fill: '#1f2328' }}>{kf(tt)} {t('da')}</text>
            <text x="95" y="112" textAnchor="middle">{t('totS')}</text>
          </svg>
        </div>
      </section>
    </div>
  )
}
