// Motor service register vs SAP cost lines (Electrical + Mechanical files). Data built by scripts/build_recon.py.
import raw from './recon.json'
import { MONTHS } from '../lib/metrics'
import { ALL, dateText, type Job } from './model'

export type Result = 'ok' | 'missing' | 'wait' | 'diff' | 'pre'
export interface Bill { id: string; vendor: string; src: 'Elec' | 'Mech'; doc: string; date: string; amount: number; desc: string; kind: 'matched' | 'extra' | 'probable' | 'other'; why: string; jobs: number[] }
interface Raw { sapFrom: string; sapEnd: string; jobs: Record<string, { r: Result; bills: string[] }>; bills: Bill[] }
const D = raw as unknown as Raw
const BILLS = new Map(D.bills.map(b => [b.id, b]))

export const SAP_END = D.sapEnd
export const srcName = (s: 'Elec' | 'Mech') => (s === 'Elec' ? 'Electrical' : 'Mechanical')
/** "15 Feb 25", or "Feb 2025" when the file only has the month */
export const billDate = (d: string) => (d.length === 10 ? dateText(d) : `${MONTHS[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`)
export const monthText = (iso: string | null) => (iso ? `${MONTHS[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}` : '-')

export const RESULT_TEXT: Record<Result, string> = {
  ok: 'Matched', missing: 'No bill found (over 3 months old)', wait: 'Not billed yet', diff: 'Bill is higher than the register', pre: 'Before the SAP files (2024), cannot check',
}
export const RESULT_TONE: Record<Result, 'green' | 'red' | 'amber' | 'gray'> = { ok: 'green', missing: 'red', wait: 'amber', diff: 'amber', pre: 'gray' }

export interface JobCheck { job: Job; result: Result; bills: Bill[] }
const IDX = new Map<Job, number>(ALL.map((j, i) => [j, i]))
export function checkOf(job: Job): JobCheck | null {
  const i = IDX.get(job); const c = i === undefined ? undefined : D.jobs[String(i)]
  return c ? { job, result: c.r, bills: c.bills.map(b => BILLS.get(b)!).filter(Boolean) } : null
}

export interface VendorCheck {
  vendor: string
  /** every register line of the vendor (all years) with its result; lines with no amount and no check are left out of the sums only */
  lines: JobCheck[]
  /** lines that can be compared with SAP (sent from Nov 2024) */
  checked: JobCheck[]
  before: JobCheck[]
  reg: number; elec: number; mech: number; sap: number; diff: number
  matchedReg: number; matchedElec: number; matchedMech: number
  missing: JobCheck[]; wait: JobCheck[]; higher: JobCheck[]
  missingAmt: number; waitAmt: number; higherAmt: number
  sapOnly: Bill[]; sapOnlyAmt: number
  other: Bill[]; otherAmt: number
  beforeAmt: number
}
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const jobAmt = (c: JobCheck) => c.job.amount ?? 0

export function vendorCheck(vendor: string): VendorCheck {
  const lines = ALL.filter(j => j.vendor === vendor).map(checkOf).filter((c): c is JobCheck => !!c)
    .sort((a, b) => (b.job.sent ?? '').localeCompare(a.job.sent ?? ''))
  const checked = lines.filter(c => c.result !== 'pre'), before = lines.filter(c => c.result === 'pre')
  const mine = D.bills.filter(b => b.vendor === vendor)
  const sapBills = mine.filter(b => b.kind !== 'other')
  const of = (r: Result) => checked.filter(c => c.result === r)
  const matched = of('ok')
  const sapOnly = sapBills.filter(b => b.kind === 'extra' || b.kind === 'probable')
  const matchedBills = sapBills.filter(b => b.kind === 'matched')
  const reg = sum(checked.map(jobAmt)), sap = sum(sapBills.map(b => b.amount))
  const other = mine.filter(b => b.kind === 'other')
  return {
    vendor, lines, checked, before, reg, sap, diff: sap - reg,
    elec: sum(sapBills.filter(b => b.src === 'Elec').map(b => b.amount)), mech: sum(sapBills.filter(b => b.src === 'Mech').map(b => b.amount)),
    matchedReg: sum(matched.map(jobAmt)), matchedElec: sum(matchedBills.filter(b => b.src === 'Elec').map(b => b.amount)), matchedMech: sum(matchedBills.filter(b => b.src === 'Mech').map(b => b.amount)),
    missing: of('missing'), wait: of('wait'), higher: of('diff'),
    missingAmt: sum(of('missing').map(jobAmt)), waitAmt: sum(of('wait').map(jobAmt)), higherAmt: sum(of('diff').map(jobAmt)),
    sapOnly, sapOnlyAmt: sum(sapOnly.map(b => b.amount)), other, otherAmt: sum(other.map(b => b.amount)), beforeAmt: sum(before.map(jobAmt)),
  }
}

/** All vendors that have a register line, biggest register amount first. */
export const reconVendors = () => [...new Set(ALL.map(j => j.vendor))].map(vendorCheck).sort((a, b) => (b.reg + b.beforeAmt) - (a.reg + a.beforeAmt))

/** Money of every vendor together, to show each vendor's share (contribution). */
export function totals() {
  const vs = reconVendors()
  return { reg: sum(vs.map(v => v.reg)), sap: sum(vs.map(v => v.sap)) }
}
