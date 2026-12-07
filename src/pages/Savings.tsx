import { Fragment, useState } from 'react'
import { useApp } from '../theme'
import { Card, Chart, fmtTip, axisStyle } from '../components/Chart'
import { Badge, Kpi, Tip } from '../components/ui'
import { pct, rs, rsFull, sum } from '../lib/metrics'
import { dept } from '../departments'
import { useShow2025 } from '../lib/compare'

const short = (s: string) => s.split(' - ')[0]

export default function Savings() {
  const { c } = useApp()
  const plan = dept.plan
  const [pcts, setPcts] = useState(plan.ideas.map(i => ({ low: i.low, high: i.high })))
  const [open, setOpen] = useState<number | null>(null)
  const base = sum(dept.rows.map(r => r.amount))
  const lows = plan.ideas.map((i, k) => i.base * pcts[k].low), highs = plan.ideas.map((i, k) => i.base * pcts[k].high)
  const lowT = sum(lows), highT = sum(highs)
  const edit = (k: number, f: 'low' | 'high', v: string) => setPcts(p => p.map((x, i) => (i === k ? { ...x, [f]: Math.max(0, Math.min(100, +v || 0)) / 100 } : x)))
  const order = plan.ideas.map((_, k) => k).sort((a, b) => highs[b] - highs[a])

  const range = {
    grid: { left: 8, right: 100, top: 6, bottom: 6, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (ps: any[]) => { const k = order[ps[0].dataIndex]; return fmtTip([['Base (2026 Jan-Oct)', rs(plan.ideas[k].base)], ['Low saving', rs(lows[k])], ['High saving', rs(highs[k])]], short(plan.ideas[k].idea)) } },
    xAxis: { type: 'value', show: false },
    yAxis: { type: 'category', inverse: true, data: order.map(k => short(plan.ideas[k].idea)), ...axisStyle(c), axisLine: { show: false }, axisLabel: { color: c.text, fontSize: 11, width: 190, overflow: 'truncate' } },
    series: [
      { name: 'Low estimate', type: 'bar', stack: 's', barWidth: 14, data: order.map(k => ({ value: lows[k], itemStyle: { color: plan.ideas[k].type === 'Service' ? c.svc : c.spr } })) },
      { name: 'Extra up to high estimate', type: 'bar', stack: 's', barWidth: 14, data: order.map(k => ({ value: highs[k] - lows[k], itemStyle: { color: (plan.ideas[k].type === 'Service' ? c.svc : c.spr) + '55', borderRadius: [0, 5, 5, 0] } })),
        label: { show: true, position: 'right', color: c.sub, fontSize: 11, formatter: (p: any) => `${rs(lows[order[p.dataIndex]])} - ${rs(highs[order[p.dataIndex]])}` } },
    ],
  }
  const show2025 = useShow2025()
  const lk = plan.like && (!dept.likeNeedsOption || show2025) ? plan.like : null
  const cmp = (names: { name: string; y25: number; y26: number }[], title: string) => ({
    grid: { left: 8, right: 70, top: 22, bottom: 6, containLabel: true }, legend: { data: ['Jan-Oct 2025', 'Jan-Oct 2026'], top: 0, right: 0 },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (ps: any[]) => { const x = names[ps[0].dataIndex]; const ch = x.y25 ? (x.y26 - x.y25) / x.y25 : 0; return fmtTip([['Jan-Oct 2025', rs(x.y25)], ['Jan-Oct 2026', rs(x.y26)], ['Change', (ch >= 0 ? '+' : '') + pct(ch, 0)]], x.name) } },
    xAxis: { type: 'value', show: false },
    yAxis: { type: 'category', inverse: true, data: names.map(n => n.name), ...axisStyle(c), axisLine: { show: false }, axisLabel: { color: c.text, fontSize: 11, width: 170, overflow: 'truncate' } },
    series: [
      { name: 'Jan-Oct 2025', type: 'bar', barWidth: 8, data: names.map(n => n.y25), itemStyle: { color: c.grid === '#243052' ? '#6b7a99' : '#9aa6bd', borderRadius: [0, 4, 4, 0] } },
      { name: 'Jan-Oct 2026', type: 'bar', barWidth: 8, data: names.map(n => n.y26), itemStyle: { color: title === 'Service' ? c.svc : c.spr, borderRadius: [0, 4, 4, 0] },
        label: { show: true, position: 'right', color: c.sub, fontSize: 10, formatter: (p: any) => { const x = names[p.dataIndex]; if (!x.y25) return x.y26 ? 'new' : ''; const ch = (x.y26 - x.y25) / x.y25; return `${ch >= 0 ? '+' : ''}${Math.round(ch * 100)}%` } } },
    ],
  })

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-extrabold text-xl">Savings plan</h2>
        <p className="sub text-sm">Where {dept.name} maintenance cost can come down. Base = 2026 Jan-Oct actuals. The saving percentages are <b>estimates</b> ({dept.planSource.replace(/^Estimates /, '')}) - change them to test scenarios.</p>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Kpi label="2026 cost base (Jan-Oct)" value={base} fmt={rs} color="var(--text)" sub={rsFull(base)} />
        <Kpi label="Estimated saving (low)" value={lowT} fmt={rs} color={c.good} delay={80} sub={`${pct(lowT / base)} of base`} />
        <Kpi label="Estimated saving (high)" value={highT} fmt={rs} color={c.good} delay={160} sub={`${pct(highT / base)} of base`} />
        <Kpi label="Full-year equivalent" value={highT * plan.annualise} fmt={rs} color={c.series[2]} delay={240} sub={`${rs(lowT * plan.annualise)} - ${rs(highT * plan.annualise)} (x${plan.annualise}, 12/10 months)`} />
      </div>
      <Card title="🎯 Gap to a 40% saving target" sub="Honest check: do these ideas reach the target?">
        <div className="h-3 rounded-full overflow-hidden relative" style={{ background: 'var(--line)' }}>
          <div className="absolute inset-y-0 left-0" style={{ width: pct(lowT / base / plan.target, 0), background: c.good }} />
          <div className="absolute inset-y-0 left-0 opacity-50" style={{ width: pct(highT / base / plan.target, 0), background: c.good }} />
        </div>
        <p className="text-sm mt-2">Ideas reach <b>{pct(lowT / base)} - {pct(highT / base)}</b> of cost. A {pct(plan.target, 0)} target is {rs(base * plan.target)}, so even at the high estimate <b>{rs(base * plan.target - highT)}</b> is still to be found - mostly from stopping one-time/project spend and cutting repeat failures at the source.</p>
      </Card>
      <Card title="Saving potential by idea" sub="Solid = low estimate · light = up to the high estimate · blue = Service, orange = Spare">
        <Chart height={plan.ideas.length * 30 + 30} name="savings-by-idea" option={range} />
      </Card>
      <Card title="Edit the estimates" sub="Type your own low / high saving % - totals above update at once. Click a row for what to do.">
        <div className="overflow-auto"><table className="w-full text-xs">
          <thead><tr className="sub text-left"><th className="py-2">Idea</th><th>Type</th><th className="text-right">2026 base</th><th className="text-right">Low %</th><th className="text-right">High %</th><th className="text-right">Saving (Rs)</th></tr></thead>
          <tbody>{plan.ideas.map((i, k) => (
            <Fragment key={k}><tr onClick={() => setOpen(open === k ? null : k)} className="cursor-pointer hover:bg-[var(--card2)]" style={{ borderTop: '1px solid var(--line)' }}>
              <td className="py-2 pr-2 font-medium">{short(i.idea)}</td><td><Badge tone={i.type === 'Service' ? 'blue' : 'orange'}>{i.type}</Badge></td>
              <td className="text-right tabular-nums">{rs(i.base)}</td>
              {(['low', 'high'] as const).map(f => <td key={f} className="text-right" onClick={e => e.stopPropagation()}><input type="number" min={0} max={100} step={1} value={Math.round(pcts[k][f] * 1000) / 10} onChange={e => edit(k, f, e.target.value)}
                className="w-14 text-right rounded-md px-1.5 py-1 font-bold" style={{ background: 'var(--card2)', border: '1px solid var(--line)', color: 'var(--accent)' }} /></td>)}
              <td className="text-right tabular-nums">{rs(lows[k])} - {rs(highs[k])}</td></tr>
            {open === k && <tr><td colSpan={6} className="py-2 px-3 text-[13px] leading-snug" style={{ background: 'var(--card2)' }}><b>What to do: </b>{i.idea}.<br />{i.why}</td></tr>}</Fragment>))}
            <tr style={{ borderTop: '2px solid var(--line)' }} className="font-bold"><td className="py-2">Total</td><td /><td className="text-right">{rs(sum(plan.ideas.map(i => i.base)))}</td><td className="text-right">{pct(lowT / base)}</td><td className="text-right">{pct(highT / base)}</td><td className="text-right">{rs(lowT)} - {rs(highT)}</td></tr>
          </tbody></table></div>
      </Card>
      <Card title="One-time / project spend" sub="Governance, not a saving idea above - it overlaps with the category lines, so it is NOT added to the total">
        <p className="text-sm">One-time spend in 2026 (Jan-Oct): <b>{rs(plan.oneTime.base)}</b>{lk ? <> against <b>{rs(lk.onetime25)}</b> in the same months of 2025</> : <> ({pct(plan.oneTime.base / base, 0)} of all cost, booked on the one-time maintenance order)</>}. A separate approval gate / project budget could save {pct(plan.oneTime.low, 0)}-{pct(plan.oneTime.high, 0)} ({rs(plan.oneTime.base * plan.oneTime.low)} - {rs(plan.oneTime.base * plan.oneTime.high)}).</p>
      </Card>
      {lk && <>
      <div className="flex items-end justify-between"><div><h3 className="font-extrabold text-lg">Same months, last year</h3>
        <p className="sub text-xs">Like-for-like: 2025 is cut to Jan-Oct to match 2026. Nov-Dec 2025 is not used anywhere. <Tip>2025 has 12 months and 2026 only 10, so comparing full years would make 2026 look cheaper than it is.</Tip></p></div></div>
      <div className="grid grid-cols-3 gap-3">
        {[['Total', lk.total25, lk.total26, 'var(--text)'], ['Service', lk.svc25, lk.svc26, c.svc], ['Spare', lk.spr25, lk.spr26, c.spr]].map(([n, a, b, col]) => {
          const ch = ((b as number) - (a as number)) / (a as number)
          return <div key={n as string} className="card p-3 relative overflow-hidden"><span className="absolute left-0 inset-y-0 w-1.5" style={{ background: col as string }} />
            <div className="sub text-xs font-semibold uppercase">{n}</div><div className="font-extrabold text-xl tabular-nums">{rs(b as number)}</div>
            <div className="text-xs sub">2025: {rs(a as number)} · <b style={{ color: ch > 0 ? c.bad : c.good }}>{ch >= 0 ? '+' : ''}{pct(ch, 1)}</b></div></div>
        })}
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        <Card title="Service by category" sub="Jan-Oct 2025 vs Jan-Oct 2026"><Chart height={plan.svcCat.length * 46 + 40} name="service-like-for-like" option={cmp(plan.svcCat, 'Service')} /></Card>
        <Card title="Spare by category" sub="Jan-Oct 2025 vs Jan-Oct 2026"><Chart height={plan.sprCat.length * 46 + 40} name="spare-like-for-like" option={cmp(plan.sprCat, 'Spare')} /></Card>
      </div>
      </>}
      {!lk && (plan.like
        ? <p className="sub text-xs">Turn on <b>2025 data</b> in the header to compare with the same months of 2025.</p>
        : <p className="sub text-xs">No earlier-year {dept.name.toLowerCase()} file was given, so there is no last-year comparison here - every number is 2026 Jan-Oct only.</p>)}
      <div><h3 className="font-extrabold text-lg">Methods other industries use</h3><p className="sub text-xs">Mapped to what this data shows</p></div>
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
        {plan.methods.map((m, i) => (
          <div key={i} className="card lift p-4 fade-up" style={{ animationDelay: `${i * 40}ms` }}>
            <div className="font-bold text-sm">{m.method}</div><p className="text-xs sub mt-1">{m.what}</p>
            <p className="text-xs mt-2"><b>In your data: </b>{m.pattern}</p>
            <p className="text-xs mt-2 rounded-lg p-2" style={{ background: 'color-mix(in srgb, var(--accent) 10%, transparent)' }}><b>First step: </b>{m.first}</p>
          </div>))}
      </div>
    </div>
  )
}
