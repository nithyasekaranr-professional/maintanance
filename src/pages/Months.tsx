import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useApp } from '../theme'
import { Card, Chart, fmtTip, axisStyle } from '../components/Chart'
import { Badge, Stat, Toggle } from '../components/ui'
import { hbar } from '../lib/charts'
import { groups, MONTHS, pct, rs, rsFull, sum, type Row } from '../lib/metrics'
import { returnInfo, whyMonth } from '../lib/describe'
import { dept } from '../departments'
import { ItemDrawer, MachineDrawer, VendorDrawer, type Ctx } from './Drawers'

type Type = 'Service' | 'Spare'
type Sel = { kind: 'item' | 'vendor' | 'machine'; key: string } | null

function MonthSection({ type, month }: { type: Type; month: number }) {
  const { rows, c, months } = useApp()
  const [sel, setSel] = useState<Sel>(null)
  const [all, setAll] = useState(false)
  const accent = type === 'Service' ? c.svc : c.spr
  const rowsType = useMemo(() => rows.filter(r => r.type === type), [rows, type])
  const rowsM = useMemo(() => rowsType.filter(r => r.month === month), [rowsType, month])
  const total = sum(rowsM.map(r => r.amount))
  const per = months.map(m => ({ m, v: sum(rowsType.filter(r => r.month === m).map(r => r.amount)) }))
  const rank = [...per].sort((a, b) => b.v - a.v).findIndex(x => x.m === month) + 1
  const others = per.filter(x => x.m !== month && x.v !== 0)
  const avgO = others.length ? sum(others.map(x => x.v)) / others.length : 0
  const diff = avgO ? (total - avgO) / avgO : 0
  const why = whyMonth(rowsType, month, months)
  const gen = new Set(dept.generalMissions)
  const ctx: Ctx = { type, rowsT: rowsM, total, monthLabel: `${MONTHS[month - 1]} ${dept.year}` }
  const open = (kind: NonNullable<Sel>['kind']) => (key: string) => setSel({ kind, key })
  const docs = new Set(rowsM.filter(r => r.isPurchase === 1).map(r => r.doc)).size
  const ret = returnInfo(rowsM)

  if (!rowsM.length) return <Card title={`${type} - ${MONTHS[month - 1]}`}><p className="sub text-sm">No {type.toLowerCase()} bills in this month.</p></Card>

  const machines = groups(rowsM, r => r.mission, 'docs', total)
  const vendors = groups(rowsM, r => r.vendor, 'docs', total)
  const problems = groups(rowsM, r => r.purpose, 'docs', total)
  const items = groups(rowsM, r => r.item, 'item', total)
  const bm = hbar(c, machines.slice(0, 8).map(m => ({ name: m.name, value: m.amount, share: m.share, hatch: gen.has(m.name), tip: fmtTip([['Amount', rs(m.amount)], ['Share of month', pct(m.share)], ['Documents', String(m.docs)]], m.name) })), rs, accent)
  const bv = hbar(c, vendors.slice(0, 8).map(v => ({ name: v.name, value: v.amount, share: v.share, tip: fmtTip([['Amount', rs(v.amount)], ['Share of month', pct(v.share)], ['Documents', String(v.docs)]], v.name) })), rs, accent)
  const bp = hbar(c, problems.slice(0, 8).map(p => ({ name: p.name, value: p.amount, share: p.share, color: c.series[2], tip: fmtTip([['Amount', rs(p.amount)], ['Share of month', pct(p.share)]], p.name) })), rs)
  const bi = hbar(c, items.slice(0, 6).map(i => ({ name: i.name, value: i.amount, share: i.share, tip: fmtTip([['Amount', rs(i.amount)], ['Share', pct(i.share)], [type === 'Service' ? 'Times done' : 'Times bought', String(i.purchases)]], i.name) })), rs, accent)

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <span className="w-3 h-8 rounded-full" style={{ background: accent }} />
        <h2 className="font-extrabold text-xl">{type} - {MONTHS[month - 1]} {dept.year}</h2>
        {why.peak && <Badge tone="orange">★ Highest {type.toLowerCase()} month</Badge>}
        <Badge tone="gray">rank {rank} of {months.length}</Badge>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <Stat label={`${type} cost`} value={rs(total)} sub={rsFull(total)} />
        <Stat label="vs average month" value={<span style={{ color: diff > 0 ? c.bad : c.good }}>{diff >= 0 ? '+' : ''}{pct(diff, 0)}</span>} sub={`avg ${rs(avgO)}`} />
        <Stat label="Documents" value={docs} sub={`${rowsM.length} lines`} />
        <Stat label="Vendors / machines" value={`${vendors.length} / ${machines.length}`} />
        <Stat label="Returned back" value={ret.lines ? rs(ret.amount) : 'None'} sub={ret.lines ? `${pct(ret.rate)} of billed` : 'no credits'} />
        <Stat label="Top problem" value={<span className="text-xs leading-tight block">{problems[0].name}</span>} sub={pct(problems[0].share, 0) + ' of month'} />
      </div>

      <Card title="💡 Why was this month's cost like this?" sub={why.peak ? 'This is the most expensive month - here is what pushed it up' : 'What made up this month'}>
        <ul className="space-y-2 text-[13px] leading-snug">{why.lines.map((l, i) => <li key={i} className="flex gap-2"><span style={{ color: accent }}>●</span><span>{l}</span></li>)}</ul>
      </Card>

      <div className="grid lg:grid-cols-2 gap-4">
        <Card title="Which machine cost more" sub={<>Click a bar for its detail · <b>▨ general group</b> = not tied to one machine</>}><Chart height={bm.height} name={`${type}-month-machines`} option={bm.option} onClick={p => open('machine')(p.name)} /></Card>
        <Card title="Which vendors billed more" sub="Click a bar for the vendor profile"><Chart height={bv.height} name={`${type}-month-vendors`} option={bv.option} onClick={p => open('vendor')(p.name)} /></Card>
        <Card title="Which problems / work types came more" sub="By purpose"><Chart height={bp.height} name={`${type}-month-problems`} option={bp.option} /></Card>
        <Card title={`Biggest ${type === 'Service' ? 'services' : 'spares'} in the month`} sub="Click for the description"><Chart height={bi.height} name={`${type}-month-items`} option={bi.option} onClick={p => open('item')(p.name)} /></Card>
      </div>

      <Card title="Vendor by vendor - which machine, which problem, and returns" sub={`Everything each vendor did in ${MONTHS[month - 1]}. "Return rate" = credits / returns as a share of what the vendor billed.`}
        right={<Toggle on={all} onChange={setAll} label={all ? 'Top 8' : `All ${vendors.length}`} />}>
        <div className="grid md:grid-cols-2 gap-3">
          {(all ? vendors : vendors.slice(0, 8)).map(v => {
            const mg = groups(v.rows, r => r.mission, 'docs', v.amount), pg = groups(v.rows, r => r.purpose, 'docs', v.amount), ig = groups(v.rows, r => r.item, 'item', v.amount), r = returnInfo(v.rows)
            return (
              <div key={v.name} className="rounded-xl p-3" style={{ background: 'var(--card2)', border: '1px solid var(--line)' }}>
                <div className="flex justify-between gap-2 items-start">
                  <button className="text-left font-bold text-sm underline-offset-2 hover:underline" onClick={() => open('vendor')(v.name)}>{v.name}</button>
                  <div className="text-right shrink-0"><div className="font-extrabold tabular-nums">{rs(v.amount)}</div><div className="sub text-[11px]">{pct(v.share, 0)} of month</div></div>
                </div>
                <div className="mt-2 space-y-1.5 text-xs">
                  <div><span className="sub font-semibold">Machine: </span>{mg.slice(0, 3).map(m => <span key={m.name} className="mr-2"><b>{m.name}</b> {rs(m.amount)}</span>)}{mg.length > 3 && <span className="sub">+{mg.length - 3} more</span>}</div>
                  <div><span className="sub font-semibold">Problem solved: </span>{pg.slice(0, 3).map(p => <span key={p.name} className="mr-2"><b>{p.name}</b> {rs(p.amount)}</span>)}</div>
                  <div><span className="sub font-semibold">Items: </span>{ig.slice(0, 2).map(i => <span key={i.name} className="mr-2">{i.name.slice(0, 40)} ({rs(i.amount)})</span>)}{ig.length > 2 && <span className="sub">+{ig.length - 2} more</span>}</div>
                  <div className="flex items-center gap-2 pt-1">{r.lines
                    ? <Badge tone="amber" title="Credits / returns netted in cost">↩ Returned {rs(r.amount)} · {pct(r.rate)} return rate · {r.lines} line(s)</Badge>
                    : <Badge tone="green">✓ No returns</Badge>}</div>
                </div>
              </div>)
          })}
        </div>
      </Card>

      <ItemDrawer name={sel?.kind === 'item' ? sel.key : null} ctx={ctx} onClose={() => setSel(null)} onVendor={open('vendor')} />
      <VendorDrawer name={sel?.kind === 'vendor' ? sel.key : null} ctx={ctx} onClose={() => setSel(null)} onItem={open('item')} />
      <MachineDrawer name={sel?.kind === 'machine' ? sel.key : null} ctx={ctx} onClose={() => setSel(null)} onItem={open('item')} />
    </section>
  )
}

