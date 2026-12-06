import { useState } from 'react'
import { useApp } from '../theme'
import { Card, Chart, fmtTip } from '../components/Chart'
import { Badge, Kpi, Tabs } from '../components/ui'
import { hbar } from '../lib/charts'
import { pct, rs, rsFull, sum } from '../lib/metrics'
import { savingHint } from '../lib/describe'
import { dept } from '../departments'

const nice = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Equipment serviced again and again. Electrical 2026: from the 2025 vs 2026 workbook. Mechanical and Electrical 2025: counted from the data. */
export default function RepeatServicing() {
  const { c } = useApp()
  const [sort, setSort] = useState<'By cost' | 'By purchases'>('By purchases')
  const cfg = dept.repeatServicing
  const list = dept.plan.repeatServicing
  if (!list.length) return <Card title={cfg.title}><p className="sub text-sm">No machine was serviced more than once.</p></Card>
  const totalCost = sum(list.map(r => r.total)), totalTimes = sum(list.map(r => r.times))
  const top = list.slice().sort((a, b) => b.times - a.times || b.total - a.total)[0] // most repeated
  const byCost = sort === 'By cost'
  const shown = list.slice().sort((a, b) => byCost ? b.total - a.total || b.times - a.times : b.times - a.times || b.total - a.total)
  const dear = list.slice().sort((a, b) => b.avg - a.avg)[0]   // most expensive per visit
  const hint = savingHint(cfg.hintPurpose)
  const b = hbar(c, shown.map(r => ({ name: nice(r.equipment), value: byCost ? r.total : r.times, color: r === top ? c.spr : c.svc,
    label: byCost ? `${rs(r.total)} (${pct(r.total / totalCost, 0)}) · ${r.times}×` : `${r.times}× · ${rs(r.total)} (${pct(r.total / totalCost, 0)})`,
    tip: fmtTip([['Times serviced', String(r.times)], ['Total cost', rsFull(r.total)], ['Average per service', rsFull(r.avg)], ['Share of this table', pct(r.total / totalCost)]], nice(r.equipment)) })), byCost ? rs : n => `${n}×`)
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi label={`${nice(top.equipment)} services`} value={top.times} fmt={n => Math.round(n).toString()} color={c.spr} sub={`${rsFull(top.total)} · ${rsFull(top.avg)} each`} />
        <Kpi label="Repeat services listed" value={totalTimes} fmt={n => Math.round(n).toString()} color={c.svc} delay={80} sub={`${list.length} equipment groups`} />
        <Kpi label="Cost of these services" value={totalCost} fmt={rs} color={c.svc} delay={160} sub={dept.period} />
        <Kpi label="Biggest cost per visit" value={dear.avg} fmt={rsFull} color={c.series[2]} delay={240} sub={nice(dear.equipment)} />
      </div>
      <div className="flex justify-end"><Tabs tabs={['By cost', 'By purchases'] as ('By cost' | 'By purchases')[]} value={sort} onChange={setSort} /></div>
      <div className="grid lg:grid-cols-5 gap-4">
        <Card className="lg:col-span-3" title={`${cfg.title} - ${byCost ? 'by cost' : 'by times serviced'}`} sub={`Bars = ${byCost ? 'total service cost' : 'times serviced'} in ${dept.period} · orange = most repeated (${nice(top.equipment)})`}>
          <Chart height={b.height} name="repeat-servicing" option={b.option} /></Card>
        <Card className="lg:col-span-2" title="💡 What it tells us">
          <ul className="space-y-2 text-[13px] leading-snug list-disc ml-4">
            <li><b>{nice(top.equipment)}</b> was serviced <b>{top.times} times</b> ({rsFull(top.total)}) - {pct(top.times / totalTimes, 0)} of all the repeat services below.</li>
            <li>An average visit is about {rsFull(totalCost / totalTimes)}, so one bill rarely looks big, but together it is {rs(totalCost)}.</li>
            <li><b>{nice(dear.equipment)}</b> costs the most per visit ({rsFull(dear.avg)}).</li>
            <li>{cfg.advice}</li>
          </ul>
          {hint && <div className="mt-3 rounded-lg p-2.5 text-xs" style={{ background: 'color-mix(in srgb, var(--good) 12%, transparent)' }}>💰 <b>Savings idea:</b> {hint.idea} ({pct(hint.low, 0)}-{pct(hint.high, 0)}). {hint.why}</div>}
        </Card>
      </div>
      <Card title="Repeat services - table" sub={cfg.source}>
        <div className="overflow-auto"><table className="w-full text-sm">
          <thead><tr className="sub text-xs text-left"><th className="py-2">Equipment</th><th className="text-right">Times serviced</th><th className="text-right">Total cost</th><th className="text-right">Avg per service</th><th className="text-right">Share</th></tr></thead>
          <tbody>{shown.map(r => (
            <tr key={r.equipment} style={{ borderTop: '1px solid var(--line)', background: r === top ? 'color-mix(in srgb, var(--accent2) 10%, transparent)' : undefined }}>
              <td className="py-2 font-semibold">{nice(r.equipment)} {r === top && <Badge tone="orange">most repeated</Badge>}</td>
              <td className="text-right tabular-nums">{r.times}</td><td className="text-right tabular-nums">{rsFull(r.total)}</td><td className="text-right tabular-nums">{rsFull(r.avg)}</td><td className="text-right tabular-nums">{pct(r.total / totalCost)}</td></tr>))}
            <tr style={{ borderTop: '2px solid var(--line)' }} className="font-bold"><td className="py-2">Total</td><td className="text-right">{totalTimes}</td><td className="text-right">{rsFull(totalCost)}</td><td className="text-right">{rsFull(totalCost / totalTimes)}</td><td className="text-right">100%</td></tr></tbody></table></div>
      </Card>
    </div>
  )
}
