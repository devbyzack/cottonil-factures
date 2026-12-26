import { useEffect, useState } from 'react'
import { Button, ConfirmationDialog, Label } from '@primer/react'
import { UploadIcon } from '@primer/octicons-react'
import { dmy, nf, today, uid, type FileMeta } from '../lib/core'
import { clientOf, deleteFileMeta, docOf, lotOf, say, saveFileMeta, setUI, t, useStore } from '../lib/store'
import { storage } from '../lib/storage'
import { Fld, Sel } from '../components/ui'

const sz = (n: number) => (n >= 1e6 ? nf(n / 1e6, 1) + ' Mo' : nf(Math.max(1, n / 1e3), 0) + ' Ko')
const mime = (name: string, type: string) => type || (/\.pdf$/i.test(name) ? 'application/pdf' : /\.png$/i.test(name) ? 'image/png' : /\.(jpe?g)$/i.test(name) ? 'image/jpeg' : /\.webp$/i.test(name) ? 'image/webp' : '')
const KIND = { main: 'kMain', sale: 'kSale', other: 'kOther' } as const

export function linkName(k: string) {
  const [a, id] = (k || '').split(':')
  if (a === 'lot') { const L = lotOf(id); return L ? t('kMain') + ' ' + L.num : '' }
  if (a === 'doc') { const d = docOf(id); return d ? d.num + ' · ' + ((d.cSnap || clientOf(d.client))?.name || '') : '' }
  return ''
}

export async function addFiles(files: { name: string; type: string; bytes: Uint8Array }[], o: { kind?: FileMeta['kind']; link?: string } = {}) {
  const ok = files.map(f => ({ ...f, type: mime(f.name, f.type) })).filter(f => f.type === 'application/pdf' || f.type.startsWith('image/'))
  if (!ok.length) return say(t('badType'))
  const st = await storage
  let last = ''
  for (const f of ok) {
    const id = uid('F')
    await st.putFile(id, f.bytes)
    await saveFileMeta({ id, name: f.name || 'scan-' + today() + '.jpg', type: f.type, size: f.bytes.length, kind: o.kind || 'other', link: o.link || '', note: '', at: new Date().toISOString() })
    last = id
  }
  setUI({ fsel: last })
  say(t('added'))
}

export async function pickAndAttach(o: { kind?: FileMeta['kind']; link?: string } = {}) {
  const f = await (await storage).pickFile(['pdf', 'png', 'jpg', 'jpeg', 'webp'])
  if (f) await addFiles([{ ...f, type: '' }], o)
}

export function Attached({ link }: { link: string }) {
  const { data } = useStore()
  const fs = data.files.filter(f => f.link === link)
  if (!fs.length) return null
  return (
    <>
      <p className="sec" style={{ marginTop: 18 }}>{t('attached')}</p>
      <div className="tools">{fs.map(f => <Button key={f.id} size="small" onClick={() => setUI({ fsel: f.id, fkind: 'all', route: 'documents' })}><bdi>{f.name}</bdi></Button>)}</div>
    </>
  )
}

function Preview({ f }: { f: FileMeta }) {
  const [url, setUrl] = useState<string | null | undefined>(undefined)
  useEffect(() => {
    let u: string | null = null, live = true
    storage.then(s => s.getFile(f.id)).then(b => {
      if (!live) return
      if (!b) return setUrl(null)
      u = URL.createObjectURL(new Blob([b as BlobPart], { type: f.type }))
      setUrl(u)
    })
    return () => { live = false; if (u) URL.revokeObjectURL(u) }
  }, [f.id, f.type])
  if (url === undefined) return null
  if (!url) return <p className="soft">{t('noPrev')}</p>
  return <div className="pv">{f.type.startsWith('image/') ? <img src={url} alt={f.name} /> : <object data={url} type="application/pdf" aria-label={f.name}><p className="soft">{t('noPrev')}</p></object>}</div>
}

