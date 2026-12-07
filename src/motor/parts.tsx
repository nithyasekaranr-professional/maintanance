import { useState, type ReactNode } from 'react'
import { Badge, Drawer, Stat } from '../components/ui'
import { pct, rs, rsFull } from '../lib/metrics'
import { cost, dateText, type G, type Job } from './model'
import { billDate, checkOf, RESULT_TEXT, RESULT_TONE, srcName } from './recon'

export const days = (d: number | null) => (d === null ? 'not recorded' : `${Math.round(d)} day${Math.round(d) === 1 ? '' : 's'}`)
export const amt = (j: Job) => (j.amount === null ? <span className="sub">{j.note ?? 'not entered'}</span> : j.amount === 0 ? <span className="sub">no charge</span> : rsFull(j.amount))

export function StatusBadge({ j }: { j: Job }) {
  if (j.status === 'In progress') return <Badge tone="amber">in progress</Badge>
  if (j.status === 'Could not be repaired') return <Badge tone="red">not repaired</Badge>
  return null
}

/** Table of jobs; click a line to open its details. */
export function JobsTable({ jobs, showDate = true, max }: { jobs: Job[]; showDate?: boolean; max?: number }) {
  const [sel, setSel] = useState<Job | null>(null)
  const list = max ? jobs.slice(0, max) : jobs
  return (
    <>
      <div className="mo-scroll"><table className="mo-tbl">
        <thead><tr>{showDate && <th>Sent</th>}<th>Machine</th><th>Motor</th><th>Fault</th><th>Vendor</th><th className="r">Days</th><th className="r">Amount</th></tr></thead>
        <tbody>
          {list.map((j, i) => (
            <tr key={i} className="mo-click" onClick={() => setSel(j)}>
              {showDate && <td className="whitespace-nowrap">{dateText(j.sent)}</td>}
              <td>{j.machine}</td><td>{j.motor} <StatusBadge j={j} />{j.reservice && <Badge tone="orange">re-service</Badge>}</td><td>{j.fault}</td><td>{j.vendor}</td>
              <td className="r">{j.lead ?? '-'}</td><td className="r">{amt(j)}</td>
            </tr>))}
          {!list.length && <tr><td colSpan={7} className="sub">No jobs.</td></tr>}
        </tbody>
      </table></div>
      <JobDrawer job={sel} onClose={() => setSel(null)} />
    </>
  )
}

export function JobDrawer({ job, onClose }: { job: Job | null; onClose: () => void }) {
  if (!job) return null
  const chk = checkOf(job)
  return (
    <Drawer open onClose={onClose} title={`${job.machine} · ${job.motor}`} subtitle={`${job.year} · register line ${job.gate || 'no gate pass'}`}
      badges={<><Badge tone="blue">{job.fault}</Badge><Badge tone="gray">{job.type}</Badge>{job.reservice && <Badge tone="orange">re-service</Badge>}{job.status !== 'Received' && <Badge tone={job.status === 'In progress' ? 'amber' : 'red'}>{job.status.toLowerCase()}</Badge>}</>}>
      <div className="grid grid-cols-2 gap-2.5">
        <Stat label="Amount" value={job.amount === null ? (job.note ?? 'not entered') : job.amount === 0 ? 'No charge' : rsFull(job.amount)} />
        <Stat label="Turnaround" value={days(job.lead)} sub={job.lead === null ? 'receiving date missing' : `${dateText(job.sent)} to ${dateText(job.received)}`} />
        <Stat label="Vendor" value={job.vendor} />
        <Stat label="Size" value={job.kw === null ? 'not stated' : `${job.kw} kW`} sub={job.area} />
      </div>
      <dl className="text-sm space-y-2">
        <div><dt className="sub text-xs font-semibold uppercase">Problem written in the register</dt><dd>{job.problem}</dd></div>
        {job.work && <div><dt className="sub text-xs font-semibold uppercase">Work done</dt><dd>{job.work}</dd></div>}
        <div><dt className="sub text-xs font-semibold uppercase">Name plate</dt><dd>{job.plate || '-'}</dd></div>
        <div><dt className="sub text-xs font-semibold uppercase">Job card / invoice no.</dt><dd>{job.jc || '-'}</dd></div>
        <div><dt className="sub text-xs font-semibold uppercase">Place / department</dt><dd>{job.machine} · {job.area}</dd></div>
        {chk && <div><dt className="sub text-xs font-semibold uppercase">Payment in SAP</dt>
          <dd><Badge tone={RESULT_TONE[chk.result]}>{RESULT_TEXT[chk.result]}</Badge>
            {chk.bills.map(b => <div key={b.id} className="mt-1">Paid from <b>{srcName(b.src)}</b> · document {b.doc} · {billDate(b.date)} · {rsFull(b.amount)}<div className="sub text-xs">{b.desc}</div></div>)}</dd></div>}
      </dl>
    </Drawer>
  )
}

/** Grouped table: name, jobs, cost, share, avg, median days. Click a row to see its jobs. */
export function GroupTable({ rows, label, onPick, sel }: { rows: G[]; label: string; onPick?: (g: G) => void; sel?: string | null }) {
  return (
    <div className="mo-scroll"><table className="mo-tbl">
      <thead><tr><th>{label}</th><th className="r">Jobs</th><th className="r">Cost</th><th className="r">Share</th><th className="r">Avg / job</th><th className="r">Median days</th></tr></thead>
      <tbody>
        {rows.map(g => (
          <tr key={g.name} className={onPick ? 'mo-click' : ''} onClick={() => onPick?.(g)} style={sel === g.name ? { background: 'color-mix(in srgb, var(--accent) 14%, transparent)' } : undefined}>
            <td className="font-semibold">{g.name}</td><td className="r">{g.n}</td><td className="r">{rs(g.cost)}</td><td className="r">{pct(g.share)}</td>
            <td className="r">{g.n ? rs(g.avg) : '-'}</td><td className="r">{g.median === null ? '-' : Math.round(g.median)}</td>
          </tr>))}
      </tbody>
    </table></div>
  )
}

export const Caption = ({ children }: { children: ReactNode }) => <p className="text-[13px] mt-2 pt-3 leading-snug" style={{ borderTop: '1px dashed var(--line)' }}>💡 {children}</p>
export { cost }
