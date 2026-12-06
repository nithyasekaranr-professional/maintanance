import { useMemo, useState } from 'react'
import { useApp } from '../../theme'
import { Card, Chart, axisStyle, fmtTip } from '../../components/Chart'
import { Badge, Stat } from '../../components/ui'
import { hbar } from '../../lib/charts'
import { MONTHS, pct, rs, rsFull } from '../../lib/metrics'
import { useMotor } from '../context'
import { group, monthlyCost, monthlyCount, summarise, total } from '../model'
import { JobsTable, Caption } from '../parts'
import { by, DetailDrawer, type Pick } from '../detail'

export default function Months() {
  const { jobs, months, year, avail } = useMotor()
  const { c } = useApp()
  const [sel, setSel] = useState<number | null>(null)
  const [pick, setPick] = useState<Pick | null>(null)
  const month = sel !== null && months.includes(sel) ? sel : months[months.length - 1]
  const mc = monthlyCost(jobs, months), mn = monthlyCount(jobs, months), T = total(jobs)
  const mj = useMemo(() => jobs.filter(j => j.month === month), [jobs, month])
  const S = summarise(mj)
  const others = months.filter(m => m !== month && jobs.some(j => j.month === m))
  const avgOthers = others.length ? others.reduce((a, m) => a + total(jobs.filter(j => j.month === m)), 0) / others.length : 0
  const diff = avgOthers ? (S.cost - avgOthers) / avgOthers : 0
  const faults = group(mj, j => j.fault, S.cost), vendors = group(mj, j => j.vendor, S.cost)
  const rank = [...mc].sort((a, b) => b - a).indexOf(S.cost) + 1

  const chart = {
    grid: { left: 6, right: 8, top: 30, bottom: 4, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (ps: any[]) => { const i = ps[0].dataIndex
      return fmtTip([['Cost', rs(mc[i])], ['Motors', String(mn[i])], ['Share of total', pct(T ? mc[i] / T : 0)]], `${MONTHS[months[i] - 1]} ${year}`) } },
    xAxis: { type: 'category', data: months.map(m => MONTHS[m - 1]), ...axisStyle(c) },
    yAxis: { type: 'value', ...axisStyle(c), axisLabel: { color: c.sub, fontSize: 10, formatter: (v: number) => rs(v).replace('Rs ', '') } },
    series: [{ type: 'bar', barMaxWidth: 38, data: mc.map((v, i) => ({ value: v, itemStyle: { color: months[i] === month ? c.spr : c.svc, borderRadius: [5, 5, 0, 0] } })),
      label: { show: true, position: 'top', color: c.text, fontSize: 10, fontWeight: 700, formatter: (p: any) => (p.value ? rs(p.value).replace('Rs ', '') : '') } }],
  }
  const fb = hbar(c, faults.map(f => ({ name: f.name, value: f.cost, share: f.share, tip: fmtTip([['Cost', rs(f.cost)], ['Motors', String(f.n)]], f.name) })), rs, c.series[0])
  const vb = hbar(c, vendors.map(f => ({ name: f.name, value: f.cost, share: f.share, tip: fmtTip([['Cost', rs(f.cost)], ['Motors', String(f.n)]], f.name) })), rs, c.series[2])

  return (
    <div className="space-y-5">
      <Card title="Pick a month" sub="Click a bar or a month name below to see every motor sent that month" lift>
        <Chart option={chart} height={230} name="motor-months" onClick={p => setSel(months[p.dataIndex])} />
        <div className="flex flex-wrap gap-2 mt-2">{avail.filter(m => months.includes(m)).map(m => <button key={m} className={`chip ${m === month ? 'on' : ''}`} onClick={() => setSel(m)}>{MONTHS[m - 1]}</button>)}</div>
      </Card>
      {month && (
        <section className="space-y-4">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="w-3 h-8 rounded-full" style={{ background: c.spr }} />
            <h2 className="font-extrabold text-xl">{MONTHS[month - 1]} {year}</h2>
            <button className="chip" onClick={() => setPick({ kind: 'Month', name: `${MONTHS[month - 1]} ${year}`, match: j => j.month === month })}>📝 Insight for this month</button>
            {rank === 1 && S.cost > 0 && <Badge tone="orange">★ Costliest month</Badge>}
            <Badge tone="gray">rank {rank} of {months.length}</Badge>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <Stat label="Cost" value={rs(S.cost)} sub={rsFull(S.cost)} />
            <Stat label="vs average month" value={<span style={{ color: diff > 0 ? c.bad : c.good }}>{diff >= 0 ? '+' : ''}{pct(diff, 0)}</span>} sub={`avg ${rs(avgOthers)}`} />
            <Stat label="Motors sent" value={S.n} sub={`${S.bearing + S.both} with bearing fault`} />
            <Stat label="Average / motor" value={rs(S.avg)} />
            <Stat label="Turnaround" value={S.leadMedian === null ? 'n/a' : `${Math.round(S.leadMedian)} days`} sub={`${S.leadN} with date`} />
            <Stat label="Open / not repaired" value={S.open + S.failed} />
          </div>
          <div className="grid lg:grid-cols-2 gap-5">
            <Card title="Faults this month" sub="Click a bar for that fault this month" lift><Chart option={fb.option} height={fb.height} name="motor-month-faults" onClick={p => setPick({ kind: 'Group', name: `${p.name} · ${MONTHS[month - 1]} ${year}`, match: j => j.month === month && j.fault === p.name })} /></Card>
            <Card title="Vendors this month" sub="Click a bar for the vendor's details" lift><Chart option={vb.option} height={vb.height} name="motor-month-vendors" onClick={p => setPick(by('Vendor', j => j.vendor, p.name))} />
              <Caption>{vendors[0] ? `${vendors[0].name} did ${vendors[0].n} of ${S.n} motors (${pct(vendors[0].share, 0)} of the cost).` : ''}</Caption></Card>
          </div>
          <Card title={`Every motor sent in ${MONTHS[month - 1]}`} sub="Click a line for the full details"><JobsTable jobs={mj} /></Card>
        </section>)}
      <DetailDrawer pick={pick} onClose={() => setPick(null)} onPick={setPick} />
    </div>
  )
}
