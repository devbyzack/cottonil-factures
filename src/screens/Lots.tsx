import { useState } from 'react'
import { Banner, Button, ConfirmationDialog, Dialog, FormControl, IconButton, TextInput, Textarea } from '@primer/react'
import { PlusIcon, XIcon } from '@primer/octicons-react'
import { dmy, nf, num, qn, r2, today, uid, type Lot } from '../lib/core'
import { art, blank, deleteLot, draft, getData, leftOf, lotOf, lotStats, say, saveLot, setDraft, setUI, sug, t, useStore, usedOf } from '../lib/store'
import { Fld, Meter, Money, Sel } from '../components/ui'
import { DocItem } from './Sales'
import { Attached, pickAndAttach } from './Documents'

interface PLine { n: number | string; d: string; q: number | string; pu: number | string }
interface PDraft { supplier: string; num: string; date: string; dref: string; cur: 'USD' | 'DA'; rate: number | string; fees: number | string; lines: PLine[] }

const pdCalc = (P: PDraft) => {
  const u = P.cur === 'USD', f = u ? +P.rate || 0 : 1
  const base = P.lines.reduce((a, x) => a + (+x.q || 0) * (+x.pu || 0) * f, 0), k = base ? 1 + (+P.fees || 0) / base : 1
  return { u, k, tot: r2(base * k), usdT: u ? r2(P.lines.reduce((a, x) => a + (+x.q || 0) * (+x.pu || 0), 0)) : 0, cost: (x: PLine) => r2((+x.pu || 0) * f * k) }
}

let openLotDialog: (() => void) | null = null
export function LotsActions() {
  return <Button variant="primary" leadingVisual={PlusIcon} onClick={() => openLotDialog?.()}>{t('newPur')}</Button>
}

function LotDialog({ onClose }: { onClose: () => void }) {
  const [P, setP] = useState<PDraft>({ supplier: '', num: '', date: today(), dref: '', cur: 'USD', rate: '', fees: '', lines: [{ n: 1, d: '', q: '', pu: '' }] })
  const [paste, setPaste] = useState('')
  const c = pdCalc(P)
  const set = (p: Partial<PDraft>) => setP({ ...P, ...p })
  const setL = (i: number, p: Partial<PLine>) => set({ lines: P.lines.map((x, j) => (j === i ? { ...x, ...p } : x)) })
  const parse = () => {
    const rows = paste.split(/\r?\n/).map(r => r.split('\t').map(x => x.trim())).filter(x => x.length >= 3), o: PLine[] = []
    for (const r of rows) {
      const x = r.length >= 4 && /^\d+$/.test(r[0]) ? { n: +r[0], d: r[1], q: num(r[2]), pu: num(r[3]) } : { n: '', d: r[0], q: num(r[1]), pu: num(r[2]) }
      if (x.d && x.q > 0 && x.pu > 0) o.push(x)
    }
    const ls = [...P.lines.filter(x => x.d.trim()), ...o]
    set({ lines: ls.length ? ls : [{ n: 1, d: '', q: '', pu: '' }] })
    setPaste('')
    say(o.length + ' ' + t('pasteOk'))
  }
  const save = async () => {
    const ls = P.lines.filter(x => x.d.trim() && +x.q > 0 && +x.pu > 0), k = pdCalc({ ...P, lines: ls })
    if (!P.supplier.trim() || !P.num.trim() || !P.date || !ls.length || (k.u && !(+P.rate > 0))) return say(t('ePur2'))
    const L: Lot = {
      id: uid('L'), supplier: P.supplier.trim(), num: P.num.trim(), date: P.date, dref: P.dref.trim(), cur: P.cur, rate: +P.rate || 0, fees: +P.fees || 0,
      lines: ls.map((x, i) => ({ n: +x.n || i + 1, d: x.d.trim(), q: +x.q, cost: k.cost(x), ...(k.u ? { usd: +x.pu } : {}) })),
    }
    await saveLot(L)
    setUI({ lot: L.id })
    say(t('saved'))
    onClose()
  }
  return (
    <Dialog title={t('newPur')} width="xlarge" onClose={onClose} footerButtons={[{ buttonType: 'default', content: t('no'), onClick: onClose }, { buttonType: 'primary', content: t('save'), onClick: save }]}>
      <div className="grid">
        <Fld label={t('supplier')} value={P.supplier} onChange={v => set({ supplier: v })} />
        <Fld label={t('pnum')} value={P.num} onChange={v => set({ num: v })} />
        <Fld label={t('date')} type="date" value={P.date} onChange={v => set({ date: v })} />
        <Fld label={t('dref')} value={P.dref} onChange={v => set({ dref: v })} />
        <Sel label={t('cur')} value={P.cur} onChange={v => set({ cur: v as 'USD' | 'DA' })} options={[['USD', 'USD'], ['DA', 'DA']]} />
        {P.cur === 'USD' && <Fld label={t('rate')} type="number" min={0} step="any" value={P.rate} onChange={v => set({ rate: v })} />}
        <Fld label={t('fees')} type="number" min={0} step="any" value={P.fees} onChange={v => set({ fees: v })} />
      </div>
      <p className="soft" style={{ marginBottom: 6 }}>{t('calcNote')}</p>
      <p className="note" style={{ display: 'block' }}>
        {c.u && <>{t('usdT')} : <b><bdi dir="ltr">{nf(c.usdT)} USD</bdi></b> · </>}
        {t('coef')} : <b><bdi dir="ltr">×{nf(c.k, 4)}</bdi></b> · {t('costDA')} : <b><Money v={c.tot} /></b>
      </p>
      <FormControl className="paste">
        <FormControl.Label>{t('paste')}</FormControl.Label>
        <Textarea block rows={3} value={paste} onChange={e => setPaste(e.target.value)} placeholder={'1\tCOMBED SLEAVELESS\t72\t1,49'} />
        <FormControl.Caption>{t('pasteNote')}</FormControl.Caption>
      </FormControl>
      <div className="tools" style={{ marginTop: 8 }}><Button onClick={parse} disabled={!paste.trim()}>{t('read')}</Button></div>
      <p className="sec">{t('arts')}</p>
      <div className="scroll">
        <div className="pl lh"><span>{t('n')}</span><span>{t('desc')}</span><span>{t('qty')}</span><span>{t('puCur')} ({P.cur})</span><span>{t('costDA')}</span></div>
        {P.lines.map((x, i) => (
          <div className="pl" key={i}>
            <TextInput type="number" min={1} aria-label={t('n')} value={x.n} onChange={e => setL(i, { n: e.target.value })} />
            <TextInput aria-label={t('desc')} value={x.d} onChange={e => setL(i, { d: e.target.value })} />
            <TextInput type="number" min={0} step="any" aria-label={t('qty')} value={x.q} onChange={e => setL(i, { q: e.target.value })} />
            <TextInput type="number" min={0} step="any" aria-label={t('puCur')} value={x.pu} onChange={e => setL(i, { pu: e.target.value })} />
            <b dir="ltr">{+x.pu > 0 ? nf(c.cost(x)) : ''}</b>
            <IconButton icon={XIcon} variant="invisible" aria-label={t('del')} onClick={() => set({ lines: P.lines.filter((_, j) => j !== i) })} />
          </div>
        ))}
      </div>
      <Button leadingVisual={PlusIcon} onClick={() => set({ lines: [...P.lines, { n: P.lines.length + 1, d: '', q: '', pu: '' }] })}>{t('add')}</Button>
    </Dialog>
  )
}

