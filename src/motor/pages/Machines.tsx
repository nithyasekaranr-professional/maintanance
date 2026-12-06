import { useMemo, useState } from 'react'
import { useApp } from '../../theme'
import { Card, Chart, fmtTip } from '../../components/Chart'
import { Tabs, Badge } from '../../components/ui'
import { hbar } from '../../lib/charts'
import { pct, rs } from '../../lib/metrics'
import { useMotor } from '../context'
import { group, repeatUnits, unitKey, type Job } from '../model'
import { GroupTable, Caption, amt } from '../parts'
import { by, DetailDrawer, type Pick } from '../detail'
import { dateText } from '../model'

const TABS = ['Plant area', 'Machine', 'Motor name', 'Repeat motors'] as const
type Tab = (typeof TABS)[number]

export default function Machines() {
  const { jobs } = useMotor()
  const { c } = useApp()
  const [tab, setTab] = useState<Tab>('Plant area')
  const [pick, setPick] = useState<Pick | null>(null)
  const norm = (s: string) => s.toLowerCase().replace(/\s*#\s*/g, ' #').replace(/\s+/g, ' ').trim()
  const keyOf = (t: Tab) => (t === 'Plant area' ? (j: Job) => j.area : t === 'Machine' ? (j: Job) => norm(j.machine).replace(/^./, s => s.toUpperCase()) : (j: Job) => norm(j.motor).replace(/^./, s => s.toUpperCase()))
  const rows = useMemo(() => group(jobs, keyOf(tab)), [jobs, tab]) // eslint-disable-line react-hooks/exhaustive-deps
  const open = (name: string) => setPick(by(tab, keyOf(tab), name))
  const units = useMemo(() => repeatUnits(jobs), [jobs])
  const bars = hbar(c, rows.slice(0, 12).map(g => ({ name: g.name, value: g.cost, share: g.share, tip: fmtTip([['Cost', rs(g.cost)], ['Motors', String(g.n)], ['Avg / motor', rs(g.avg)]], g.name) })), rs, c.series[2])
  const unitCost = units.reduce((a, u) => a + u.cost, 0)
  const switchTab = (t: Tab) => { setTab(t); setPick(null) }

  return (
    <div className="space-y-5">
      <Tabs tabs={[...TABS]} value={tab} onChange={switchTab} />
      {tab !== 'Repeat motors' ? (
        <>
          <div className="grid lg:grid-cols-2 gap-5">
            <Card lift title={`Top ${Math.min(12, rows.length)} by cost · ${tab.toLowerCase()}`} sub="Click a bar for its details">
              <Chart option={bars.option} height={bars.height} name="motor-machines" onClick={p => open(p.name)} />
              {rows[0] && <Caption>{rows[0].name}: {rs(rows[0].cost)} over {rows[0].n} motors ({pct(rows[0].share, 0)} of the cost).</Caption>}
            </Card>
            <Card title="All lines" sub="Sorted by cost · click a line for its details">
              <GroupTable rows={rows} label={tab} sel={pick?.name} onPick={g => open(g.name)} />
            </Card>
          </div>
        </>
      ) : (
        <Card title="Motors sent for service more than once in the year" sub="Same machine and motor name. Fans are left out (many fans share one name). A name without a number may cover several motors."
          right={<Badge tone="orange">{units.length} motors · {rs(unitCost)}</Badge>}>
          {units.length ? (
            <div className="space-y-3">
              {units.map(u => (
                <div key={u.key} className="rounded-xl p-3 glass cursor-pointer hover:brightness-110" title="Click for details" onClick={() => setPick({ kind: 'Motor', name: `${u.motor} · ${u.machine}`, match: j => unitKey(j) === u.key })}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="font-bold">{u.motor} <span className="sub font-normal">· {u.machine}</span> {!u.specific && <Badge tone="gray" title="The name has no machine or motor number, so these may be different motors">name not specific</Badge>}</div>
                    <div className="text-sm"><b>{u.times}x</b> · {rs(u.cost)}</div>
                  </div>
                  <ol className="mt-2 text-xs sub space-y-0.5">{u.jobs.map((j, i) => <li key={i}>{dateText(j.sent)} · {j.vendor} · {j.fault} · {amt(j)}{j.reservice ? ' · re-service' : ''}</li>)}</ol>
                </div>))}
            </div>) : <p className="sub text-sm">No motor came more than once in the chosen months.</p>}
          <Caption>Each repeat is a question: was the first repair poor, or is the cause outside the motor (load, alignment, water, voltage)?</Caption>
        </Card>
      )}
      <DetailDrawer pick={pick} onClose={() => setPick(null)} onPick={setPick} />
    </div>
  )
}
