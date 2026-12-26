import { useState } from 'react'
import { Button, ConfirmationDialog, IconButton, Select, TextInput } from '@primer/react'
import { PlusIcon, XIcon } from '@primer/octicons-react'
import { nf, qn, r2, type Draft, type Line, type PayMode } from '../lib/core'
import { art, blank, clientIncomplete, clientOf, draft, lack, leftOf, nextNum, setDraft, soon, sug, t, useStore, validate, wantOf } from '../lib/store'
import { Fld, PaperFit, PaperLangSwitch, Sel } from '../components/ui'
import { Paper } from '../components/Paper'
import { ClientDialog } from './Clients'

const freeLine = (): Line => ({ ref: '', d: '', q: 1, p: '', tva: 19 })

export function NewInvoiceActions() {
  const [ask, setAsk] = useState(false)
  return (
    <>
      <Button onClick={() => setDraft({ ...blank(), lines: [freeLine()] }, true)}>{t('clear')}</Button>
      <Button variant="primary" onClick={() => { if (lack(draft()).length) { document.getElementById('lack')?.scrollIntoView({ block: 'center' }); validate() } else setAsk(true) }}>{t('valid')}</Button>
      {ask && (
        <ConfirmationDialog title={t('valid') + ' : ' + nextNum(draft()).num} confirmButtonContent={t('valid')} cancelButtonContent={t('no')} confirmButtonType="primary" onClose={g => { setAsk(false); if (g === 'confirm') validate() }}>
          {t('validNote')}
        </ConfirmationDialog>
      )}
    </>
  )
}

function LackBox({ d, onFix }: { d: Draft; onFix: () => void }) {
  const m = lack(d), w = soon(d), c = clientOf(d.client), fx = c && clientIncomplete(c) ? <Button size="small" style={{ marginTop: 10 }} onClick={onFix}>{t('fix')}</Button> : null
  return (
    <div id="lack">
      {m.length ? <div className="miss"><b>{t('missing')}</b><ul>{m.map((x, i) => <li key={i}>{x}</li>)}</ul>{fx}</div> : <p className="ok">{t('allok')}</p>}
      {w.length > 0 && <div className="warn"><b>{t('soonT')}</b><ul>{w.map((x, i) => <li key={i}>{x}</li>)}</ul>{m.length ? null : fx}</div>}
    </div>
  )
}

export function NewInvoice() {
  const { data } = useStore()
  const [fix, setFix] = useState(false)
  const d = draft(), s = data.settings
  const set = (p: Partial<Draft>) => setDraft({ ...d, ...p })
  const setLine = (i: number, p: Partial<Line>) => set({ lines: d.lines.map((l, j) => (j === i ? { ...l, ...p } : l)) })
  const w = wantOf(d)
  return (
    <div className="split edit">
      <div className="pane">
        <p className="flash">{t('realNote')}</p>
        {d.of && <p className="soft" style={{ marginBottom: 14 }}>{t('ofFA')} <bdi dir="ltr">{d.of}</bdi></p>}
        <p className="sec">{t('head')}</p>
        <div className="grid">
          <Sel label={t('client')} value={d.client} onChange={v => set({ client: v })} options={[['', t('choose')], ...data.clients.map(c => [c.id, c.name] as [string, string])]} />
          <Fld label={t('date')} type="date" value={d.date} onChange={v => set({ date: v })} />
          <Sel label={t('payBy')} value={d.pay} onChange={v => set({ pay: v as PayMode })} options={(['cash', 'cheque', 'transfer', 'card'] as const).map(k => [k, t(k)])} />
          <Fld label={t('due')} type="date" value={d.due} onChange={v => set({ due: v })} />
          {s.fields.filter(f => f.on === 'd').map(f => <Fld key={f.id} label={<bdi>{f.label}</bdi>} value={d.x[f.id] || ''} onChange={v => set({ x: { ...d.x, [f.id]: v } })} />)}
        </div>
        <p className="sec">{t('lines')}</p>
        <div className="ln lh"><span>{t('art')}</span><span>{t('qty')}</span><span>{t('pu')}</span><span>{t('tva')}</span></div>
        {d.lines.map((l, i) => {
          const a = l.ref ? art(l.ref) : undefined, left = l.ref ? leftOf(l.ref) : 0, want = l.ref ? w[l.ref] || 0 : 0
          return (
            <div className="row" key={i}>
              <div className="ln">
                <Select block aria-label={t('art')} value={l.ref} onChange={e => { const v = e.target.value, x = v ? art(v) : undefined; setLine(i, x ? { ref: v, d: x.d, p: sug(x.cost), tva: 19 } : { ref: '', d: '' }) }}>
                  <Select.Option value="">{t('free')}</Select.Option>
                  {data.lots.map(L => (
                    <Select.OptGroup key={L.id} label={L.num + ' · ' + L.supplier}>
                      {L.lines.map((x, j) => <Select.Option key={j} value={L.id + ':' + j}>{`${x.n ?? j + 1} · ${x.d} (${t('left')} ${qn(leftOf(L.id + ':' + j))})`}</Select.Option>)}
                    </Select.OptGroup>
                  ))}
                </Select>
                <TextInput type="number" min={0} step="any" aria-label={t('qty')} value={l.q} onChange={e => setLine(i, { q: e.target.value })} />
                <TextInput type="number" min={0} step="any" aria-label={t('pu')} value={l.p} onChange={e => setLine(i, { p: e.target.value })} />
                <Select aria-label={t('tva')} value={String(l.tva)} onChange={e => setLine(i, { tva: +e.target.value })}>
                  {[19, 9, 0].map(v => <Select.Option key={v} value={String(v)}>{v} %</Select.Option>)}
                </Select>
                <IconButton icon={XIcon} variant="invisible" aria-label={t('del')} onClick={() => set({ lines: d.lines.filter((_, j) => j !== i) })} />
              </div>
              {a ? (
                <p className={'rm' + (want > left ? ' no' : '')}>{t('n')} {a.n} · {t('left')} : <bdi dir="ltr">{qn(left)} → {qn(r2(left - want))}</bdi> · {t('costU')} <bdi dir="ltr">{nf(a.cost)}</bdi></p>
              ) : (
                <TextInput block style={{ marginTop: 6 }} aria-label={t('desc')} placeholder={t('desc')} value={l.d} onChange={e => setLine(i, { d: e.target.value })} />
              )}
            </div>
          )
        })}
        <div className="grid" style={{ marginTop: 12, alignItems: 'end' }}>
          <Button leadingVisual={PlusIcon} onClick={() => set({ lines: [...d.lines, freeLine()] })}>{t('add')}</Button>
          <Fld label={t('rem')} type="number" min={0} step="any" value={d.rem} onChange={v => set({ rem: v })} />
        </div>
        <LackBox d={d} onFix={() => setFix(true)} />
        <p className="soft">{t('validNote')}</p>
      </div>
      <div className="desk">
        <div className="tools"><PaperLangSwitch /></div>
        <PaperFit><Paper d={d} l={s.dl} /></PaperFit>
      </div>
      {fix && <ClientDialog id={d.client} onClose={() => setFix(false)} />}
    </div>
  )
}