function SelBar({ lotId }: { lotId: string }) {
  const { ui } = useStore()
  const p = Object.entries(ui.pick).filter(([r, q]) => r.startsWith(lotId + ':') && +q > 0 && art(r))
  if (!p.length) return <div className="selbar"><span className="soft">{t('selSum')} : 0</span></div>
  const ht = r2(p.reduce((s, [r, q]) => s + r2(q * sug(art(r)!.cost)), 0)), over = p.some(([r, q]) => +q > leftOf(r))
  const toDraft = () => {
    const d = getData().draft ? draft() : blank(), ls = d.lines.filter(l => l.ref || l.d.trim())
    for (const [r, q] of p) {
      const e = ls.find(l => l.ref === r)
      if (e) e.q = r2(+e.q + +q)
      else ls.push({ ref: r, d: art(r)!.d, q: +q, p: sug(art(r)!.cost), tva: 19 })
    }
    setDraft({ ...d, lines: ls }, true)
    setUI({ pick: {}, route: 'nouveau' })
  }
  return (
    <div className="selbar">
      <span>
        <b>{t('selSum')} : {p.length} {t('arts').toLowerCase()}</b><br />
        <span className="soft">{t('ht')} <Money v={ht} /> · {t('ttc')} <Money v={r2(ht * 1.19)} /></span>
        {over && <><br /><span style={{ color: 'var(--red)' }}>{t('mOver')}</span></>}
      </span>
      <span className="acts">
        <Button onClick={() => setUI({ pick: {} })}>{t('selClear')}</Button>
        <Button variant="primary" disabled={over} onClick={toDraft}>{t('toDraft')}</Button>
      </span>
    </div>
  )
}

