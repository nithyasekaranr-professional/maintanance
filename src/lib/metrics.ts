// All calculation rules live here. Department-agnostic: works on any rows with the shared schema.
export interface Row {
  date: string; docDate: string; lagDays: number; month: number; doc: number
  vendor: string; description: string; item: string; machineInFile: string
  mission: string; purpose: string; purposeInFile: string
  quantity: number; unit: string; amount: number
  type: 'Service' | 'Spare'; category: string; subtype: string; verifiedOnline: string
  realQty: number; realQtyAmount: number
  isReturn: number; isPurchase: number; firstTimeItemInDoc: number; firstTimeCategoryInDoc: number
  /** Mechanical only: 'Regular' (order 400029) or 'One-time' (order 400063). Never shown as an object number. */
  nature?: string
}

export interface Agg {
  amount: number; lines: number; purchases: number; qty: number; qtyAmount: number
  unitCost: number | null; docs: number; withQty: number
}

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
export const median = (xs: number[]) => {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
export const avg = (xs: number[]) => (xs.length ? sum(xs) / xs.length : 0)

/** Unit cost = sum(realQtyAmount)/sum(realQty); null (shown "n/a") when quantity is 0. */
export const unitCost = (rows: Row[]): number | null => {
  const q = sum(rows.map(r => r.realQty))
  return q > 0 ? sum(rows.map(r => r.realQtyAmount)) / q : null
}

/** Times bought for items: firstTimeItemInDoc. For categories use mode 'category'. For vendor/mission use 'docs'. */
export type CountMode = 'item' | 'category' | 'docs'
export function aggregate(rows: Row[], mode: CountMode = 'item'): Agg {
  const amount = sum(rows.map(r => r.amount))
  const qty = sum(rows.map(r => r.realQty))
  const qtyAmount = sum(rows.map(r => r.realQtyAmount))
  const docs = new Set(rows.filter(r => r.isPurchase === 1).map(r => r.doc)).size
  const purchases =
    mode === 'item' ? sum(rows.map(r => r.firstTimeItemInDoc))
    : mode === 'category' ? sum(rows.map(r => r.firstTimeCategoryInDoc))
    : docs
  return {
    amount, lines: rows.length, purchases, qty, qtyAmount, docs,
    unitCost: qty > 0 ? qtyAmount / qty : null,
    withQty: rows.filter(r => r.realQty > 0).length,
  }
}

export function groupBy<T>(rows: T[], key: (r: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>()
  for (const r of rows) { const k = key(r); const a = m.get(k); a ? a.push(r) : m.set(k, [r]) }
  return m
}

export interface Group extends Agg { name: string; share: number; rows: Row[] }
/** Individual share of `total` (never cumulative). */
export function groups(rows: Row[], key: (r: Row) => string, mode: CountMode, total?: number): Group[] {
  const t = total ?? sum(rows.map(r => r.amount))
  return [...groupBy(rows, key)].map(([name, rs]) => {
    const a = aggregate(rs, mode)
    return { name, ...a, share: t ? a.amount / t : 0, rows: rs }
  }).sort((a, b) => b.amount - a.amount)
}

export const monthly = (rows: Row[], months: number[]) =>
  months.map(m => sum(rows.filter(r => r.month === m).map(r => r.amount)))

export const isRepeat = (purchases: number) => purchases >= 3

// ---------- Indian money format ----------
const inGroup = (n: number) => {
  const s = Math.round(Math.abs(n)).toString()
  const last3 = s.slice(-3), rest = s.slice(0, -3)
  const g = rest ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last3 : last3
  return (n < 0 ? '-' : '') + g
}
/** Full: Rs 1,25,000 */
export const rsFull = (n: number) => 'Rs ' + inGroup(n)
/** Short: Rs 80.3 L / Rs 1.2 Cr / Rs 12,500 */
export function rs(n: number): string {
  const a = Math.abs(n), sign = n < 0 ? '-' : ''
  if (a >= 1e7) return `${sign}Rs ${(a / 1e7).toFixed(2)} Cr`
  if (a >= 1e5) return `${sign}Rs ${(a / 1e5).toFixed(1)} L`
  return rsFull(n)
}
export const pct = (x: number, d = 1) => `${(x * 100).toFixed(d)}%`
export const unitFmt = (u: number | null) => (u === null ? 'n/a' : rsFull(u).replace(/^Rs -?/, m => m) + (u < 100 ? '' : ''))
export const unitMoney = (u: number | null) =>
  u === null ? 'n/a' : u >= 100 ? rsFull(u) : `Rs ${u.toFixed(2)}`
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// ---------- Indicative vendor rating ----------
export interface Rating { score: number; label: 'Recommended' | 'Keep watching' | 'Review'; parts: { price: number | null; months: number; qty: number; lag: number } }
/**
 * Price: for each item the vendor sold with a real quantity, compare its unit cost with the median unit cost of that
 *  item across vendors (only items with 2+ vendors). Score = share of those items priced at or below 110% of median.
 * Months active: months with activity / months in range.   Real quantity: share of lines with a real quantity.
 * Lag: median billing/posting lag, 15 days or less = 1, 90 days or more = 0 (linear).
 * Weights 40 / 20 / 20 / 20 (price weight is shared out when there is nothing to compare). Recommended >= 70, Keep watching >= 45.
 */
export function rateVendor(vendor: string, all: Row[], nMonths: number, useLag = true): Rating {
  const mine = all.filter(r => r.vendor === vendor)
  const byItem = groupBy(all.filter(r => r.realQty > 0), r => r.item)
  let comparable = 0, good = 0
  for (const [item, rs_] of groupBy(mine.filter(r => r.realQty > 0), r => r.item)) {
    const perVendor = [...groupBy(byItem.get(item) ?? [], r => r.vendor)].map(([, v]) => unitCost(v)!).filter(x => x != null)
    if (perVendor.length < 2) continue
    comparable++
    if (unitCost(rs_)! <= median(perVendor) * 1.1) good++
  }
  const price = comparable ? good / comparable : null
  const months = new Set(mine.map(r => r.month)).size / Math.max(1, nMonths)
  const qty = mine.length ? mine.filter(r => r.realQty > 0).length / mine.length : 0
  const lagMed = median(mine.map(r => r.lagDays))
  const lag = Math.min(1, Math.max(0, (90 - lagMed) / 75))
  const wP = price === null ? 0 : 0.4, wL = useLag ? 0.2 : 0 // no posting dates (2025 data): lag is left out
  const score = 100 * ((price ?? 0) * wP + months * 0.2 + qty * 0.2 + lag * wL) / (wP + 0.4 + wL)
  return { score, label: score >= 70 ? 'Recommended' : score >= 45 ? 'Keep watching' : 'Review', parts: { price, months, qty, lag } }
}
