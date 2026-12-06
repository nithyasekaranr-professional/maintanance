// Plain sentences for the 2025 vs 2026 details drawer: what changed, why, and what to do.
// Every number is counted from the rows of the two years (same months).
import { groupBy, MONTHS, pct, rs, sum, unitCost, type Row } from './metrics'
import { matchKey } from './compare'
import { savingHint } from './describe'

const tot = (rs_: Row[]) => sum(rs_.map(r => r.amount))
const docs = (rs_: Row[]) => new Set(rs_.filter(r => r.isPurchase === 1).map(r => r.doc)).size
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
const signed = (d: number) => `${d >= 0 ? '+' : '−'}${rs(Math.abs(d))}`

export function explainChange(name: string, kind: string, rA: Row[], rB: Row[], months: number[]): { lines: string[]; action: string } {
  const a = tot(rA), b = tot(rB), d = b - a, nA = docs(rA), nB = docs(rB)
  const lines: string[] = []
  if (!rA.length && !rB.length) return { lines: ['Nothing in the chosen months in either year.'], action: '' }

  // 1. headline
  if (!rA.length) lines.push(`New in 2026: ${rs(b)} over ${plural(nB, 'purchase')}; nothing like it was bought in the same months of 2025.`)
  else if (!rB.length) lines.push(`Bought only in 2025 (${rs(a)}, ${plural(nA, 'purchase')}); nothing in the same months of 2026, which saves ${rs(a)}.`)
  else lines.push(`${rs(a)} in 2025 → ${rs(b)} in 2026: ${d >= 0 ? 'up' : 'down'} ${rs(Math.abs(d))}${Math.abs(a) > 0.5 ? ` (${pct(Math.abs(d / a), 0)})` : ''}.`)

  // 2. more purchases, or dearer purchases?
  if (nA && nB) {
    const avgA = a / nA, avgB = b / nB, vol = (nB - nA) * avgA, price = d - vol
    lines.push(`Purchases ${nA} → ${nB}; average per purchase ${rs(avgA)} → ${rs(avgB)}. ` +
      (Math.abs(d) < 1 ? '' : Math.abs(vol) >= Math.abs(price)
        ? `So the change comes mainly from ${nB > nA ? 'buying more often' : 'buying less often'} (${signed(vol)}), not from price.`
        : `So the change comes mainly from ${avgB > avgA ? 'dearer' : 'cheaper'} purchases (${signed(price)}), not from how often.`))
  }

  // 3. unit price of the same items in both years
  const byItem = (rs_: Row[]) => groupBy(rs_.filter(r => r.realQty > 0), r => `${r.type}|${matchKey(r.item)}`)
  const iA = byItem(rA), iB = byItem(rB)
  const same = [...iA.keys()].filter(k => iB.has(k)).map(k => ({ name: iB.get(k)![0].item, ua: unitCost(iA.get(k)!)!, ub: unitCost(iB.get(k)!)! })).filter(x => x.ua > 0 && x.ub > 0)
  if (same.length === 1) {
    const x = same[0], ch = (x.ub - x.ua) / x.ua
    lines.push(`Unit price of ${x.name}: Rs ${x.ua.toFixed(0)} → Rs ${x.ub.toFixed(0)} (${ch >= 0 ? '+' : '−'}${pct(Math.abs(ch), 0)}).`)
  } else if (same.length > 1) {
    const up = same.filter(x => x.ub > x.ua * 1.1).sort((p, q) => q.ub / q.ua - p.ub / p.ua), down = same.filter(x => x.ub < x.ua * 0.9)
    lines.push(`${plural(same.length, 'item')} were bought with a quantity in both years: ${up.length} cost over 10% more per unit in 2026, ${down.length} over 10% less` +
      (up[0] ? ` (dearest rise: ${up[0].name}, Rs ${up[0].ua.toFixed(0)} → Rs ${up[0].ub.toFixed(0)}).` : '.'))
  }

  // 4. what inside moved most (not for a single item)
  if (kind !== 'Item') {
    const gA = groupBy(rA, r => matchKey(r.item)), gB = groupBy(rB, r => matchKey(r.item))
    const mv = [...new Set([...gA.keys(), ...gB.keys()])].map(k => ({ name: (gB.get(k) ?? gA.get(k))![0].item, d: tot(gB.get(k) ?? []) - tot(gA.get(k) ?? []), isNew: !gA.has(k), gone: !gB.has(k) }))
    const ups = mv.filter(x => x.d > 0).sort((p, q) => q.d - p.d).slice(0, 2), downs = mv.filter(x => x.d < 0).sort((p, q) => p.d - q.d).slice(0, 2)
    if (ups.length) lines.push(`Biggest rises: ${ups.map(x => `${x.name} ${signed(x.d)}${x.isNew ? ' (new)' : ''}`).join('; ')}.`)
    if (downs.length) lines.push(`Biggest drops: ${downs.map(x => `${x.name} ${signed(x.d)}${x.gone ? ' (not bought in 2026)' : ''}`).join('; ')}.`)
    const nNew = mv.filter(x => x.isNew).length, nGone = mv.filter(x => x.gone).length
    if (nNew || nGone) lines.push(`${plural(nNew, 'item')} new in 2026 and ${nGone} bought only in 2025.`)
  }

  // 5. vendors
  if (kind !== 'Vendor') {
    const vA = new Set(rA.map(r => r.vendor.trim().toUpperCase())), vB = new Set(rB.map(r => r.vendor.trim().toUpperCase()))
    const added = [...vB].filter(v => !vA.has(v)), dropped = [...vA].filter(v => !vB.has(v))
    const main = (rs_: Row[]) => [...groupBy(rs_, r => r.vendor)].map(([v, x]) => ({ v, t: tot(x) })).sort((p, q) => q.t - p.t)[0]
    const mA = main(rA), mB = main(rB)
    if (mA && mB) lines.push(`Main vendor: ${mA.v} in 2025, ${mB.v === mA.v ? 'the same in 2026' : `${mB.v} in 2026`}. ${vA.size} → ${vB.size} vendors` +
      (added.length ? `; new in 2026: ${added.slice(0, 3).map(v => (rB.find(r => r.vendor.trim().toUpperCase() === v) ?? rB[0]).vendor).join(', ')}${added.length > 3 ? ` and ${added.length - 3} more` : ''}` : '') +
      (dropped.length ? `; not used in 2026: ${dropped.length}` : '') + '.')
  }

  // 6. month with the biggest swing
  if (kind !== 'Month' && months.length > 1) {
    const sw = months.map(m => ({ m, d: tot(rB.filter(r => r.month === m)) - tot(rA.filter(r => r.month === m)) })).sort((p, q) => Math.abs(q.d) - Math.abs(p.d))[0]
    if (sw && Math.abs(sw.d) > 0) lines.push(`Biggest monthly swing: ${MONTHS[sw.m - 1]} (${signed(sw.d)} vs the same month of 2025).`)
  }

  // 7. one-time spend
  const oneB = tot(rB.filter(r => r.nature === 'One-time')), oneA = tot(rA.filter(r => r.nature === 'One-time'))
  if (oneB > 0.05 * Math.abs(b) || oneA > 0.05 * Math.abs(a)) lines.push(`One-time spend: ${rs(oneA)} in 2025, ${rs(oneB)} in 2026 - this part should not repeat every year.`)

  // action
  const hint = savingHint(name.replace(/^(Service|Spare) · /, ''))
  const vol = nA && nB ? (nB - nA) * (a / nA) : 0
  const oneRise = oneB - oneA
  const action = d > 0 && oneRise > 0.5 * d && kind !== 'Item'
    ? `Most of the rise is one-time spend (${signed(oneRise)}): it should not repeat next year. Judge the regular spend on its own (${signed(d - oneRise)} vs 2025) and check each one-time order was planned.`
    : hint ? `${hint.idea.split(' - ')[0]} (${pct(hint.low, 0)}-${pct(hint.high, 0)} possible): ${hint.why}`
    : !rA.length ? 'New in 2026: check whether this is a one-off (project, breakdown) or a new regular cost, and get a rate agreed if it will repeat.'
      : !rB.length ? 'Not bought this year: confirm the need has really gone (not just billed late) before counting it as a saving.'
        : d <= 0 ? 'Cost came down: note what changed (vendor, rate, fewer failures) and keep it in place.'
          : Math.abs(vol) >= Math.abs(d - vol) ? 'More purchases than last year: look for repeat failures and fix the cause, or buy in planned lots instead of many small orders.'
            : 'Same work at a higher price: ask the vendor for the 2025 rate, get a second quote, and fix a yearly rate for regular items.'
  return { lines, action }
}