export function Lots() {
  const { data, ui } = useStore()
  const [dlg, setDlg] = useState(false)
  const [open, setOpen] = useState(false)
  const [askDel, setAskDel] = useState(false)
  openLotDialog = () => setDlg(true)
  const L = lotOf(ui.lot) || data.lots[0]
  if (!L)
    return (
      <div className="pad">
        <Banner title={t('ach')} hideTitle description={t('noLots')} primaryAction={<Button onClick={() => setDlg(true)}>{t('newPur')}</Button>} />
        {dlg && <LotDialog onClose={() => setDlg(false)} />}
      </div>
    )
  const s = lotStats(L), nS = s.sales.filter(d => d.type === 'FA' && !d.void).length
  return (
    <div className={'split lots' + (open ? ' open' : '')}>
      <div className="pane">
        {data.lots.map(x => {
          const y = lotStats(x)
          return (
            <button key={x.id} className="it" aria-current={x.id === L.id ? 'true' : undefined} onClick={() => { setUI({ lot: x.id }); setOpen(true) }}>
              <span className="a"><b><bdi>{x.supplier}</bdi></b><small>{y.pct}{'\u202f'}%</small></span>
              <small><bdi dir="ltr">{x.num} · {dmy(x.date)}</bdi></small>
              <Meter pct={y.pct} />
              <small>{t('nSales')} : {y.sales.filter(d => d.type === 'FA' && !d.void).length}</small>
            </button>
          )
        })}
      </div>
      <div className="pane" style={{ borderInlineStart: '1px solid var(--line)' }}>
        <Button className="back" style={{ marginBottom: 14 }} onClick={() => setOpen(false)}>{t('back')}</Button>
        <h2 style={{ fontSize: 20, margin: 0 }}><bdi>{L.supplier}</bdi></h2>
        <p className="soft"><bdi dir="ltr">{L.num}</bdi> · {dmy(L.date)}{L.dref && <> · <bdi dir="ltr">{L.dref}</bdi></>}</p>
        {L.cur === 'USD' && <p className="soft">USD → DA · {t('rateS')} <bdi dir="ltr">{nf(L.rate)}</bdi> · {t('feesS')} <Money v={L.fees} /></p>}
        <div className="stats">
          <div><span>{t('pctSold')}</span><b>{s.pct}{'\u202f'}%</b></div>
          <div><span>{t('valLeft')}</span><b><Money v={s.v} /></b></div>
          <div><span>{t('nSales')}</span><b>{nS}</b></div>
        </div>
        <p className="sec">{t('arts')}</p>
        <p className="soft" style={{ marginBottom: 6 }}>{t('selNone')} {t('selFrom')}</p>
        {L.lines.map((x, i) => {
          const r = L.id + ':' + i, u = usedOf(r), a = r2(x.q - u)
          return (
            <div className="st" key={i}>
              <b><bdi>{x.n ?? i + 1} · {x.d}</bdi></b>
              <b className="soft">{t('left')} <bdi dir="ltr">{qn(a)}</bdi></b>
              <TextInput type="number" min={0} max={a} step="any" placeholder={t('selQ')} aria-label={t('selQ') + ' : ' + x.d} disabled={a <= 0}
                value={ui.pick[r] ?? ''} onChange={e => { const p = { ...ui.pick }; if (+e.target.value > 0) p[r] = +e.target.value; else delete p[r]; setUI({ pick: p }) }} />
              <Meter pct={x.q ? Math.min(100, (u / x.q) * 100) : 0} />
              <small>{t('bought')} <bdi dir="ltr">{qn(x.q)}</bdi> · {t('sold')} <bdi dir="ltr">{qn(u)}</bdi> · {t('costU')} {x.usd ? <><bdi dir="ltr">{nf(x.usd)} USD</bdi> → </> : null}<bdi dir="ltr">{nf(x.cost)}</bdi> {t('da')}</small>
            </div>
          )
        })}
        <SelBar lotId={L.id} />
        <Attached link={'lot:' + L.id} />
        <div className="tools" style={{ marginTop: 18 }}>
          <Button onClick={() => pickAndAttach({ kind: 'main', link: 'lot:' + L.id })}>{t('attach')}</Button>
          <Button variant="danger" onClick={() => (s.sales.length ? say(t('ePur')) : setAskDel(true))}>{t('delPur')}</Button>
        </div>
        <p className="sec" style={{ marginTop: 26 }}>{t('outOf')}</p>
        {s.sales.slice().reverse().map(d => <DocItem key={d.id} d={d} cur={false} />)}
        {!s.sales.length && <p className="soft">{t('noSale')}</p>}
      </div>
      {dlg && <LotDialog onClose={() => setDlg(false)} />}
      {askDel && (
        <ConfirmationDialog title={t('delPur') + ' : ' + L.num} confirmButtonContent={t('yesDel')} cancelButtonContent={t('no')} confirmButtonType="danger"
          onClose={g => { setAskDel(false); if (g === 'confirm') deleteLot(L.id).then(() => setUI({ lot: null })) }}>
          <bdi>{L.supplier}</bdi>
        </ConfirmationDialog>
      )}
    </div>
  )
}
