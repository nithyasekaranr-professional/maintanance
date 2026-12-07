import { useState } from 'react'
import { useApp } from '../theme'
import { axisStyle, Card, Chart, fmtTip } from '../components/Chart'
import { Badge, Stat, Tabs, Tip } from '../components/ui'
import { MONTHS, rs, rsFull, sum, type Row } from '../lib/metrics'
import { isManpower, manpowerByVendor, type DayMode, type VendorManpower } from '../lib/manpower'
import { dept } from '../departments'
import { Table } from './Drawers'

type Metric = 'Members per day' | 'Man-days per month' | 'Pay per month' | 'Pay per day' | 'Pay per hour'
const HOURS = ['8 h', '9 h', '10 h'] as const
type Hours = (typeof HOURS)[number]
const HATCH = { symbol: 'rect', dashArrayX: [1, 0], dashArrayY: [2, 3], rotation: Math.PI / 4, color: 'rgba(255,255,255,.55)' }
const n1 = (n: number) => (Math.round(n * 10) / 10).toLocaleString('en-IN')
const est = (v: VendorManpower) => v.estDays > 0

/** Vendors tab of the Service page: manpower vendors, members and pay for a month and for a single day. */
export default function Manpower({ rowsT }: { rowsT: Row[] }) {
  const { c, months } = useApp()
  const [metric, setMetric] = useState<Metric>('Members per day')
  const [mode, setMode] = useState<DayMode>('Mon-Sat')
  const [hrs, setHrs] = useState<Hours>('8 h')
  const H = parseInt(hrs) // hours in one working day: the bills do not record hours, so this is an assumption
  const mp = rowsT.filter(r => isManpower(r, dept.manpowerPurpose))
  const all = dept.rows.filter(r => isManpower(r, dept.manpowerPurpose))
  const vs = manpowerByVendor(mp, all, months, dept.year, mode)
  const lastActive = [...months].reverse().find(m => mp.some(r => r.month === m)) ?? months[months.length - 1]
  const [pick, setPick] = useState<number | null>(null)
  const month = pick !== null && months.includes(pick) ? pick : lastActive
  if (!vs.length) return null

  const workDays = sum(months.map(m => vs[0].months.find(x => x.month === m)!.workDays))
  const val = (x: VendorManpower['months'][0]) =>
    metric === 'Members per day' ? x.members : metric === 'Man-days per month' ? x.days + x.estDays : metric === 'Pay per month' ? x.pay : metric === 'Pay per hour' ? x.payPerDay / H : x.payPerDay
  const fmt = (v: number) => (metric === 'Pay per hour' ? rsFull(Math.round(v)) : metric.startsWith('Pay') ? rs(v) : n1(v))
  const option = {
    grid: { left: 8, right: 10, top: 34, bottom: 4, containLabel: true },
    legend: { top: 0, type: 'scroll', itemGap: 18, data: vs.map(v => v.vendor), formatter: (n: string) => n.split(' ').slice(0, 2).join(' ') },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (ps: any[]) => {
      const m = months[ps[0].dataIndex]
      const lines = vs.map(v => { const x = v.months.find(y => y.month === m)!; return [v.vendor + (x.estDays > 0 ? ' (est.)' : ''), fmt(val(x))] as [string, string] }).filter(([, s]) => s !== '0' && s !== 'Rs 0')
      const tot = sum(vs.map(v => val(v.months.find(y => y.month === m)!)))
      return fmtTip([...lines, ['All vendors', fmt(tot)]], `${MONTHS[m - 1]} ${dept.year} · ${vs[0].months.find(y => y.month === m)!.workDays} working days`) + '<div style="opacity:.6;margin-top:4px">Click for this month by vendor</div>'
    } },
    xAxis: { type: 'category', data: months.map(m => MONTHS[m - 1]), ...axisStyle(c) },
    yAxis: { type: 'value', ...axisStyle(c), axisLabel: { color: c.sub, fontSize: 10, formatter: (v: number) => fmt(v).replace('Rs ', '') } },
    series: vs.map((v, i) => ({ name: v.vendor, type: 'bar', stack: 'all', barMaxWidth: 38, itemStyle: { color: c.series[i % c.series.length] },
      data: v.months.map(x => ({ value: Math.max(0, val(x)), itemStyle: { opacity: x.month === month ? 1 : 0.55, ...(x.estDays > 0 && !metric.startsWith('Pay') ? { decal: HATCH } : {}) } })) })),
  }
  const mRows = vs.map(v => ({ v, x: v.months.find(y => y.month === month)! })).filter(({ x }) => x.pay !== 0)
  const anyEst = vs.some(est), anyNo = vs.some(v => v.noDays !== 0)

  return <div className="space-y-4 mt-4">
    <Card title={<span>👷 Manpower vendors: members and pay <Tip><b>How it is worked out</b><br />• Members = man-days on the bill (unit DAY, or a day count with a day rate).<br />• Bills paid as one lump sum have no day count, so man-days are <b>estimated</b> = amount ÷ the vendor's own day rate (or the department average rate when the vendor never bills per day). Estimated bars are hatched.<br />• Single day = month figure ÷ working days in that month ({mode === 'Mon-Sat' ? 'Monday to Saturday, Sundays off' : 'every calendar day'}).<br />• Month = month the bill was posted; most bills cover the previous month's work.</Tip></span>}
      sub={`${vs.length} vendors · ${rs(sum(vs.map(v => v.pay)))} paid for manpower in the selected months · click a month`}
      right={<div className="flex flex-wrap gap-2 items-center justify-end"><Tabs tabs={['Mon-Sat', 'All days'] as DayMode[]} value={mode} onChange={setMode} /><span className="sub text-xs">Hours / day</span><Tabs tabs={[...HOURS]} value={hrs} onChange={setHrs} /></div>}>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 mb-4">
        <Stat label="Man-days (all vendors)" value={n1(sum(vs.map(v => v.days + v.estDays)))} sub={anyEst ? `${n1(sum(vs.map(v => v.estDays)))} of them estimated` : 'all from the bills'} />
        <Stat label="Members per day (avg)" value={n1(sum(vs.map(v => v.days + v.estDays)) / workDays)} sub={`over ${workDays} working days`} />
        <Stat label="Pay per month (avg)" value={rs(sum(vs.map(v => v.pay)) / months.length)} sub={`${months.length} months`} />
        <Stat label="Pay per day (avg)" value={rs(sum(vs.map(v => v.pay)) / workDays)} sub="all vendors together" />
        <Stat label="Pay per hour (avg)" value={rsFull(Math.round(sum(vs.map(v => v.pay)) / workDays / H))} sub={`all vendors, ${hrs} day`} />
      </div>
      <Table max={420} head={['Vendor', 'Bills by', 'Rate / man-day (1 man)', 'Rate / man-hour (1 man)', 'Man-days', 'Members / day', 'Total pay', 'Pay / month', 'Pay / day (all men)', 'Pay / hour (all men)']}
        rows={vs.map((v, i) => ({ key: v.vendor, cells: [
          <span><i className="inline-block w-2 h-2 rounded-sm mr-1.5" style={{ background: c.series[i % c.series.length] }} />{v.vendor}</span>,
          <Badge tone={v.basis === 'Per day' ? 'green' : v.basis === 'Mixed' ? 'amber' : 'gray'} title={v.basis === 'Per day' ? 'Every bill has a day count' : 'Some or all bills are one lump sum'}>{v.basis}</Badge>,
          v.rate && v.days + v.estDays > 0 ? <span title={v.rateFrom === 'own bills' ? 'From the vendor’s own day-count bills' : 'No day-count bill: department average used'}>{rsFull(v.rate)}{v.rateFrom === 'department average' ? ' *' : ''}</span> : 'n/a',
          v.rate && v.days + v.estDays > 0 ? rsFull(Math.round(v.rate / H)) + (v.rateFrom === 'department average' ? ' *' : '') : 'n/a',
          v.days + v.estDays > 0 ? <span>{n1(v.days + v.estDays)}{est(v) ? <span className="sub"> (est. {n1(v.estDays)})</span> : ''}</span> : 'n/a',
          v.days + v.estDays > 0 ? n1((v.days + v.estDays) / workDays) + (est(v) ? ' est.' : '') : 'n/a',
          rs(v.pay), rs(v.pay / months.length), rs(v.pay / workDays), rsFull(Math.round(v.pay / workDays / H))] }))} />
      <p className="sub text-[11px] mt-2">
        Members / day and pay / day use {workDays} working days ({mode}) in the selected months. Per-hour figures divide by {H} hours in a working day (the bills do not record hours: change it with the Hours / day switch). Rate / man-hour = rate / man-day ÷ {H}; pay / hour = pay / day ÷ {H}, all members together.
        {anyEst && ' "est." = man-days worked out from a lump-sum amount and a day rate.'}
        {vs.some(v => v.rateFrom === 'department average') && ' * no day-count bill from this vendor, so the department average day rate is used.'}
        {anyNo && ' Lump sums that also pay for materials (civil work) count in pay but not in members.'}
      </p>
    </Card>

    <Card title="Month by month" sub="Each vendor stacked · hatched = estimated man-days · click a month for the single-day view"
      right={<Tabs tabs={['Members per day', 'Man-days per month', 'Pay per month', 'Pay per day', 'Pay per hour'] as Metric[]} value={metric} onChange={setMetric} />}>
      <Chart height={320} name={`${dept.key}-manpower-${metric.replace(/ /g, '-').toLowerCase()}`} option={option} onClick={p => setPick(months[p.dataIndex])} />
    </Card>

    <Card title={`${MONTHS[month - 1]} ${dept.year}: one month and one day`} sub={`${mRows[0]?.x.workDays ?? ''} working days (${mode}) · pick another month on the chart`}>
      {mRows.length ? <Table head={['Vendor', 'Man-days', 'Members / day', 'Pay for the month', 'Pay per day (all men)', 'Pay per hour (all men)', 'Rate / man-day (1 man)', 'Rate / man-hour (1 man)']}
        rows={mRows.map(({ v, x }) => ({ key: v.vendor, cells: [v.vendor,
          x.days + x.estDays ? n1(x.days + x.estDays) + (x.estDays > 0 ? ' est.' : '') : 'n/a',
          x.days + x.estDays ? n1(x.members) + (x.estDays > 0 ? ' est.' : '') : 'n/a',
          rsFull(x.pay), rsFull(x.payPerDay), rsFull(Math.round(x.payPerDay / H)), x.days + x.estDays ? rsFull(x.pay / (x.days + x.estDays)) : 'n/a', x.days + x.estDays ? rsFull(Math.round(x.pay / (x.days + x.estDays) / H)) : 'n/a'] }))} />
        : <p className="sub text-sm">No manpower bill was posted in {MONTHS[month - 1]}.</p>}
    </Card>
  </div>
}
