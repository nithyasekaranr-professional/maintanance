// Manpower vendors: how many members work and what they are paid, per month and per single day.
import { groupBy, sum, type Row } from './metrics'

/** Manpower / labour contract lines (both departments use the same purpose and category names). */
export const isManpower = (r: Row, purpose: string) => r.purpose === purpose || r.category.startsWith('Manpower')

/**
 * Man-days on a line, when the bill says them: unit DAY, or a quantity that is a day count
 * (amount / quantity is a day rate of Rs 700-2,500 and the quantity is not just the amount repeated).
 * A single PU line is a lump sum, so null.
 */
export function lineDays(r: Row): number | null {
  if (r.unit === 'DAY') return r.quantity
  if (!r.quantity || r.quantity === r.amount || (r.unit === 'PU' && Math.abs(r.quantity) === 1)) return null
  const rate = r.amount / r.quantity
  return rate >= 700 && rate <= 2500 ? r.quantity : null
}

/** Lump sums that also pay for materials are never turned into man-days. */
const hasMaterials = (r: Row) => /material/i.test(r.description)

export type DayMode = 'Mon-Sat' | 'All days'
/** Working days in a month: Monday to Saturday (Sundays off), or every calendar day. */
export function workingDays(year: number, month: number, mode: DayMode): number {
  const n = new Date(year, month, 0).getDate()
  if (mode === 'All days') return n
  let d = 0
  for (let i = 1; i <= n; i++) if (new Date(year, month - 1, i).getDay() !== 0) d++
  return d
}

export type Basis = 'Per day' | 'Mixed' | 'Lump sum'
export interface VendorRate { vendor: string; rate: number | null; rateFrom: 'own bills' | 'department average' | null; basis: Basis }
export interface MonthCell { month: number; pay: number; days: number; estDays: number; noDays: number; workDays: number; members: number; payPerDay: number }
export interface VendorManpower extends VendorRate { months: MonthCell[]; pay: number; days: number; estDays: number; noDays: number }

/** Rate per man-day for each vendor from all its bills with a day count; vendors without any use the department average. */
export function vendorRates(all: Row[]): Map<string, VendorRate> {
  const known = all.filter(r => lineDays(r) !== null)
  const dDays = sum(known.map(r => lineDays(r)!)), deptRate = dDays > 0 ? sum(known.map(r => r.amount)) / dDays : null
  const out = new Map<string, VendorRate>()
  for (const [vendor, rs] of groupBy(all, r => r.vendor)) {
    const k = rs.filter(r => lineDays(r) !== null), days = sum(k.map(r => lineDays(r)!))
    const basis: Basis = k.length === rs.length ? 'Per day' : k.length ? 'Mixed' : 'Lump sum'
    out.set(vendor, days > 0 ? { vendor, rate: sum(k.map(r => r.amount)) / days, rateFrom: 'own bills', basis }
      : { vendor, rate: deptRate, rateFrom: deptRate ? 'department average' : null, basis })
  }
  return out
}

/**
 * Per vendor and month (posting month): pay, man-days and the same for a single day.
 * Man-days on lump-sum lines are estimated as amount / rate (kept apart in estDays); lump sums that include
 * materials stay in pay but add no man-days (noDays). Members per day = man-days / working days in the month.
 */
export function manpowerByVendor(rows: Row[], all: Row[], months: number[], year: number, mode: DayMode): VendorManpower[] {
  const rates = vendorRates(all)
  return [...groupBy(rows, r => r.vendor)].map(([vendor, rs]) => {
    const vr = rates.get(vendor)!
    const cells = months.map(month => {
      const m = rs.filter(r => r.month === month)
      let days = 0, estDays = 0, noDays = 0
      for (const r of m) {
        const d = lineDays(r)
        if (d !== null) days += d
        else if (vr.rate && !hasMaterials(r)) estDays += r.amount / vr.rate
        else noDays += r.amount
      }
      const pay = sum(m.map(r => r.amount)), workDays = workingDays(year, month, mode)
      return { month, pay, days, estDays, noDays, workDays, members: (days + estDays) / workDays, payPerDay: pay / workDays }
    })
    return { ...vr, months: cells, pay: sum(cells.map(c => c.pay)), days: sum(cells.map(c => c.days)), estDays: sum(cells.map(c => c.estDays)), noDays: sum(cells.map(c => c.noDays)) }
  }).sort((a, b) => b.pay - a.pay)
}
