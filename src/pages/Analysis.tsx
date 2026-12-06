import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useApp } from '../theme'
import { Card, Chart, fmtTip } from '../components/Chart'
import { Kpi, Tabs, Toggle, Badge } from '../components/ui'
import { donut, hbar } from '../lib/charts'
import { groups, pct, rs, sum } from '../lib/metrics'
import { dept } from '../departments'
import { describeItem } from '../lib/describe'
import RepeatServicing from './RepeatServicing'
import PurposeWise from './PurposeWise'
import Manpower from './Manpower'
import { CategoryDrawer, ItemDrawer, MachineDrawer, RepeatDrawer, VendorDrawer, type Ctx } from './Drawers'

type Type = 'Service' | 'Spare'
type Sel = { kind: 'item' | 'vendor' | 'machine' | 'cat' | 'repeat'; key: string } | null

export default function Analysis({ type }: { type: Type }) {
  const { rows, c } = useApp()
  const rowsT = useMemo(() => rows.filter(r => r.type === type), [rows, type])
  const all = sum(rows.map(r => r.amount)), total = sum(rowsT.map(r => r.amount))
  const tabs0 = type === 'Service' ? ['Items', 'Vendors', 'Machines', 'Repeat servicing'] : ['Items', 'Vendors', 'Machines', 'Categories', 'Repeat purchases']
  const tabs = dept.purposeTab ? [...tabs0, 'Purpose-wise'] : tabs0 // Purpose-wise sits beside the repeat tab
  const [sp] = useSearchParams()
  const [tab, setTab] = useState(() => (tabs.includes(sp.get('tab') ?? '') ? sp.get('tab')! : 'Items')) // e.g. #/electrical/spare?tab=Purpose-wise
  const [sel, setSel] = useState<Sel>(() => (sp.get('item') ? { kind: 'item', key: sp.get('item')! } : null)) // e.g. ?item=<name> opens that item
  const [showAll, setShowAll] = useState(false)
  const [repSort, setRepSort] = useState<'By cost' | 'By purchases'>('By purchases')
  const accent = type === 'Service' ? c.svc : c.spr
  const ctx: Ctx = { type, rowsT, total }
  const genSet = new Set(dept.generalMissions)
  const vendors = new Set(rowsT.map(r => r.vendor)).size
  const open = (kind: NonNullable<Sel>['kind']) => (key: string) => setSel({ kind, key })
  const descTip = (lines: string[]) => `<div style="max-width:300px;white-space:normal;margin-top:6px;opacity:.8;line-height:1.35">${lines.filter(Boolean).join('<br/>')}</div>`
  const lim = <T,>(xs: T[], n: number) => (showAll ? xs : xs.slice(0, n))

  const content = () => {
    if (tab === 'Items') {
      const g = groups(rowsT, r => r.item, 'item', total)
      const b = hbar(c, lim(g, 15).map(i => { const d = describeItem(i.rows, type); return { name: i.name, value: i.amount, share: i.share, tip: fmtTip([['Amount', rs(i.amount)], ['Share', pct(i.share, 2)], ['Lines', String(i.lines)], [type === 'Service' ? 'Times done' : 'Times bought', String(i.purchases)]], i.name) + descTip([d.what, d.where]) + '<div style="opacity:.6;margin-top:4px">Click for the full description</div>' } }), rs, accent)
      return <Card title={`${type} items by amount`} sub={`${g.length} items · each % is the item's individual share of ${type.toLowerCase()} cost · click a bar`} right={<Toggle on={showAll} onChange={setShowAll} label={showAll ? 'Show top 15' : `Show all ${g.length}`} />}>
        <Chart height={b.height} name={`${type}-items`} option={b.option} onClick={p => open('item')(p.name)} /></Card>
    }
    if (tab === 'Vendors') {
      const g = groups(rowsT, r => r.vendor, 'docs', total)
      const b = hbar(c, lim(g, 15).map(v => ({ name: v.name, value: v.amount, share: v.share, tip: fmtTip([['Amount', rs(v.amount)], ['Share', pct(v.share)], ['Lines', String(v.lines)], ['Weighted unit cost', v.unitCost === null ? 'n/a' : 'Rs ' + v.unitCost.toFixed(0)]], v.name) })), rs, accent)
      return <><Card title={`${type} vendors`} sub={`${g.length} vendors · top ${showAll ? 'all' : 15} by amount · click a bar for the vendor profile`} right={<Toggle on={showAll} onChange={setShowAll} label={showAll ? 'Show top 15' : `Show all ${g.length}`} />}>
        <Chart height={b.height} name={`${type}-vendors`} option={b.option} onClick={p => open('vendor')(p.name)} /></Card>
        {type === 'Service' && <Manpower rowsT={rowsT} />}</>
    }
    if (tab === 'Machines') {
      const g = groups(rowsT, r => r.mission, 'docs', total)
      const totalDocs = sum(g.map(m => m.docs))
      const mk = (list: typeof g, valFn: (m: (typeof g)[0]) => number, shareFn: (m: (typeof g)[0]) => number, fmt: (n: number) => string, color: string) => hbar(c, list.map(m => ({ name: m.name, value: valFn(m), share: shareFn(m), hatch: genSet.has(m.name), color,
        tip: fmtTip([['Amount', rs(m.amount)], ['Share', pct(m.share)], ['Services', String(m.docs)]], m.name) + (genSet.has(m.name) ? '<div style="opacity:.7;margin-top:4px">General group - items not tied to one machine</div>' : '') })), fmt)
      const byCost = mk(lim(g, 12), m => m.amount, m => m.share, rs, accent)
      const byCount = mk(lim([...g].sort((a, b) => b.docs - a.docs), 12), m => m.docs, m => (totalDocs ? m.docs / totalDocs : 0), n => `${n}`, c.series[2])
      return <>
        <div className="grid lg:grid-cols-2 gap-4">
          <Card title="Machines by cost" sub={<>Click a bar for the machine story · <b>▨ hatched = general group</b> (items not tied to one machine)</>} right={<Toggle on={showAll} onChange={setShowAll} label={showAll ? 'Show top 12' : `Show all ${g.length}`} />}><Chart height={byCost.height} name={`${type}-machines-cost`} option={byCost.option} onClick={p => open('machine')(p.name)} /></Card>
          <Card title={`Machines by number of ${type === 'Service' ? 'services' : 'purchases'}`} sub="Distinct documents"><Chart height={byCount.height} name={`${type}-machines-count`} option={byCount.option} onClick={p => open('machine')(p.name)} /></Card>
        </div>
        <p className="sub text-xs mt-3">▨ Hatched bars are <b>general groups</b> (items not tied to one machine). They are real spend, not errors.</p></>
    }
    if (tab === 'Repeat servicing') return <RepeatServicing />
    if (tab === 'Purpose-wise') return <PurposeWise type={type} rowsT={rowsT} total={total} />
    if (tab === 'Categories') {
      const g = groups(rowsT, r => r.category, 'category', total)
      const b = hbar(c, g.map(x => ({ name: x.name, value: x.amount, share: x.share, color: undefined, tip: fmtTip([['Amount', rs(x.amount)], ['Share', pct(x.share)], ['Purchases', String(x.purchases)], ['Quantity', x.qty > 0 ? String(+x.qty.toFixed(1)) : 'n/a']], x.name) + '<div style="opacity:.6;margin-top:4px">Click for subtypes</div>' })), rs, accent)
      return <div className="grid lg:grid-cols-5 gap-4">
        <Card className="lg:col-span-2" title="Category mix" sub="Individual share of spare cost"><Chart height={360} name="spare-categories-donut" onClick={p => open('cat')(p.name)} option={{ ...donut(c, g.map(x => ({ name: x.name, value: Math.max(0, x.amount) })), { top: rs(total), bottom: 'spare cost' }), legend: { show: false } }} /></Card>
        <Card className="lg:col-span-3" title="Spare categories" sub="Click a category → subtypes → items"><Chart height={b.height} name="spare-categories" option={b.option} onClick={p => open('cat')(p.name)} /></Card></div>
    }
    // Repeat purchases - sorted by cost or by times bought
    const byCost = repSort === 'By cost'
    const g = groups(rowsT, r => r.item, 'item').filter(i => i.purchases >= 2).sort((a, b) => byCost ? b.amount - a.amount || b.purchases - a.purchases : b.purchases - a.purchases || b.amount - a.amount)
    const b = hbar(c, g.map(i => ({ name: i.name, value: byCost ? Math.max(0, i.amount) : i.purchases, color: i.purchases >= 3 ? c.spr : c.series[0] + '88',
      label: byCost ? `${rs(i.amount)} (${pct(total ? i.amount / total : 0)}) · ${i.purchases}×` : `${i.purchases}× · ${rs(i.amount)} (${pct(total ? i.amount / total : 0)})`,
      tip: fmtTip([['Times bought', String(i.purchases)], ['Net amount', rs(i.amount)], ['Quantity', i.qty > 0 ? String(+i.qty.toFixed(1)) : 'n/a']], i.name) + (() => { const d = describeItem(i.rows, type); return descTip([d.where, ...d.why.slice(0, 2)]) })() + '<div style="opacity:.6;margin-top:4px">Click for why it repeats</div>' })), byCost ? rs : n => `${n}×`)
    return <>
      <div className="flex justify-end mb-3"><Tabs tabs={['By cost', 'By purchases'] as ('By cost' | 'By purchases')[]} value={repSort} onChange={setRepSort} /></div>
      <Card title={`Repeat purchases - ${byCost ? 'by cost' : 'by times bought'}`} sub={`${g.filter(i => i.purchases >= 3).length} items bought 3+ times (orange) · ${g.length} bought 2+ times · click an item`} right={<Badge tone="orange">↻ 3+ highlighted</Badge>}>
        <Chart height={b.height} name={`repeat-purchases-${byCost ? 'cost' : 'count'}`} option={b.option} onClick={p => open('repeat')(p.name)} /></Card></>
  }

  return (
    <div className="space-y-5" key={type}>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Kpi label={`Total ${type.toLowerCase()} cost`} value={total} fmt={rs} color={accent} />
        <Kpi label="Share of total" value={all ? (total / all) * 100 : 0} fmt={n => n.toFixed(1) + '%'} color={accent} delay={80} />
        <Kpi label={`${type} lines`} value={rowsT.length} fmt={n => Math.round(n).toString()} color={accent} delay={160} />
        <Kpi label={`${type} vendors`} value={vendors} fmt={n => Math.round(n).toString()} color={accent} delay={240} />
      </div>
      <Tabs tabs={tabs} value={tab} onChange={t => { setTab(t); setShowAll(false) }} />
      <div key={tab}>{content()}</div>
      <ItemDrawer name={sel?.kind === 'item' ? sel.key : null} ctx={ctx} onClose={() => setSel(null)} onVendor={open('vendor')} />
      <VendorDrawer name={sel?.kind === 'vendor' ? sel.key : null} ctx={ctx} onClose={() => setSel(null)} onItem={open('item')} />
      <MachineDrawer name={sel?.kind === 'machine' ? sel.key : null} ctx={ctx} onClose={() => setSel(null)} onItem={open('item')} />
      <CategoryDrawer key={sel?.key} cat={sel?.kind === 'cat' ? sel.key : null} ctx={ctx} onClose={() => setSel(null)} />
      <RepeatDrawer name={sel?.kind === 'repeat' ? sel.key : null} ctx={ctx} onClose={() => setSel(null)} />
    </div>
  )
}
