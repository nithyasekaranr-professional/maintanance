import { MONTHS, pct, rs, rsFull } from '../lib/metrics'
import { cost, group, monthlyCost, priceGaps, quickReturns, repeatUnits, summarise, total, type Job } from './model'

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
const unitText = (u: { motor: string; machine: string; times: number; specific: boolean }) => `${u.motor} (${u.machine}) ${u.times}x${u.specific ? '' : ' - name has no number, may be different motors'}`

/** Plain sentences for the top of the Summary page. */
export function headline(jobs: Job[], year: number): string[] {
  if (!jobs.length) return ['No jobs in the chosen months.']
  const S = summarise(jobs), T = S.cost
  const months = [...new Set(jobs.map(j => j.month))].sort((a, b) => a - b)
  const mc = monthlyCost(jobs, months)
  const pk = mc.indexOf(Math.max(...mc))
  const faults = group(jobs, j => j.fault, T), areas = group(jobs, j => j.area, T), vendors = group(jobs, j => j.vendor, T), types = group(jobs, j => j.type, T)
  const bearingJobs = S.bearing + S.both
  const pkBig = [...jobs.filter(j => j.month === months[pk])].sort((a, b) => cost(b) - cost(a))[0]
  const byCount = [...faults].sort((a, b) => b.n - a.n)
  const out = [
    `${plural(S.n, 'motor')} went out for service in ${year} and the bills add up to ${rs(T)} (${rsFull(T)}). That is about ${rs(S.avg)} per motor serviced; half of the billed jobs cost ${rs(S.median)} or less.`,
    `${MONTHS[months[pk] - 1]} was the costliest month (${rs(mc[pk])}, ${pct(T ? mc[pk] / T : 0, 0)} of the total)${pkBig && cost(pkBig) > 0.25 * mc[pk] ? `, led by one job: ${pkBig.motor} (${pkBig.machine}) at ${rs(cost(pkBig))}${pkBig.status === 'In progress' ? ', still in progress' : ''}` : ''}.`,
    bearingJobs / S.n >= 0.4
      ? `Bearings are the main reason motors fail: ${pct(bearingJobs / S.n, 0)} of the motors had a bearing fault (alone or with a winding fault), and ${pct(S.winding / S.n, 0)} had a winding fault only.`
      : `The most common fault written is "${byCount[0].name.toLowerCase()}" (${plural(byCount[0].n, 'motor')}). A bearing fault shows on ${pct(bearingJobs / S.n, 0)} of the motors and a winding-only fault on ${pct(S.winding / S.n, 0)}${/Overhaul/.test(byCount[0].name) ? '; many lines only say "overhauling", so the real cause is not recorded' : ''}.`,
    `${areas[0].name} is the biggest area: ${rs(areas[0].cost)} (${pct(areas[0].share, 0)}) over ${plural(areas[0].n, 'motor')}. By type, ${types[0].name.toLowerCase()} motors cost the most (${rs(types[0].cost)}).`,
    `${vendors[0].name} did ${plural(vendors[0].n, 'job')} worth ${rs(vendors[0].cost)} (${pct(vendors[0].share, 0)} of the cost)${vendors.length > 1 ? `; ${vendors.length - 1} other vendor${vendors.length > 2 ? 's' : ''} shared the rest.` : '.'}`,
  ]
  if (S.quick) out.push(`${plural(S.quick, 'job')} (${rs(S.quickCost)}) were quick returns: a numbered motor sent again within 90 days, or a line the register marks as a re-service.`)
  if (S.leadMedian !== null) out.push(`Half of the motors came back within ${Math.round(S.leadMedian)} days. ${S.slow} of ${S.leadN} with a receiving date took longer than 30 days.`)
  if (S.open + S.failed) out.push(`${S.open ? plural(S.open, 'job') + ' still in progress' : ''}${S.open && S.failed ? ' and ' : ''}${S.failed ? plural(S.failed, 'job') + ' could not be repaired' : ''} - these need a decision.`)
  return out
}

export interface Card { id: string; tone: 'red' | 'orange' | 'amber' | 'blue' | 'green'; title: string; big: string; bigSub: string; evidence: string[]; action: string; jobs?: Job[] }

