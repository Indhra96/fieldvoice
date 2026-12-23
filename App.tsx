import { useEffect, useState } from 'react'
import {
  Activity,
  ArrowUpRight,
  AudioLines,
  BookOpenText,
  Check,
  ChevronDown,
  Command,
  FileCheck2,
  Gauge,
  LaptopMinimal,
  Menu,
  Mic2,
  Moon,
  Settings2,
  ShieldCheck,
  Sun,
  Wrench,
  X,
} from 'lucide-react'

type Route = 'overview' | 'work-orders' | 'manuals' | 'activity' | 'settings'

const routes: { id: Route; label: string; icon: typeof Gauge }[] = [
  { id: 'overview', label: 'Overview', icon: Gauge },
  { id: 'work-orders', label: 'Work orders', icon: FileCheck2 },
  { id: 'manuals', label: 'Manual library', icon: BookOpenText },
  { id: 'activity', label: 'Activity', icon: Activity },
]

function readRoute(): Route {
  const name = window.location.hash.replace(/^#\/?/, '').split('/')[0]
  return routes.some((item) => item.id === name) || name === 'settings' ? (name as Route) : 'overview'
}

export function App() {
  const [route, setRoute] = useState<Route>(readRoute)
  const [dark, setDark] = useState(() => localStorage.getItem('fieldvoice-theme') === 'dark')
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    const update = () => setRoute(readRoute())
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    localStorage.setItem('fieldvoice-theme', dark ? 'dark' : 'light')
  }, [dark])

  const go = (next: Route) => {
    window.location.hash = `/${next}`
    setMobileOpen(false)
  }

  return (
    <div className="app-shell">
      {mobileOpen && <button className="scrim" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
        <div className="brand-row">
          <div className="brand-mark"><AudioLines size={21} strokeWidth={2.2} /></div>
          <span className="brand-name">fieldvoice<span className="brand-period">.</span></span>
          <button className="icon-button mobile-close" aria-label="Close navigation" onClick={() => setMobileOpen(false)}><X size={18} /></button>
        </div>

        <div className="workspace-switcher">
          <span className="workspace-avatar">N</span>
          <span className="workspace-meta"><strong>Northstar Service</strong><small>Field workspace</small></span>
          <ChevronDown size={15} className="muted-icon" />
        </div>

        <div className="nav-label">WORKSPACE</div>
        <nav className="primary-nav" aria-label="Workspace navigation">
          {routes.map(({ id, label, icon: Icon }) => (
            <button key={id} className={`nav-item ${route === id ? 'active' : ''}`} onClick={() => go(id)} aria-current={route === id ? 'page' : undefined}>
              <Icon size={17} strokeWidth={1.8} /><span>{label}</span>
              {id === 'work-orders' && }
            </button>
          ))}
        </nav>

        <div className="nav-label tools-label">TOOLS</div>
        <button className={`nav-item ${route === 'settings' ? 'active' : ''}`} onClick={() => go('settings')}><Settings2 size={17} strokeWidth={1.8} /><span>Settings</span></button>

        <div className="sidebar-spacer" />
        <div className="privacy-card">
          <div className="privacy-icon"><ShieldCheck size={17} /></div>
          <div><strong>No account required</strong><p>FieldVoice opens directly in your browser.</p></div>
          
        </div>
        <div className="profile-row">
          <span className="profile-avatar">IV</span>
          <span className="profile-meta"><strong>Indhra V</strong><small>Technician</small></span>
          <ChevronDown size={15} className="muted-icon" />
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setMobileOpen(true)}><Menu size={20} /></button>
          <div className="breadcrumbs"><span>Northstar Service</span><span className="crumb-slash">/</span><strong>{routes.find((item) => item.id === route)?.label ?? 'Settings'}</strong></div>
          <div className="top-actions">
            <span className="offline-pill"><span /> Browser workspace</span>
            <button className="icon-button theme-toggle" onClick={() => setDark((value) => !value)} aria-label={`Switch to ${dark ? 'light' : 'dark'} theme`}>{dark ? <Sun size={17} /> : <Moon size={17} />}</button>
            </div>
        </header>

        {route === 'overview' ? <Overview onStart={() => go('work-orders')} /> : <WorkspacePage route={route} />}
      </main>
    </div>
  )
}

