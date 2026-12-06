// Motor service register: data + every calculation rule. Built by scripts/build_motor.py.
// Separate from the Electrical / Mechanical cost rows, so nothing in the earlier analysis can change.
import raw from './data.json'
import { avg, median, sum } from '../lib/metrics'

export interface Job {
  year: number; month: number
  machine: string; motor: string; plate: string; area: string; type: string; kw: number | null
  problem: string; fault: string; work: string; vendor: string
  sent: string | null; received: string | null; lead: number | null
  gate: string; jc: string
  /** null = no amount in the register (paid elsewhere, or not billed yet) */
  amount: number | null; note: string | null
  status: 'Received' | 'In progress' | 'Could not be repaired'
  reservice: boolean
}

export const ALL = raw as Job[]
export const YEARS = [2026, 2025, 2024] as const
export type Year = (typeof YEARS)[number]
export const CURRENT: Year = 2026
export const jobsOf = (y: number) => ALL.filter(j => j.year === y)
/** months that have at least one line in the year */
export const monthsOf = (y: number) => [...new Set(jobsOf(y).map(j => j.month))].sort((a, b) => a - b)
/** Jan-Oct: the same months in every year (2026 November only has jobs still open) */
export const LIKE_MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

export const cost = (j: Job) => j.amount ?? 0
export const total = (js: Job[]) => sum(js.map(cost))

// ---------- kW bands ----------
export const BANDS = ['Under 1 kW', '1 to 3 kW', '3 to 8 kW', '8 to 25 kW', 'Over 25 kW', 'Not stated'] as const
export const bandOf = (kw: number | null) =>
  kw === null ? 'Not stated' : kw < 1 ? 'Under 1 kW' : kw < 3 ? '1 to 3 kW' : kw <= 8 ? '3 to 8 kW' : kw <= 25 ? '8 to 25 kW' : 'Over 25 kW'

// ---------- grouping ----------
export interface G { name: string; n: number; cost: number; avg: number; share: number; jobs: Job[]; median: number | null }
export function group(js: Job[], key: (j: Job) => string, t = total(js)): G[] {
  const m = new Map<string, Job[]>()
  for (const j of js) { const k = key(j); const a = m.get(k); a ? a.push(j) : m.set(k, [j]) }
  return [...m].map(([name, jobs]) => {
    const c = total(jobs), l = jobs.filter(j => j.lead !== null).map(j => j.lead!)
    return { name, n: jobs.length, cost: c, avg: jobs.length ? c / jobs.length : 0, share: t ? c / t : 0, jobs, median: l.length ? median(l) : null }
  }).sort((a, b) => b.cost - a.cost || b.n - a.n)
}
export const monthlyCost = (js: Job[], months: number[]) => months.map(m => total(js.filter(j => j.month === m)))
export const monthlyCount = (js: Job[], months: number[]) => months.map(m => js.filter(j => j.month === m).length)

// ---------- repeat failures ----------
/** The same machine + motor, written the same way (spaces, case and # ignored). Fans are many units under one name, so they are left out. */
export const unitKey = (j: Job) => `${j.machine}|${j.motor}`.toLowerCase().replace(/[^a-z0-9|]+/g, '')
const isFan = (j: Job) => j.type === 'Fan'

/** true when the name points at one motor (has a machine / motor number such as "Vbs # 2A" or "Vrsg # 12") */
export const isSpecific = (j: Job) => /\d/.test(`${j.machine} ${j.motor}`)
export interface Unit { key: string; machine: string; motor: string; jobs: Job[]; cost: number; times: number; specific: boolean }
/** machine + motor serviced 2+ times in the same year */
export function repeatUnits(js: Job[]): Unit[] {
  const m = new Map<string, Job[]>()
  for (const j of js.filter(x => !isFan(x))) { const k = unitKey(j); const a = m.get(k); a ? a.push(j) : m.set(k, [j]) }
  return [...m].filter(([, a]) => a.length >= 2).map(([key, jobs]) => ({
    key, machine: jobs[0].machine, motor: jobs[0].motor, specific: isSpecific(jobs[0]), jobs: jobs.sort((a, b) => (a.sent ?? '').localeCompare(b.sent ?? '')), cost: total(jobs), times: jobs.length,
  })).sort((a, b) => b.times - a.times || b.cost - a.cost)
}
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5)
/**
 * A "quick return": the same numbered motor (e.g. "Vbs # 2A trolley motor") sent again within 90 days of its earlier visit (same year),
 * or a line the register itself marks as a re-service. Names without a number ("Finishing · Water pump") can be different
 * motors, so they never count here.
 */
