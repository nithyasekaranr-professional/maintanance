import { useMemo, useState } from 'react'
import { useApp } from '../../theme'
import { Card, Chart, axisStyle, fmtTip } from '../../components/Chart'
import { Badge } from '../../components/ui'
import { MONTHS, pct, rs } from '../../lib/metrics'
import { group, jobsOf, LIKE_MONTHS, monthlyCost, quickReturns, summarise, total, type Job } from '../model'
import { YearsDrawer } from '../compareDetail'
import type { Pick } from '../explain'
import { Caption } from '../parts'

const YRS = [2024, 2025, 2026] as const
const like = (y: number) => jobsOf(y).filter(j => LIKE_MONTHS.includes(j.month))
const chg = (a: number, b: number) => (a ? (b - a) / a : null)

function Delta({ a, b, lowerIsBetter = true }: { a: number; b: number; lowerIsBetter?: boolean }) {
  const { c } = useApp()
  const d = chg(a, b)
  if (d === null) return <span className="sub">-</span>
  const good = lowerIsBetter ? d <= 0 : d >= 0
  return <span style={{ color: Math.abs(d) < 0.005 ? undefined : good ? c.good : c.bad, fontWeight: 700 }}>{d >= 0 ? '+' : ''}{pct(d, 0)}</span>
}

