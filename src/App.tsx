import { useEffect } from 'react'
import { Button, NavList, Spinner, TextInput } from '@primer/react'
import { FileIcon, GearIcon, GraphIcon, PackageIcon, PeopleIcon, PlusIcon, NoteIcon, SearchIcon } from '@primer/octicons-react'
import { draft, saveSettings, setDraft, blank, setUI, t, useStore, type Route } from './lib/store'
import { Dashboard } from './screens/Dashboard'
import { Sales } from './screens/Sales'
import { NewInvoice, NewInvoiceActions } from './screens/NewInvoice'
import { Lots, LotsActions } from './screens/Lots'
import { Documents } from './screens/Documents'
import { Clients, ClientsActions } from './screens/Clients'
import { SettingsScreen } from './screens/Settings'

const ROUTES: [Route, string, React.ElementType][] = [
  ['tableau', 'dash', GraphIcon], ['ventes', 'docs', NoteIcon], ['nouveau', 'neu', PlusIcon], ['factures', 'ach', PackageIcon],
  ['documents', 'fdocs', FileIcon], ['clients', 'cli', PeopleIcon], ['reglages', 'reg', GearIcon],
]

const go = (r: Route) => { setUI({ route: r }); window.scrollTo(0, 0) }

export default function App() {
  const { data, ui } = useStore()
  useEffect(() => {
    if (data.settings.co.name) document.title = data.settings.co.name + ' · ' + t('app')
  }, [data.settings.co.name])

  if (ui.error) return <div className="sp"><h1>{t('loadErr')}</h1><p className="soft">{ui.error}</p></div>
  if (!ui.ready) return <div className="sp"><Spinner /><p className="soft">{t('loading')}</p></div>

  const r = ui.route, s = data.settings
  const title = r === 'nouveau' ? t(draft().type) : t(ROUTES.find(x => x[0] === r)![1])
  const head =
    r === 'ventes' ? (
      <>
        <TextInput leadingVisual={SearchIcon} type="search" placeholder={t('search')} aria-label={t('search')} value={ui.q} onChange={e => setUI({ q: e.target.value })} />
        <Button variant="primary" leadingVisual={PlusIcon} onClick={() => { if (!data.draft) setDraft(blank()); go('nouveau') }}>{t('neu')}</Button>
      </>
    ) : r === 'nouveau' ? <NewInvoiceActions /> : r === 'factures' ? <LotsActions /> : r === 'clients' ? <ClientsActions /> : null

  return (
    <>
      <div className="app">
        <aside className="side">
          <div className="co"><bdi>{s.co.name || t('app')}</bdi></div>
          <NavList aria-label={t('app')}>
            {ROUTES.map(([k, l, I]) => (
              <NavList.Item key={k} href={'#' + k} aria-current={k === r ? 'page' : undefined} onClick={e => { e.preventDefault(); go(k) }}>
                <NavList.LeadingVisual><I /></NavList.LeadingVisual>
                {t(l)}
              </NavList.Item>
            ))}
          </NavList>
          <div className="foot">
            <p>{t('note')}</p>
            <Button size="small" lang={s.lang === 'fr' ? 'ar' : 'fr'} onClick={() => saveSettings({ lang: s.lang === 'fr' ? 'ar' : 'fr', ...(s.dl !== 'en' ? { dl: s.lang === 'fr' ? 'ar' : 'fr' } : {}) })}>
              {s.lang === 'fr' ? 'العربية' : 'Français'}
            </Button>
          </div>
        </aside>
        <div className="mw">
          <header className="ph"><h1>{title}</h1><div className="acts">{head}</div></header>
          <main id="main">
            {r === 'tableau' && <Dashboard />}
            {r === 'ventes' && <Sales />}
            {r === 'nouveau' && <NewInvoice />}
            {r === 'factures' && <Lots />}
            {r === 'documents' && <Documents />}
            {r === 'clients' && <Clients />}
            {r === 'reglages' && <SettingsScreen />}
          </main>
        </div>
      </div>
      <div id="toast" role="status" aria-live="polite">{ui.toast}</div>
      <div id="out" />
    </>
  )
}
