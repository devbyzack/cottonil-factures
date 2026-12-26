import { useEffect, useState } from 'react'
import { Banner, Button, ConfirmationDialog } from '@primer/react'
import { COF, calc, csvCell, dmy, nf, uid, type Company, type Field } from '../lib/core'
import { backupNow, clientOf, getData, restoreFrom, say, saveSettings, t, useStore } from '../lib/store'
import { isTauri, storage } from '../lib/storage'
import { Fld, Sel } from '../components/ui'

async function exportCsv(year: string) {
  const d = getData(), st = d.settings.st
  const head = [t('num'), t('date'), 'Type', t('client'), 'NIF', 'RC', 'ART', t('ht'), t('disc'), t('tva'), t('timbre'), t('ttc'), t('payBy'), 'Statut']
  const rows = d.docs.filter(x => !year || String(x.y) === year).sort((a, b) => a.type.localeCompare(b.type) || a.y - b.y || a.n - b.n).map(x => {
    const c = x.cSnap || clientOf(x.client), k = calc(x, st), g = x.type === 'AV' ? -1 : 1
    return [x.num, dmy(x.date), x.type === 'AV' ? t('avS') : t('FA'), c?.name, c?.nif, c?.rc, c?.ai, nf(g * k.ht), nf(g * k.rem), nf(g * k.tva), nf(g * k.timbre), nf(g * k.total), t(x.pay), x.void ? t('voided') : x.type === 'AV' ? '' : x.paid ? t('paid') : t('unpaid')]
  })
  const txt = '\ufeff' + [head, ...rows].map(r => r.map(csvCell).join(';')).join('\r\n')
  const ok = await (await storage).saveAs('ventes-' + (year || 'tout') + '.csv', new TextEncoder().encode(txt), 'csv')
  if (ok) say(t('expDone'))
}

