import { useState } from 'react'
import { useApp } from '../theme'
import { Card, Chart, fmtTip } from '../components/Chart'
import { Badge, Drawer, Kpi, Repeat, Stat, Tabs } from '../components/ui'
import { donut, hbar, monthLine } from '../lib/charts'
import { groups, monthly, pct, rs, rsFull, sum, unitMoney, type Row } from '../lib/metrics'
import { Grid, Table } from './Drawers'

type Src = 'Purpose in file' | 'Detailed purpose'
type Sort = 'By cost' | 'By purchases'

/** The Purpose column of the raw data file (e.g. Maintenance, Motor service, Labour, Project). Blank cells are kept as their own group. */
export const filePurpose = (r: Row) => r.purposeInFile.trim() || 'Not stated in file'
const docs = (rows: Row[]) => new Set(rows.filter(r => r.isPurchase === 1).map(r => r.doc)).size

/** Purpose-wise analysis for one type (Service or Spare). */
export default function PurposeWise({ type, rowsT, total }: { type: 'Service' | 'Spare'; rowsT: Row[]; total: number }) {
  const { c } = useApp()
  const [src, setSrc] = useState<Src>('Purpose in file')
  const [sort, setSort] = useState<Sort>('By cost')
  const [open, setOpen] = useState<string | null>(null)
  const key = src === 'Purpose in file' ? filePurpose : (r: Row) => r.purpose
  const accent = type === 'Service' ? c.svc : c.spr
  const word = type === 'Service' ? 'jobs' : 'purchases'
  const g = groups(rowsT, key, 'docs', total)
  const sorted = sort === 'By cost' ? g : [...g].sort((a, b) => b.docs - a.docs || b.amount - a.amount)
  const totalDocs = sum(g.map(x => x.docs))
  const blank = g.find(x => x.name === 'Not stated in file')
  const most = [...g].sort((a, b) => b.docs - a.docs)[0]

  const b = hbar(c, sorted.map(x => ({
    name: x.name, value: sort === 'By cost' ? x.amount : x.docs, color: x.name === 'Not stated in file' ? c.series[6] : accent, hatch: x.name === 'Not stated in file',
    label: sort === 'By cost' ? `${rs(x.amount)} (${pct(x.share)})` : `${x.docs} ${word} · ${rs(x.amount)}`,
    tip: fmtTip([['Amount', rsFull(x.amount)], ['Share', pct(x.share)], [type === 'Service' ? 'Jobs (documents)' : 'Purchases (documents)', String(x.docs)], ['Lines', String(x.lines)],
      ['Items', String(new Set(x.rows.map(r => r.item)).size)], ['Machines', String(new Set(x.rows.map(r => r.mission)).size)]], x.name) + '<div style="opacity:.6;margin-top:4px">Click for the full breakdown</div>',
  })), sort === 'By cost' ? rs : n => `${n}`)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi label="Purposes" value={g.length} fmt={n => Math.round(n).toString()} color={accent} sub={src === 'Purpose in file' ? 'as written in the raw data file' : 'classified from the description'} />
        <Kpi label="Biggest purpose by cost" value={g[0]?.amount ?? 0} fmt={rs} color={c.spr} delay={80} sub={`${g[0]?.name} · ${pct(g[0]?.share ?? 0)}`} />
        <Kpi label={`Most ${word}`} value={most?.docs ?? 0} fmt={n => Math.round(n).toString()} color={c.series[2]} delay={160} sub={`${most?.name} · ${pct(totalDocs ? (most?.docs ?? 0) / totalDocs : 0)} of ${word}`} />
        {src === 'Purpose in file'
          ? <Kpi label="Purpose left blank in file" value={blank?.amount ?? 0} fmt={rs} color={c.series[6]} delay={240} sub={`${blank?.lines ?? 0} lines · ${pct(blank?.share ?? 0)} of ${type.toLowerCase()} cost`} />
          : <Kpi label={`${type} cost`} value={total} fmt={rs} color={accent} delay={240} sub={`${rowsT.length} lines`} />}
      </div>

      <div className="flex flex-wrap items-center gap-3 justify-between">
        <Tabs tabs={['Purpose in file', 'Detailed purpose'] as Src[]} value={src} onChange={setSrc} />
        <Tabs tabs={['By cost', 'By purchases'] as Sort[]} value={sort} onChange={setSort} />
      </div>

      <div className="grid lg:grid-cols-5 gap-4">
        <Card className="lg:col-span-3" title={`${type} cost by purpose - ${sort === 'By cost' ? 'by cost' : `by number of ${word}`}`}
          sub={<>{src === 'Purpose in file' ? 'Purpose column of the raw electrical data file' : 'Purpose worked out from each line\'s description'} · {sort === 'By cost' ? `% = individual share of ${type.toLowerCase()} cost` : 'count = distinct documents'}{src === 'Purpose in file' && <> · <b>▨ = purpose blank in file</b></>} · click a bar</>}>
          <Chart height={b.height} name={`${type}-purpose-${sort}`} option={b.option} onClick={p => setOpen(p.name)} />
        </Card>
        <Card className="lg:col-span-2" title="Purpose mix" sub={`Share of ${type.toLowerCase()} cost`}>
          <Chart height={300} name={`${type}-purpose-donut`} onClick={p => setOpen(p.name)} option={{ ...donut(c, g.map(x => ({ name: x.name, value: Math.max(0, x.amount) })), { top: rs(total), bottom: `${type.toLowerCase()} cost` }), legend: { show: false } }} />
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] sub justify-center">{g.map((x, i) => <span key={x.name}><i className="inline-block w-2 h-2 rounded-sm mr-1" style={{ background: c.series[i % 8] }} />{x.name} {pct(x.share, 0)}</span>)}</div>
        </Card>
      </div>

      <Card title="Purpose table" sub="Click a row for its machines, items, vendors and months">
        <Table max={480} onRow={setOpen} head={['Purpose', 'Amount', 'Share', type === 'Service' ? 'Jobs' : 'Purchases', 'Lines', 'Items', 'Machines', 'Vendors']}
          rows={sorted.map(x => ({ key: x.name, cells: [x.name, <b>{rs(x.amount)}</b>, pct(x.share), x.docs, x.lines, new Set(x.rows.map(r => r.item)).size, new Set(x.rows.map(r => r.mission)).size, new Set(x.rows.map(r => r.vendor)).size] }))} />
      </Card>

      <PurposeDrawer key={open ?? ''} name={open} rows={open ? rowsT.filter(r => key(r) === open) : []} type={type} total={total} src={src} onClose={() => setOpen(null)} />
    </div>
  )
}

