import { useState, type ReactNode } from 'react'
import { useApp } from '../theme'
import { axisStyle, Chart, Card, fmtTip } from '../components/Chart'
import { Badge, Drawer, Repeat, Spark, Stat, Tip, Verified } from '../components/ui'
import { donut, hbar, monthLine } from '../lib/charts'
import { aggregate, avg, groupBy, groups, median, monthly, MONTHS, pct, rateVendor, rs, rsFull, sum, unitMoney, type Row } from '../lib/metrics'
import { dept } from '../departments'
import { describeGroup, describeItem, savingHint, whyMonth } from '../lib/describe'

export interface Ctx { type: 'Service' | 'Spare'; rowsT: Row[]; total: number; monthLabel?: string }
const monthSub = (ctx: Ctx) => (ctx.monthLabel ? ` · ${ctx.monthLabel} only` : '')
const verified = (rs_: Row[]) => rs_.find(r => r.verifiedOnline.startsWith('Yes'))?.verifiedOnline ?? ''
export const qtyText = (rs_: Row[]) => { const q = sum(rs_.map(r => r.realQty)); const u = [...new Set(rs_.filter(r => r.realQty > 0).map(r => r.unit))]; return q > 0 ? `${+q.toFixed(2)} ${u.length === 1 ? u[0].toLowerCase() : ''}`.trim() : 'n/a' }

export function Table({ head, rows, onRow, max = 320 }: { head: string[]; rows: { key: string; cells: ReactNode[] }[]; onRow?: (k: string) => void; max?: number }) {
  return (
    <div className="card overflow-hidden"><div className="overflow-auto" style={{ maxHeight: max }}>
      <table className="w-full text-xs"><thead className="sticky top-0" style={{ background: 'var(--card2)' }}><tr>{head.map((h, i) => <th key={h} className={`py-2 px-2.5 font-bold sub ${i ? 'text-right' : 'text-left'}`}>{h}</th>)}</tr></thead>
        <tbody>{rows.map(r => (
          <tr key={r.key} onClick={() => onRow?.(r.key)} className={onRow ? 'cursor-pointer hover:bg-[var(--card2)]' : ''} style={{ borderTop: '1px solid var(--line)' }}>
            {r.cells.map((c, i) => <td key={i} className={`py-2 px-2.5 ${i ? 'text-right tabular-nums whitespace-nowrap' : 'text-left font-medium'}`}>{c}</td>)}</tr>))}</tbody></table>
    </div></div>
  )
}
function AboutCard({ title = 'About', lines, hint, why }: { title?: string; lines: string[]; hint?: ReturnType<typeof savingHint>; why?: string[] }) {
  return (
    <Card title={<span>📝 {title}</span>}>
      <ul className="space-y-2 text-[13px] leading-snug">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
      {!!why?.length && <div className="mt-3 pt-3" style={{ borderTop: '1px dashed var(--line)' }}><div className="font-bold text-xs mb-1.5">🔁 Why it keeps coming back</div>
        <ul className="space-y-1.5 text-[13px] leading-snug list-disc ml-4">{why.map((l, i) => <li key={i}>{l}</li>)}</ul></div>}
      {hint && <div className="mt-3 rounded-lg p-2.5 text-xs" style={{ background: 'color-mix(in srgb, var(--good) 12%, transparent)' }}>💰 <b>Savings idea:</b> {hint.idea.split(' - ')[0]} ({pct(hint.low, 0)}-{pct(hint.high, 0)} possible). {hint.why}</div>}
    </Card>
  )
}
/** Why was this entity's most expensive month high? (hidden when the drawer is already limited to one month) */
function PeakCard({ rows, ctx }: { rows: Row[]; ctx: Ctx }) {
  const { months } = useApp()
  if (ctx.monthLabel) return null
  const by = months.map(m => ({ m, v: sum(rows.filter(r => r.month === m).map(r => r.amount)) })).sort((a, b) => b.v - a.v)
  if (!by.length || by[0].v <= 0) return null
  const w = whyMonth(rows, by[0].m, months)
  return <Card title={<span>📈 Why {MONTHS[by[0].m - 1]} was the highest month</span>} sub={`${rs(by[0].v)} in ${MONTHS[by[0].m - 1]}`}>
    <ul className="space-y-1.5 text-[13px] leading-snug list-disc ml-4">{w.lines.map((l, i) => <li key={i}>{l}</li>)}</ul></Card>
}
export const Grid = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">{children}</div>

