import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useApp, type Pal } from '../theme'
import { axisStyle, Card, Chart, fmtTip } from '../components/Chart'
import { Badge, Drawer, Stat, Tabs, Tip } from '../components/ui'
import { aggregate, groupBy, MONTHS, pct, rs, rsFull, sum, type CountMode, type Row } from '../lib/metrics'
import { dept } from '../departments'
import { matchKey } from '../lib/compare'
import { explainChange } from '../lib/compareExplain'
import { Grid, Table } from './Drawers'

type Dim = 'Categories' | 'Machines' | 'Vendors' | 'Items' | 'Purposes'
type TypeF = 'All' | 'Service' | 'Spare'
type Sort = 'Biggest change' | 'By 2026 cost' | 'By 2025 cost' | 'By purchases'
type Status = 'All' | 'In both years' | 'New in 2026' | 'Only in 2025'

/** One thing (category, machine, vendor, item, purpose) seen in both years. */
interface Cmp { key: string; name: string; a: number; b: number; buysA: number; buysB: number; rowsA: Row[]; rowsB: Row[]; status: Exclude<Status, 'All'> }

const tot = (rs_: Row[]) => sum(rs_.map(r => r.amount))
const change = (a: number, b: number) => (Math.abs(a) > 0.5 ? (b - a) / Math.abs(a) : null)

/** How rows are grouped for each view; `label` is what is shown. */
const DIMS: Record<Dim, { key: (r: Row, all: boolean) => string; mode: CountMode; word: string }> = {
  Categories: { key: (r, all) => (all ? `${r.type} · ${r.category}` : r.category), mode: 'category', word: 'category' },
  Machines: { key: r => r.mission, mode: 'docs', word: 'machine' },
  Vendors: { key: r => r.vendor.trim().toUpperCase(), mode: 'docs', word: 'vendor' },
  Items: { key: r => `${r.type}|${matchKey(r.item)}`, mode: 'item', word: 'item' },
  Purposes: { key: r => r.purpose, mode: 'docs', word: 'purpose' },
}

function compareBy(rA: Row[], rB: Row[], dim: Dim, all: boolean): Cmp[] {
  const d = DIMS[dim]
  const gA = groupBy(rA, r => d.key(r, all)), gB = groupBy(rB, r => d.key(r, all))
  return [...new Set([...gA.keys(), ...gB.keys()])].map(key => {
    const rowsA = gA.get(key) ?? [], rowsB = gB.get(key) ?? []
    const name = dim === 'Items' ? (rowsB[0] ?? rowsA[0]).item : dim === 'Vendors' ? (rowsB[0] ?? rowsA[0]).vendor : key
    const status = rowsA.length && rowsB.length ? 'In both years' : rowsB.length ? 'New in 2026' : 'Only in 2025'
    return { key, name, a: tot(rowsA), b: tot(rowsB), buysA: aggregate(rowsA, d.mode).purchases, buysB: aggregate(rowsB, d.mode).purchases, rowsA, rowsB, status } as Cmp
  })
}

/** A comparison for any two row sets (a month, a KPI, a category named in the summary). */
const makeCmp = (key: string, name: string, rowsA: Row[], rowsB: Row[], mode: CountMode = 'docs'): Cmp => ({
  key, name, a: tot(rowsA), b: tot(rowsB), buysA: aggregate(rowsA, mode).purchases, buysB: aggregate(rowsB, mode).purchases, rowsA, rowsB,
  status: rowsA.length && rowsB.length ? 'In both years' : rowsB.length ? 'New in 2026' : 'Only in 2025' })
const SINGULAR: Record<string, string> = { Categories: 'Category', Machines: 'Machine', Vendors: 'Vendor', Items: 'Item', Purposes: 'Purpose' }

function Delta({ a, b, big = false }: { a: number; b: number; big?: boolean }) {
  const { c } = useApp()
  const d = b - a, p = change(a, b)
  const col = d > 0 ? c.bad : d < 0 ? c.good : c.sub
  return <span className={`badge ${big ? '!text-[12.5px]' : ''}`} style={{ color: col, background: `color-mix(in srgb, ${col} 14%, transparent)` }}
    title="Cost going up is red, going down is green">{d > 0 ? '▲' : d < 0 ? '▼' : '='} {rs(Math.abs(d))}{p !== null ? ` (${p > 0 ? '+' : p < 0 ? '−' : ''}${pct(Math.abs(p), 0)})` : ' (new)'}</span>
}