/** Ranked finding cards for the Insights page. Every number is counted from the register lines. */
export function cards(jobs: Job[]): Card[] {
  if (!jobs.length) return []
  const S = summarise(jobs), T = S.cost
  const out: Card[] = []

  const bearing = jobs.filter(j => /bearing/i.test(j.fault))
  if (bearing.length) {
    const rep = repeatUnits(bearing)
    out.push({ id: 'bearing', tone: 'red', title: bearing.length / S.n >= 0.4 ? 'Bearings are the first thing to fail' : 'Bearing faults', big: pct(bearing.length / S.n, 0), bigSub: `of motors · ${rs(total(bearing))}`,
      evidence: [`${plural(bearing.length, 'motor')} had a bearing fault (${S.bearing} bearing only, ${S.both} bearing with winding).`,
        rep.length ? `${plural(rep.length, 'motor')} with a bearing fault came more than once: ${rep.slice(0, 3).map(unitText).join('; ')}.` : 'No single motor with a bearing fault came back twice.'],
      action: 'Set a greasing and bearing-noise check for the motors that repeat, and take a vibration / temperature reading before they fail. A bearing change planned in a shutdown costs less than a burnt winding.', jobs: bearing })
  }

  const quick = quickReturns(jobs)
  if (quick.length) out.push({ id: 'quick', tone: 'orange', title: 'Motors that came back soon after a repair', big: String(quick.length), bigSub: `jobs · ${rs(total(quick))}`,
    evidence: [`The same numbered motor sent again within 90 days, or a line marked re-service in the register.`,
      ...repeatUnits(jobs).filter(u => u.specific).slice(0, 3).map(u => `${u.motor} (${u.machine}) went out ${u.times} times this period: ${rs(u.cost)}.`), `Vendors on these lines: ${group(quick, j => j.vendor).map(g => `${g.name} ${g.n}`).join(', ')}.`],
    action: 'Ask the vendor to repeat the work free within 30 days, and record the load current after the repair so a poor repair shows early. Do not pay a second time for the same fault without a reason.', jobs: quick })

  const fans = jobs.filter(j => j.type === 'Fan')
  if (fans.length >= 3) {
    out.push({ id: 'fans', tone: 'amber', title: 'Wall fans are many small bills', big: String(fans.length), bigSub: `fan lines · ${rs(total(fans))}`,
      evidence: [`${pct(T ? total(fans) / T : 0, 0)} of the cost, about ${rs(total(fans) / fans.length)} per fan line (some lines cover several fans). ${fans.filter(j => /bearing/i.test(j.fault)).length} of ${fans.length} had a bearing fault.`,
        `${fans.filter(j => j.amount === null).length} fan lines have no amount of their own (billed together on one invoice).`],
      action: 'Compare the repair cost of a fan with a new fan, fix a yearly rate with one vendor for all fans, and check why the same fans fail (dust, heat, wrong bearing).', jobs: fans })
  }

  const pumps = jobs.filter(j => j.type === 'Pump')
  if (pumps.length >= 3) {
    const rep = repeatUnits(pumps)
    out.push({ id: 'pumps', tone: 'blue', title: 'Pump motors are the most numerous', big: String(pumps.length), bigSub: `pumps · ${rs(total(pumps))}`,
      evidence: [`${pct(T ? total(pumps) / T : 0, 0)} of the cost; ${pct(pumps.length / S.n, 0)} of all motors.`, rep.length ? `${plural(rep.length, 'pump')} repeated: ${rep.slice(0, 3).map(unitText).join('; ')}.` : 'No pump motor repeated by the same name.'],
      action: 'Keep one spare motor for each common pump size (2.2 kW and 3.7 kW) so a failed pump is swapped the same day and repaired without hurry.', jobs: pumps })
  }

  const gaps = priceGaps(jobs)
  if (gaps.length) {
    const sv = gaps.reduce((a, g) => a + g.saving, 0), g0 = gaps[0]
    out.push({ id: 'price', tone: 'green', title: 'Same job, different price', big: rs(sv), bigSub: 'possible gap (estimate)',
      evidence: [`${gaps.length} kind${gaps.length === 1 ? '' : 's'} of job ${gaps.length === 1 ? 'was' : 'were'} done by 2 or more vendors. Largest gap: ${g0.label} - ${g0.vendors.map(v => `${v.name} ${rs(v.avg)} (${v.n})`).join(' vs ')}.`,
        'Estimate = the dearer vendors\' jobs priced at the cheapest vendor\'s average for the same fault, size and motor type. Jobs differ in detail, so treat it as a guide.'],
      action: 'Ask for a rate card per kW band and fault from every vendor, and send like jobs to the one with the best price and the fewest returns.' })
  }

  const big = [...jobs].sort((a, b) => cost(b) - cost(a)).slice(0, 5)
  const bigShare = T ? total(big) / T : 0
  out.push({ id: 'big', tone: 'amber', title: 'A few jobs carry the cost', big: pct(bigShare, 0), bigSub: `from ${big.length} jobs · ${rs(total(big))}`,
    evidence: big.map(j => `${rsFull(cost(j))} - ${j.motor}, ${j.machine}${j.kw ? ` (${j.kw} kW)` : ''}: ${j.fault.toLowerCase()}${j.status === 'In progress' ? ', in progress' : ''}`),
    action: 'For jobs above about Rs 20,000, get a second quote and compare with a new motor or a refurbished spare before sending.', jobs: big })

  if (S.leadMedian !== null) {
    const slowJobs = jobs.filter(j => (j.lead ?? 0) > 30)
    out.push({ id: 'lead', tone: 'blue', title: 'Turnaround time', big: `${Math.round(S.leadMedian)} days`, bigSub: `middle of ${S.leadN} jobs`,
      evidence: [`${plural(S.slow, 'job')} took more than 30 days${slowJobs.length ? `; the longest was ${Math.max(...slowJobs.map(j => j.lead!))} days (${[...slowJobs].sort((a, b) => b.lead! - a.lead!)[0].motor}).` : '.'}`,
        `${S.n - S.leadN} of ${S.n} lines have no usable receiving date, so this is only part of the picture.`],
      action: 'Write the promised return date on the gate pass and chase on that date. Where a motor drives a production machine, keep a spare so a long repair does not stop the line.', jobs: slowJobs })
  }

  const noDate = S.n - S.leadN, noAmt = S.unbilled
  if (noDate || noAmt || S.open || S.failed) out.push({ id: 'records', tone: 'red', title: 'Gaps in the register', big: String(noDate + noAmt + S.open + S.failed), bigSub: 'things to close',
    evidence: [`${noAmt} received motors have no amount; ${S.free} are marked no-charge or zero.`, `${noDate} lines have no usable receiving date.`, `${S.open} still in progress${S.failed ? `, ${S.failed} could not be repaired` : ''}.`,
      ...jobs.filter(j => j.status === 'In progress' && (j.amount ?? 0) > 0).map(j => `${j.motor} (${j.machine}) shows ${rsFull(j.amount!)} while still in progress - confirm it is a final bill.`)],
    action: 'Fill the receiving date and invoice number the day the motor returns, and close open lines every month. Bills not yet entered mean the cost shown here is lower than the real cost.', jobs: jobs.filter(j => j.status !== 'Received' || j.amount === null) })
  return out
}