// ============ ITEM ============
export function ItemDrawer({ name, ctx, onClose, onVendor }: { name: string | null; ctx: Ctx; onClose: () => void; onVendor: (v: string) => void }) {
  const { c, months } = useApp()
  // month picked on the vendor-split chart (kept per item, so another item opens on all months)
  const [pick, setPick] = useState<{ item: string; m: number } | null>(null)
  const rows = ctx.rowsT.filter(r => r.item === name)
  if (!name) return null
  const a = aggregate(rows, 'item')
  const vend = groups(rows, r => r.vendor, 'docs', a.amount)
  const miss = groups(rows, r => r.mission, 'docs', a.amount)
  const purp = groups(rows, r => r.purpose, 'docs', a.amount)
  const d = describeItem(rows, ctx.type)
  return (
    <Drawer open onClose={onClose} title={name} subtitle={`${ctx.type} item · ${rows[0]?.category}${rows[0]?.subtype ? ' › ' + rows[0].subtype : ''}${monthSub(ctx)}`}
      badges={<>{ctx.type === 'Spare' && a.purchases >= 3 && <Repeat />}<Verified v={verified(rows)} /></>}>
      <Grid>
        <Stat label="Amount" value={rs(a.amount)} sub={rsFull(a.amount)} /><Stat label="Share of all " value={pct(ctx.total ? a.amount / ctx.total : 0, 2)} sub={`of ${ctx.type.toLowerCase()} cost`} />
        <Stat label="Lines" value={a.lines} /><Stat label={ctx.type === 'Service' ? 'Times done' : 'Times bought'} value={a.purchases} />
        <Stat label="Quantity" value={qtyText(rows)} /><Stat label="Avg unit cost" value={unitMoney(a.unitCost)} />
      </Grid>
      <AboutCard title="About this item" lines={[d.what, d.where]} why={d.why} hint={d.hint} />
      <PeakCard rows={rows} ctx={ctx} />
      {vend.length > 1
        ? <VendorMonths name={name} rows={rows} vend={vend.map(v => v.name)} months={months} pm={pick?.item === name ? pick.m : null} onPick={m => setPick(m === null ? null : { item: name, m })} onVendor={onVendor} />
        : <><Card title="Monthly trend"><Chart height={190} name="item-trend" option={monthLine(c, months, monthly(rows, months), ctx.type === 'Service' ? c.svc : c.spr)} /></Card>
          <Card title="Vendors" sub="Click to open vendor"><Table head={['Vendor', 'Amount', 'Share']} onRow={onVendor} rows={vend.map(v => ({ key: v.name, cells: [v.name, rs(v.amount), pct(v.share, 0)] }))} /></Card></>}
      <Card title="Machine & purpose"><div className="flex flex-wrap gap-1.5">{miss.map(m => <Badge key={m.name} tone="blue">{m.name}</Badge>)}{purp.map(m => <Badge key={m.name} tone="gray">{m.name}</Badge>)}</div></Card>
    </Drawer>
  )
}

