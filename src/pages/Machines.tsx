import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useApp, type Pal } from '../theme'
import { axisStyle, Card, Chart, fmtTip } from '../components/Chart'
import { Badge, Drawer, Kpi, Repeat, Stat, Tabs } from '../components/ui'
import { groupBy, groups, monthly, MONTHS, pct, rs, rsFull, sum, unitMoney, type Row } from '../lib/metrics'
import { dept, isGeneralGroup, machineGroup } from '../departments'
import { describeGroup } from '../lib/describe'
import { Grid, qtyText, Table } from './Drawers'

type View = 'Machine groups' | 'Each machine'
type Sort = 'By cost' | 'By purchases'

/** One machine (or machine group) with service and spare combined. */
interface M {
  name: string; rows: Row[]; machines: string[]; general: boolean
  svc: number; spr: number; total: number; share: number
  svcDocs: number; sprDocs: number; buys: number
}

const docs = (rows: Row[]) => new Set(rows.filter(r => r.isPurchase === 1).map(r => r.doc)).size
const byType = (rows: Row[], t: Row['type']) => rows.filter(r => r.type === t)

function build(rows: Row[], key: (r: Row) => string, total: number): M[] {
  return [...groupBy(rows, key)].map(([name, rs_]) => {
    const s = byType(rs_, 'Service'), p = byType(rs_, 'Spare')
    const svc = sum(s.map(r => r.amount)), spr = sum(p.map(r => r.amount))
    const machines = [...new Set(rs_.map(r => r.mission))]
    const svcDocs = docs(s), sprDocs = docs(p)
    return { name, rows: rs_, machines, svc, spr, total: svc + spr, share: total ? (svc + spr) / total : 0, svcDocs, sprDocs, buys: svcDocs + sprDocs,
      general: isGeneralGroup(name) || machines.every(m => dept.generalMissions.includes(m)) }
  }).sort((a, b) => b.total - a.total)
}

/** Sub-type of a line: spares use category › subtype; services have no subtype, so the service kind is used. */
const subOf = (r: Row) => (r.type === 'Spare' ? `${r.category} › ${r.subtype || 'Not sub-classified'}` : r.category)
const TypeBadge = ({ t }: { t: string }) => <Badge tone={t === 'Service' ? 'blue' : 'orange'}>{t}</Badge>
const HATCH = { decal: { symbol: 'rect', dashArrayX: [1, 0], dashArrayY: [2, 3], rotation: Math.PI / 4, color: 'rgba(255,255,255,.55)' } }

/** Stacked horizontal bars: service + spare for each machine, by cost or by number of jobs/purchases. */
function stack(c: Pal, list: M[], by: 'cost' | 'count') {
  const val = (m: M, t: 'svc' | 'spr') => (by === 'cost' ? Math.max(0, m[t]) : t === 'svc' ? m.svcDocs : m.sprDocs)
  const data = (t: 'svc' | 'spr') => list.map(m => ({ value: val(m, t), itemStyle: m.general ? HATCH : {} }))
  return {
    height: Math.max(190, list.length * 30 + 50),
    option: {
      grid: { left: 18, right: 96, top: 30, bottom: 6, containLabel: true },
      legend: { top: 0, left: 0, data: ['Service', 'Spare'] },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (ps: any[]) => {
        const m = list[ps[0].dataIndex]
        return fmtTip([['Service', `${rs(m.svc)} · ${m.svcDocs} jobs`], ['Spare', `${rs(m.spr)} · ${m.sprDocs} purchases`], ['Total', `${rs(m.total)} (${pct(m.share)})`],
          ['Machines inside', String(m.machines.length)]], m.name) + '<div style="opacity:.6;margin-top:4px">Click to see every sub-type</div>' } },
      xAxis: { type: 'value', show: false },
      yAxis: { type: 'category', inverse: true, data: list.map(m => m.name), ...axisStyle(c), axisLine: { show: false }, axisLabel: { color: c.text, fontSize: 11, width: 170, overflow: 'truncate' } },
      series: [
        { name: 'Service', type: 'bar', stack: 't', barWidth: 14, data: data('svc'), itemStyle: { color: c.svc } },
        { name: 'Spare', type: 'bar', stack: 't', barWidth: 14, data: data('spr'), itemStyle: { color: c.spr, borderRadius: [0, 5, 5, 0] },
          label: { show: true, position: 'right', color: c.sub, fontSize: 11, formatter: (p: any) => { const m = list[p.dataIndex]; return by === 'cost' ? `${rs(m.total)} (${pct(m.share)})` : `${m.buys}` } } },
      ],
    },
  }
}

