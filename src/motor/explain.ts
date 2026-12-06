// Details drawer: plain sentences about one fault / vendor / area / type / month / set of motors.
// Every number is counted from the register lines in the chosen months.
import { MONTHS, pct, rs } from '../lib/metrics'
import { cost, group, monthlyCost, priceGaps, quickReturns, repeatUnits, summarise, total, type Job } from './model'

export const ACTION: Record<string, string> = {
  'Bearing failure': 'Grease on a fixed schedule with the right grease, and listen / take a vibration reading on these motors every month. A bearing changed in a planned stop costs less than a burnt winding.',
  'Winding + bearing': 'The bearing usually fails first and the rotor then rubs and burns the winding. Catching bearing noise and heat early turns a rewind into a bearing change.',
  'Winding failure': 'Check the cause outside the motor before sending it back: overload, single phasing, low voltage, moisture and the overload relay setting. Test the protection after a rewind.',
  'Overhaul / servicing': 'These lines only say "overhauling", so the real cause is not known. Ask the vendor to write the fault found on the job card, so the next failure can be prevented.',
  'Shaft / body damage': 'Shaft and body damage points to alignment, coupling, belt tension or mounting. Check those at the machine, or the new shaft will fail the same way.',
  'Electrical / gear / brake': 'Add brake, gear and terminal checks to the routine for these drives (cranes especially), and keep the brake gap set.',
  'Accessory / heater': 'Small accessory faults: repair on site where possible instead of sending the whole motor out.',
  'Seal / water entry': 'Stop the water: better seals, a canopy, or a motor with a higher IP rating where it is washed or splashed.',
  Pump: 'Keep one spare motor for each common pump size so a failed pump is swapped the same day and repaired without hurry; check seals so water does not reach the bearings.',
  Fan: 'Compare a fan repair with the price of a new fan, fix one yearly rate with one vendor, and clean the dust so the bearings run cool.',
  'Crane / trolley / travel': 'Crane drives start and stop all day: check brakes, couplings and bearing noise in the monthly crane inspection, and keep a spare for the most used drive.',
  'Spindle / chuck / table': 'Spindle motors carry precision bearings: check vibration and temperature regularly and plan the bearing change in a shutdown.',
  'Vibro / feeder': 'Vibro motors shake themselves loose: tighten the mounting and check the bearings and cable glands every month.',
  'Blower / compressor': 'Keep the air path and filters clean so the motor is not overloaded and running hot.',
}
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

/** What was clicked: a kind ("Fault", "Vendor", "Month" ...), its name, and the rule that picks its lines. */
export interface Pick { kind: string; name: string; match: (j: Job) => boolean; action?: string; noYears?: boolean }
/** Pick for a grouping key, e.g. by('Fault', j => j.fault, 'Bearing failure') */
export const by = (kind: string, key: (j: Job) => string, name: string, action?: string): Pick => ({ kind, name, match: j => key(j) === name, action })