/** Items with more than one vendor: each month split by vendor. Click a month to see that month's vendors; Reset shows all months again. */
function VendorMonths({ name, rows, vend, months, pm, onPick, onVendor }: { name: string; rows: Row[]; vend: string[]; months: number[]; pm: number | null; onPick: (m: number | null) => void; onVendor: (v: string) => void }) {
  const { c } = useApp()
  const shown = pm ? rows.filter(r => r.month === pm) : rows
  const shownTotal = sum(shown.map(r => r.amount))
  const vt = groups(shown, r => r.vendor, 'docs', shownTotal)
  const col = (v: string) => c.series[vend.indexOf(v) % c.series.length]
  const option = {
    grid: { left: 8, right: 10, top: 14, bottom: 4, containLabel: true }, // colours are keyed in the vendor table below
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (ps: any[]) => {
      const tot = sum(ps.map(p => +p.value || 0))
      const lines = ps.filter(p => +p.value).sort((a, b) => b.value - a.value).map(p => [p.seriesName, `${rs(p.value)} (${pct(tot ? p.value / tot : 0, 0)})`] as [string, string])
      return fmtTip(lines.length ? [...lines, ['Month total', rs(tot)]] : [['No purchase', '-']], ps[0].axisValue) + (tot ? '<div style="opacity:.6;margin-top:4px">Click to see this month&rsquo;s vendors</div>' : '')
    } },
    xAxis: { type: 'category', data: months.map(m => MONTHS[m - 1]), triggerEvent: true, ...axisStyle(c) },
    yAxis: { type: 'value', ...axisStyle(c), axisLabel: { color: c.sub, fontSize: 10, formatter: (v: number) => rs(v).replace('Rs ', '') } },
    series: vend.map(v => ({ name: v, type: 'bar', stack: 'v', barWidth: '55%', itemStyle: { color: col(v) },
      data: months.map(m => ({ value: sum(rows.filter(r => r.vendor === v && r.month === m).map(r => r.amount)), itemStyle: { color: col(v), opacity: pm && pm !== m ? 0.25 : 1 } })) })),
  }
  const click = (p: any) => {
    const i = p.componentType === 'xAxis' ? months.findIndex(m => MONTHS[m - 1] === p.value) : p.dataIndex
    if (i >= 0 && sum(rows.filter(r => r.month === months[i]).map(r => Math.abs(r.amount)))) onPick(months[i])
  }
  return <>
    <Card title="Monthly trend by vendor" sub={pm ? `Showing ${MONTHS[pm - 1]} only` : `${vend.length} vendors · colours match the vendor table · hover a month for each vendor's share · click a month to filter`}
      right={pm ? <button className="chip on !px-3" onClick={() => onPick(null)} title="Show all months again">↺ Reset</button> : undefined}>
      <Chart height={230} name={`${name}-vendors-by-month`} option={option} onClick={click} />
    </Card>
    <Card title={pm ? `Vendors in ${MONTHS[pm - 1]}` : 'Vendors (all months)'} sub={pm ? <>{rsFull(shownTotal)} in {MONTHS[pm - 1]} · share of that month · <button className="underline" onClick={() => onPick(null)}>reset to all months</button></> : 'Click to open vendor'}>
      <Table head={['Vendor', 'Amount', 'Share', 'Lines']} onRow={onVendor} rows={vt.map(v => ({ key: v.name, cells: [<span><i className="inline-block w-2 h-2 rounded-sm mr-1.5" style={{ background: col(v.name) }} />{v.name}</span>, rs(v.amount), pct(v.share, 0), v.lines] }))} />
    </Card>
  </>
}

