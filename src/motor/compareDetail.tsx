import { useState } from 'react'
import { useApp } from '../theme'
import { axisStyle, Card, Chart } from '../components/Chart'
import { Badge, Drawer, Tabs } from '../components/ui'
import { MONTHS, pct, rs } from '../lib/metrics'
import { cost, group, monthlyCost, quickReturns, summarise, total, unitKey, isSpecific, type Job } from './model'
import { ACTION, type Pick } from './explain'
import { JobsTable } from './parts'

export const CMP_YEARS = [2024, 2025, 2026] as const
type Y = (typeof CMP_YEARS)[number]
const chg = (a: number, b: number) => (a ? (b - a) / a : null)
const pctTxt = (d: number | null) => (d === null ? 'new' : `${d >= 0 ? '+' : '−'}${pct(Math.abs(d), 0)}`)
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

/** Plain sentences comparing one fault / vendor / area / type / month / set across 2024, 2025 and 2026 (same months). */
export function explainYears(p: Pick, J: Record<Y, Job[]>): { lines: string[]; action: string } {
  const sub = Object.fromEntries(CMP_YEARS.map(y => [y, J[y].filter(p.match)])) as Record<Y, Job[]>
  const S = Object.fromEntries(CMP_YEARS.map(y => [y, summarise(sub[y])])) as Record<Y, ReturnType<typeof summarise>>
  const lines: string[] = []
  if (CMP_YEARS.every(y => !sub[y].length)) return { lines: ['No motor in these months in any year.'], action: '' }
  const d25 = chg(S[2025].cost, S[2026].cost), d24 = chg(S[2024].cost, S[2026].cost)
  lines.push(`Cost: ${rs(S[2024].cost)} (2024), ${rs(S[2025].cost)} (2025), ${rs(S[2026].cost)} (2026). 2026 is ${pctTxt(d25)} on 2025 and ${pctTxt(d24)} on 2024.`)
  const a25 = S[2025].n ? S[2025].cost / S[2025].n : 0, vol = (S[2026].n - S[2025].n) * a25, price = S[2026].cost - S[2025].cost - vol
  lines.push(`Motors sent: ${S[2024].n}, ${S[2025].n}, ${S[2026].n}; average per motor serviced ${CMP_YEARS.map(y => (S[y].serviced ? rs(S[y].avg) : '-')).join(', ')}.` +
    (S[2025].n && S[2026].n && Math.abs(S[2026].cost - S[2025].cost) > 1 ? ` Against 2025 the change comes mainly from ${Math.abs(vol) >= Math.abs(price) ? (vol > 0 ? 'more motors going out' : 'fewer motors going out') : (price > 0 ? 'dearer jobs' : 'cheaper jobs')}.` : ''))
  if (p.kind !== 'Group' || p.name !== 'All motors') lines.push(`Share of all motor service cost: ${CMP_YEARS.map(y => pct(total(J[y]) ? S[y].cost / total(J[y]) : 0, 0)).join(', ')} (2024, 2025, 2026).`)
  if (p.kind !== 'Fault') {
    const mf = CMP_YEARS.map(y => { const f = [...group(sub[y], j => j.fault)].sort((a, b) => b.n - a.n)[0]; return f ? `${y} ${f.name.toLowerCase()} (${f.n})` : `${y} none` })
    lines.push(`Main fault: ${mf.join('; ')}.` + (/bearing/i.test(p.name) ? '' : ` Bearing faults on ${CMP_YEARS.map(y => pct(S[y].n ? (S[y].bearing + S[y].both) / S[y].n : 0, 0)).join(', ')} of the motors.`))
  }
  if (p.kind !== 'Vendor') {
    const mv = CMP_YEARS.map(y => { const v = group(sub[y], j => j.vendor)[0]; return v ? `${y} ${v.name} (${pct(v.share, 0)})` : `${y} -` })
    lines.push(`Main vendor by cost: ${mv.join('; ')}.`)
  }
  // the same numbered motor in more than one year
  const units = new Map<string, { label: string; years: Set<number>; cost: number }>()
  for (const y of CMP_YEARS) for (const j of sub[y].filter(x => isSpecific(x) && x.type !== 'Fan')) {
    const k = unitKey(j), u = units.get(k) ?? { label: `${j.motor} (${j.machine})`, years: new Set(), cost: 0 }
    u.years.add(y); u.cost += cost(j); units.set(k, u)
  }
  const multi = [...units.values()].filter(u => u.years.size >= 2).sort((a, b) => b.years.size - a.years.size || b.cost - a.cost)
  if (multi.length) lines.push(`${plural(multi.length, 'motor')} went out in more than one year: ${multi.slice(0, 3).map(u => `${u.label} in ${[...u.years].join(', ')} (${rs(u.cost)})`).join('; ')}${multi.length > 3 ? ' and more' : ''}.`)
  const q = CMP_YEARS.map(y => quickReturns(J[y]).filter(j => sub[y].includes(j)).length)
  if (q.some(Boolean)) lines.push(`Quick returns: ${q.join(', ')} (2024, 2025, 2026).`)
  if (CMP_YEARS.some(y => S[y].leadMedian !== null)) lines.push(`Turnaround (middle): ${CMP_YEARS.map(y => (S[y].leadMedian === null ? 'n/a' : `${Math.round(S[y].leadMedian!)} days`)).join(', ')}. 2024 has few receiving dates, so its figure is rough.`)
  const big = [...sub[2026]].sort((a, b) => cost(b) - cost(a))[0]
  if (big && cost(big) > 0) lines.push(`Biggest 2026 job: ${big.motor} (${big.machine}) at ${rs(cost(big))}${big.status === 'In progress' ? ', still in progress' : ''}.`)

  const rising = S[2026].cost > S[2025].cost && S[2025].cost >= S[2024].cost
  const action = p.action ?? ACTION[p.name] ?? (multi.length
    ? 'The same motors keep coming back across years: for each, decide between a better repair (bearing grade, balancing, sealing), fixing the cause at the machine, or a new motor.'
    : rising ? 'Cost has risen every year: find the few motors behind the rise and plan their bearing change or replacement in a shutdown instead of waiting for failure.'
      : S[2026].cost <= S[2025].cost ? 'Cost is lower than last year: keep what changed (vendor, preventive work) and watch the open jobs, which can still add to 2026.'
        : 'Compare the 2026 jobs with the 2025 ones: same motors, same faults? A repeat is either a poor repair or a cause outside the motor.')
  return { lines, action }
}

