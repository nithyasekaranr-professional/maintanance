import { useMemo, useState } from 'react'
import { useApp } from '../../theme'
import { Card, Chart, axisStyle, fmtTip } from '../../components/Chart'
import { Kpi, Badge } from '../../components/ui'
import { donut, hbar } from '../../lib/charts'
import { MONTHS, pct, rs } from '../../lib/metrics'
import type { Job } from '../model'
import { useMotor } from '../context'
import { group, monthlyCost, monthlyCount, summarise, total, cost, quickReturns } from '../model'
import { by, DetailDrawer, type Pick } from '../detail'
import { JobsTable, Caption } from '../parts'
import { headline } from '../insights'

export default function Overview() {
  const { jobs, months, year } = useMotor()
  const { c } = useApp()
  const S = useMemo(() => summarise(jobs), [jobs])
  const T = S.cost
  const mc = monthlyCost(jobs, months), mn = monthlyCount(jobs, months)
  const faults = group(jobs, j => j.fault, T), areas = group(jobs, j => j.area, T), types = group(jobs, j => j.type, T)
  const top = [...jobs].sort((a, b) => cost(b) - cost(a)).slice(0, 10)
  const top10Share = T ? total(top) / T : 0
  const lines = headline(jobs, year)
  const [pick, setPick] = useState<Pick | null>(null)
  const set = (name: string, match: (j: Job) => boolean, action?: string, noYears = false): Pick => ({ kind: 'Group', name, match, action, noYears })
  const open = (p: Pick) => () => setPick(p)
  const quick = quickReturns(jobs)

  const combo = {
    grid: { left: 6, right: 8, top: 40, bottom: 4, containLabel: true },
    legend: { data: ['Cost', 'Motors sent'], top: 0, right: 56 },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (ps: any[]) => { const i = ps[0].dataIndex
      return fmtTip([['Cost', rs(mc[i])], ['Motors sent', String(mn[i])], ['Avg / motor', mn[i] ? rs(mc[i] / mn[i]) : '-'], ['Share of total', pct(T ? mc[i] / T : 0)]], `${MONTHS[months[i] - 1]} ${year}`) + '<div style="opacity:.6;margin-top:4px">Click for this month</div>' } },
    xAxis: { type: 'category', data: months.map(m => MONTHS[m - 1]), ...axisStyle(c) },
    yAxis: [{ type: 'value', ...axisStyle(c), axisLabel: { color: c.sub, fontSize: 10, formatter: (v: number) => rs(v).replace('Rs ', '') } },
      { type: 'value', ...axisStyle(c), splitLine: { show: false }, minInterval: 1 }],
    series: [
      { name: 'Cost', type: 'bar', data: mc, barMaxWidth: 36, itemStyle: { color: c.svc, borderRadius: [5, 5, 0, 0] },
        label: { show: true, position: 'top', color: c.text, fontSize: 10, fontWeight: 700, formatter: (p: any) => (p.value ? rs(p.value).replace('Rs ', '') : '') } },
      { name: 'Motors sent', type: 'line', yAxisIndex: 1, data: mn, smooth: true, symbol: 'circle', symbolSize: 8, lineStyle: { width: 3, color: c.spr }, itemStyle: { color: c.spr, borderColor: c.surface, borderWidth: 2 } },
    ],
  }
  const peak = mc.indexOf(Math.max(...mc))
  const faultDonut = donut(c, faults.map(f => ({ name: f.name, value: f.cost })), { top: rs(T), bottom: `${S.n} motors` })
  const areaBars = hbar(c, areas.map(a => ({ name: a.name, value: a.cost, share: a.share, tip: fmtTip([['Cost', rs(a.cost)], ['Share', pct(a.share)], ['Motors', String(a.n)], ['Avg / motor', rs(a.avg)]], a.name) })), rs, c.series[2])
  const typeBars = hbar(c, types.map(a => ({ name: a.name, value: a.cost, share: a.share, tip: fmtTip([['Cost', rs(a.cost)], ['Share', pct(a.share)], ['Motors', String(a.n)], ['Avg / motor', rs(a.avg)]], a.name) })), rs, c.series[1])

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <button className="text-left mo-kpi" onClick={open(set('All motors', () => true))} title="Click for details"><Kpi label="Motor service cost" value={T} fmt={rs} sub={`${S.n} motors sent out`} delay={0} /></button>
        <button className="text-left mo-kpi" onClick={open(set('All motors', () => true))} title="Click for details"><Kpi label="Average per motor" value={S.avg} fmt={rs} sub={`cost ÷ ${S.serviced} serviced · middle bill ${rs(S.median)}`} color={c.series[1]} delay={60} /></button>
        <button className="text-left mo-kpi" onClick={open(set('Motors that took more than 30 days', j => (j.lead ?? 0) > 30, 'Write the promised return date on the gate pass and chase on that date. Where a motor drives a production machine, keep a spare so a long repair does not stop the line.'))} title="Click for details"><Kpi label="Turnaround (middle)" value={S.leadMedian ?? 0} fmt={n => (S.leadMedian === null ? 'n/a' : `${Math.round(n)} days`)} sub={`${S.leadN} of ${S.n} have a receiving date`} color={c.series[2]} delay={120} /></button>
        <button className="text-left mo-kpi" onClick={open(set('Quick returns', j => quick.includes(j), 'Ask the vendor to repeat the work free within 30 days, and record the load current after the repair so a poor repair shows early.', true))} title="Click for details"><Kpi label="Quick returns" value={S.quick} fmt={n => `${Math.round(n)}`} sub={`${rs(S.quickCost)} spent again`} color={c.series[3]} delay={180}
          hint="The same numbered motor sent again within 90 days, or marked re-service in the register" /></button>
        <button className="text-left mo-kpi" onClick={open(set('Bearing-related motors', j => /bearing/i.test(j.fault), 'Grease on a fixed schedule and take a vibration / noise reading every month on these motors. A bearing changed in a planned stop costs less than a burnt winding.'))} title="Click for details"><Kpi label="Bearing-related" value={S.bearing + S.both} fmt={n => `${Math.round(n)}`} sub={`${pct(S.n ? (S.bearing + S.both) / S.n : 0, 0)} of all motors`} color={c.series[4]} delay={240} /></button>
        <button className="text-left mo-kpi" onClick={open(set('Open or not repaired', j => j.status !== 'Received', 'Chase the in-progress motors on their promised date and decide replace-or-scrap for the ones that could not be repaired.'))} title="Click for details"><Kpi label="Open / not repaired" value={S.open + S.failed} fmt={n => `${Math.round(n)}`} sub={`${S.open} in progress, ${S.failed} not repaired`} color={c.bad} delay={300} /></button>
      </div>

      <Card title="What the data says" sub={`${year} motor service register, worked out line by line`} delay={100}>
        <ul className="space-y-2 text-sm leading-snug">{lines.map((l, i) => <li key={i} className="flex gap-2"><span className="text-base">▸</span><span>{l}</span></li>)}</ul>
      </Card>

      <div className="grid lg:grid-cols-3 gap-5">
        <Card title="1 · Month by month" sub="Bars: cost. Line: motors sent for service · click a month for its details" delay={120} className="lg:col-span-2 flex flex-col" lift>
          <Chart option={combo} height={300} name="motor-month" onClick={p => { const m = months[p.dataIndex]; setPick({ kind: 'Month', name: `${MONTHS[m - 1]} ${year}`, match: j => j.month === m }) }} />
          <Caption>{months.length ? `${MONTHS[months[peak] - 1]} is the costliest month at ${rs(mc[peak])} (${pct(T ? mc[peak] / T : 0, 0)} of the total).` : 'No months selected.'}</Caption>
        </Card>
        <Card title="2 · Why motors failed" sub="Cost by fault found · click a slice or a name" delay={160} lift>
          <Chart option={faultDonut} height={250} name="motor-fault" onClick={p => setPick(by('Fault', j => j.fault, p.name))} />
          <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1 text-xs">{faults.map((f, i) => <button key={f.name} className="inline-flex items-center gap-1.5 hover:underline" onClick={open(by('Fault', j => j.fault, f.name))}><i className="w-2.5 h-2.5 rounded-sm" style={{ background: c.series[i % c.series.length] }} />{f.name} {pct(f.share, 0)}</button>)}</div>
        </Card>
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <Card title="3 · Where the cost sits" sub="Plant area, by cost · click a bar" delay={200} lift>
          <Chart option={areaBars.option} height={areaBars.height} name="motor-area" onClick={p => setPick(by('Plant area', j => j.area, p.name))} />
          <Caption>{areas[0] ? `${areas[0].name} takes ${pct(areas[0].share, 0)} of the cost (${areas[0].n} motors).` : ''}</Caption>
        </Card>
        <Card title="4 · Which kind of motor" sub="Motor type, by cost · click a bar" delay={240} lift>
          <Chart option={typeBars.option} height={typeBars.height} name="motor-type" onClick={p => setPick(by('Motor type', j => j.type, p.name))} />
          <Caption>{types[0] ? `${types[0].name} motors cost ${rs(types[0].cost)}; by number of motors the biggest group is ${[...types].sort((a, b) => b.n - a.n)[0].name} (${[...types].sort((a, b) => b.n - a.n)[0].n}).` : ''}</Caption>
        </Card>
      </div>

      <Card title="5 · The ten costliest jobs" sub={`Together ${pct(top10Share, 0)} of the cost. Click a line for its details.`} delay={280}
        right={S.biggest && <Badge tone="orange">biggest: {rs(cost(S.biggest))}</Badge>}>
        <JobsTable jobs={top} />
        <Caption>Big single jobs are where a repair-or-replace decision pays most: check a new or spare motor price before approving them.</Caption>
      </Card>
      <DetailDrawer pick={pick} onClose={() => setPick(null)} onPick={setPick} />
    </div>
  )
}