const StatusBadge = ({ s }: { s: Cmp['status'] }) => s === 'In both years' ? <Badge tone="gray">both years</Badge> : s === 'New in 2026' ? <Badge tone="blue">new in 2026</Badge> : <Badge tone="amber">only 2025</Badge>

/** KPI card: 2026 value with the 2025 value and the change. */
function YearKpi({ label, a, b, color, delay = 0, hint, onClick }: { label: string; a: number; b: number; color: string; delay?: number; hint?: ReactNode; onClick?: () => void }) {
  return (
    <div className={`card lift p-4 sm:p-5 fade-up relative overflow-hidden ${onClick ? 'cursor-pointer' : ''}`} style={{ animationDelay: `${delay}ms` }} onClick={onClick} title={onClick ? 'Click for details' : undefined}>
      <span className="absolute left-0 top-0 h-full w-1.5" style={{ background: color }} />
      <div className="sub text-xs font-semibold uppercase tracking-wider">{label}{hint && <Tip>{hint}</Tip>}</div>
      <div className="flex items-end gap-3 mt-1 flex-wrap">
        <div><div className="text-[10px] font-bold sub">2026</div><div className="text-2xl font-extrabold tabular-nums leading-none">{rs(b)}</div></div>
        <div className="pb-0.5"><div className="text-[10px] font-bold sub">2025</div><div className="text-base font-bold tabular-nums leading-none sub">{rs(a)}</div></div>
      </div>
      <div className="mt-2"><Delta a={a} b={b} /></div>
    </div>
  )
}

/** Horizontal bars, 2025 (grey) next to 2026 (colour), for the top of a sorted list. */
function pairBars(c: Pal, list: Cmp[], color: string) {
  const grey = c.mode === 'dark' ? '#6b7a99' : '#a9b3c6'
  return {
    height: Math.max(200, list.length * 38 + 50),
    option: {
      grid: { left: 8, right: 110, top: 28, bottom: 4, containLabel: true },
      legend: { top: 0, left: 0, data: ['2025', '2026'] },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (ps: any[]) => {
        const x = list[ps[0].dataIndex], p = change(x.a, x.b)
        return fmtTip([['2025', `${rsFull(x.a)} · ${x.buysA}×`], ['2026', `${rsFull(x.b)} · ${x.buysB}×`], ['Change', `${x.b - x.a >= 0 ? '+' : '−'}${rsFull(Math.abs(x.b - x.a))}${p !== null ? ` (${p >= 0 ? '+' : '−'}${pct(Math.abs(p), 0)})` : ''}`], ['', x.status]], x.name)
          + '<div style="opacity:.6;margin-top:4px">Click for both years side by side</div>' } },
      xAxis: { type: 'value', show: false },
      yAxis: { type: 'category', inverse: true, data: list.map(x => x.name), ...axisStyle(c), axisLine: { show: false }, axisLabel: { color: c.text, fontSize: 11, width: 170, overflow: 'truncate' } },
      series: [
        { name: '2025', type: 'bar', barWidth: 9, barGap: '15%', data: list.map(x => Math.max(0, x.a)), itemStyle: { color: grey, borderRadius: [0, 4, 4, 0] } },
        { name: '2026', type: 'bar', barWidth: 9, data: list.map(x => Math.max(0, x.b)), itemStyle: { color, borderRadius: [0, 4, 4, 0] },
          label: { show: true, position: 'right', fontSize: 10.5, formatter: (p: any) => { const x = list[p.dataIndex], q = change(x.a, x.b); return q === null ? `${rs(x.b)} · new` : `${rs(x.b)} · ${q >= 0 ? '+' : '−'}${pct(Math.abs(q), 0)}` },
            color: c.sub } },
      ],
    },
  }
}