const DIMS: [string, (j: Job) => string][] = [['Fault', j => j.fault], ['Vendor', j => j.vendor], ['Plant area', j => j.area], ['Motor type', j => j.type]]

/** 2024 vs 2025 vs 2026 for one clicked thing on the compare page. */
export function YearsDrawer({ pick, J, months, onClose, onPick }: { pick: Pick | null; J: Record<Y, Job[]>; months: number[]; onClose: () => void; onPick: (p: Pick) => void }) {
  const { c } = useApp()
  const [year, setYear] = useState<string>('2026')
  if (!pick) return null
  const sub = Object.fromEntries(CMP_YEARS.map(y => [y, J[y].filter(pick.match).sort((a, b) => cost(b) - cost(a))])) as Record<Y, Job[]>
  const S = Object.fromEntries(CMP_YEARS.map(y => [y, summarise(sub[y])])) as Record<Y, ReturnType<typeof summarise>>
  const { lines, action } = explainYears(pick, J)
  // quick returns are found on the whole year (a motor may come back with another fault), then counted for this pick
  const quick = Object.fromEntries(CMP_YEARS.map(y => [y, quickReturns(J[y]).filter(j => sub[y].includes(j)).length])) as Record<Y, number>
  const col = { 2024: c.series[6], 2025: c.series[3], 2026: c.series[0] } as Record<number, string>
  const range = `${MONTHS[months[0] - 1]} - ${MONTHS[months[months.length - 1] - 1]}`
  const rows: [string, (y: Y) => number, (n: number) => string, boolean][] = [
    ['Cost', y => S[y].cost, rs, true], ['Motors sent', y => S[y].n, String, true], ['Average / motor', y => S[y].avg, rs, true],
    ['Middle bill', y => S[y].median, rs, true], ['Bearing-related', y => S[y].bearing + S[y].both, String, true], ['Winding-only', y => S[y].winding, String, true],
    ['Quick returns', y => quick[y], String, true], ['Turnaround (days)', y => S[y].leadMedian ?? 0, n => (n ? String(Math.round(n)) : 'n/a'), true],
    ['Open / not repaired', y => S[y].open + S[y].failed, String, true],
  ]
  const Dl = ({ a, b, low }: { a: number; b: number; low: boolean }) => { const d = chg(a, b); if (d === null || Math.abs(d) < 0.005) return <span className="sub">-</span>
    return <span style={{ color: (low ? d <= 0 : d >= 0) ? c.good : c.bad, fontWeight: 700 }}>{d >= 0 ? '+' : ''}{pct(d, 0)}</span> }
  const trend = {
    grid: { left: 6, right: 10, top: 28, bottom: 4, containLabel: true }, legend: { data: CMP_YEARS.map(String), top: 0, right: 40 },
    tooltip: { trigger: 'axis', valueFormatter: (v: number) => rs(v) },
    xAxis: { type: 'category', data: months.map(m => MONTHS[m - 1]), ...axisStyle(c) },
    yAxis: { type: 'value', ...axisStyle(c), axisLabel: { color: c.sub, fontSize: 10, formatter: (v: number) => rs(v).replace('Rs ', '') } },
    series: CMP_YEARS.map(y => ({ name: String(y), type: 'bar', data: monthlyCost(sub[y], months), barGap: '8%', itemStyle: { color: col[y], borderRadius: [3, 3, 0, 0] } })),
  }
  return (
    <Drawer open onClose={onClose} title={pick.name} subtitle={`${pick.kind === 'Group' ? 'Set of motors' : pick.kind} · 2024 vs 2025 vs 2026 · ${range} in every year`}
      badges={<>{CMP_YEARS.map(y => <Badge key={y} tone={y === 2026 ? 'blue' : 'gray'}>{y}: {rs(S[y].cost)} · {S[y].n} motors</Badge>)}</>}>
      <div className="mo-scroll"><table className="mo-tbl">
        <thead><tr><th>{range}</th>{CMP_YEARS.map(y => <th key={y} className="r">{y}</th>)}<th className="r">26 vs 25</th></tr></thead>
        <tbody>{rows.map(([n, f, fmt, low]) => <tr key={n}><td className="font-semibold">{n}</td>{CMP_YEARS.map(y => <td key={y} className="r">{fmt(f(y))}</td>)}<td className="r"><Dl a={f(2025)} b={f(2026)} low={low} /></td></tr>)}</tbody>
      </table></div>

      <Card title={<span>📝 What the data says</span>}>
        <ul className="space-y-2 text-[13px] leading-snug">{lines.map((l, i) => <li key={i} className="flex gap-2"><span>▸</span><span>{l}</span></li>)}</ul>
        {action && <div className="mt-3 rounded-lg p-2.5 text-xs" style={{ background: 'color-mix(in srgb, var(--good) 12%, transparent)' }}>💡 <b>What to do:</b> {action}</div>}
      </Card>

      <Card title="Month by month" sub="Cost in each year"><Chart height={210} name="motor-years-months" option={trend} /></Card>

      {DIMS.filter(([k]) => k !== pick.kind).slice(0, 3).map(([k, key]) => {
        const names = group(CMP_YEARS.flatMap(y => sub[y]), key).map(g => g.name)
        if (names.length < 2 && pick.kind !== 'Group') return null
        return <Card key={k} title={`By ${k.toLowerCase()}`} sub="Cost in each year · click a line to open it">
          <div className="mo-scroll" style={{ maxHeight: 300 }}><table className="mo-tbl">
            <thead><tr><th>{k}</th>{CMP_YEARS.map(y => <th key={y} className="r">{y}</th>)}<th className="r">26 vs 25</th></tr></thead>
            <tbody>{names.map(n => { const v = (y: Y) => total(sub[y].filter(j => key(j) === n))
              return <tr key={n} className="mo-click" onClick={() => onPick({ kind: k, name: n, match: j => key(j) === n })}><td>{n}</td>{CMP_YEARS.map(y => <td key={y} className="r">{v(y) ? rs(v(y)) : '-'}</td>)}<td className="r"><Dl a={v(2025)} b={v(2026)} low /></td></tr> })}</tbody>
          </table></div></Card>
      })}

      <Card title="Every motor" sub="Pick a year · costliest first · click a line for its details" right={<Tabs tabs={CMP_YEARS.map(String)} value={year} onChange={setYear} />}>
        <JobsTable jobs={sub[+year as Y]} />
      </Card>
    </Drawer>
  )
}
