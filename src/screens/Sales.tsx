import { useState } from 'react'
import { Banner, Button, ConfirmationDialog } from '@primer/react'
import { calc, dmy, type Doc } from '../lib/core'
import { blank, clientOf, docOf, getData, lotStats, say, setDraft, setPaid, setUI, setVoid, t, useStore } from '../lib/store'
import { Money, PaperFit, PaperLangSwitch, Status, printNode } from '../components/ui'
import { Paper } from '../components/Paper'
import { Attached, pickAndAttach } from './Documents'

export function DocItem({ d, cur }: { d: Doc; cur: boolean }) {
  const st = getData().settings.st, c = d.cSnap || clientOf(d.client)
  return (
    <button className={'it' + (d.void ? ' void' : '')} aria-current={cur ? 'true' : undefined} onClick={() => setUI({ sel: d.id, route: 'ventes' })}>
      <span className="a"><b><bdi>{c?.name}</bdi></b><b><Money v={calc(d, st).total * (d.type === 'AV' ? -1 : 1)} /></b></span>
      <span className="b"><small><bdi dir="ltr">{d.num} · {dmy(d.date)}</bdi></small><Status paid={d.paid} voided={d.void} type={d.type} /></span>
    </button>
  )
}

export function Sales() {
  const { data, ui } = useStore()
  const [askVoid, setAskVoid] = useState(false)
  const [open, setOpen] = useState(false)
  const q = ui.q.toLowerCase().trim(), f = ui.filter
  const list = data.docs
    .map((d, i) => [d, i] as const)
    .filter(([d]) => {
      const c = d.cSnap || clientOf(d.client)
      return (f === 'all' || (f === 'un' ? !d.void && !d.paid && d.type === 'FA' : d.type === f)) && (!q || [d.num, c?.name, c?.nif, dmy(d.date)].join(' ').toLowerCase().includes(q))
    })
    .sort((a, b) => b[0].date.localeCompare(a[0].date) || b[1] - a[1])
    .map(([d]) => d)
  const d = docOf(ui.sel) || data.docs.at(-1)
  const w = data.lots.filter(L => lotStats(L).pct < 100).length

  if (!data.docs.length)
    return (
      <div className="pad">
        <Banner title={t('docs')} hideTitle description={t('noSales')} primaryAction={<Button onClick={() => { if (!data.draft) setDraft(blank()); setUI({ route: 'nouveau' }) }}>{t('neu')}</Button>} />
      </div>
    )

  const fromDoc = (type: 'FA' | 'AV') => {
    if (!d) return
    setDraft({ ...blank(type), client: d.client, pay: d.pay, rem: d.rem, x: type === 'FA' ? { ...d.x } : {}, of: type === 'AV' ? d.num : undefined, lines: d.lines.map(l => ({ ...l })) }, true)
    setUI({ route: 'nouveau' })
  }

  return (
    <div className={'split docs' + (open ? ' open' : '')}>
      <div className="pane">
        {w > 0 && <div className="note"><span><b>{w}</b> {t('stockHint')}</span><Button size="small" onClick={() => setUI({ route: 'factures' })}>{t('see')}</Button></div>}
        <div className="chips">
          {([['all', 'all'], ['un', 'un'], ['FA', 'fFA'], ['AV', 'fAV']] as const).map(([k, l]) => (
            <button key={k} aria-pressed={f === k} onClick={() => setUI({ filter: k })}>{t(l)}</button>
          ))}
        </div>
        <div onClick={() => setOpen(true)}>
          {list.map(x => <DocItem key={x.id} d={x} cur={x.id === d?.id} />)}
          {!list.length && <p className="soft" style={{ padding: '12px 8px' }}>{t('none')}</p>}
        </div>
      </div>
      {d && (
        <div className="desk">
          <div className="tools">
            <Button className="back" onClick={() => setOpen(false)}>{t('back')}</Button>
            <Button variant="primary" onClick={() => printNode(<Paper d={d} l={data.settings.dl} num={d.num} voided={d.void} cSnap={d.cSnap} coSnap={d.coSnap} />)}>{t('print')}</Button>
            <PaperLangSwitch />
            {d.type === 'FA' && !d.void && <Button onClick={() => setPaid(d.id, !d.paid)}>{t(d.paid ? 'unpay' : 'pay')}</Button>}
            {d.type === 'FA' && !d.void && <Button onClick={() => fromDoc('AV')}>{t('avoir')}</Button>}
            {d.type === 'FA' && <Button onClick={() => fromDoc('FA')}>{t('dup')}</Button>}
            <Button onClick={() => pickAndAttach({ kind: 'sale', link: 'doc:' + d.id })}>{t('scan')}</Button>
            {d.type === 'FA' && !d.void && <Button variant="danger" onClick={() => (d.paid ? say(t('ePaid')) : setAskVoid(true))}>{t('cancel')}</Button>}
          </div>
          <PaperFit><Paper d={d} l={data.settings.dl} num={d.num} voided={d.void} cSnap={d.cSnap} coSnap={d.coSnap} /></PaperFit>
          <p className="soft" style={{ marginTop: 8 }}>{t('printHint')}</p>
          <Attached link={'doc:' + d.id} />
        </div>
      )}
      {askVoid && d && (
        <ConfirmationDialog
          title={<>{t('askVoid')} <bdi dir="ltr">{d.num}</bdi></>}
          confirmButtonContent={t('yesVoid')}
          cancelButtonContent={t('no')}
          confirmButtonType="danger"
          onClose={g => { setAskVoid(false); if (g === 'confirm') setVoid(d.id) }}
        >
          {t('askVoid2')}
        </ConfirmationDialog>
      )}
    </div>
  )
}