// ============ VENDOR ============
export function VendorDrawer({ name, ctx, onClose, onItem }: { name: string | null; ctx: Ctx; onClose: () => void; onItem: (i: string) => void }) {
  const { c, months, nMonths } = useApp()
  if (!name) return null
  const rows = ctx.rowsT.filter(r => r.vendor === name)
  const a = aggregate(rows, 'docs')
  const rating = rateVendor(name, ctx.rowsT, nMonths, !dept.noDates)
  const tone = rating.label === 'Recommended' ? 'green' : rating.label === 'Keep watching' ? 'amber' : 'red'
  const lags = rows.map(r => r.lagDays)
  const purp = groups(rows, r => r.purpose, 'docs')
  const miss = groups(rows, r => r.mission, 'docs')
  const items = groups(rows, r => r.item, 'item')
  const mb = hbar(c, miss.slice(0, 8).map(m => ({ name: m.name, value: m.amount, share: m.share, tip: fmtTip([['Amount', rs(m.amount)], ['Share', pct(m.share)]], m.name) })), rs, ctx.type === 'Service' ? c.svc : c.spr)
  return (
    <Drawer open onClose={onClose} title={name} subtitle={`${ctx.type} vendor${monthSub(ctx)}`}
      badges={<Badge tone={tone}>{rating.label === 'Recommended' ? '★' : rating.label === 'Review' ? '⚠' : '◔'} Indicative rating: {rating.label}</Badge>}>
      <Grid>
        <Stat label="Total amount" value={rs(a.amount)} sub={`${pct(ctx.total ? a.amount / ctx.total : 0)} of ${ctx.type.toLowerCase()}`} />
        <Stat label="Services / purchases" value={a.docs} sub={`${a.lines} lines`} />
        <Stat label="Items done" value={items.length} />
        {!dept.noDates && <><Stat label="Billing lag avg" value={`${avg(lags).toFixed(0)} d`} sub="document → posting" /><Stat label="Billing lag median" value={`${median(lags).toFixed(0)} d`} /></>}
        <Stat label="Months active" value={`${new Set(rows.map(r => r.month)).size} / ${nMonths}`} />
      </Grid>
      <div className="card p-3 text-xs">
        <b>Indicative vendor rating: {rating.label}</b> ({rating.score.toFixed(0)}/100)
        <Tip><b>How it is worked out</b><br />• Price: unit cost vs the median unit cost of the same item across vendors ({rating.parts.price === null ? 'nothing to compare' : pct(rating.parts.price, 0) + ' at or below 110% of median'})<br />• Months active out of {nMonths}: {pct(rating.parts.months, 0)}<br />• Lines with a real quantity: {pct(rating.parts.qty, 0)}{!dept.noDates && <><br />• Average billing lag (≤15 d best, ≥90 d worst): {pct(rating.parts.lag, 0)}</>}<br />Weights 40/20/20{dept.noDates ? ' (no dates in this file, so no billing lag)' : '/20'}. Recommended ≥70, Keep watching ≥45.</Tip>
        <div className="sub mt-1">Indicative only - the data has no delivery-time or quality ratings.</div>
      </div>
      <AboutCard title="About this vendor" lines={describeGroup(rows, 'vendor', months)} />
      <PeakCard rows={rows} ctx={ctx} />
      <Card title="Monthly activity"><Spark data={monthly(rows, months)} color={ctx.type === 'Service' ? c.svc : c.spr} name="vendor-activity" /></Card>
      <Card title="What this vendor was paid for" sub="By purpose"><Chart height={220} name="vendor-purpose" option={{ ...donut(c, purp.map(p => ({ name: p.name, value: Math.max(0, p.amount) })), { top: rs(a.amount) }), legend: { show: false } }} />
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] sub justify-center">{purp.map((p, i) => <span key={p.name}><i className="inline-block w-2 h-2 rounded-sm mr-1" style={{ background: c.series[i % 8] }} />{p.name} {pct(p.share, 0)}</span>)}</div></Card>
      <Card title="Machines served"><Chart height={mb.height} name="vendor-machines" option={mb.option} /></Card>
      <Card title="Unit cost per item" sub="Click an item for its detail"><Table head={['Item', 'Amount', 'Times', 'Unit cost']} onRow={onItem}
        rows={items.map(i => ({ key: i.name, cells: [i.name, rs(i.amount), i.purchases, unitMoney(i.unitCost)] }))} /></Card>
    </Drawer>
  )
}

// ============ MISSION ============
export function MachineDrawer({ name, ctx, onClose, onItem }: { name: string | null; ctx: Ctx; onClose: () => void; onItem: (i: string) => void }) {
  const { c, months } = useApp()
  if (!name) return null
  const rows = ctx.rowsT.filter(r => r.mission === name)
  const a = aggregate(rows, 'docs')
  const items = groups(rows, r => r.item, 'item')
  const purp = groups(rows, r => r.purpose, 'docs')
  const general = dept.generalMissions.includes(name)
  const ib = hbar(c, items.slice(0, 10).map(i => ({ name: i.name, value: i.amount, share: a.amount ? i.amount / a.amount : 0, tip: fmtTip([['Amount', rs(i.amount)], ['Times', String(i.purchases)]], i.name) })), rs, ctx.type === 'Service' ? c.svc : c.spr)
  return (
    <Drawer open onClose={onClose} title={name} subtitle={`${ctx.type} activity at this machine${monthSub(ctx)}`} badges={general ? <Badge tone="gray">General group - items not tied to one machine</Badge> : undefined}>
      <Grid>
        <Stat label="Amount" value={rs(a.amount)} sub={pct(ctx.total ? a.amount / ctx.total : 0) + ' of ' + ctx.type.toLowerCase()} />
        <Stat label={ctx.type === 'Service' ? 'Repairs (documents)' : 'Purchases (documents)'} value={a.docs} /><Stat label="Lines" value={a.lines} />
        <Stat label="Highest item" value={<span className="text-xs leading-tight block">{items[0]?.name}</span>} sub={rs(items[0]?.amount ?? 0)} />
      </Grid>
      <AboutCard title="About this machine" lines={describeGroup(rows, 'machine', months, general)} hint={savingHint(purp[0]?.name ?? '')} />
      <PeakCard rows={rows} ctx={ctx} />
      <Card title="Monthly trend"><Chart height={190} name="machine-trend" option={monthLine(c, months, monthly(rows, months), ctx.type === 'Service' ? c.svc : c.spr)} /></Card>
      <Card title="Purpose split"><Chart height={210} name="machine-purpose" option={{ ...donut(c, purp.map(p => ({ name: p.name, value: Math.max(0, p.amount) })), { top: rs(a.amount) }), legend: { show: false } }} />
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] sub justify-center">{purp.map((p, i) => <span key={p.name}><i className="inline-block w-2 h-2 rounded-sm mr-1" style={{ background: c.series[i % 8] }} />{p.name} {pct(p.share, 0)}</span>)}</div></Card>
      <Card title="Items done here" sub="Top 10 by amount"><Chart height={ib.height} name="machine-items" option={ib.option} onClick={p => onItem(p.name)} /></Card>
    </Drawer>
  )
}

