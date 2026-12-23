import { useEffect, useState } from 'react'
import { Activity, AudioLines, BookOpenText, FileCheck2, Gauge, Menu, Moon, Settings2, Sun, TestTube2, X } from 'lucide-react'
import { Dashboard, ActivityPage } from '../features/dashboard/Dashboard'
import { WorkOrders } from '../features/work-orders/WorkOrders'
import { Manuals } from '../features/manuals/Manuals'
import { Settings } from '../features/settings/Settings'
import { EvaluationLab } from '../features/evaluation/EvaluationLab'
import { shippedPacks } from '../packs/defaults'
import { db } from '../data/database'
import type { ConfigPack } from '../domain/schema'

type Route = 'overview' | 'work-orders' | 'manuals' | 'activity' | 'evaluation' | 'settings'
const routes: { id: Route; label: string; icon: typeof Gauge }[] = [
  { id: 'overview', label: 'Overview', icon: Gauge }, { id: 'work-orders', label: 'Work orders', icon: FileCheck2 },
  { id: 'manuals', label: 'Manual library', icon: BookOpenText }, { id: 'activity', label: 'Activity', icon: Activity },
  { id: 'evaluation', label: 'Evaluation lab', icon: TestTube2 }, { id: 'settings', label: 'Settings', icon: Settings2 },
]
function readRoute(): Route {
  const value = window.location.hash.replace(/^#\/?/, '').split('/')[0]
  return routes.some((item) => item.id === value) ? value as Route : 'overview'
}
function readPack(): ConfigPack {
  try {
    const id = localStorage.getItem('fieldvoice-pack')
    return shippedPacks.find((item) => item.id === id) ?? shippedPacks[0]!
  } catch { return shippedPacks[0]! }
}

export function App() {
  const [route, setRoute] = useState<Route>(readRoute)
  const [dark, setDark] = useState(() => localStorage.getItem('fieldvoice-theme') === 'dark')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [pack, setPack] = useState<ConfigPack>(readPack)
  const [manualQuery, setManualQuery] = useState('')
  useEffect(() => {
    const id = localStorage.getItem('fieldvoice-pack')
    if (!id || shippedPacks.some((item) => item.id === id)) return
    void db.packs.get(id).then((saved) => { if (saved) setPack(saved) })
  }, [])
  useEffect(() => { const update = () => setRoute(readRoute()); window.addEventListener('hashchange', update); return () => window.removeEventListener('hashchange', update) }, [])
  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light'; localStorage.setItem('fieldvoice-theme', dark ? 'dark' : 'light') }, [dark])
  const go = (next: Route) => { window.history.pushState(null, '', `#/${next}`); setRoute(next); setMobileOpen(false) }
  const activatePack = (value: ConfigPack) => { setPack(value); localStorage.setItem('fieldvoice-pack', value.id) }
  return <div className="app-shell">
    {mobileOpen && <button className="scrim" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
    <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
      <div className="brand-row"><div className="brand-mark"><AudioLines size={21} /></div><span className="brand-name">fieldvoice<span className="brand-period">.</span></span><button className="icon-button mobile-close" aria-label="Close navigation" onClick={() => setMobileOpen(false)}><X size={18} /></button></div>
      <div className="workspace-switcher"><span className="workspace-avatar">N</span><span className="workspace-meta"><strong>Northstar Service</strong><small>{pack.name}</small></span></div>
      <div className="nav-label">WORKSPACE</div><nav className="primary-nav" aria-label="Workspace navigation">{routes.slice(0, 5).map(({ id, label, icon: Icon }) => <button key={id} className={`nav-item ${route === id ? 'active' : ''}`} onClick={() => go(id)} aria-current={route === id ? 'page' : undefined}><Icon size={17} /><span>{label}</span></button>)}</nav>
      <div className="nav-label tools-label">TOOLS</div><button className={`nav-item ${route === 'settings' ? 'active' : ''}`} onClick={() => go('settings')}><Settings2 size={17} /><span>Settings</span></button>
      <div className="sidebar-spacer" /><div className="privacy-card"><div className="brand-mark"><AudioLines size={17} /></div><div><strong>Private by design</strong><p>Records stay in this browser.</p></div></div>
    </aside>
    <main className="main-area"><header className="topbar"><button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setMobileOpen(true)}><Menu size={20} /></button><div className="breadcrumbs"><span>Northstar Service</span><span className="crumb-slash">/</span><strong>{routes.find((item) => item.id === route)?.label}</strong></div><div className="top-actions"><span className="offline-pill"><span /> Local workspace</span><button className="icon-button theme-toggle" onClick={() => setDark((value) => !value)} aria-label={`Switch to ${dark ? 'light' : 'dark'} theme`}>{dark ? <Sun size={17} /> : <Moon size={17} />}</button></div></header>
      {route === 'overview' && <Dashboard onStart={() => go('work-orders')} />}
      {route === 'work-orders' && <WorkOrders pack={pack} onSearchManual={(query) => { setManualQuery(query); go('manuals') }} />}
      {route === 'manuals' && <Manuals initialQuery={manualQuery} />}
      {route === 'activity' && <ActivityPage />}
      {route === 'evaluation' && <EvaluationLab pack={pack} />}
      {route === 'settings' && <Settings active={pack} onSelect={activatePack} />}
    </main>
  </div>
}