function PurposeDrawer({ name, rows, type, total, src, onClose }: { name: string | null; rows: Row[]; type: 'Service' | 'Spare'; total: number; src: Src; onClose: () => void }) {
  const { c, months } = useApp()
  if (!name || !rows.length) return null
  const amt = sum(rows.map(r => r.amount))
  const accent = type === 'Service' ? c.svc : c.spr
  const machines = groups(rows, r => r.mission, 'docs', amt)
  const items = groups(rows, r => r.item, 'item', amt)
  const vendors = groups(rows, r => r.vendor, 'docs', amt)
  // the other purpose view, to show how the two line up
  const other = groups(rows, src === 'Purpose in file' ? r => r.purpose : filePurpose, 'docs', amt)
  const kinds = groups(rows, r => (type === 'Spare' ? `${r.category} › ${r.subtype || 'Not sub-classified'}` : r.category), 'docs', amt)
  return (
    <Drawer open onClose={onClose} title={name} subtitle={`${type} purpose · ${src === 'Purpose in file' ? 'from the Purpose column of the raw data file' : 'classified from the description'}`}
      badges={<><Badge tone={type === 'Service' ? 'blue' : 'orange'}>{type}</Badge>{name === 'Not stated in file' && <Badge tone="gray">Purpose cell is blank in the file</Badge>}</>}>
      <Grid>
        <Stat label="Amount" value={rs(amt)} sub={rsFull(amt)} />
        <Stat label="Share" value={pct(total ? amt / total : 0)} sub={`of ${type.toLowerCase()} cost`} />
        <Stat label={type === 'Service' ? 'Jobs (documents)' : 'Purchases (documents)'} value={docs(rows)} sub={`${rows.length} lines`} />
        <Stat label="Machines" value={machines.length} /><Stat label="Items" value={items.length} /><Stat label="Vendors" value={vendors.length} />
      </Grid>
      <Card title="Monthly trend"><Chart height={190} name="purpose-trend" option={monthLine(c, months, monthly(rows, months), accent)} /></Card>
      <Card title="Machines" sub="Where this purpose was spent"><Table head={['Machine', 'Amount', 'Share', 'Docs']} rows={machines.map(m => ({ key: m.name, cells: [m.name, rs(m.amount), pct(m.share, 0), m.docs] }))} /></Card>
      <Card title={type === 'Spare' ? 'Category › subtype' : 'Kind of service'}><Table head={[type === 'Spare' ? 'Sub-type' : 'Service kind', 'Amount', 'Share', 'Docs']} rows={kinds.map(k => ({ key: k.name, cells: [k.name, rs(k.amount), pct(k.share, 0), k.docs] }))} /></Card>
      <Card title={src === 'Purpose in file' ? 'What the work really was (detailed purpose)' : 'Purpose written in the file'} sub="The same lines seen through the other purpose view">
        <Table head={['Purpose', 'Amount', 'Share', 'Docs']} rows={other.map(k => ({ key: k.name, cells: [k.name, rs(k.amount), pct(k.share, 0), k.docs] }))} /></Card>
      <Card title="Items" sub="By amount"><Table max={380} head={['Item', 'Amount', type === 'Service' ? 'Times done' : 'Bought', 'Qty', 'Unit cost']}
        rows={items.map(i => ({ key: i.name, cells: [<span>{i.name} {type === 'Spare' && i.purchases >= 3 && <Repeat />}</span>, rs(i.amount), i.purchases, i.qty > 0 ? +i.qty.toFixed(1) : 'n/a', unitMoney(i.unitCost)] }))} /></Card>
      <Card title="Vendors"><Table head={['Vendor', 'Amount', 'Share', 'Docs']} rows={vendors.map(v => ({ key: v.name, cells: [v.name, rs(v.amount), pct(v.share, 0), v.docs] }))} />
        <p className="sub text-[11px] mt-2">Total in this purpose: {rsFull(amt)}</p></Card>
    </Drawer>
  )
}