// ============ CATEGORY → SUBTYPE → ITEMS ============
export function CategoryDrawer({ cat, ctx, onClose }: { cat: string | null; ctx: Ctx; onClose: () => void }) {
  const { c } = useApp()
  const [sub, setSub] = useState<string | null>(null)
  if (!cat) return null
  const rows = ctx.rowsT.filter(r => r.category === cat)
  const a = aggregate(rows, 'category')
  const SUB = (s: string) => s || 'Not sub-classified'
  const subs = groups(rows, r => SUB(r.subtype), 'docs', a.amount)
  const close = () => { setSub(null); onClose() }
  if (sub) {
    const sr = rows.filter(r => SUB(r.subtype) === sub)
    const items = groups(sr, r => r.item, 'item', sum(sr.map(r => r.amount)))
    return (
      <Drawer open onClose={close} title={sub} subtitle={<><button className="underline" onClick={() => setSub(null)}>← {cat}</button> › {sub}</>} badges={<Verified v={verified(sr)} />}>
        <Grid><Stat label="Amount" value={rs(sum(sr.map(r => r.amount)))} sub={pct(a.amount ? sum(sr.map(r => r.amount)) / a.amount : 0) + ' of category'} /><Stat label="Items" value={items.length} /><Stat label="Quantity" value={qtyText(sr)} /></Grid>
        <Card title="Items in this subtype"><Table max={520} head={['Item', 'Amount', 'Bought', 'Qty', 'Unit cost']} rows={items.map(i => ({ key: i.name, cells: [<span>{i.name} {i.purchases >= 3 && <Repeat />}</span>, rs(i.amount), i.purchases, i.qty > 0 ? +i.qty.toFixed(1) : 'n/a', unitMoney(i.unitCost)] }))} /></Card>
      </Drawer>
    )
  }
  return (
    <Drawer open onClose={close} title={cat} subtitle={`Spare category · ${subs.length} subtypes · ${new Set(rows.map(r => r.item)).size} items`}>
      <Grid><Stat label="Amount" value={rs(a.amount)} sub={pct(ctx.total ? a.amount / ctx.total : 0) + ' of spare'} /><Stat label="Purchases" value={a.purchases} /><Stat label="Quantity" value={qtyText(rows)} /></Grid>
      <Card title="Subtypes" sub="Individual share of this category">
        <Chart height={Math.max(150, subs.length * 30 + 30)} name="subtypes" onClick={p => setSub(p.name)}
          option={hbar(c, subs.map(s => ({ name: s.name, value: s.amount, share: s.share, tip: fmtTip([['Amount', rs(s.amount)], ['Share of category', pct(s.share)], ['Purchases', String(s.purchases)]], s.name) })), rs, c.spr).option} />
      </Card>
      <Card title="Subtype details" sub="Click a row to see its items"><Table max={420} onRow={setSub} head={['Subtype', 'Amount', '% cat.', 'Buys', 'Qty', 'Unit cost']}
        rows={subs.map(s => ({ key: s.name, cells: [<span>{s.name} <Verified v={verified(s.rows)} /> {s.purchases >= 3 && <Repeat />}</span>, rs(s.amount), pct(s.share, 1), s.purchases, s.qty > 0 ? +s.qty.toFixed(1) : 'n/a', unitMoney(s.unitCost)] }))} /></Card>
    </Drawer>
  )
}

