import { useEffect } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useApp } from '../theme'
import { dept } from '../departments'
import { MONTHS } from '../lib/metrics'
import { setShow2025, useShow2025 } from '../lib/compare'

const LINKS = [['/', 'Summary', '◔'], ['/service', 'Service', '⚙'], ['/spare', 'Spare', '▣'], ['/machines', 'Machines', '⛭'], ['/months', 'Months', '▤'], ['/savings', 'Savings', '₹']]

export function Layout() {
  const { mode, toggle, from, to, setRange } = useApp()
  const show2025 = useShow2025()
  const nav = useNavigate()
  const loc = useLocation()
  const root = `/${dept.key}`                          // 2026 pages
  const in2025 = dept.year !== 2026
  const has2025 = !!dept.prev || in2025                // department with an earlier-year file
  const sub = loc.pathname.slice(dept.base.length)     // e.g. "/spare"
  useEffect(() => { document.title = `Maintenance Cost Insights - ${dept.name} ${dept.year}` }, [])

  const links: string[][] = [
    ...LINKS.filter(([p]) => !(in2025 && p === '/savings')),           // savings is a 2026 plan
    ...(has2025 && show2025 ? [['/compare', '2025 vs 2026', '⇆']] : []),
    ...(dept.key === 'electrical' ? [['/motor', 'Motor service', '⟳']] : []),  // motor service register (own pages)
  ]
  const path = (p: string) => (p === '/compare' ? `${root}/compare` : p === '/motor' ? '/electrical/motor' : `${dept.base}${p === '/' ? '' : p}`)
  // switch year but stay on the same page where it exists in both years
  const yearPath = (y: 2025 | 2026) => {
    const keep = /^\/(service|spare|machines|months)?$/.test(sub) ? sub : ''
    return y === 2026 ? `${root}${keep}` : `${root}/2025${keep}`
  }
  const flip = () => {
    if (show2025) { setShow2025(false); if (in2025 || sub === '/compare') nav(root) }
    else setShow2025(true)
  }

  return (
    <div className="min-h-screen pb-24 sm:pb-10">
      <header className={`hero ${dept.key === 'mechanical' ? 'mech' : ''} ${in2025 ? 'y2025' : ''} sticky top-0 z-30 text-white overflow-hidden`}>
        <div className="relative z-10 max-w-[1400px] mx-auto px-4 sm:px-6 pt-4 pb-5">
          <div className="flex flex-wrap items-center gap-3 justify-between">
            <div className="flex items-center gap-3">
              <Link to="/" title="Back to department choice" className="w-10 h-10 rounded-xl grid place-items-center text-xl font-black" style={{ background: dept.key === 'mechanical' ? 'linear-gradient(135deg,#9fb1b7,#f2a600)' : 'linear-gradient(135deg,#f47230,#f2a600)' }}>{dept.icon}</Link>
              <div>
                <h1 className="font-extrabold text-lg sm:text-xl leading-none">Maintenance Cost Insights</h1>
                <p className="text-xs text-white/70 mt-1">{dept.name} department · {dept.period}{in2025 && <b className="year-tag">2025 data</b>}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {has2025 && (
                <button className={`y25-toggle ${show2025 ? 'on' : ''}`} onClick={flip} aria-pressed={show2025}
                  title={show2025 ? 'Hide all 2025 data' : 'Show the 2025 data: compare with 2026 and view 2025 on its own'}>
                  <span className="dot" />2025 data {show2025 ? 'ON' : 'OFF'}
                </button>)}
              {has2025 && show2025 && (
                <div className="year-seg" role="group" aria-label="Year">
                  <Link to={yearPath(2026)} className={!in2025 ? 'on' : ''}>2026</Link>
                  <Link to={yearPath(2025)} className={in2025 ? 'on' : ''}>2025</Link>
                </div>)}
              <label className="text-xs text-white/70 hidden sm:block">Months</label>
              <select className="sel" aria-label="From month" value={from} onChange={e => setRange(+e.target.value, to)}>{dept.months.map(m => <option key={m} value={m}>{MONTHS[m - 1]}</option>)}</select>
              <span className="text-white/60">→</span>
              <select className="sel" aria-label="To month" value={to} onChange={e => setRange(from, +e.target.value)}>{dept.months.map(m => <option key={m} value={m}>{MONTHS[m - 1]}</option>)}</select>
              <Link to="/" className="dept-switch" title="Choose a department">⇄ Departments</Link>
              <button className="sel cursor-pointer" onClick={toggle} aria-label="Toggle theme">{mode === 'dark' ? '☀ Light' : '☾ Dark'}</button>
            </div>
          </div>
          <nav className="hidden sm:flex flex-wrap gap-1.5 mt-4">
            {links.map(([to_, l, ic]) => (
              <NavLink key={to_} to={path(to_)} end={to_ === '/'} className={({ isActive }) => `px-4 py-2 rounded-xl text-sm font-bold transition ${isActive ? 'bg-white text-[#12307a] shadow-lg' : 'text-white/80 hover:bg-white/10'} ${to_ === '/compare' ? 'nav-compare' : ''}`}>{ic} {l}</NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="max-w-[1400px] mx-auto px-3 sm:px-6 mt-5"><Outlet /></main>
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-40 grid card !rounded-none !rounded-t-2xl p-1.5" style={{ gridTemplateColumns: `repeat(${links.length}, minmax(0, 1fr))` }}>
        {links.map(([to_, l, ic]) => (
          <NavLink key={to_} to={path(to_)} end={to_ === '/'} className={({ isActive }) => `text-center py-2 rounded-xl text-[11px] font-bold ${isActive ? 'bg-[var(--accent)] text-white' : 'sub'}`}><div className="text-base">{ic}</div>{to_ === '/compare' ? '25 vs 26' : to_ === '/motor' ? 'Motors' : l}</NavLink>
        ))}
      </nav>
    </div>
  )
}