export function quickReturns(js: Job[]): Job[] {
  const out = new Set<Job>(js.filter(j => j.reservice))
  for (const u of repeatUnits(js).filter(x => x.specific)) {
    for (let i = 1; i < u.jobs.length; i++) {
      const a = u.jobs[i - 1].sent, b = u.jobs[i].sent
      if (a && b && days(a, b) <= 90) out.add(u.jobs[i])
    }
  }
  return [...out]
}

// ---------- summary ----------
export interface Summary {
  /** avg = cost / motors serviced (received, not paid by another department), so lines billed together on one invoice are shared out */
  n: number; serviced: number; cost: number; avg: number; median: number
  leadN: number; leadMedian: number | null; slow: number
  open: number; failed: number; unbilled: number; free: number
  bearing: number; winding: number; both: number
  quick: number; quickCost: number
  biggest: Job | null
}
export function summarise(js: Job[]): Summary {
  const billed = js.filter(j => (j.amount ?? 0) > 0)
  const serviced = js.filter(j => j.status === 'Received' && j.note !== 'Paid by Mechanical').length
  const leads = js.filter(j => j.lead !== null).map(j => j.lead!)
  const quick = quickReturns(js)
  return {
    n: js.length, serviced, cost: total(js), avg: serviced ? total(js) / serviced : 0, median: billed.length ? median(billed.map(cost)) : 0,
    leadN: leads.length, leadMedian: leads.length ? median(leads) : null, slow: leads.filter(l => l > 30).length,
    open: js.filter(j => j.status === 'In progress').length, failed: js.filter(j => j.status === 'Could not be repaired').length,
    unbilled: js.filter(j => j.amount === null && j.status === 'Received').length, free: js.filter(j => j.amount === 0).length,
    bearing: js.filter(j => j.fault === 'Bearing failure').length, winding: js.filter(j => j.fault === 'Winding failure').length, both: js.filter(j => j.fault === 'Winding + bearing').length,
    quick: quick.length, quickCost: total(quick),
    biggest: js.length ? [...js].sort((a, b) => cost(b) - cost(a))[0] : null,
  }
}

// ---------- vendor price gap ----------
export interface PriceGap { label: string; vendors: { name: string; n: number; avg: number }[]; cheapest: string; saving: number; jobs: number }
/**
 * Like-for-like jobs: same fault + same kW band + same motor type, done by 2+ vendors (each with 2+ billed jobs of that kind).
 * Saving (an estimate, not a promise) = what the dearer vendors' jobs would cost at the cheapest vendor's average.
 */
export function priceGaps(js: Job[]): PriceGap[] {
  const billed = js.filter(j => (j.amount ?? 0) > 0 && j.status === 'Received' && j.fault !== 'Not stated')
  const kinds = group(billed, j => `${j.fault}|${bandOf(j.kw)}|${j.type}`)
  const out: PriceGap[] = []
  for (const k of kinds) {
    const vs = group(k.jobs, j => j.vendor).filter(v => v.n >= 2)
    if (vs.length < 2) continue
    const cheap = [...vs].sort((a, b) => a.avg - b.avg)[0]
    const saving = sum(vs.filter(v => v !== cheap).map(v => Math.max(0, v.avg - cheap.avg) * v.n))
    const [fault, band, type] = k.name.split('|')
    out.push({ label: `${type} · ${band} · ${fault}`, vendors: vs.map(v => ({ name: v.name, n: v.n, avg: v.avg })), cheapest: cheap.name, saving, jobs: sum(vs.map(v => v.n)) })
  }
  return out.sort((a, b) => b.saving - a.saving)
}

// ---------- helper text ----------
export const dateText = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' }) : '-')
export { avg, median, sum }
