import { useEffect } from 'react'
import { Link, NavLink, Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { AppProvider, useApp } from '../theme'
import { MONTHS } from '../lib/metrics'
import { MotorProvider, useMotor } from './context'
import { setShowPrev, useShowPrev } from './prev'
import { CURRENT, type Year } from './model'
import Overview from './pages/Overview'
import Faults from './pages/Faults'
import Machines from './pages/Machines'
import Vendors from './pages/Vendors'
import Months from './pages/Months'
import Insights from './pages/Insights'
import Compare from './pages/Compare'

const LINKS = [['', 'Summary', '◔'], ['/faults', 'Faults', '⚡'], ['/machines', 'Machines', '⛭'], ['/vendors', 'Vendors', '⚒'], ['/months', 'Months', '▤'], ['/insights', 'Insights', '💡']]
const SUBS = /^\/(faults|machines|vendors|months|insights)?$/

function MotorLayout() {
  const { year, base, avail, from, to, setRange } = useMotor()
  const { mode, toggle } = useApp()
  const show = useShowPrev()
  const nav = useNavigate()
  const loc = useLocation()
  const sub = loc.pathname.slice(base.length)
  const isPrev = year !== CURRENT
  useEffect(() => { document.title = `Motor Service Insights - ${year}` }, [year])
  const links = [...LINKS, ...(show && !isPrev ? [['/compare', '2024 · 25 · 26', '⇆']] : [])]
  const yearPath = (y: number) => `${y === CURRENT ? '/motor' : `/motor/${y}`}${SUBS.test(sub) ? sub : ''}`
  const flip = () => {
    if (show) { setShowPrev(false); if (isPrev || sub === '/compare') nav('/motor') }
    else setShowPrev(true)
  }
  const period = avail.length ? `${MONTHS[avail[0] - 1]} - ${MONTHS[avail[avail.length - 1] - 1]} ${year}` : String(year)

  return (
    <div className="min-h-screen pb-24 sm:pb-10">
      <header className={`hero motor ${isPrev ? 'prevyear' : ''} sticky top-0 z-30 text-white overflow-hidden`}>
        <div className="relative z-10 max-w-[1400px] mx-auto px-4 sm:px-6 pt-4 pb-5">
          <div className="flex flex-wrap items-center gap-3 justify-between">
            <div className="flex items-center gap-3">
              <Link to="/" title="Back to the main page" className="w-10 h-10 rounded-xl grid place-items-center text-xl font-black" style={{ background: 'linear-gradient(135deg,#7c4ddb,#26c6b0)' }}>⟳</Link>
              <div>
                <h1 className="font-extrabold text-lg sm:text-xl leading-none">Motor Service Insights</h1>
                <p className="text-xs text-white/70 mt-1">Motor service register · {period}{isPrev && <b className="year-tag">{year} data</b>}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button className={`y25-toggle ${show ? 'on' : ''}`} onClick={flip} aria-pressed={show}
                title={show ? 'Hide all 2024 and 2025 data' : 'Show the 2024 and 2025 data: compare with 2026 and view each year on its own'}>
                <span className="dot" />2024 &amp; 2025 data {show ? 'ON' : 'OFF'}
              </button>
              {show && (
                <div className="year-seg" role="group" aria-label="Year">
                  {[2026, 2025, 2024].map(y => <Link key={y} to={yearPath(y)} className={year === y ? 'on' : ''}>{y}</Link>)}
                </div>)}
              <label className="text-xs text-white/70 hidden sm:block">Months</label>
              <select className="sel" aria-label="From month" value={from} onChange={e => setRange(+e.target.value, to)}>{avail.map(m => <option key={m} value={m}>{MONTHS[m - 1]}</option>)}</select>
              <span className="text-white/60">→</span>
              <select className="sel" aria-label="To month" value={to} onChange={e => setRange(from, +e.target.value)}>{avail.map(m => <option key={m} value={m}>{MONTHS[m - 1]}</option>)}</select>
              <Link to="/" className="dept-switch" title="Back to the main page">⇄ Main page</Link>
              <button className="sel cursor-pointer" onClick={toggle} aria-label="Toggle theme">{mode === 'dark' ? '☀ Light' : '☾ Dark'}</button>
            </div>
          </div>
          <nav className="hidden sm:flex flex-wrap gap-1.5 mt-4">
            {links.map(([p, l, ic]) => (
              <NavLink key={p} to={p === '/compare' ? '/motor/compare' : `${base}${p}`} end={p === ''} className={({ isActive }) => `px-4 py-2 rounded-xl text-sm font-bold transition ${isActive ? 'bg-white text-[#3b1d7a] shadow-lg' : 'text-white/80 hover:bg-white/10'} ${p === '/compare' ? 'nav-compare' : ''}`}>{ic} {l}</NavLink>))}
          </nav>
        </div>
      </header>
      <main className="max-w-[1400px] mx-auto px-3 sm:px-6 mt-5"><Outlet /></main>
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-40 grid card !rounded-none !rounded-t-2xl p-1.5" style={{ gridTemplateColumns: `repeat(${links.length}, minmax(0, 1fr))` }}>
        {links.map(([p, l, ic]) => (
          <NavLink key={p} to={p === '/compare' ? '/motor/compare' : `${base}${p}`} end={p === ''} className={({ isActive }) => `text-center py-2 rounded-xl text-[10px] font-bold ${isActive ? 'bg-[var(--accent)] text-white' : 'sub'}`}><div className="text-base">{ic}</div>{p === '/compare' ? 'Compare' : l}</NavLink>))}
      </nav>
    </div>
  )
}

function MotorYear({ year }: { year: Year }) {
  const show = useShowPrev()
  if (year !== CURRENT && !show) return <Navigate to="/motor" replace />
  const isPrev = year !== CURRENT
  return (
    <MotorProvider key={year} year={year}>
      <Routes>
        <Route element={<MotorLayout />}>
          <Route index element={<Overview />} />
          <Route path="faults" element={<Faults />} />
          <Route path="machines" element={<Machines />} />
          <Route path="vendors" element={<Vendors />} />
          <Route path="months" element={<Months />} />
          <Route path="insights" element={<Insights />} />
          {!isPrev && show && <Route path="compare" element={<Compare />} />}
          <Route path="*" element={<Navigate to={isPrev ? `/motor/${year}` : '/motor'} replace />} />
        </Route>
      </Routes>
    </MotorProvider>
  )
}

/**
 * /motor/... = 2026, /motor/2025/... and /motor/2024/... only while the "2024 & 2025 data" option is on.
 * main.tsx mounts the previous years on their own routes (motor/2025/*, motor/2024/*) and passes `year`, because
 * the department route ":dept/2025/*" would otherwise win for /motor/2025 and send the user to the main page.
 */
export default function MotorRoute({ year = CURRENT }: { year?: Year }) {
  return (
    <AppProvider key="motor">
      <MotorYear year={year} />
    </AppProvider>
  )
}
