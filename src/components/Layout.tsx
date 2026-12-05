import { useEffect } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { useApp } from '../theme'
import { dept } from '../departments'
import { MONTHS } from '../lib/metrics'

const links = [['/', 'Summary', '◔'], ['/service', 'Service', '⚙'], ['/spare', 'Spare', '▣'], ['/machines', 'Machines', '⛭'], ['/months', 'Months', '▤'], ['/savings', 'Savings', '₹']]

export function Layout() {
  const { mode, toggle, from, to, setRange } = useApp()
  useEffect(() => { document.title = `Maintenance Cost Insights - ${dept.name} 2026` }, [])
  const path = (p: string) => `/${dept.key}${p === '/' ? '' : p}`
  return (
    <div className="min-h-screen pb-24 sm:pb-10">
      <header className={`hero ${dept.key === 'mechanical' ? 'mech' : ''} sticky top-0 z-30 text-white overflow-hidden`}>
        <div className="relative z-10 max-w-[1400px] mx-auto px-4 sm:px-6 pt-4 pb-5">
          <div className="flex flex-wrap items-center gap-3 justify-between">
            <div className="flex items-center gap-3">
              <Link to="/" title="Back to department choice" className="w-10 h-10 rounded-xl grid place-items-center text-xl font-black" style={{ background: dept.key === 'mechanical' ? 'linear-gradient(135deg,#9fb1b7,#f2a600)' : 'linear-gradient(135deg,#f47230,#f2a600)' }}>{dept.icon}</Link>
              <div>
                <h1 className="font-extrabold text-lg sm:text-xl leading-none">Maintenance Cost Insights</h1>
                <p className="text-xs text-white/70 mt-1">{dept.name} department · {dept.period}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-white/70 hidden sm:block">Months</label>
              <select className="sel" aria-label="From month" value={from} onChange={e => setRange(+e.target.value, to)}>{dept.months.map(m => <option key={m} value={m}>{MONTHS[m - 1]}</option>)}</select>
              <span className="text-white/60">→</span>
              <select className="sel" aria-label="To month" value={to} onChange={e => setRange(from, +e.target.value)}>{dept.months.map(m => <option key={m} value={m}>{MONTHS[m - 1]}</option>)}</select>
              <Link to="/" className="dept-switch" title="Choose a department">⇄ Departments</Link>
              <button className="sel cursor-pointer" onClick={toggle} aria-label="Toggle theme">{mode === 'dark' ? '☀ Light' : '☾ Dark'}</button>
            </div>
          </div>
          <nav className="hidden sm:flex gap-1.5 mt-4">
            {links.map(([to_, l, ic]) => (
              <NavLink key={to_} to={path(to_)} end={to_ === '/'} className={({ isActive }) => `px-4 py-2 rounded-xl text-sm font-bold transition ${isActive ? 'bg-white text-[#12307a] shadow-lg' : 'text-white/80 hover:bg-white/10'}`}>{ic} {l}</NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="max-w-[1400px] mx-auto px-3 sm:px-6 mt-5"><Outlet /></main>
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-40 grid grid-cols-6 card !rounded-none !rounded-t-2xl p-1.5">
        {links.map(([to_, l, ic]) => (
          <NavLink key={to_} to={path(to_)} end={to_ === '/'} className={({ isActive }) => `text-center py-2 rounded-xl text-xs font-bold ${isActive ? 'bg-[var(--accent)] text-white' : 'sub'}`}><div className="text-base">{ic}</div>{l}</NavLink>
        ))}
      </nav>
    </div>
  )
}