function Overview({ onStart }: { onStart: () => void }) {
  return (
    <div className="page-content">
      <div className="page-heading-row">
        <div><div className="eyebrow"><span className="eyebrow-dot" /> TUESDAY, DECEMBER 23</div><h1>Good morning, Indhra<span className="heading-comma">.</span></h1><p className="page-subtitle">Your field workspace is ready when you are.</p></div>
        <div className="quiet-button"><Command size={15} /><span>FIELD WORKSPACE</span></div>
      </div>

      <section className="start-card">
        <div className="start-copy">
          <div className="start-overline"><span className="live-pulse" /> FIELD SESSION</div>
          <h2>Let’s get to work.</h2>
          <p>Start a work order by describing what you’re seeing. FieldVoice will help turn your notes into a clear, structured record.</p>
          <button className="primary-button" onClick={onStart}><FileCheck2 size={16} strokeWidth={2.1} /> View work orders <ArrowUpRight size={15} className="button-arrow" /></button>
          <div className="session-note"><ShieldCheck size={14} /> Start without signing in</div>
        </div>
        <div className="session-visual" aria-hidden="true">
          <div className="visual-orbit orbit-one" /><div className="visual-orbit orbit-two" />
          <div className="visual-center"><Mic2 size={25} strokeWidth={1.6} /></div>
          <div className="visual-wave"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div>
          <div className="visual-caption">READY WHEN YOU ARE</div>
          <div className="visual-chip chip-left"><span className="chip-icon"><Wrench size={13} /></span> Work order</div>
          <div className="visual-chip chip-right"><span className="chip-icon green"><Check size={13} /></span> Service session</div>
        </div>
        <div className="card-corner">01 <span>/</span> 04</div>
      </section>

      <section className="overview-grid">
        <div className="section-heading"><div><h3>Your workspace</h3><p>Everything you need for the next call.</p></div><button className="text-button" onClick={onStart}>Open workspace <ArrowUpRight size={14} /></button></div>
        <div className="workspace-cards">
          <button className="workspace-card" onClick={onStart}><div className="workspace-card-top"><div className="tile-icon mint"><FileCheck2 size={18} /></div><ArrowUpRight size={15} className="card-link" /></div><div className="workspace-card-title">Work orders</div><div className="workspace-card-bottom"><span>No open work orders</span><span className="empty-indicator" /></div></button>
          <button className="workspace-card" onClick={() => { window.location.hash = '/manuals' }}><div className="workspace-card-top"><div className="tile-icon lavender"><BookOpenText size={18} /></div><ArrowUpRight size={15} className="card-link" /></div><div className="workspace-card-title">Manual library</div><div className="workspace-card-bottom"><span>No manuals added yet</span><span className="empty-indicator" /></div></button>
          <button className="workspace-card" onClick={() => { window.location.hash = '/activity' }}><div className="workspace-card-top"><div className="tile-icon peach"><Activity size={18} /></div><ArrowUpRight size={15} className="card-link" /></div><div className="workspace-card-title">Recent activity</div><div className="workspace-card-bottom"><span>Your history will show here</span><span className="empty-indicator" /></div></button>
        </div>
      </section>

      <section className="readiness-row">
        <div className="readiness-main"><div className="readiness-icon"><LaptopMinimal size={17} /></div><div><strong>Designed for the field</strong><p>Keep the tools you need close, even when your hands are busy.</p></div></div>
        <div className="readiness-checks"><span><span className="check-circle"><Check size={11} /></span> Voice-first workflow</span><span><span className="pending-circle"><span /></span> Private by design</span><span><span className="pending-circle"><span /></span> Built for offline use</span></div>
        
      </section>

      <footer className="page-footer"><span><span className="footer-spark">✳</span> Built for the moments you can’t put the tools down.</span><span>FIELDVOICE <span className="footer-version">EARLY ACCESS</span></span></footer>
    </div>
  )
}

function WorkspacePage({ route }: { route: Route }) {
  const content: Record<Exclude<Route, 'overview'>, { title: string; description: string; icon: typeof Search; detail: string }> = {
    'work-orders': { title: 'Work orders', description: 'Your service records, captured in the field.', icon: FileCheck2, detail: 'No work orders have been created in this workspace yet.' },
    manuals: { title: 'Manual library', description: 'Find the right procedure, right where the work happens.', icon: BookOpenText, detail: 'Your library is empty. Add a manual library when document search is introduced.' },
    activity: { title: 'Activity', description: 'A clear trail of your recent field work.', icon: Activity, detail: 'There’s no activity to show yet. Your work order history will appear here as you use FieldVoice.' },
    settings: { title: 'Settings', description: 'Your workspace, your device, your preferences.', icon: Settings2, detail: 'Workspace preferences will be available here as you set up your field kit.' },
  }
  const item = content[route as Exclude<Route, 'overview'>]
  const Icon = item.icon
  return <div className="page-content inner-page"><div className="eyebrow"><span className="eyebrow-dot" /> NORTHSTAR SERVICE</div><h1>{item.title}<span className="heading-comma">.</span></h1><p className="page-subtitle">{item.description}</p><section className="empty-panel"><div className="empty-icon"><Icon size={22} /></div><h2>{route === 'settings' ? 'Your setup is just getting started' : 'A clean slate.'}</h2><p>{item.detail}</p>{route === 'work-orders' && }</section></div>
}