export function Documents() {
  const { data, ui } = useStore()
  const [over, setOver] = useState(false)
  const [open, setOpen] = useState(false)
  const [askDel, setAskDel] = useState(false)
  const ls = data.files.filter(f => ui.fkind === 'all' || f.kind === ui.fkind)
  const f = data.files.find(x => x.id === ui.fsel) || ls[0] || null
  const links: [string, string][] = [['', t('noLink')], ...data.lots.map(L => ['lot:' + L.id, t('kMain') + ' ' + L.num] as [string, string]), ...data.docs.slice().sort((a, b) => b.date.localeCompare(a.date)).map(d => ['doc:' + d.id, linkName('doc:' + d.id)] as [string, string])]
  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault()
    setOver(false)
    const fs = await Promise.all([...e.dataTransfer.files].map(async x => ({ name: x.name, type: x.type, bytes: new Uint8Array(await x.arrayBuffer()) })))
    await addFiles(fs)
    setOpen(true)
  }
  const save = (p: Partial<FileMeta>) => f && saveFileMeta({ ...f, ...p })
  const download = async () => {
    if (!f) return
    const b = await (await storage).getFile(f.id)
    if (!b) return say(t('noPrev'))
    await (await storage).saveAs(f.name, b, f.name.split('.').pop() || 'pdf')
  }
  return (
    <div className={'split files' + (open ? ' open' : '')}>
      <div className="pane">
        <div className={'drop' + (over ? ' on' : '')} onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={onDrop}>
          <UploadIcon size={32} />
          <div className="tools" style={{ justifyContent: 'center', margin: '8px 0 6px' }}>
            <Button variant="primary" onClick={() => pickAndAttach().then(() => setOpen(true))}>{t('upl')}</Button>
          </div>
          <p className="soft" style={{ margin: '0 auto' }}>{t('dropT')}</p>
        </div>
        <p className="soft" style={{ margin: '10px 0 14px' }}>{t('scanNote')}</p>
        <div className="chips">
          {([['all', 'kAll'], ['main', 'kMain'], ['sale', 'kSale'], ['other', 'kOther']] as const).map(([k, l]) => <button key={k} aria-pressed={ui.fkind === k} onClick={() => setUI({ fkind: k })}>{t(l)}</button>)}
        </div>
        {ls.map(x => (
          <button key={x.id} className="it" aria-current={f && x.id === f.id ? 'true' : undefined} onClick={() => { setUI({ fsel: x.id }); setOpen(true) }}>
            <span className="a"><b style={{ wordBreak: 'break-all' }}><bdi>{x.name}</bdi></b><small>{x.type === 'application/pdf' ? 'PDF' : 'Image'} · {sz(x.size)}</small></span>
            <span className="b"><small><bdi>{linkName(x.link) || t('noLink')}</bdi></small><Label variant={x.kind === 'main' ? 'accent' : x.kind === 'sale' ? 'success' : 'secondary'}>{t(KIND[x.kind])}</Label></span>
          </button>
        ))}
        {!ls.length && <p className="soft" style={{ padding: '12px 8px' }}>{t('noDocs')}</p>}
      </div>
      <div className="desk">
        {f ? (
          <>
            <div className="tools">
              <Button className="back" onClick={() => setOpen(false)}>{t('back')}</Button>
              <Button onClick={download}>{t('down')}</Button>
              <Button variant="danger" onClick={() => setAskDel(true)}>{t('delPur')}</Button>
            </div>
            <h2 style={{ fontSize: 18, wordBreak: 'break-all', marginBottom: 2 }}><bdi>{f.name}</bdi></h2>
            <p className="soft">{f.type === 'application/pdf' ? 'PDF' : 'Image'} · {sz(f.size)} · {t('addedOn')} {dmy(f.at.slice(0, 10))}</p>
            <div className="grid" style={{ margin: '14px 0' }}>
              <Sel label={t('kindD')} value={f.kind} onChange={v => save({ kind: v as FileMeta['kind'] })} options={[['main', t('kMain')], ['sale', t('kSale')], ['other', t('kOther')]]} />
              <Sel label={t('linkTo')} value={f.link} onChange={v => save({ link: v })} options={links} />
              <NoteField key={f.id} f={f} />
            </div>
            <Preview f={f} />
          </>
        ) : <p className="soft">{t('noDocs')}</p>}
      </div>
      {askDel && f && (
        <ConfirmationDialog title={t('askDelF')} confirmButtonContent={t('yesDel')} cancelButtonContent={t('no')} confirmButtonType="danger"
          onClose={async g => {
            setAskDel(false)
            if (g !== 'confirm') return
            await (await storage).delFile(f.id)
            await deleteFileMeta(f.id)
            setUI({ fsel: null })
          }}>
          <bdi>{f.name}</bdi><br />{t('askDelF2')}
        </ConfirmationDialog>
      )}
    </div>
  )
}

function NoteField({ f }: { f: FileMeta }) {
  const [v, setV] = useState(f.note)
  useEffect(() => {
    if (v === f.note) return
    const h = setTimeout(() => saveFileMeta({ ...f, note: v }), 600)
    return () => clearTimeout(h)
  }, [v, f])
  return <Fld label={t('noteD')} value={v} onChange={setV} />
}