export function SettingsScreen() {
  const { data } = useStore()
  const s = data.settings
  const [co, setCo] = useState<Company>(s.co)
  const [margin, setMargin] = useState(String(s.margin))
  const [st, setSt] = useState(s.st.map(String))
  const [fName, setFName] = useState('')
  const [fOn, setFOn] = useState<'c' | 'd'>('d')
  const [where, setWhere] = useState('')
  const [restore, setRestore] = useState<{ bytes: Uint8Array; path?: string } | null>(null)
  const years = [...new Set(data.docs.map(d => String(d.y)))].sort().reverse()
  const [year, setYear] = useState(years[0] || '')
  useEffect(() => { storage.then(x => x.where()).then(setWhere) }, [])
  const dirty = JSON.stringify(co) !== JSON.stringify(s.co)

  const saveAll = async () => {
    await saveSettings({ co: Object.fromEntries(Object.entries(co).map(([k, v]) => [k, String(v).trim()])) as unknown as Company })
    say(t('saved'))
  }
  const addField = () => {
    if (!fName.trim()) return
    const f: Field = { id: uid('f'), label: fName.trim(), on: fOn }
    saveSettings({ fields: [...s.fields, f] })
    setFName('')
    say(t('saved'))
  }
  const chooseDir = async () => {
    const d = await (await storage).pickDir()
    if (d) { await saveSettings({ backupDir: d, lastBackup: '' }); await backupNow() }
  }
  const pickRestore = async () => {
    const f = await (await storage).pickFile(['sqlite'])
    if (f) setRestore(f)
  }

  return (
    <div className="pad">
      {!s.co.name && <div style={{ marginBottom: 24 }}><Banner title={t('co')} hideTitle description={t('welcome')} /></div>}
      <section>
        <h2>{t('co')}</h2>
        <div className="grid">{COF.map(k => <Fld key={k} label={t(k)} value={co[k]} onChange={v => setCo({ ...co, [k]: v })} />)}</div>
        <Button variant="primary" disabled={!dirty} onClick={saveAll}>{t('saveCo')}</Button>
      </section>
      <section>
        <h2>{t('margin')}</h2>
        <p className="soft">{t('mNote')}</p>
        <div className="grid" style={{ marginTop: 12 }}>
          <Fld label={t('mPct')} type="number" min={0} step="any" value={margin} onChange={v => { setMargin(v); saveSettings({ margin: +v || 0 }) }} />
        </div>
      </section>
      <section>
        <h2>{t('fields')}</h2>
        <p className="soft">{t('fNote')}</p>
        {s.fields.map(f => (
          <div className="ask" key={f.id}>
            <span><b><bdi>{f.label}</bdi></b><br /><small className="soft">{t(f.on === 'c' ? 'onC' : 'onD')}</small></span>
            <Button size="small" onClick={() => saveSettings({ fields: s.fields.filter(x => x.id !== f.id) })}>{t('del')}</Button>
          </div>
        ))}
        <div className="grid" style={{ marginTop: 14, alignItems: 'end' }}>
          <Fld label={t('fName')} value={fName} onChange={setFName} />
          <Sel label={t('kind')} value={fOn} onChange={v => setFOn(v as 'c' | 'd')} options={[['d', t('onD')], ['c', t('onC')]]} />
          <Button variant="primary" disabled={!fName.trim()} onClick={addField}>{t('addF')}</Button>
        </div>
      </section>
      <section>
        <h2>{t('stamp')}</h2>
        <p className="soft">{t('stNote')}</p>
        <div className="grid" style={{ marginTop: 12 }}>
          {st.map((v, i) => <Fld key={i} label={t('s' + (i + 1))} type="number" min={0} step="any" value={v} onChange={x => { const n = [...st]; n[i] = x; setSt(n); saveSettings({ st: n.map(y => +y || 0) as [number, number, number] }) }} />)}
        </div>
      </section>
      <section>
        <h2>{t('bk')}</h2>
        <p className="soft">{isTauri ? t('bkNote') : t('bkBrowser')}</p>
        <div className="grid" style={{ marginTop: 12 }}>
          <div><p className="sec" style={{ marginBottom: 4 }}>{t('bkDir')}</p><p className="soft" style={{ wordBreak: 'break-all' }}>{s.backupDir || t('bkNone')}</p></div>
          <div><p className="sec" style={{ marginBottom: 4 }}>{t('bkLast')}</p><p className="soft">{s.lastBackup ? dmy(s.lastBackup) : t('bkNever')}</p></div>
        </div>
        <div className="tools">
          {isTauri && <Button onClick={chooseDir}>{t('bkChoose')}</Button>}
          <Button variant="primary" onClick={() => backupNow().catch(e => say(t('bkFail') + ' ' + String(e)))}>{t('bkNow')}</Button>
          <Button onClick={pickRestore}>{t('bkRestore')}</Button>
        </div>
        <p className="soft">{t('bkWhere')} : <bdi dir="ltr" style={{ whiteSpace: 'normal', wordBreak: 'break-all' }}>{where}</bdi></p>
      </section>
      <section>
        <h2>{t('exp')}</h2>
        <p className="soft">{t('expNote')}</p>
        <div className="grid" style={{ marginTop: 12, alignItems: 'end' }}>
          <Sel label={t('expYear')} value={year} onChange={setYear} options={[...years.map(y => [y, y] as [string, string]), ['', t('all')]]} />
          <Button variant="primary" onClick={() => exportCsv(year)}>{t('expBtn')}</Button>
        </div>
      </section>
      <section>
        <p className="soft">{t('version')} {__APP_VERSION__}</p>
      </section>
      {restore && (
        <ConfirmationDialog title={t('bkRestoreQ')} confirmButtonContent={t('bkRestoreY')} cancelButtonContent={t('no')} confirmButtonType="danger"
          onClose={async g => { const b = restore; setRestore(null); if (g === 'confirm' && b && (await restoreFrom(b.bytes, b.path))) { setCo(getData().settings.co) } }}>
          {t('bkRestoreN')}
        </ConfirmationDialog>
      )}
    </div>
  )
}
