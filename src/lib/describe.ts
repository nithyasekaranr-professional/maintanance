// Plain-language explanations generated from the data (no hard-coded numbers except the savings-plan hints from the workbook).
import { dept } from '../departments'
import { groups, groupBy, median, MONTHS, pct, rs, sum, avg, type Row } from './metrics'

const IDEA = (prefix: string) => dept.plan.ideas.find(i => i.idea.startsWith(prefix))
/** Savings-plan advice (from the department's savings plan) for a category or purpose name. */
export function savingHint(name: string): { idea: string; why: string; low: number; high: number } | null {
  if (dept.year !== 2026) return null // the savings plan is built on 2026; the 2025 view stays 2025-only
  const h = dept.hints.find(([k]) => k === name); if (!h) return null
  const i = IDEA(h[1]); return i ? { idea: i.idea, why: i.why, low: i.low, high: i.high } : null
}

const top = <T extends { name: string; amount: number }>(g: T[]) => g[0]
const dayDiff = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / 864e5)

/** Why was `month` high (or low) for these rows? Returns short bullet sentences. */
export function whyMonth(all: Row[], month: number, months: number[]): { peak: boolean; lines: string[] } {
  const by = months.map(m => ({ m, v: sum(all.filter(r => r.month === m).map(r => r.amount)) }))
  const active = by.filter(x => x.v !== 0)
  const cur = by.find(x => x.m === month)?.v ?? 0
  const others = active.filter(x => x.m !== month)
  const avgOther = others.length ? avg(others.map(x => x.v)) : 0
  const peak = active.length > 0 && active.every(x => x.v <= cur)
  const rows = all.filter(r => r.month === month)
  if (!rows.length) return { peak: false, lines: ['No bills in this month.'] }
  const lines: string[] = []
  const diff = avgOther ? (cur - avgOther) / Math.abs(avgOther) : 0
  lines.push(avgOther
    ? `${MONTHS[month - 1]} ${peak ? 'is the highest month' : 'cost'} Rs ${rs(cur).replace('Rs ', '')} - ${pct(Math.abs(diff), 0)} ${diff >= 0 ? 'above' : 'below'} the average of the other active months (${rs(avgOther)}).`
    : `${MONTHS[month - 1]} cost ${rs(cur)}.`)
  const items = groups(rows, r => r.item, 'item', cur)
  const t = top(items), tr = t.rows
  const tv = top(groups(tr, r => r.vendor, 'docs')), tm = top(groups(tr, r => r.mission, 'docs')), tp = top(groups(tr, r => r.purpose, 'docs'))
  lines.push(`Biggest driver: "${t.name}" ${rs(t.amount)} (${pct(t.share, 0)} of the month) - from ${tv.name}, for ${tm.name}, problem: ${tp.name}.`)
  if (t.share >= 0.3 && avgOther) lines.push(`One large bill drove it: without it the month would be ${rs(cur - t.amount)} (average is ${rs(avgOther)}).`)
  else lines.push(`No single bill explains it - the cost is spread over ${rows.length} lines from ${new Set(rows.map(r => r.vendor)).size} vendors.`)
  const mg = groups(rows, r => r.mission, 'docs', cur), vg = groups(rows, r => r.vendor, 'docs', cur), pg = groups(rows, r => r.purpose, 'docs', cur)
  lines.push(`Machine: ${mg[0].name} took ${rs(mg[0].amount)} (${pct(mg[0].share, 0)}).`)
  lines.push(`Vendor: ${vg[0].name} billed ${rs(vg[0].amount)} (${pct(vg[0].share, 0)}).`)
  lines.push(`Problem / work type: ${pg[0].name} ${rs(pg[0].amount)} (${pct(pg[0].share, 0)}).`)
  const ret = rows.filter(r => r.isReturn === 1)
  if (ret.length) lines.push(`${ret.length} return/credit line(s) worth ${rs(sum(ret.map(r => r.amount)))} were netted in this month.`)
  return { peak, lines }
}

/** Return-back figures for a set of rows: credits as share of billed. */
export function returnInfo(rows: Row[]) {
  const ret = rows.filter(r => r.isReturn === 1)
  const billed = sum(rows.filter(r => r.isReturn !== 1 && r.amount > 0).map(r => r.amount))
  const back = Math.abs(sum(ret.map(r => r.amount)))
  return { lines: ret.length, amount: back, rate: billed ? back / billed : 0, billed }
}

export interface Described { what: string; where: string; why: string[]; hint: ReturnType<typeof savingHint> }