export default function Compare() {
  const { c } = useApp()
  const J = useMemo(() => Object.fromEntries(YRS.map(y => [y, like(y)])) as Record<number, Job[]>, [])
  const S = Object.fromEntries(YRS.map(y => [y, summarise(J[y])])) as Record<number, ReturnType<typeof summarise>>
  const col = { 2024: c.series[6], 2025: c.series[3], 2026: c.series[0] } as Record<number, string>
  const range = `${MONTHS[LIKE_MONTHS[0] - 1]} - ${MONTHS[LIKE_MONTHS[LIKE_MONTHS.length - 1] - 1]}`
  const [pick, setPick] = useState<Pick | null>(null)
  const quickSet = useMemo(() => new Set(YRS.flatMap(y => quickReturns(J[y]))), [J])
  const all: Pick = { kind: 'Group', name: 'All motors', match: () => true }
  /** what each line of the year table opens */
  const rowPick: Record<string, Pick> = {
    'Bearing-related motors': { kind: 'Group', name: 'Bearing-related motors', match: j => /bearing/i.test(j.fault), action: 'Grease on a fixed schedule and take a vibration / noise reading every month on these motors. A bearing changed in a planned stop costs less than a burnt winding.' },
    'Winding-only motors': { kind: 'Fault', name: 'Winding failure', match: j => j.fault === 'Winding failure' },
    'Quick returns (within 90 days / re-service)': { kind: 'Group', name: 'Quick returns', match: j => quickSet.has(j), action: 'Ask the vendor to repeat the work free within 30 days, and record the load current after the repair so a poor repair shows early.' },
    'Turnaround, middle (days)': { kind: 'Group', name: 'Motors that took more than 30 days', match: j => (j.lead ?? 0) > 30, action: 'Write the promised return date on the gate pass and chase on that date. Where a motor drives a production machine, keep a spare so a long repair does not stop the line.' },
  }
  const openMonth = (m?: number) => { if (m) setPick({ kind: 'Month', name: `${MONTHS[m - 1]} in each year`, match: j => j.month === m }) }
  const byArea = (a: string): Pick => ({ kind: 'Plant area', name: a, match: j => j.area === a })

  const metrics: [string, (y: number) => number, (n: number) => string, boolean][] = [
    ['Motor service cost', y => S[y].cost, rs, true],
    ['Motors sent', y => S[y].n, n => String(n), true],
    ['Average per motor serviced', y => S[y].avg, rs, true],
    ['Bearing-related motors', y => S[y].bearing + S[y].both, n => String(n), true],
    ['Winding-only motors', y => S[y].winding, n => String(n), true],
    ['Quick returns (within 90 days / re-service)', y => S[y].quick, n => String(n), true],
    ['Turnaround, middle (days)', y => S[y].leadMedian ?? 0, n => (n ? String(Math.round(n)) : 'n/a'), true],
    ['Lines with a receiving date', y => S[y].leadN, n => String(n), false],
  ]
  // biggest movers by plant area, 2026 vs 2025
  const areaNames = [...new Set(YRS.flatMap(y => J[y].map(j => j.area)))]
  const areaBy = (y: number, a: string) => total(J[y].filter(j => j.area === a))
  const movers = areaNames.map(a => ({ a, d: areaBy(2026, a) - areaBy(2025, a) })).sort((x, y) => Math.abs(y.d) - Math.abs(x.d))
  const openAmt = total(J[2026].filter(j => j.status === 'In progress'))
  const d25 = chg(S[2025].cost, S[2026].cost), d24 = chg(S[2024].cost, S[2026].cost)
  const lines = [
    `${range} 2026 motor service cost is ${rs(S[2026].cost)}: ${d25 !== null ? `${d25 >= 0 ? 'up' : 'down'} ${pct(Math.abs(d25), 0)} on ${range} 2025 (${rs(S[2025].cost)})` : ''} and ${d24 !== null ? `${d24 >= 0 ? 'up' : 'down'} ${pct(Math.abs(d24), 0)} on 2024 (${rs(S[2024].cost)})` : ''}.`,
    `Motors sent: ${S[2024].n} (2024), ${S[2025].n} (2025), ${S[2026].n} (2026). The rise in cost comes ${S[2026].n > S[2025].n ? 'mainly from more motors going out' : 'from dearer jobs'}; the average per motor serviced is ${rs(S[2024].avg)}, ${rs(S[2025].avg)} and ${rs(S[2026].avg)}.`,
    'AREAS',
    ...(openAmt ? [`2026 includes ${rs(openAmt)} on jobs still in progress. Without them, 2026 is ${rs(S[2026].cost - openAmt)} (${(() => { const x = chg(S[2025].cost, S[2026].cost - openAmt); return x === null ? '-' : `${x >= 0 ? '+' : ''}${pct(x, 0)} vs 2025` })()}).`] : []),
  ]

  const lineChart = {
    grid: { left: 6, right: 10, top: 36, bottom: 4, containLabel: true },
    legend: { data: YRS.map(String), top: 0, right: 56 },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v: number) => rs(v) },
    xAxis: { type: 'category', triggerEvent: true, data: LIKE_MONTHS.map(m => MONTHS[m - 1]), ...axisStyle(c) },
    yAxis: { type: 'value', ...axisStyle(c), axisLabel: { color: c.sub, fontSize: 10, formatter: (v: number) => rs(v).replace('Rs ', '') } },
    series: YRS.map(y => ({ name: String(y), type: 'bar', data: monthlyCost(J[y], LIKE_MONTHS), barGap: '8%', barMaxWidth: 14,
      itemStyle: { color: col[y], opacity: y === 2026 ? 1 : 0.75, borderRadius: [3, 3, 0, 0] } })),
  }
  const mix = (key: (j: Job) => string, valueOf: (js: Job[]) => number) => {
    const names = group(YRS.flatMap(y => J[y]), key).map(g => g.name)
    return {
      grid: { left: 6, right: 10, top: 8, bottom: 74, containLabel: true },
      legend: { data: names, bottom: 0 },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (ps: any[]) => fmtTip(ps.filter(p => p.value > 0.0005).map(p => [p.seriesName, pct(p.value, 0)]), ps[0].name) },
      xAxis: { type: 'value', max: 1, ...axisStyle(c), axisLabel: { color: c.sub, formatter: (v: number) => pct(v, 0) } },
      yAxis: { type: 'category', data: YRS.map(String), inverse: true, ...axisStyle(c) },
      series: names.map((n, i) => ({ name: n, type: 'bar', stack: 's', barWidth: 26, itemStyle: { color: c.series[i % c.series.length], borderColor: c.surface, borderWidth: 1 },
        label: { show: true, color: '#fff', fontSize: 10, fontWeight: 700, formatter: (p: any) => (p.value >= 0.08 ? pct(p.value, 0) : '') },
        data: YRS.map(y => { const all = valueOf(J[y]); return all ? valueOf(J[y].filter(j => key(j) === n)) / all : 0 }) })),
    }
  }
  const areaBars = {
    grid: { left: 6, right: 10, top: 36, bottom: 4, containLabel: true },
    legend: { data: YRS.map(String), top: 0, right: 56 },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v: number) => rs(v) },
    xAxis: { type: 'value', ...axisStyle(c), axisLabel: { color: c.sub, fontSize: 10, formatter: (v: number) => rs(v).replace('Rs ', '') } },
    yAxis: { type: 'category', inverse: true, data: areaNames.sort((a, b) => areaBy(2026, b) - areaBy(2026, a)), ...axisStyle(c), axisLabel: { color: c.text, fontSize: 10, width: 150, overflow: 'truncate' } },
    series: YRS.map(y => ({ name: String(y), type: 'bar', barMaxWidth: 10, itemStyle: { color: col[y], borderRadius: [0, 4, 4, 0] }, data: areaNames.map(a => areaBy(y, a)) })),
  }

  return (
    <div className="space-y-5">
      <Card title={`2024 vs 2025 vs 2026 · same months (${range})`} sub="Only the same months are compared. November 2026 has only motors still out for repair, so Nov and Dec are left out of every year. Click any row, bar or name for its details." delay={0}
        right={<Badge tone="amber">like for like</Badge>}>
        <ul className="space-y-2 text-sm leading-snug">{lines.map((l, i) => <li key={i} className="flex gap-2"><span>▸</span><span>{l !== 'AREAS' ? l : <>Biggest change by area, 2026 vs 2025: {movers.slice(0, 3).map((m, k) => <span key={m.a}>{k ? '; ' : ''}<button className="font-semibold underline decoration-dotted" onClick={() => setPick(byArea(m.a))}>{m.a}</button> {m.d >= 0 ? '+' : '-'}{rs(Math.abs(m.d))}</span>)}.</>}</span></li>)}</ul>
      </Card>
      <Card title="Year against year" sub="Click a row for the motors behind it, year by year" delay={60}>
        <div className="mo-scroll"><table className="mo-tbl">
          <thead><tr><th>{range}</th>{YRS.map(y => <th key={y} className="r">{y}</th>)}<th className="r">2026 vs 2025</th><th className="r">2026 vs 2024</th></tr></thead>
          <tbody>{metrics.map(([name, f, fmt, low]) => (
            <tr key={name} className="mo-click" title="Click for details" onClick={() => setPick(rowPick[name] ?? all)}><td className="font-semibold">{name}</td>{YRS.map(y => <td key={y} className="r">{fmt(f(y))}</td>)}
              <td className="r"><Delta a={f(2025)} b={f(2026)} lowerIsBetter={low} /></td><td className="r"><Delta a={f(2024)} b={f(2026)} lowerIsBetter={low} /></td></tr>))}</tbody>
        </table></div>
        <Caption>Green = better for the plant (lower cost, fewer failures, faster return). 2024 has few receiving dates, so its turnaround is based on {S[2024].leadN} lines only.</Caption>
      </Card>
      <div className="grid lg:grid-cols-2 gap-5">
        <Card lift title="Cost month by month" sub="Each month in 2024, 2025 and 2026 · click a month"><Chart option={lineChart} height={300} name="motor-compare-months" onAxisClick={i => openMonth(LIKE_MONTHS[i])} onClick={p => p.componentType === 'xAxis' && openMonth(MONTHS.indexOf(p.value) + 1)} /></Card>
        <Card lift title="Cost by plant area" sub="Click an area"><Chart option={areaBars} height={320} name="motor-compare-area" onClick={p => setPick(byArea(p.name ?? p.value))} /></Card>
        <Card lift title="Fault mix (share of motors)" sub="Click a coloured part"><Chart option={mix(j => j.fault, js => js.length)} height={290} name="motor-compare-fault" onClick={p => p.seriesName && setPick({ kind: 'Fault', name: p.seriesName, match: j => j.fault === p.seriesName })} /></Card>
        <Card lift title="Vendor mix (share of cost)" sub="Click a coloured part"><Chart option={mix(j => j.vendor, total)} height={290} name="motor-compare-vendor" onClick={p => p.seriesName && setPick({ kind: 'Vendor', name: p.seriesName, match: j => j.vendor === p.seriesName })} /></Card>
      </div>
      <YearsDrawer key={pick?.name} pick={pick} J={J as never} months={LIKE_MONTHS} onClose={() => setPick(null)} onPick={setPick} />
    </div>
  )
}