export default function Months() {
  const { rows, c, months } = useApp()
  const [sp, setSp] = useSearchParams()
  const T = useMemo(() => months.map(m => {
    const rs_ = rows.filter(r => r.month === m)
    return { m, svc: sum(rs_.filter(r => r.type === 'Service').map(r => r.amount)), spr: sum(rs_.filter(r => r.type === 'Spare').map(r => r.amount)), t: sum(rs_.map(r => r.amount)) }
  }), [rows, months])
  const grand = sum(T.map(x => x.t))
  const peak = T.reduce((a, b) => (b.t > a.t ? b : a), T[0]), low = T.reduce((a, b) => (b.t < a.t ? b : a), T[0])
  const asked = +(sp.get('m') ?? 0)
  const month = months.includes(asked) ? asked : peak.m
  const avgM = grand / T.length
  const select = (m: number) => setSp({ m: String(m) }, { replace: true })

  const over = {
    grid: { left: 6, right: 8, top: 30, bottom: 4, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (ps: any[]) => { const x = T[ps[0].dataIndex]; return fmtTip([['Service', rs(x.svc)], ['Spare', rs(x.spr)], ['Total', rs(x.t)], ['Share of total', pct(grand ? x.t / grand : 0)]], MONTHS[x.m - 1] + ' 2026') } },
    xAxis: { type: 'category', data: T.map(x => MONTHS[x.m - 1]), ...axisStyle(c) },
    yAxis: { type: 'value', ...axisStyle(c), axisLabel: { color: c.sub, fontSize: 10, formatter: (v: number) => rs(v).replace('Rs ', '') } },
    series: [{ type: 'bar', barMaxWidth: 40, data: T.map(x => ({ value: x.t, itemStyle: { color: x.m === month ? c.series[0] : c.series[0] + '66', borderRadius: [6, 6, 0, 0], borderColor: x.m === peak.m ? c.warn : 'transparent', borderWidth: x.m === peak.m ? 2 : 0 } })),
      label: { show: true, position: 'top', color: c.text, fontSize: 10, formatter: (p: any) => `${rs(p.value).replace('Rs ', '')}\n${pct(grand ? p.value / grand : 0, 0)}` },
      markLine: { silent: true, symbol: 'none', lineStyle: { color: c.sub, type: 'dashed' }, label: { color: c.sub, formatter: `avg ${rs(avgM)}`, fontSize: 10 }, data: [{ yAxis: avgM }] } }],
  }
  const chg = T.map((x, i) => (i === 0 || !T[i - 1].t ? null : (x.t - T[i - 1].t) / Math.abs(T[i - 1].t)))
  const mom = {
    grid: { left: 6, right: 8, top: 22, bottom: 4, containLabel: true },
    tooltip: { trigger: 'axis', formatter: (ps: any[]) => { const i = ps[0].dataIndex; return i === 0 || chg[i] === null ? 'First month' : fmtTip([['Change vs previous month', (chg[i]! >= 0 ? '+' : '') + pct(chg[i]!, 0)], ['Amount', rs(T[i].t - T[i - 1].t)]], MONTHS[T[i].m - 1]) } },
    xAxis: { type: 'category', data: T.map(x => MONTHS[x.m - 1]), ...axisStyle(c) }, yAxis: { type: 'value', show: false },
    series: [{ type: 'bar', barMaxWidth: 30, data: chg.map(v => ({ value: v ?? 0, itemStyle: { color: (v ?? 0) >= 0 ? c.bad : c.good, borderRadius: (v ?? 0) >= 0 ? [5, 5, 0, 0] : [0, 0, 5, 5] } })),
      label: { show: true, color: c.sub, fontSize: 10, position: 'top', formatter: (p: any) => (chg[p.dataIndex] === null ? '' : `${p.value >= 0 ? '+' : ''}${Math.round(p.value * 100)}%`) } }],
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-extrabold text-xl">Month-wise details</h2>
        <p className="sub text-sm">Pick a month to see which machines, vendors and problems cost the most - for Service and Spare.</p>
      </div>
      <div className="flex gap-2.5 overflow-x-auto pb-2 -mx-1 px-1">
        {T.map(x => (
          <button key={x.m} onClick={() => select(x.m)} aria-pressed={x.m === month}
            className="card lift shrink-0 w-[132px] p-3 text-left" style={x.m === month ? { borderColor: 'var(--accent)', boxShadow: '0 0 0 2px var(--accent), 0 12px 28px -10px var(--accent)' } : undefined}>
            <div className="flex items-center justify-between"><b>{MONTHS[x.m - 1]}</b>{x.m === peak.m ? <Badge tone="red">Highest</Badge> : x.m === low.m ? <Badge tone="green">Lowest</Badge> : null}</div>
            <div className="font-extrabold text-lg tabular-nums mt-1">{rs(x.t)}</div>
            <div className="sub text-[11px]">{pct(grand ? x.t / grand : 0)} of total</div>
            <div className="flex h-1.5 rounded-full overflow-hidden mt-2" style={{ background: 'var(--line)' }}><i style={{ width: pct(x.t ? x.svc / x.t : 0, 0), background: c.svc }} /><i style={{ width: pct(x.t ? x.spr / x.t : 0, 0), background: c.spr }} /></div>
          </button>))}
      </div>
      <div className="grid lg:grid-cols-5 gap-4">
        <Card className="lg:col-span-3" title="Which month cost the most" sub={`${MONTHS[peak.m - 1]} is the highest (${rs(peak.t)}, ${pct(grand ? peak.t / grand : 0)} of total); ${MONTHS[low.m - 1]} the lowest (${rs(low.t)}). Click a bar.`}>
          <Chart height={290} name="month-totals" option={over} onClick={p => p.dataIndex != null && select(T[p.dataIndex].m)} /></Card>
        <Card className="lg:col-span-2" title="Change vs previous month" sub="Red = cost went up · green = went down"><Chart height={290} name="month-change" option={mom} /></Card>
      </div>
      <MonthSection key={`s${month}`} type="Service" month={month} />
      <MonthSection key={`p${month}`} type="Spare" month={month} />
    </div>
  )
}
