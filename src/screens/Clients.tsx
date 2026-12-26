import { useState } from 'react'
import { Banner, Button, Dialog, Label } from '@primer/react'
import { PlusIcon } from '@primer/octicons-react'
import { CLF, emptyClient, uid, type Client, type Kind } from '../lib/core'
import { clientOf, say, saveClient, t, useStore } from '../lib/store'
import { Fld, Sel } from '../components/ui'

let openNew: (() => void) | null = null
export function ClientsActions() {
  return <Button variant="primary" leadingVisual={PlusIcon} onClick={() => openNew?.()}>{t('newC')}</Button>
}

export function ClientDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const { data } = useStore()
  const [c, setC] = useState<Client>(() => structuredClone(clientOf(id) || { ...emptyClient(), id: '' }))
  const set = (p: Partial<Client>) => setC({ ...c, ...p })
  const save = async () => {
    const n: Client = { ...c, id: c.id || uid('C'), name: c.name.trim() || '—' }
    for (const k of CLF) if (k !== 'kind') (n as unknown as Record<string, string>)[k] = String(n[k] ?? '').trim()
    await saveClient(n)
    say(t('saved'))
    onClose()
  }
  return (
    <Dialog title={id ? c.name : t('newC')} width="xlarge" onClose={onClose} footerButtons={[{ buttonType: 'default', content: t('no'), onClick: onClose }, { buttonType: 'primary', content: t('save'), onClick: save }]}>
      <div className="grid">
        {CLF.map(k => k === 'kind'
          ? <Sel key={k} label={t('kind')} value={c.kind} onChange={v => set({ kind: v as Kind })} options={[['pro', t('kpro')], ['con', t('kcon')]]} />
          : <Fld key={k} label={k === 'ai' ? t('ai') : t(k)} value={c[k]} onChange={v => set({ [k]: v } as Partial<Client>)} />)}
        {data.settings.fields.filter(f => f.on === 'c').map(f => <Fld key={f.id} label={<bdi>{f.label}</bdi>} value={c.x?.[f.id] || ''} onChange={v => set({ x: { ...c.x, [f.id]: v } })} />)}
      </div>
    </Dialog>
  )
}

export function Clients() {
  const { data } = useStore()
  const [edit, setEdit] = useState<string | null>(null)
  openNew = () => setEdit('')
  return (
    <div className="pad">
      {!data.clients.length ? (
        <Banner title={t('cli')} hideTitle description={t('noClients')} primaryAction={<Button onClick={() => setEdit('')}>{t('newC')}</Button>} />
      ) : (
        <div className="scroll">
          <table className="t">
            <thead><tr><th>{t('name')}</th><th>RC</th><th>NIF</th><th>NIS</th><th>ART</th><th>{t('ndocs')}</th><th /></tr></thead>
            <tbody>
              {data.clients.map(c => (
                <tr key={c.id}>
                  <td><b><bdi>{c.name}</bdi></b><br /><span className="soft"><bdi>{c.adr}</bdi></span></td>
                  {(['rc', 'nif', 'nis', 'ai'] as const).map(k => <td key={k}>{c[k] ? <bdi dir="ltr">{c[k]}</bdi> : c.kind === 'pro' ? <Label variant="attention">?</Label> : null}</td>)}
                  <td>{data.docs.filter(d => d.client === c.id).length}</td>
                  <td><Button size="small" onClick={() => setEdit(c.id)}>{t('edit')}</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {edit !== null && <ClientDialog id={edit} onClose={() => setEdit(null)} />}
    </div>
  )
}