export default function Machines() {
  const { rows, c } = useApp()
  const [view, setView] = useState<View>('Machine groups')
  const [sort, setSort] = useState<Sort>('By cost')
  const [showAll, setShowAll] = useState(false)
  const [sp] = useSearchParams()
  const [open, setOpen] = useState<string | null>(sp.get('g')) // #/mechanical/machines?g=Cranes and hoists (all) opens that group
  const total = sum(rows.map(r => r.amount))
  const list = useMemo(() => build(rows, view === 'Machine groups' ? r => machineGroup(r.mission) : r => r.mission, total), [rows, view, total])
  const sorted = sort === 'By cost' ? list : [...list].sort((a, b) => b.buys - a.buys || b.total - a.total)
  const lim = showAll ? sorted : sorted.slice(0, 15)
  const nMachines = new Set(rows.map(r => r.mission)).size
  const nGroups = new Set(rows.map(r => machineGroup(r.mission))).size
  const real = list.filter(m => !m.general)
  const both = real.filter(m => m.svc > 0 && m.spr > 0).length
  const chart = stack(c, lim, sort === 'By cost' ? 'cost' : 'count')
  const sel = list.find(m => m.name === open) ?? null
  const unit = view === 'Machine groups' ? 'machine groups' : 'machines'

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Kpi label="Total cost (service + spare)" value={total} fmt={rs} />
        <Kpi label="Machines in the data" value={nMachines} fmt={n => Math.round(n).toString()} delay={80} sub={`combined into ${nGroups} machine groups`} />
        <Kpi label="Top machine group" value={real[0]?.total ?? 0} fmt={rs} color={c.spr} delay={160} sub={view === 'Machine groups' ? real[0]?.name : `${real[0]?.name} (single machine)`} />
        <Kpi label={`${view === 'Machine groups' ? 'Groups' : 'Machines'} with service and spare`} value={both} fmt={n => Math.round(n).toString()} color={c.svc} delay={240} sub={`of ${real.length} ${unit} (general groups left out)`} />
      </div>

      <div className="flex flex-wrap items-center gap-3 justify-between">
        <Tabs tabs={['Machine groups', 'Each machine'] as View[]} value={view} onChange={v => { setView(v); setShowAll(false) }} />
        <Tabs tabs={['By cost', 'By purchases'] as Sort[]} value={sort} onChange={setSort} />
      </div>

      <Card title={`${view === 'Machine groups' ? 'Machine groups' : 'Machines'} ${sort === 'By cost' ? 'by cost' : 'by number of jobs and purchases'} - service and spare together`}
        sub={<>Blue = service, orange = spare · {sort === 'By cost' ? 'share is of total cost' : 'count = distinct service jobs + spare purchase documents'} · {view === 'Machine groups' ? 'similar machines are combined (e.g. every crane in one group)' : 'every machine on its own'} · <b>▨ hatched = general group</b> · click a bar</>}
        right={list.length > 15 ? <button className={`chip ${showAll ? 'on' : ''}`} onClick={() => setShowAll(!showAll)}>{showAll ? 'Show top 15' : `Show all ${list.length}`}</button> : undefined}>
        <Chart height={chart.height} name={`machines-${view}-${sort}`} option={chart.option} onClick={p => setOpen(p.name)} />
      </Card>

      <Card title={`All ${unit}`} sub="Click a row to see the machines inside, every sub-type and whether it is service or spare">
        <Table max={560} onRow={setOpen} head={[view === 'Machine groups' ? 'Machine group' : 'Machine', 'Service', 'Spare', 'Total', 'Share', 'Service jobs', 'Spare buys', ...(view === 'Machine groups' ? ['Machines'] : [])]}
          rows={sorted.map(m => ({ key: m.name, cells: [<span>{m.name}{m.general && <span className="sub"> ▨</span>}</span>, rs(m.svc), rs(m.spr), <b>{rs(m.total)}</b>, pct(m.share), m.svcDocs, m.sprDocs, ...(view === 'Machine groups' ? [m.machines.length] : [])] }))} />
      </Card>
      <p className="sub text-xs">▨ General groups (stock with no machine named, plant-wide contracts) are real spend but not tied to one machine. Groups follow the month range in the header.</p>

      <GroupDrawer key={open ?? ''} m={sel} grouped={view === 'Machine groups'} onClose={() => setOpen(null)} />
    </div>
  )
}

