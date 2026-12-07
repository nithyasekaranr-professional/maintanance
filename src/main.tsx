import React from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { AppProvider } from './theme'
import { Layout } from './components/Layout'
import { DEPTS, setDept, type DeptKey } from './departments'
import Landing from './pages/Landing'
import Summary from './pages/Summary'
import Analysis from './pages/Analysis'
import Months from './pages/Months'
import Machines from './pages/Machines'
import Savings from './pages/Savings'
import Compare from './pages/Compare'
import { setShow2025, useShow2025 } from './lib/compare'
import MotorRoute from './motor/MotorApp'
import { setShowPrev } from './motor/prev'
import './index.css'

/**
 * /electrical/... or /mechanical/...: picks the department, then renders the same pages for it.
 * /electrical/2025/... shows the 2025 data with the same pages, and /electrical/compare compares the two years;
 * both exist only while the "2025 data" option is on.
 */
function DeptRoute({ year }: { year?: number }) {
  const { dept: k } = useParams()
  const show2025 = useShow2025()
  if (!k || !(k in DEPTS)) return <Navigate to="/" replace />
  const prev = DEPTS[k as DeptKey].prev
  if (year && !(show2025 && prev?.year === year)) return <Navigate to={`/${k}`} replace />
  setDept(k as DeptKey, year) // before any page of this department renders
  const canCompare = !year && show2025 && !!prev
  return (
    <AppProvider key={`${k}-${year ?? ''}`}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Summary />} />
          <Route path="service" element={<Analysis type="Service" />} />
          <Route path="spare" element={<Analysis type="Spare" />} />
          <Route path="machines" element={<Machines />} />
          <Route path="months" element={<Months />} />
          {!year && <Route path="savings" element={<Savings />} />}
          {canCompare && <Route path="compare" element={<Compare />} />}
          <Route path="*" element={<Navigate to={year ? `/${k}/${year}` : `/${k}`} replace />} />
        </Route>
      </Routes>
    </AppProvider>
  )
}

/** #/motor/... (the first Motor service links) -> #/electrical/motor/..., keeping the page and the query. */
function OldMotorLink() {
  const loc = useLocation()
  return <Navigate to={`/electrical${loc.pathname}${loc.search}`} replace />
}

// a shared link can switch the 2025 option: ...?y25=1 (on) or ?y25=0 (off)
const y25 = /[?&]y25=(\w+)/.exec(location.hash)?.[1]
if (y25) setShow2025(y25 === '1' || y25 === 'on')
// ...and the Motor service 2024 & 2025 option: ?prev=1 / ?prev=0
const motorPrev = /[?&]prev=(\w+)/.exec(location.hash)?.[1]
if (motorPrev) setShowPrev(motorPrev === '1' || motorPrev === 'on')

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HashRouter>
      <Routes>
        <Route index element={<Landing />} />
        {/* old Electrical-only links keep working */}
        {['service', 'spare', 'machines', 'months', 'savings'].map(p => <Route key={p} path={p} element={<Navigate to={`/electrical/${p}`} replace />} />)}
        {/* Motor service register: part of Electrical, with its own pages and data (nothing shared with the cost rows) */}
        <Route path="electrical/motor/2025/*" element={<MotorRoute year={2025} />} />
        <Route path="electrical/motor/2024/*" element={<MotorRoute year={2024} />} />
        <Route path="electrical/motor/*" element={<MotorRoute />} />
        {/* old Motor service links (#/motor/...) keep working */}
        <Route path="motor/*" element={<OldMotorLink />} />
        <Route path=":dept/2025/*" element={<DeptRoute year={2025} />} />
        <Route path=":dept/*" element={<DeptRoute />} />
      </Routes>
    </HashRouter>
  </React.StrictMode>,
)