export default function Compare() {
  const { rows: rB, months, from, to, c } = useApp()
  const prev = dept.prev!
  const rA = useMemo(() => prev.rows.filter(r => r.month >= from && r.month <= to), [prev, from, to])
  const [dim, setDim] = useState<Dim>('Categories')
  const [typeF, setTypeF] = useState<TypeF>('All')
  const [sort, setSort] = useState<Sort>('Biggest change')
  const [status, setStatus] = useState<Status>('All')
  const [showAll, setShowAll] = useState(false)
  const [pick, setPick] = useState<{ x: Cmp; kind: string } | null>(null)
  const range = from === to ? MONTHS[from - 1] : `${MONTHS[from - 1]} - ${MONTHS[to - 1]}`

  const byT = (rs_: Row[], t: Row['type']) => rs_.filter(r => r.type === t)
  const one = (rs_: Row[]) => rs_.filter(r => r.nature === 'One-time')
  const k = {
    total: [tot(rA), tot(rB)], svc: [tot(byT(rA, 'Service')), tot(byT(rB, 'Service'))], spr: [tot(byT(rA, 'Spare')), tot(byT(rB, 'Spare'))],
    one: [tot(one(rA)), tot(one(rB))], reg: [tot(rA) - tot(one(rA)), tot(rB) - tot(one(rB))],
  }

  // ---- what changed most (categories, both types) - plain-language summary
  const cats = compareBy(rA, rB, 'Categories', true).sort((x, y) => (y.b - y.a) - (x.b - x.a))
  const items = compareBy(rA, rB, 'Items', true)
  const newItems = items.filter(x => x.status === 'New in 2026'), goneItems = items.filter(x => x.status === 'Only in 2025'), bothItems = items.filter(x => x.status === 'In both years')
  const ups = cats.filter(x => x.b - x.a > 0).slice(0, 3), downs = [...cats].reverse().filter(x => x.b - x.a < 0).slice(0, 3)

  // ---- breakdown for the chosen view
  const rowsA = typeF === 'All' ? rA : byT(rA, typeF), rowsB = typeF === 'All' ? rB : byT(rB, typeF)
  let list = compareBy(rowsA, rowsB, dim, typeF === 'All' && dim === 'Categories')
  if (status !== 'All') list = list.filter(x => x.status === status)
  list.sort(sort === 'Biggest change' ? (x, y) => Math.abs(y.b - y.a) - Math.abs(x.b - x.a)
    : sort === 'By 2026 cost' ? (x, y) => y.b - x.b || y.a - x.a
      : sort === 'By 2025 cost' ? (x, y) => y.a - x.a || y.b - x.b
        : (x, y) => (y.buysA + y.buysB) - (x.buysA + x.buysB) || y.b - x.b)
  const shown = showAll ? list : list.slice(0, 15)
  const accent = typeF === 'Spare' ? c.spr : c.svc
  const bars = pairBars(c, shown, accent)
  const openKey = (key: string) => { const x = list.find(y => y.key === key); if (x) setPick({ x, kind: SINGULAR[dim] }) }
  const openRows = (key: string, name: string, kind: string, f: (r: Row) => boolean) => setPick({ x: makeCmp(key, name, rA.filter(f), rB.filter(f)), kind })
  const counts = { both: list.filter(x => x.status === 'In both years').length }

  const grey = c.mode === 'dark' ? '#6b7a99' : '#a9b3c6'
  const mA = months.map(m => tot(rA.filter(r => r.month === m))), mB = months.map(m => tot(rB.filter(r => r.month === m)))

  return (
    <div className="space-y-5">
      <div className="card p-4 sm:p-5 fade-up flex flex-wrap items-start gap-3 justify-between">
        <div className="min-w-0">
          <h2 className="font-extrabold text-xl">{dept.name}: 2025 vs 2026 <span className="sub font-semibold text-base">· {range} in both years</span></h2>
          <p className="sub text-sm mt-1">Like-for-like: the same months of each year are compared ({range}). 2026 data ends in Oct, so <b>Nov-Dec 2025 is not compared</b> here - see it in the <Link className="underline" to={`/${dept.key}/2025`}>2025 view</Link>. Use the month boxes in the header to compare a shorter period.</p>
        </div>
        <Badge tone="amber">2025 data is ON</Badge>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <YearKpi label="Total cost" a={k.total[0]} b={k.total[1]} color="var(--text)" onClick={() => openRows('total', 'Total cost', 'Total', () => true)} />
        <YearKpi label="Service" a={k.svc[0]} b={k.svc[1]} color={c.svc} delay={80} onClick={() => openRows('svc', 'Service cost', 'Total', r => r.type === 'Service')} />
        <YearKpi label="Spare" a={k.spr[0]} b={k.spr[1]} color={c.spr} delay={160} onClick={() => openRows('spr', 'Spare cost', 'Total', r => r.type === 'Spare')} />
        <YearKpi label="One-time spend" a={k.one[0]} b={k.one[1]} color={c.series[6]} delay={240} onClick={() => openRows('one', 'One-time spend', 'Total', r => r.nature === 'One-time')} hint={<>Lines marked "{dept.name} One time" in the files (one-time order). Regular spend: {rs(k.reg[0])} in 2025 → {rs(k.reg[1])} in 2026.</>} />
      </div>

      <div className="grid lg:grid-cols-5 gap-4">
        <Card className="lg:col-span-3" title="Month by month" sub={`Grey = 2025, blue = 2026 · ${range} · click a month`}>
          <Chart height={260} name="compare-months" onClick={p => { const m = months[p.dataIndex]; openRows(`m${m}`, `${MONTHS[m - 1]} 2025 vs 2026`, 'Month', r => r.month === m) }} option={{
            grid: { left: 8, right: 10, top: 28, bottom: 4, containLabel: true }, legend: { top: 0, left: 0, data: ['2025', '2026'] },
            tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (ps: any[]) => { const i = ps[0].dataIndex, p = change(mA[i], mB[i]); return fmtTip([['2025', rsFull(mA[i])], ['2026', rsFull(mB[i])], ['Change', `${mB[i] - mA[i] >= 0 ? '+' : '−'}${rs(Math.abs(mB[i] - mA[i]))}${p !== null ? ` (${p >= 0 ? '+' : '−'}${pct(Math.abs(p), 0)})` : ''}`]], MONTHS[months[i] - 1]) + '<div style="opacity:.6;margin-top:4px">Click for this month</div>' } },
            xAxis: { type: 'category', data: months.map(m => MONTHS[m - 1]), ...axisStyle(c) },
            yAxis: { type: 'value', ...axisStyle(c), axisLabel: { color: c.sub, fontSize: 10, formatter: (v: number) => rs(v).replace('Rs ', '') } },
            series: [{ name: '2025', type: 'bar', data: mA, itemStyle: { color: grey, borderRadius: [4, 4, 0, 0] }, barGap: '10%' },
              { name: '2026', type: 'bar', data: mB, itemStyle: { color: c.svc, borderRadius: [4, 4, 0, 0] } }],
          }} />
        </Card>
        <Card className="lg:col-span-2" title="💡 What changed" sub="Click a name for its details">
          <ul className="space-y-2 text-[13px] leading-snug list-disc ml-4">
            <li>Total cost {k.total[1] >= k.total[0] ? 'went up' : 'came down'} by <b>{rs(Math.abs(k.total[1] - k.total[0]))}</b> ({pct(Math.abs(change(k.total[0], k.total[1]) ?? 0), 0)}): service {rs(k.svc[0])} → {rs(k.svc[1])}, spare {rs(k.spr[0])} → {rs(k.spr[1])}.</li>
            {k.one[1] - k.one[0] > 0 && <li>One-time spend grew from {rs(k.one[0])} to <b>{rs(k.one[1])}</b>; regular spend {k.reg[1] >= k.reg[0] ? 'rose' : 'fell'} {rs(Math.abs(k.reg[1] - k.reg[0]))}.</li>}
            {!!ups.length && <li>Biggest increases: {ups.map((x, i) => <span key={x.key}>{i ? ', ' : ''}<button className="font-bold underline decoration-dotted" onClick={() => setPick({ x, kind: 'Category' })}>{x.name}</button> (+{rs(x.b - x.a)})</span>)}.</li>}
            {!!downs.length && <li>Biggest savings: {downs.map((x, i) => <span key={x.key}>{i ? ', ' : ''}<button className="font-bold underline decoration-dotted" onClick={() => setPick({ x, kind: 'Category' })}>{x.name}</button> (−{rs(x.a - x.b)})</span>)}.</li>}
            <li><b>{bothItems.length}</b> items were bought in both years. <b>{newItems.length}</b> are new in 2026 ({rs(sum(newItems.map(x => x.b)))}) and <b>{goneItems.length}</b> were bought only in 2025 ({rs(sum(goneItems.map(x => x.a)))}).</li>
          </ul>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-3 justify-between">
        <Tabs tabs={['Categories', 'Machines', 'Vendors', 'Items', 'Purposes'] as Dim[]} value={dim} onChange={d => { setDim(d); setShowAll(false) }} />
        <Tabs tabs={['All', 'Service', 'Spare'] as TypeF[]} value={typeF} onChange={t => { setTypeF(t); setShowAll(false) }} />
      </div>
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <Tabs tabs={['All', 'In both years', 'New in 2026', 'Only in 2025'] as Status[]} value={status} onChange={s => { setStatus(s); setShowAll(false) }} />
        <Tabs tabs={['Biggest change', 'By 2026 cost', 'By 2025 cost', 'By purchases'] as Sort[]} value={sort} onChange={setSort} />
      </div>

      <Card title={`${dim} - 2025 vs 2026${typeF === 'All' ? '' : ` (${typeF.toLowerCase()})`}`}
        sub={<>{list.length} {DIMS[dim].word === 'category' ? 'categories' : DIMS[dim].word + 's'} · {counts.both} in both years · grey = 2025, colour = 2026 · label = 2026 cost and change{dim === 'Items' ? ' · items are matched by name (year numbers ignored)' : ''}{dim === 'Machines' ? ' · 2025 machine is read from the description (no machine column in the 2025 file)' : ''} · click a bar</>}
        right={list.length > 15 ? <button className={`chip ${showAll ? 'on' : ''}`} onClick={() => setShowAll(!showAll)}>{showAll ? 'Show top 15' : `Show all ${list.length}`}</button> : undefined}>
        {list.length ? <Chart height={bars.height} name={`compare-${dim}`} option={bars.option} onClick={p => { const x = shown[p.dataIndex]; if (x) setPick({ x, kind: SINGULAR[dim] }) }} />
          : <p className="sub text-sm">Nothing here for this filter.</p>}
      </Card>

      <Card title="Table" sub="Click a row for both years side by side, with what changed and why">
        <Table max={560} onRow={openKey} head={[dim.replace(/s$/, '').replace('Categorie', 'Category'), '2025', '2026', 'Change', '2025 buys', '2026 buys', 'Status']}
          rows={list.map(x => ({ key: x.key, cells: [x.name, rs(x.a), <b>{rs(x.b)}</b>, <Delta a={x.a} b={x.b} />, x.buysA, x.buysB, <StatusBadge s={x.status} />] }))} />
      </Card>

      <CompareDrawer key={pick ? pick.kind + pick.x.key : ''} x={pick?.x ?? null} kind={pick?.kind ?? ''} range={range} onClose={() => setPick(null)} />
    </div>
  )
}

