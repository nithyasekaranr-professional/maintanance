import { useMemo, useState } from 'react'
import { Card } from '../components/Chart'
import { Stat } from '../components/ui'
import { rs, rsFull } from '../lib/metrics'
import { useApp } from '../theme'
import { JobDrawer } from './parts'
import { billDate, monthText, reconVendors, RESULT_TEXT, srcName, vendorCheck, type JobCheck } from './recon'

const money = (n: number) => rsFull(Math.round(n))
const signed = (n: number) => (n === 0 ? 'Rs 0' : `${n > 0 ? '+' : '-'}${rsFull(Math.abs(Math.round(n)))}`)

/** Why a job differs, in one sentence */
function why(c: JobCheck): string {
  if (c.result === 'missing') return `Sent ${monthText(c.job.sent)}; no bill in the Electrical or Mechanical SAP files. The bill may be pending, or paid from another cost centre.`
  if (c.result === 'wait') return c.job.status === 'In progress' ? 'Job still in progress, so the vendor has not billed.' : `Sent ${monthText(c.job.sent)}, too recent: the vendor has not billed yet.`
  if (c.result === 'diff') { const b = c.bills.reduce((a, x) => a + x.amount, 0); return `SAP bill is ${money(b - (c.job.amount ?? 0))} more than the register (the register amount may be from the quotation).` }
  return ''
}

/** Job lines: when, where, what and purpose, amount and where it was paid. Click a line for the full job. */
function JobLines({ lines }: { lines: JobCheck[] }) {
  const { c: col } = useApp()
  const tone = { ok: col.good, missing: col.bad, wait: col.warn, diff: col.warn, pre: col.sub }
  const [sel, setSel] = useState<JobCheck['job'] | null>(null)
  return (
    <>
      <div className="mo-scroll" style={{ maxHeight: 420 }}><table className="mo-tbl">
        <thead><tr><th>Sent · place / department</th><th>Motor · purpose</th><th>Register · SAP</th></tr></thead>
        <tbody>
          {lines.map((c, i) => (
            <tr key={i} className="mo-click" onClick={() => setSel(c.job)}>
              <td><b>{monthText(c.job.sent)}</b><div>{c.job.machine}</div><div className="sub text-xs">{c.job.area}</div></td>
              <td>{c.job.motor}<div className="sub text-xs">{c.job.kw === null ? 'size not stated' : `${c.job.kw} kW`} · {c.job.type}</div>
                <div className="text-xs mt-0.5">{c.job.fault}{c.job.problem && c.job.problem !== c.job.fault ? <span className="sub"> · {c.job.problem}</span> : null}</div></td>
              <td>
                <b>{c.job.amount === null ? <span className="sub font-normal">{c.job.note ?? '-'}</span> : c.job.amount === 0 ? <span className="sub font-normal">no charge</span> : money(c.job.amount)}</b>
                <div className="mt-0.5 text-xs font-semibold" style={{ color: tone[c.result] }}>{RESULT_TEXT[c.result]}</div>
                {why(c) && <div className="text-xs mt-0.5">{why(c)}</div>}
                {c.bills.length > 0 && <div className="sub text-xs mt-1">{c.bills.map(b => <div key={b.id}><b>{b.src === 'Elec' ? 'Elec' : 'Mech'}</b> · {billDate(b.date)} · {money(b.amount)}</div>)}</div>}
              </td>
            </tr>))}
          {!lines.length && <tr><td colSpan={3} className="sub">No jobs.</td></tr>}
        </tbody>
      </table></div>
      <JobDrawer job={sel} onClose={() => setSel(null)} />
    </>
  )
}