function GroupDrawer({ m, grouped, onClose }: { m: M | null; grouped: boolean; onClose: () => void }) {
  const { c, months } = useApp()
  const [machine, setMachine] = useState<string | null>(null)
  const [sub, setSub] = useState<string | null>(null)
  if (!m) return null
  const rows = machine ? m.rows.filter(r => r.mission === machine) : m.rows
  const amt = sum(rows.map(r => r.amount))
  const s = byType(rows, 'Service'), p = byType(rows, 'Spare')
  const svc = sum(s.map(r => r.amount)), spr = sum(p.map(r => r.amount))
  const where = <>{grouped && m.machines.length > 1 && <><button className="underline" onClick={() => { setMachine(null); setSub(null) }}>{m.name}</button>{machine && ' › '}</>}{machine && <button className="underline" onClick={() => setSub(null)}>{machine}</button>}</>

  // ---- one sub-type: its items and every bill line ----
  if (sub) {
    const [type, label] = sub.split('|')
    const sr = rows.filter(r => r.type === type && subOf(r) === label)
    const sa = sum(sr.map(r => r.amount))
    const items = groups(sr, r => r.item, 'item', sa)
    const lines = [...sr].sort((a, b) => (a.date < b.date ? -1 : 1))
    return (
      <Drawer open onClose={onClose} title={label} badges={<><TypeBadge t={type} />{type === 'Spare' ? <Badge tone="gray">spare sub-type</Badge> : <Badge tone="gray">service kind (services have no sub-type)</Badge>}</>}
        subtitle={<><button className="underline" onClick={() => setSub(null)}>← back</button> · {where}{!machine && !(grouped && m.machines.length > 1) && m.name}</>}>
        <Grid>
          <Stat label="Amount" value={rs(sa)} sub={rsFull(sa)} /><Stat label="Share of this machine" value={pct(amt ? sa / amt : 0)} sub={`of ${rs(amt)}`} />
          <Stat label={type === 'Service' ? 'Jobs (documents)' : 'Purchases (documents)'} value={docs(sr)} /><Stat label="Items" value={items.length} />
          <Stat label="Quantity" value={qtyText(sr)} /><Stat label="Machines" value={new Set(sr.map(r => r.mission)).size} />
        </Grid>
        <Card title="Items in this sub-type"><Table max={360} head={['Item', 'Amount', type === 'Service' ? 'Times done' : 'Bought', 'Qty', 'Unit cost']}
          rows={items.map(i => ({ key: i.name, cells: [<span>{i.name} {type === 'Spare' && i.purchases >= 3 && <Repeat />}</span>, rs(i.amount), i.purchases, i.qty > 0 ? +i.qty.toFixed(1) : 'n/a', unitMoney(i.unitCost)] }))} /></Card>
        <Card title="Every bill line" sub={`${lines.length} lines, oldest first`}><Table max={420} head={['Date · machine · vendor', 'Description', 'Qty', 'Amount']}
          rows={lines.map((r, i) => ({ key: String(i), cells: [<span><b>{r.date}</b><br /><span className="sub">{r.mission} · {r.vendor}</span></span>, <span className="whitespace-normal text-left block max-w-[180px]">{r.description}</span>, r.realQty > 0 ? `${+r.realQty.toFixed(2)} ${r.unit.toLowerCase()}` : 'n/a', rsFull(r.amount)] }))} /></Card>
      </Drawer>
    )
  }

  // ---- the machine / group ----
  const subs = [...groupBy(rows, r => `${r.type}|${subOf(r)}`)].map(([k, rs_]) => ({ k, type: k.split('|')[0], label: k.split('|')[1], amount: sum(rs_.map(r => r.amount)), times: docs(rs_), items: new Set(rs_.map(r => r.item)).size }))
    .sort((a, b) => b.amount - a.amount)
  const perMachine = build(m.rows, r => r.mission, sum(m.rows.map(r => r.amount)))
  const svcM = monthly(s, months), sprM = monthly(p, months)
  return (
    <Drawer open onClose={onClose} title={machine ?? m.name}
      subtitle={machine ? <>{where} · one machine of this group</> : `${grouped ? `Machine group · ${m.machines.length} machine${m.machines.length > 1 ? 's' : ''} inside` : 'Machine'} · service and spare together`}
      badges={<>{m.general && <Badge tone="gray">General group - not tied to one machine</Badge>}<Badge tone="blue">Service {pct(amt ? svc / amt : 0, 0)}</Badge><Badge tone="orange">Spare {pct(amt ? spr / amt : 0, 0)}</Badge></>}>
      <Grid>
        <Stat label="Total" value={rs(amt)} sub={rsFull(amt)} />
        <Stat label="Service" value={rs(svc)} sub={`${docs(s)} jobs · ${s.length} lines`} />
        <Stat label="Spare" value={rs(spr)} sub={`${docs(p)} purchases · ${p.length} lines`} />
        <Stat label="Sub-types" value={subs.length} sub={`${subs.filter(x => x.type === 'Service').length} service · ${subs.filter(x => x.type === 'Spare').length} spare`} />
        <Stat label="Items" value={new Set(rows.map(r => r.item)).size} />
        <Stat label="Vendors" value={new Set(rows.map(r => r.vendor)).size} />
      </Grid>
      <div className="card p-3">
        <div className="flex h-3 rounded-full overflow-hidden" title="Service vs spare">
          <span style={{ width: pct(amt ? Math.max(0, svc) / amt : 0), background: c.svc }} /><span style={{ flex: 1, background: c.spr }} />
        </div>
        <div className="flex justify-between text-xs mt-1.5"><span><b style={{ color: c.svc }}>Service</b> {rs(svc)}</span><span><b style={{ color: c.spr }}>Spare</b> {rs(spr)}</span></div>
      </div>
      <Card title={<span>📝 About</span>}><ul className="space-y-2 text-[13px] leading-snug">{describeGroup(rows, 'machine', months, m.general).map((l, i) => <li key={i}>{l}</li>)}</ul></Card>

      {grouped && m.machines.length > 1 && !machine && (
        <Card title="Machines in this group" sub="Click a machine to see only its sub-types">
          <Table head={['Machine', 'Service', 'Spare', 'Total', 'Jobs', 'Buys']} onRow={k => { setMachine(k); setSub(null) }}
            rows={perMachine.map(x => ({ key: x.name, cells: [x.name, rs(x.svc), rs(x.spr), <b>{rs(x.total)}</b>, x.svcDocs, x.sprDocs] }))} /></Card>)}

      <Card title="Every sub-type - service or spare" sub="Spares: category › subtype · services: the kind of service · click a row for its items and bill lines">
        <Table max={460} onRow={setSub} head={['Sub-type', 'Belongs to', 'Amount', 'Share', 'Times', 'Items']}
          rows={subs.map(x => ({ key: x.k, cells: [x.label, <TypeBadge t={x.type} />, rs(x.amount), pct(amt ? x.amount / amt : 0), x.times, x.items] }))} /></Card>

      <Card title="Monthly cost" sub="Service and spare stacked">
        <Chart height={210} name="machine-months" option={{
          grid: { left: 8, right: 10, top: 28, bottom: 4, containLabel: true }, legend: { top: 0, data: ['Service', 'Spare'] },
          tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v: number) => rs(v) },
          xAxis: { type: 'category', data: months.map(x => MONTHS[x - 1]), ...axisStyle(c) },
          yAxis: { type: 'value', ...axisStyle(c), axisLabel: { color: c.sub, fontSize: 10, formatter: (v: number) => rs(v).replace('Rs ', '') } },
          series: [{ name: 'Service', type: 'bar', stack: 'm', data: svcM, itemStyle: { color: c.svc }, barWidth: '55%' },
            { name: 'Spare', type: 'bar', stack: 'm', data: sprM, itemStyle: { color: c.spr, borderRadius: [4, 4, 0, 0] } }],
        }} /></Card>
    </Drawer>
  )
}