/** Both years side by side for one category / machine / vendor / item / purpose. */
function CompareDrawer({ x, kind, range, onClose }: { x: Cmp | null; kind: string; range: string; onClose: () => void }) {
  const { c, months } = useApp()
  if (!x) return null
  const grey = c.mode === 'dark' ? '#6b7a99' : '#a9b3c6'
  const mA = months.map(m => tot(x.rowsA.filter(r => r.month === m))), mB = months.map(m => tot(x.rowsB.filter(r => r.month === m)))
  const sub = (rows: Row[], key: (r: Row) => string) => groupBy(rows, key)
  const pair = (key: (r: Row) => string, label: (rs_: Row[]) => string) => {
    const gA = sub(x.rowsA, key), gB = sub(x.rowsB, key)
    return [...new Set([...gA.keys(), ...gB.keys()])].map(k => {
      const a = gA.get(k) ?? [], b = gB.get(k) ?? []
      return { k, name: label(b.length ? b : a), a: tot(a), b: tot(b), nA: new Set(a.filter(r => r.isPurchase).map(r => r.doc)).size, nB: new Set(b.filter(r => r.isPurchase).map(r => r.doc)).size }
    }).sort((p, q) => Math.max(q.a, q.b) - Math.max(p.a, p.b))
  }
  const itemsP = pair(r => `${r.type}|${matchKey(r.item)}`, rs_ => rs_[0].item)
  const vendP = pair(r => r.vendor.trim().toUpperCase(), rs_ => rs_[0].vendor)
  const machP = pair(r => r.mission, rs_ => rs_[0].mission)
  const typ = [...new Set([...x.rowsA, ...x.rowsB].map(r => r.type))]
  const why = explainChange(x.name, kind, x.rowsA, x.rowsB, months)
  const PairTable = ({ head, rows }: { head: string; rows: ReturnType<typeof pair> }) => (
    <Table max={340} head={[head, '2025', '2026', 'Change', 'Docs 25 / 26']} rows={rows.map(p => ({ key: p.k, cells: [p.name, rs(p.a), <b>{rs(p.b)}</b>, <Delta a={p.a} b={p.b} />, `${p.nA} / ${p.nB}`] }))} />)
  return (
    <Drawer open onClose={onClose} title={x.name} subtitle={`${kind} · 2025 vs 2026 · ${range} in both years`}
      badges={<><StatusBadge s={x.status} />{typ.map(t => <Badge key={t} tone={t === 'Service' ? 'blue' : 'orange'}>{t}</Badge>)}</>}>
      <Grid>
        <Stat label="2025" value={rs(x.a)} sub={rsFull(x.a)} /><Stat label="2026" value={rs(x.b)} sub={rsFull(x.b)} />
        <Stat label="Change" value={<Delta a={x.a} b={x.b} big />} />
        <Stat label="Purchases / jobs" value={`${x.buysA} → ${x.buysB}`} sub="2025 → 2026" />
        <Stat label="Lines" value={`${x.rowsA.length} → ${x.rowsB.length}`} />
        <Stat label="Vendors" value={`${new Set(x.rowsA.map(r => r.vendor)).size} → ${new Set(x.rowsB.map(r => r.vendor)).size}`} />
      </Grid>
      <Card title={<span>📝 What changed and why</span>}>
        <ul className="space-y-2 text-[13px] leading-snug">{why.lines.map((l, i) => <li key={i} className="flex gap-2"><span>▸</span><span>{l}</span></li>)}</ul>
        {why.action && <div className="mt-3 rounded-lg p-2.5 text-xs" style={{ background: 'color-mix(in srgb, var(--good) 12%, transparent)' }}>💡 <b>What to do:</b> {why.action}</div>}
      </Card>
      <Card title="Month by month" sub="Grey = 2025, blue = 2026">
        <Chart height={200} name="compare-item-months" option={{
          grid: { left: 8, right: 10, top: 26, bottom: 4, containLabel: true }, legend: { top: 0, left: 0, data: ['2025', '2026'] },
          tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v: number) => rs(v) },
          xAxis: { type: 'category', data: months.map(m => MONTHS[m - 1]), ...axisStyle(c) },
          yAxis: { type: 'value', ...axisStyle(c), axisLabel: { color: c.sub, fontSize: 10, formatter: (v: number) => rs(v).replace('Rs ', '') } },
          series: [{ name: '2025', type: 'bar', data: mA, itemStyle: { color: grey, borderRadius: [3, 3, 0, 0] } }, { name: '2026', type: 'bar', data: mB, itemStyle: { color: c.svc, borderRadius: [3, 3, 0, 0] } }],
        }} />
      </Card>
      {kind !== 'Item' && <Card title="Items" sub="Matched by name across years"><PairTable head="Item" rows={itemsP} /></Card>}
      {kind !== 'Vendor' && <Card title="Vendors"><PairTable head="Vendor" rows={vendP} /></Card>}
      {kind !== 'Machine' && <Card title="Machines" sub="2025 machine read from the description"><PairTable head="Machine" rows={machP} /></Card>}
    </Drawer>
  )
}