/** Register against the SAP bills (Electrical + Mechanical) for one vendor. Opens from the Vendors page. */
export function VendorRecon({ vendor }: { vendor: string }) {
  const v = useMemo(() => vendorCheck(vendor), [vendor])
  if (!v.lines.length) return null
  const noSap = v.checked.length === 0
  const diffs = [...v.missing, ...v.higher, ...v.wait]

  return (
    <>
      <Card title="Register against SAP" sub={`${v.vendor} · jobs sent from Nov 2024 against SAP bills (Electrical + Mechanical files)`}>
        {noSap ? (
          <p className="text-sm">All {v.lines.length} jobs of this vendor were sent in 2024, before the SAP files start (Jan 2025), so their payment cannot be checked. The register total for them is <b>{money(v.beforeAmt)}</b>.</p>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2.5">
              <Stat label="Register total" value={rs(v.reg)} sub={money(v.reg)} />
              <Stat label="SAP total" value={rs(v.sap)} sub={`Elec ${money(v.elec)} · Mech ${money(v.mech)}`} />
              <Stat label="Difference" value={v.diff === 0 ? 'None' : signed(v.diff)} sub={v.diff === 0 ? 'every rupee matches' : v.diff > 0 ? 'SAP is higher' : 'register is higher'} />
            </div>
            <p className="sub text-xs mt-2">Register = the amount written in the motor service register for this vendor's jobs sent from Nov 2024. SAP = this vendor's bills in the Electrical and Mechanical files (Jan 2025 - Oct 2026). Jobs without a bill are counted in the register only, at the amount the register shows; nothing is estimated.</p>
          </>
        )}
        {v.before.length > 0 && !noSap && <p className="sub text-xs mt-2">{v.before.length} older jobs ({money(v.beforeAmt)}) were sent before Nov 2024 and are not in these figures: SAP starts in Jan 2025.</p>}
      </Card>

      {!noSap && (diffs.length > 0 || v.sapOnly.length > 0) && (
        <Card title="Where the difference is, and why" sub="Jobs and bills that do not match. Click a job for all its details.">
          {diffs.length > 0 && <>
            <div className="text-sm font-semibold mb-1">Jobs in the register ({diffs.length})</div>
            <JobLines lines={diffs} />
          </>}
          {v.sapOnly.length > 0 && <>
            <div className="text-sm font-semibold mt-4 mb-1">SAP bills with no exact job in the register ({v.sapOnly.length})</div>
            <div className="mo-scroll"><table className="mo-tbl">
              <thead><tr><th>Bill</th><th>Bill text · why</th><th className="r">Amount</th></tr></thead>
              <tbody>{v.sapOnly.map(b => <tr key={b.id}><td><b>{billDate(b.date)}</b><div className="sub text-xs">{srcName(b.src)} · doc {b.doc}</div></td><td>{b.desc}<div className="sub text-xs">{b.why}</div></td><td className="r">{money(b.amount)}</td></tr>)}</tbody>
            </table></div>
          </>}
        </Card>
      )}

      <Card title={`Every job of this vendor (${v.lines.length} register lines)`} sub="One line = one motor / fan / pump sent for service (all years) · latest first · place, purpose, register amount and the SAP bill · click a line for the full job">
        <JobLines lines={v.lines} />
      </Card>
    </>
  )
}

/** Small summary of every vendor, for the Vendors page. */
export function ReconSummary({ onPick }: { onPick: (vendor: string) => void }) {
  const { c } = useApp()
  const rows = useMemo(() => reconVendors().filter(v => v.lines.length), [])
  const sum = (f: (v: ReturnType<typeof vendorCheck>) => number) => rows.reduce((a, v) => a + f(v), 0)
  return (
    <Card title="5 · Register against SAP payments, by vendor" sub="Jobs sent from Nov 2024 against the Electrical and Mechanical SAP bills (Jan 2025 - Oct 2026). Click a vendor for its jobs and differences.">
      <div className="mo-scroll"><table className="mo-tbl">
        <thead><tr><th>Vendor</th><th className="r">Register</th><th className="r">SAP: Elec</th><th className="r">SAP: Mech</th><th className="r">SAP total</th><th className="r">Difference</th><th>Result</th></tr></thead>
        <tbody>{rows.map(v => {
          const none = v.checked.length === 0
          const result = none ? 'All jobs from 2024: cannot check' : v.diff === 0 && !v.missing.length && !v.wait.length && !v.higher.length ? 'Fully matched'
            : [v.missing.length && `${v.missing.length} no bill`, v.wait.length && `${v.wait.length} not billed yet`, v.higher.length && `${v.higher.length} bill higher`, v.sapOnly.length && `${v.sapOnly.length} bills not in register`].filter(Boolean).join(' · ')
          return (
            <tr key={v.vendor} className="mo-click" onClick={() => onPick(v.vendor)}>
              <td className="font-semibold">{v.vendor}</td>
              <td className="r">{none ? <span className="sub">{money(v.beforeAmt)} (2024)</span> : money(v.reg)}</td>
              <td className="r">{none ? '-' : money(v.elec)}</td><td className="r">{none ? '-' : money(v.mech)}</td><td className="r">{none ? '-' : money(v.sap)}</td>
              <td className="r" style={{ color: none ? undefined : v.diff === 0 ? undefined : c.warn }}>{none ? '-' : v.diff === 0 ? 'Rs 0' : signed(v.diff)}</td>
              <td>{result}</td>
            </tr>)
        })}
          <tr><td className="font-semibold">All vendors</td><td className="r font-semibold">{money(sum(v => v.reg))}</td><td className="r font-semibold">{money(sum(v => v.elec))}</td><td className="r font-semibold">{money(sum(v => v.mech))}</td><td className="r font-semibold">{money(sum(v => v.sap))}</td><td className="r font-semibold">{signed(sum(v => v.diff))}</td><td /></tr>
        </tbody>
      </table></div>
      <p className="sub text-xs mt-2">Difference = SAP minus register. A minus sign means the register is higher than what SAP shows as paid.</p>
    </Card>
  )
}
