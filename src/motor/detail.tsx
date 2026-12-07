import { useMemo } from 'react'
import { useApp } from '../theme'
import { axisStyle, Card, Chart, fmtTip } from '../components/Chart'
import { Badge, Drawer, Stat } from '../components/ui'
import { hbar } from '../lib/charts'
import { MONTHS, pct, rs, rsFull } from '../lib/metrics'
import { useMotor } from './context'
import { useShowPrev } from './prev'
import { ALL, bandOf, dateText, group, monthlyCost, monthlyCount, quickReturns, repeatUnits, summarise, YEARS, type Job } from './model'
import { explain, type Pick } from './explain'
import { amt, JobsTable } from './parts'
import { VendorRecon } from './ReconPanel'

export type { Pick } from './explain'
export { by } from './explain'

/** Breakdowns shown in the drawer, leaving out the dimension that was clicked. */
const DIMS: [string, (j: Job) => string][] = [['Fault', j => j.fault], ['Vendor', j => j.vendor], ['Motor type', j => j.type], ['Plant area', j => j.area], ['Motor size', j => bandOf(j.kw)]]

/** Details and insight for anything clicked in Motor service: a fault, vendor, area, motor type, size, month, machine or a set of motors. */
export function DetailDrawer({ pick, onClose, onPick }: { pick: Pick | null; onClose: () => void; onPick?: (p: Pick) => void }) {
  const { jobs, months, year } = useMotor()
  const { c } = useApp()
  const show = useShowPrev()
  const sub = useMemo(() => (pick ? jobs.filter(pick.match).sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0)) : []), [pick, jobs])
  if (!pick) return null
  const S = summarise(sub), A = summarise(jobs)
  const { lines, action } = explain(pick, sub, jobs, months, year)
  const quick = new Set(quickReturns(jobs))
  const nQuick = sub.filter(j => quick.has(j)).length // found on the whole year, as in the text
  const rep = repeatUnits(sub)

  const mc = monthlyCost(pick.kind === 'Month' ? jobs : sub, months), mn = monthlyCount(pick.kind === 'Month' ? jobs : sub, months)
  const hi = pick.kind === 'Month' ? sub[0]?.month : null
  const trend = {
    grid: { left: 6, right: 8, top: 26, bottom: 4, containLabel: true },
    legend: { data: ['Cost', 'Motors'], top: 0, right: 40 },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (ps: any[]) => { const i = ps[0].dataIndex
      return fmtTip([['Cost', rs(mc[i])], ['Motors', String(mn[i])], ['Avg / motor', mn[i] ? rs(mc[i] / mn[i]) : '-']], `${MONTHS[months[i] - 1]} ${year}`) } },
    xAxis: { type: 'category', data: months.map(m => MONTHS[m - 1]), ...axisStyle(c) },
    yAxis: [{ type: 'value', ...axisStyle(c), axisLabel: { color: c.sub, fontSize: 10, formatter: (v: number) => rs(v).replace('Rs ', '') } }, { type: 'value', show: false, minInterval: 1 }],
    series: [
      { name: 'Cost', type: 'bar', barMaxWidth: 26, data: mc.map((v, i) => ({ value: v, itemStyle: { color: hi && months[i] !== hi ? c.svc + '55' : c.svc, borderRadius: [4, 4, 0, 0] } })) },
      { name: 'Motors', type: 'line', yAxisIndex: 1, data: mn, smooth: true, symbol: 'circle', symbolSize: 6, lineStyle: { width: 2, color: c.spr }, itemStyle: { color: c.spr } },
    ],
  }
  // the same thing in the other years, same months (only while the 2024 & 2025 option is on)
  const years = show && !pick.noYears ? YEARS.map(y => { const js = ALL.filter(j => j.year === y && months.includes(j.month) && pick.match(j)); return { y, S: summarise(js) } }) : []
  const dims = DIMS.filter(([k]) => k !== pick.kind).slice(0, 3)

  return (
    <Drawer open onClose={onClose} title={pick.name} subtitle={`${pick.kind} · ${year} · ${months.length ? `${MONTHS[months[0] - 1]} - ${MONTHS[months[months.length - 1] - 1]}` : ''}`}
      badges={<><Badge tone="blue">{pct(A.cost ? S.cost / A.cost : 0, 1)} of the cost</Badge><Badge tone="gray">{S.n} of {A.n} motors</Badge>
        {nQuick > 0 && <Badge tone="orange">↻ {nQuick} quick returns</Badge>}{S.open + S.failed > 0 && <Badge tone="red">{S.open + S.failed} open / not repaired</Badge>}</>}>
      <div className="grid grid-cols-2 gap-2.5">
        <Stat label="Cost" value={rs(S.cost)} sub={rsFull(S.cost)} />
        <Stat label="Motors" value={S.n} sub={`${S.serviced} serviced and received`} />
        <Stat label="Average / motor" value={S.serviced ? rs(S.avg) : 'n/a'} sub={`year average ${rs(A.avg)}`} />
        <Stat label="Middle bill" value={S.median ? rs(S.median) : 'n/a'} sub="half the billed jobs cost less" />
        <Stat label="Turnaround (middle)" value={S.leadMedian === null ? 'n/a' : `${Math.round(S.leadMedian)} days`} sub={`${S.leadN} with a receiving date · ${S.slow} over 30 days`} />
        <Stat label="Bearing / winding" value={`${S.bearing + S.both} / ${S.winding + S.both}`} sub={`${S.both} had both`} />
      </div>

      {pick.kind === 'Vendor' && <VendorRecon vendor={pick.name} />}

      <Card title={<span>📝 What the data says</span>}>
        <ul className="space-y-2 text-[13px] leading-snug">{lines.map((l, i) => <li key={i} className="flex gap-2"><span>▸</span><span>{l}</span></li>)}</ul>
        {action && <div className="mt-3 rounded-lg p-2.5 text-xs" style={{ background: 'color-mix(in srgb, var(--good) 12%, transparent)' }}>💡 <b>What to do:</b> {action}</div>}
      </Card>

      <Card title={pick.kind === 'Month' ? 'This month against the others' : 'Month by month'} sub="Bars: cost · line: motors sent"><Chart height={210} name="motor-detail-months" option={trend} /></Card>

      {years.length > 0 && <Card title="Same in other years" sub={`Same months (${months.length ? `${MONTHS[months[0] - 1]} - ${MONTHS[months[months.length - 1] - 1]}` : ''}) in each year`}>
        <div className="mo-scroll"><table className="mo-tbl"><thead><tr><th>Year</th><th className="r">Motors</th><th className="r">Cost</th><th className="r">Avg / motor</th><th className="r">Median days</th></tr></thead>
          <tbody>{years.map(({ y, S: s }) => <tr key={y} style={y === year ? { background: 'color-mix(in srgb, var(--accent) 12%, transparent)' } : undefined}><td className="font-semibold">{y}</td><td className="r">{s.n}</td><td className="r">{rs(s.cost)}</td><td className="r">{s.serviced ? rs(s.avg) : '-'}</td><td className="r">{s.leadMedian === null ? '-' : Math.round(s.leadMedian)}</td></tr>)}</tbody></table></div>
      </Card>}

      {sub.length > 1 && dims.map(([k, key], di) => {
        const g = group(sub, key, S.cost)
        const b = hbar(c, g.slice(0, 8).map(x => ({ name: x.name, value: x.cost, share: x.share, tip: fmtTip([['Cost', rs(x.cost)], ['Motors', String(x.n)], ['Avg / motor', rs(x.avg)]], x.name) + (onPick ? '<div style="opacity:.6;margin-top:4px">Click to open</div>' : '') })), rs, c.series[(di + 1) % c.series.length])
        return <Card key={k} title={`By ${k.toLowerCase()}`} sub={`${g.length} ${k === 'Vendor' ? 'vendors' : 'groups'}${onPick ? ' · click a bar to open it' : ''}`}>
          <Chart height={b.height} name={`motor-detail-${k}`} option={b.option} onClick={onPick ? p => onPick({ kind: k, name: p.name, match: j => key(j) === p.name }) : undefined} /></Card>
      })}

      {rep.length > 0 && <Card title="Motors sent more than once" sub="Same machine and motor name (fans left out)">
        <div className="space-y-2">{rep.slice(0, 6).map(u => <div key={u.key} className="rounded-xl p-2.5 glass text-xs">
          <div className="flex justify-between gap-2"><b>{u.motor} <span className="sub font-normal">· {u.machine}</span></b><span><b>{u.times}x</b> · {rs(u.cost)}</span></div>
          <div className="sub mt-1">{u.jobs.map((j, i) => <span key={i}>{i ? ' → ' : ''}{dateText(j.sent)} {j.vendor} ({j.fault.toLowerCase()}, {amt(j)}){quick.has(j) ? ' ↻' : ''}</span>)}</div></div>)}</div>
      </Card>}

      <Card title={`Every motor (${sub.length})`} sub="Costliest first · click a line for its full details"><JobsTable jobs={sub} /></Card>
    </Drawer>
  )
}