/** About an item: what it is, where it was used, and (for repeats) why it came back again and again. */
export function describeItem(rows: Row[], type: 'Service' | 'Spare'): Described {
  const first = rows[0]
  const descs = [...new Set(rows.map(r => r.description.trim()))]
  const purposes = groups(rows, r => r.purpose, 'docs')
  const what = type === 'Service'
    ? `${first.item} is a ${first.category.toLowerCase()} job (${purposes[0].name.toLowerCase()}). Bill text: "${descs[0].slice(0, 110)}"${descs.length > 1 ? ` (+${descs.length - 1} more wording${descs.length > 2 ? 's' : ''})` : ''}.`
    : `${first.item} is a spare in "${first.category}"${first.subtype ? ` (${first.subtype})` : ''}, used for ${purposes[0].name.toLowerCase()}.${descs[0] !== first.item ? ` Bill text: "${descs[0].slice(0, 110)}".` : ''}`
  const mg = groups(rows, r => r.mission, 'docs')
  const where = mg.length === 1
    ? `All ${rows.length} line(s) were for one machine: ${mg[0].name}.`
    : `Used most at ${mg[0].name} (${rs(mg[0].amount)}, ${pct(mg[0].share, 0)})${mg[1] ? `, then ${mg[1].name} (${rs(mg[1].amount)})` : ''}${mg.length > 2 ? ` and ${mg.length - 2} more machine${mg.length > 3 ? 's' : ''}` : ''}.`
  const docs = [...groupBy(rows, r => String(r.doc))].map(([, rs_]) => ({ date: rs_[0].date, vendor: rs_[0].vendor, qty: sum(rs_.map(r => r.realQty)), month: rs_[0].month }))
    .sort((a, b) => (a.date < b.date ? -1 : 1))
  const why: string[] = []
  if (docs.length >= 2) {
    const gaps = docs.slice(1).map((d, i) => dayDiff(docs[i].date, d.date)).filter(g => g > 0)
    const gap = gaps.length ? Math.round(median(gaps)) : 0
    const mo = [...new Set(docs.map(d => MONTHS[d.month - 1]))]
    why.push(`${type === 'Service' ? 'Done' : 'Bought'} ${docs.length} times in ${mo.length} month${mo.length > 1 ? 's' : ''} (${mo.join(', ')})${gap ? `, about every ${gap} days` : ', on the same day'}.`)
    const qs = docs.map(d => d.qty).filter(q => q > 0)
    if (qs.length >= 2) {
      const same = qs.every(q => q === qs[0])
      why.push(same ? `Always the same lot of ${qs[0]} piece(s) - looks like planned lot buying, not a one-off failure.` : `Quantity changed from ${Math.min(...qs)} to ${Math.max(...qs)} piece(s) between purchases - need-based buying.`)
    }
    if (gap && gap <= 45) why.push('Short gap between purchases points to a wear/consumable item or a stock-out: check min-max stock or the root cause of failure.')
    else if (gap) why.push('Long gaps suggest top-up buying as stock runs out; a min-max level would merge these into one order.')
    const vs = groups(rows, r => r.vendor, 'docs')
    why.push(vs.length === 1 ? `Every time from the same vendor (${vs[0].name}), so one rate contract could fix the price.` : `Split between ${vs.length} vendors - consolidating on one would give a better rate.`)
    if (mg.length > 1) why.push(`Spread over ${mg.length} machines, so it is a common item - keep one shared stock.`)
    else why.push(`Only one machine (${mg[0].name}) keeps using it - look for the cause on that machine.`)
  }
  const hint = savingHint(type === 'Service' ? first.purpose : first.category)
  return { what, where, why, hint }
}

/** About a machine or a vendor from its rows. */
export function describeGroup(rows: Row[], kind: 'machine' | 'vendor', months: number[], general = false): string[] {
  const total = sum(rows.map(r => r.amount))
  const pg = groups(rows, r => r.purpose, 'docs', total), ig = groups(rows, r => r.item, 'item', total)
  const lines: string[] = []
  const docs = new Set(rows.filter(r => r.isPurchase === 1).map(r => r.doc)).size
  if (kind === 'machine') {
    const vg = groups(rows, r => r.vendor, 'docs', total)
    lines.push(`${rs(total)} across ${docs} document${docs === 1 ? '' : 's'}. Main problem / work: ${pg[0].name} (${pct(pg[0].share, 0)})${pg[1] ? `, then ${pg[1].name} (${pct(pg[1].share, 0)})` : ''}.`)
    lines.push(`Mostly handled by ${vg[0].name} (${pct(vg[0].share, 0)} of its cost). Costliest item: ${ig[0].name} (${rs(ig[0].amount)}).`)
    if (general) lines.push('This is a general group - items bought or work done that is not tied to one named machine.')
  } else {
    const mg = groups(rows, r => r.mission, 'docs', total)
    lines.push(`${rs(total)} across ${docs} document${docs === 1 ? '' : 's'}. Mainly paid for ${pg[0].name.toLowerCase()} (${pct(pg[0].share, 0)})${pg[1] ? ` and ${pg[1].name.toLowerCase()} (${pct(pg[1].share, 0)})` : ''}.`)
    lines.push(`Worked mostly on ${mg[0].name} (${pct(mg[0].share, 0)})${mg[1] ? `, then ${mg[1].name}` : ''}. Biggest item: ${ig[0].name} (${rs(ig[0].amount)}).`)
  }
  const mt = months.map(m => ({ m, v: sum(rows.filter(r => r.month === m).map(r => r.amount)) })).sort((a, b) => b.v - a.v)
  if (mt[0] && mt[0].v > 0) lines.push(`Highest month: ${MONTHS[mt[0].m - 1]} (${rs(mt[0].v)}).`)
  return lines
}