// ============ REPEAT PURCHASE ============
export function RepeatDrawer({ name, ctx, onClose }: { name: string | null; ctx: Ctx; onClose: () => void }) {
  const { c } = useApp()
  if (!name) return null
  const rows = ctx.rowsT.filter(r => r.item === name)
  const a = aggregate(rows, 'item')
  const byV = [...groupBy(rows, r => r.vendor)].map(([v, rs_]) => ({ name: v, value: sum(rs_.map(r => r.firstTimeItemInDoc)) })).sort((x, y) => y.value - x.value)
  const docs = [...groupBy(rows, r => String(r.doc))].map(([doc, rs_]) => {
    const q = sum(rs_.map(r => r.realQty)), amt = sum(rs_.map(r => r.amount))
    return { doc, date: rs_[0].date, vendor: rs_[0].vendor, qty: q, amt, unit: q > 0 ? sum(rs_.map(r => r.realQtyAmount)) / q : null }
  }).sort((x, y) => (x.date < y.date ? 1 : -1))
  const trend = [...docs].filter(d => d.unit !== null).reverse()
  const top = byV[0]
  const d = describeItem(rows, ctx.type)
  return (
    <Drawer open onClose={onClose} title={name} subtitle={`${rows[0]?.category} › ${rows[0]?.subtype || 'Not sub-classified'}`} badges={<>{a.purchases >= 3 && <Repeat />}<Verified v={verified(rows)} /></>}>
      <Grid><Stat label="Times bought" value={a.purchases} /><Stat label="Net amount" value={rsFull(a.amount)} /><Stat label="Quantity" value={qtyText(rows)} /></Grid>
      <AboutCard title="About this item" lines={[d.what, d.where]} why={d.why} hint={d.hint} />
      <Card title="Vendor split" sub={top ? `Mostly bought from ${top.name} (${top.value} of ${a.purchases} purchases)` : ''}>
        <Chart height={210} name="repeat-vendors" option={{ ...donut(c, byV.map(v => ({ name: v.name, value: v.value })), { top: String(a.purchases), bottom: 'purchases' }, n => `${n} purchases`), legend: { show: false } }} />
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] sub justify-center">{byV.map((v, i) => <span key={v.name}><i className="inline-block w-2 h-2 rounded-sm mr-1" style={{ background: c.series[i % 8] }} />{v.name} ({v.value})</span>)}</div></Card>
      {trend.length > 0 && <Card title="Unit-cost trend" sub="Cost per piece at each purchase">
        <Chart height={200} name="repeat-unit-cost" option={{
          grid: { left: 8, right: 16, top: 16, bottom: 4, containLabel: true }, tooltip: { trigger: 'axis', valueFormatter: (v: number) => unitMoney(v) },
          xAxis: { type: 'category', data: trend.map(d => d.date.slice(5)), axisLabel: { color: c.sub, fontSize: 10 }, axisLine: { lineStyle: { color: c.grid } } },
          yAxis: { type: 'value', scale: true, axisLabel: { color: c.sub, fontSize: 10 }, splitLine: { lineStyle: { color: c.grid, type: 'dashed' } } },
          series: [{ type: 'line', data: trend.map(d => d.unit), symbol: 'circle', symbolSize: 9, lineStyle: { width: 3, color: c.spr }, itemStyle: { color: c.spr, borderColor: c.surface, borderWidth: 2 }, label: { show: true, position: 'top', color: c.sub, fontSize: 10, formatter: (p: any) => Math.round(p.value) } }] }} /></Card>}
      <Card title="Recent purchases">
        <ol className="relative ml-2 border-l-2 space-y-4 py-1" style={{ borderColor: 'var(--line)' }}>
          {docs.map(d => (
            <li key={d.doc} className="ml-4 relative">
              <span className="absolute -left-[23px] top-1 w-3 h-3 rounded-full" style={{ background: c.spr, boxShadow: `0 0 0 3px var(--bg)` }} />
              <div className="flex justify-between gap-2 text-xs"><b>{d.date}</b><b>{rsFull(d.amt)}</b></div>
              <div className="sub text-xs">{d.vendor} · qty {d.qty > 0 ? +d.qty.toFixed(1) : 'n/a'} · unit {unitMoney(d.unit)}</div>
            </li>))}
        </ol></Card>
    </Drawer>
  )
}
