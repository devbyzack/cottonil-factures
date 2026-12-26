import { useEffect, useRef, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { FormControl, Label, SegmentedControl, Select, TextInput } from '@primer/react'
import { nf, type PaperLang } from '../lib/core'
import { saveSettings, t, useStore } from '../lib/store'

export function Fld({ label, value, onChange, type = 'text', id, hint, ...rest }: { label: ReactNode; value: string | number; onChange: (v: string) => void; type?: string; id?: string; hint?: ReactNode; min?: number; step?: string; placeholder?: string; disabled?: boolean }) {
  return (
    <FormControl id={id}>
      <FormControl.Label>{label}</FormControl.Label>
      <TextInput block type={type} value={value ?? ''} onChange={e => onChange(e.target.value)} {...rest} />
      {hint && <FormControl.Caption>{hint}</FormControl.Caption>}
    </FormControl>
  )
}

export function Sel({ label, value, onChange, options, id }: { label: ReactNode; value: string; onChange: (v: string) => void; options: [string, string][]; id?: string }) {
  return (
    <FormControl id={id}>
      <FormControl.Label>{label}</FormControl.Label>
      <Select block value={value} onChange={e => onChange(e.target.value)}>
        {options.map(([k, l]) => <Select.Option key={k} value={k}>{l}</Select.Option>)}
      </Select>
    </FormControl>
  )
}

export const Money = ({ v }: { v: number }) => <><bdi dir="ltr">{nf(v)}</bdi> {t('da')}</>

export function Meter({ pct, tone, big }: { pct: number; tone?: 'p'; big?: boolean }) {
  return <span className={'meter' + (tone ? ' ' + tone : '') + (big ? ' big' : '')} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: Math.max(0, Math.min(100, pct)) + '%' }} /></span>
}

export function Status({ paid, voided, type }: { paid: boolean; voided: boolean; type: string }) {
  if (voided) return <Label variant="secondary">{t('voided')}</Label>
  if (type === 'AV') return <Label variant="accent">{t('avS')}</Label>
  return paid ? <Label variant="success">{t('paid')}</Label> : <Label variant="attention">{t('unpaid')}</Label>
}

export function PaperLangSwitch() {
  const { data } = useStore()
  const L: [PaperLang, string][] = [['fr', 'FR'], ['en', 'EN'], ['ar', 'ع']]
  return (
    <SegmentedControl aria-label={t('paperL')} size="small" onChange={i => saveSettings({ dl: L[i][0] })}>
      {L.map(([k, l]) => <SegmentedControl.Button key={k} selected={data.settings.dl === k}>{l}</SegmentedControl.Button>)}
    </SegmentedControl>
  )
}

export function PaperFit({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const w = ref.current
    if (!w) return
    const fit = () => { const a = w.querySelector<HTMLElement>('.a4'); if (a) a.style.zoom = String(Math.min(1, Math.max(0.3, (w.clientWidth - 4) / 794))) }
    const ro = new ResizeObserver(fit)
    ro.observe(w)
    fit()
    return () => ro.disconnect()
  })
  return <div className="wrap" ref={ref}>{children}</div>
}

export function printNode(node: ReactNode) {
  const out = document.getElementById('out')!
  out.innerHTML = renderToStaticMarkup(<>{node}</>)
  setTimeout(() => window.print(), 50)
}
