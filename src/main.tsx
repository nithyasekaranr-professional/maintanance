import React from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Navigate, Route, Routes, useParams } from 'react-router-dom'
import { AppProvider } from './theme'
import { Layout } from './components/Layout'
import { DEPTS, setDept, type DeptKey } from './departments'
import Landing from './pages/Landing'
import Summary from './pages/Summary'
import Analysis from './pages/Analysis'
import Months from './pages/Months'
import Machines from './pages/Machines'
import Savings from './pages/Savings'
import './index.css'

/** /electrical/... or /mechanical/...: picks the department, then renders the same pages for it. */
function DeptRoute() {
  const { dept: k } = useParams()
  if (!k || !(k in DEPTS)) return <Navigate to="/" replace />
  setDept(k as DeptKey) // before any page of this department renders
  return (
    <AppProvider key={k}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Summary />} />
          <Route path="service" element={<Analysis type="Service" />} />
          <Route path="spare" element={<Analysis type="Spare" />} />
          <Route path="machines" element={<Machines />} />
          <Route path="months" element={<Months />} />
          <Route path="savings" element={<Savings />} />
          <Route path="*" element={<Navigate to="" replace />} />
        </Route>
      </Routes>
    </AppProvider>
  )
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HashRouter>
      <Routes>
        <Route index element={<Landing />} />
        {/* old Electrical-only links keep working */}
        {['service', 'spare', 'machines', 'months', 'savings'].map(p => <Route key={p} path={p} element={<Navigate to={`/electrical/${p}`} replace />} />)}
        <Route path=":dept/*" element={<DeptRoute />} />
      </Routes>
    </HashRouter>
  </React.StrictMode>,
)
