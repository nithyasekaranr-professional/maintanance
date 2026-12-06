import { useMemo, useState } from 'react'
import { useApp } from '../../theme'
import { Card, Chart, axisStyle, fmtTip } from '../../components/Chart'
import { hbar } from '../../lib/charts'
import { pct, rs } from '../../lib/metrics'
import { useMotor } from '../context'
import { BANDS, bandOf, group, type G } from '../model'
import { GroupTable, Caption } from '../parts'
import { by, DetailDrawer, type Pick } from '../detail'

export default function Faults() {
  const { jobs, year } = useMotor()
  const { c } = useApp()
  const [pick, setPick] = useState<Pick | null>(null)
  const faults = useMemo(() => group(jobs, j => j.fault), [jobs])
  const bands = useMemo(() => group(jobs, j => bandOf(j.kw)), [jobs])
  const types = useMemo(() => group(jobs, j => j.type), [jobs])
  const bandRows = BANDS.map(b => bands.find(x => x.name === b)).filter(Boolean) as G[]

  const fb = hbar(c, faults.map(f => ({ name: f.name, value: f.cost, share: f.share, tip: fmtTip([['Cost', rs(f.cost)], ['Motors', String(f.n)], ['Avg / motor', rs(f.avg)]], f.name) })), rs, c.series[0])
  const bandChart = {
    grid: { left: 6, right: 10, top: 38, bottom: 4, containLabel: true },
    legend: { data: ['Motors', 'Average cost'], top: 0, right: 56 },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    xAxis: { type: 'category', data: bandRows.map(b => b.name), ...axisStyle(c), axisLabel: { color: c.sub, fontSize: 10, interval: 0 } },
    yAxis: [{ type: 'value', minInterval: 1, ...axisStyle(c) }, { type: 'value', ...axisStyle(c), splitLine: { show: false }, axisLabel: { color: c.sub, fontSize: 10, formatter: (v: number) => rs(v).replace('Rs ', '') } }],
    series: [
      { name: 'Motors', type: 'bar', data: bandRows.map(b => b.n), barMaxWidth: 34, itemStyle: { color: c.svc, borderRadius: [5, 5, 0, 0] }, label: { show: true, position: 'top', color: c.text, fontSize: 11, fontWeight: 700 } },
      { name: 'Average cost', type: 'line', yAxisIndex: 1, data: bandRows.map(b => Math.round(b.avg)), symbol: 'circle', symbolSize: 9, lineStyle: { width: 3, color: c.spr }, itemStyle: { color: c.spr, borderColor: c.surface, borderWidth: 2 },
        label: { show: true, position: 'top', color: c.spr, fontSize: 10, fontWeight: 700, formatter: (p: any) => rs(p.value).replace('Rs ', '') } },
    ],
  }
  const tNames = types.map(t => t.name), fNames = faults.map(f => f.name)
  const cells: [number, number, number][] = []
  tNames.forEach((t, yi) => fNames.forEach((f, xi) => cells.push([xi, yi, jobs.filter(j => j.type === t && j.fault === f).length])))
  const heat = {
    grid: { left: 4, right: 10, top: 6, bottom: 56, containLabel: true },
    tooltip: { formatter: (p: any) => fmtTip([['Motors', String(p.value[2])]], `${tNames[p.value[1]]} · ${fNames[p.value[0]]}`) },
    xAxis: { type: 'category', data: fNames, ...axisStyle(c), axisLabel: { color: c.sub, fontSize: 10, interval: 0, rotate: 25 } },
    yAxis: { type: 'category', data: tNames, inverse: true, ...axisStyle(c), axisLabel: { color: c.text, fontSize: 10, width: 120, overflow: 'truncate' } },
    visualMap: { min: 0, max: Math.max(1, ...cells.map(x => x[2])), show: false, inRange: { color: c.seq } },
    series: [{ type: 'heatmap', data: cells, label: { show: true, color: c.text, fontSize: 11, formatter: (p: any) => (p.value[2] ? p.value[2] : '') }, itemStyle: { borderColor: c.surface, borderWidth: 2, borderRadius: 3 } }],
  }
  const top = faults[0]
  const costly = [...faults].sort((a, b) => b.avg - a.avg)[0]
  return (
    <div className="space-y-5">
      <div className="grid lg:grid-cols-5 gap-5">
        <Card className="lg:col-span-3" lift title="1 · What went wrong, by cost" sub="Fault is read from the problem and the work done (bearing, winding, both ...) · click a bar for details">
          <Chart option={fb.option} height={fb.height} name="motor-faults" onClick={p => setPick(by('Fault', j => j.fault, p.name))} />
          {top && <Caption>{top.name} is the largest cost: {rs(top.cost)} over {top.n} motors. The dearest fault per motor is {costly.name} at {rs(costly.avg)} on average.</Caption>}
        </Card>
        <Card className="lg:col-span-2" lift title="2 · Fault table" sub="Click a line for its details">
          <GroupTable rows={faults} label="Fault" sel={pick?.kind === 'Fault' ? pick.name : null} onPick={g => setPick(by('Fault', j => j.fault, g.name))} />
        </Card>
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <Card lift title="3 · Motor size" sub="Number of motors and average cost, by kW (HP and W converted to kW) · click a band">
          <Chart option={bandChart} height={290} name="motor-size" onClick={p => setPick(by('Motor size', j => bandOf(j.kw), bandRows[p.dataIndex].name))} />
          <Caption>{bandRows.length ? `Small motors (under 3 kW) are ${pct(bandRows.filter(b => /Under|1 to 3/.test(b.name)).reduce((a, b) => a + b.n, 0) / Math.max(1, jobs.length), 0)} of the count but big motors set the cost - compare the line with the bars.` : ''}</Caption>
        </Card>
        <Card lift title="4 · Motor type against fault" sub="Number of motors; darker = more · click a cell">
          <Chart option={heat} height={290} name="motor-heat" onClick={p => { const t = tNames[p.value[1]], f = fNames[p.value[0]]; if (p.value[2]) setPick({ kind: 'Group', name: `${t} · ${f}`, match: j => j.type === t && j.fault === f }) }} />
          <Caption>Read across a row to see what usually fails on that motor type, down a column to see which motors share a fault.</Caption>
        </Card>
      </div>
      <Card title="5 · Motor type table" sub={`${year}: every motor type with its cost, share and turnaround · click a line`}><GroupTable rows={types} label="Motor type" onPick={g => setPick(by('Motor type', j => j.type, g.name))} /></Card>
      <DetailDrawer pick={pick} onClose={() => setPick(null)} onPick={setPick} />
    </div>
  )
}