export function explain(p: Pick, sub: Job[], all: Job[], months: number[], year: number): { lines: string[]; action: string } {
  if (!sub.length) return { lines: ['No motor in the chosen months.'], action: '' }
  const S = summarise(sub), A = summarise(all), T = A.cost
  const lines: string[] = []
  const vs = A.avg ? (S.avg - A.avg) / A.avg : 0
  lines.push(`${plural(S.n, 'motor')} (${pct(sub.length / Math.max(1, all.length), 0)} of all ${all.length}) cost ${rs(S.cost)}, which is ${pct(T ? S.cost / T : 0, 0)} of the ${year} motor service cost.` +
    (S.serviced && A.avg && sub.length < all.length ? ` That is ${rs(S.avg)} per motor serviced, ${Math.abs(vs) < 0.05 ? 'about the same as' : `${pct(Math.abs(vs), 0)} ${vs > 0 ? 'more than' : 'less than'}`} the year's average of ${rs(A.avg)}.` : ''))

  if (p.kind === 'Month') {
    const mc = monthlyCost(all, months), i = months.indexOf(sub[0].month)
    const others = mc.filter((v, k) => k !== i && v > 0), av = others.length ? others.reduce((a, b) => a + b, 0) / others.length : 0
    const rank = [...mc].sort((a, b) => b - a).indexOf(mc[i]) + 1
    lines.push(`It ranks ${rank} of ${months.length} months by cost${av ? `; the other months average ${rs(av)}, so this month is ${pct(Math.abs((mc[i] - av) / av), 0)} ${mc[i] >= av ? 'higher' : 'lower'}` : ''}.`)
  } else {
    const ms = [...new Set(sub.map(j => j.month))].sort((a, b) => a - b), mc = monthlyCost(sub, ms), k = mc.indexOf(Math.max(...mc))
    lines.push(`Seen in ${plural(ms.length, 'month')} of ${months.length}; the costliest was ${MONTHS[ms[k] - 1]} (${rs(mc[k])}).`)
  }
  if (p.kind !== 'Fault') {
    const f = [...group(sub, j => j.fault)].sort((a, b) => b.n - a.n)[0], br = sub.filter(j => /bearing/i.test(j.fault)).length
    lines.push(`Most common fault: ${f.name.toLowerCase()} (${f.n} of ${S.n}). A bearing fault shows on ${pct(br / S.n, 0)} of these motors${S.winding ? `, a winding-only fault on ${pct(S.winding / S.n, 0)}` : ''}.`)
  }
  if (p.kind !== 'Vendor') {
    const v = group(sub, j => j.vendor)
    lines.push(v.length === 1 ? `All of them went to ${v[0].name}.` : `Sent to ${plural(v.length, 'vendor')}; ${v[0].name} took the most cost (${plural(v[0].n, 'job')}, ${pct(v[0].share, 0)}).`)
  } else {
    const gaps = priceGaps(all).filter(g => g.vendors.some(v => v.name === p.name)), dear = gaps.filter(g => g.cheapest !== p.name)
    if (gaps.length) lines.push(dear.length
      ? `On like-for-like jobs this vendor is dearer in ${dear.length} of ${gaps.length} comparisons, e.g. ${dear[0].label}: ${dear[0].vendors.map(v => `${v.name} ${rs(v.avg)}`).join(' vs ')}.`
      : `On like-for-like jobs this vendor is the cheapest in every comparison (${gaps.length}).`)
  }
  if (p.kind !== 'Motor type' && p.kind !== 'Plant area') {
    const t = [...group(sub, j => j.type)].sort((a, b) => b.n - a.n)[0]
    lines.push(`Mostly ${t.name.toLowerCase()} motors (${t.n} of ${S.n}).`)
  }
  const big = [...sub].sort((a, b) => cost(b) - cost(a))[0]
  if (cost(big) > 0) lines.push(`Biggest single job: ${big.motor} (${big.machine}${big.kw ? `, ${big.kw} kW` : ''}) at ${rs(cost(big))}, ${pct(S.cost ? cost(big) / S.cost : 0, 0)} of this cost${big.status === 'In progress' ? ', still in progress' : ''}.`)
  const rep = repeatUnits(sub).filter(u => u.specific)
  const quick = quickReturns(all).filter(j => sub.includes(j))
  if (rep.length) lines.push(`Came back more than once: ${rep.slice(0, 3).map(u => `${u.motor} (${u.machine}) ${u.times}x, ${rs(u.cost)}`).join('; ')}${rep.length > 3 ? ` and ${rep.length - 3} more` : ''}.`)
  if (quick.length) lines.push(`${plural(quick.length, 'job')} (${rs(total(quick))}) were quick returns: the same motor again within 90 days, or marked re-service.`)
  if (S.leadMedian !== null) lines.push(`Half came back within ${Math.round(S.leadMedian)} days${A.leadMedian !== null && sub.length < all.length ? ` (whole year: ${Math.round(A.leadMedian)} days)` : ''}${S.slow ? `; ${S.slow} took more than 30 days` : ''}.`)
  if (S.open || S.failed || S.unbilled) lines.push(`Still to close: ${[S.open && `${S.open} in progress`, S.failed && `${S.failed} not repaired`, S.unbilled && `${S.unbilled} received with no amount`].filter(Boolean).join(', ')}.`)

  const action = p.action ?? ACTION[p.name] ?? (p.kind === 'Vendor'
    ? 'Agree a rate card per kW band and fault, and a free re-repair if the same motor fails within 30 days. Send like jobs to the vendor with the best price and the fewest returns.'
    : p.kind === 'Month'
      ? 'High months are usually one or two big jobs: for any job above about Rs 20,000, get a second quote and compare with a new or spare motor before approving.'
      : cost(big) > 0.3 * S.cost
        ? 'One job carries most of this cost. Before the next big repair here, compare the repair price with a new motor of the same size.'
        : 'Start with the motors that repeat here: each repeat is either a poor repair or a cause outside the motor (load, alignment, water, voltage).')
  return { lines, action }
}
