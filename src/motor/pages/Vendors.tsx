import { useMemo, useState } from 'react'
import { useApp } from '../../theme'
import { Card, Chart, axisStyle, fmtTip } from '../../components/Chart'
import { donut } from '../../lib/charts'
import { MONTHS, pct, rs } from '../../lib/metrics'
import { useMotor } from '../context'
import { group, priceGaps, quickReturns, total } from '../model'
import { Caption } from '../parts'
import { by, DetailDrawer, type Pick } from '../detail'
import { ReconSummary } from '../ReconPanel'

export default function Vendors() {
  const { jobs, months, year } = useMotor()
  const { c } = useApp()
  const [pick, setPick] = useState<Pick | null>(null)
  const open = (name: string) => setPick(by('Vendor', j => j.vendor, name))
  const T = total(jobs)
  const vendors = useMemo(() => group(jobs, j => j.vendor, T), [jobs, T])
  const quick = useMemo(() => new Set(quickReturns(jobs)), [jobs])
  const gaps = useMemo(() => priceGaps(jobs), [jobs])
  const colorOf = (n: string) => c.series[vendors.findIndex(v => v.name === n) % c.series.length]

  const stack = {
    grid: { left: 6, right: 8, top: 40, bottom: 4, containLabel: true },
    legend: { data: vendors.map(v => v.name), top: 0, type: 'scroll' },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v: number) => rs(v) },
    xAxis: { type: 'category', data: months.map(m => MONTHS[m - 1]), ...axisStyle(c) },
    yAxis: { type: 'value', ...axisStyle(c), axisLabel: { color: c.sub, fontSize: 10, formatter: (v: number) => rs(v).replace('Rs ', '') } },
    series: vendors.map(v => ({ name: v.name, type: 'bar', stack: 'v', barMaxWidth: 34, itemStyle: { color: colorOf(v.name), borderColor: c.surface, borderWidth: 1 },
      data: months.map(m => total(v.jobs.filter(j => j.month === m))) })),
  }
  return (
    <div className="space-y-5">
      <div className="grid lg:grid-cols-3 gap-5">
        <Card lift title="1 · Who did the work" sub="Share of cost · click a slice" className="lg:col-span-1">
          <Chart option={donut(c, vendors.map(v => ({ name: v.name, value: v.cost, color: colorOf(v.name) })), { top: rs(T), bottom: `${vendors.length} vendors` })} height={270} name="motor-vendor-share" onClick={p => open(p.name)} />
          {vendors[0] && <Caption>{vendors[0].name} carries {pct(vendors[0].share, 0)} of the cost.</Caption>}
        </Card>
        <Card lift title="2 · Vendor use month by month" sub="Cost per month, split by vendor - shows when work moved from one vendor to another" className="lg:col-span-2">
          <Chart option={stack} height={300} name="motor-vendor-month" onClick={p => open(p.seriesName)} />
        </Card>
      </div>

      <Card title="3 · Vendor scorecard" sub={`${year}: jobs, cost, average, speed and quick returns. Click a vendor for its details.`}>
        <div className="mo-scroll"><table className="mo-tbl">
          <thead><tr><th>Vendor</th><th className="r">Jobs</th><th className="r">Cost</th><th className="r">Share</th><th className="r">Avg / job</th><th className="r">Median days</th><th className="r">Quick returns</th><th>Most common fault</th></tr></thead>
          <tbody>{vendors.map(v => {
            const f = group(v.jobs, j => j.fault)[0], q = v.jobs.filter(j => quick.has(j)).length
            return (
              <tr key={v.name} className="mo-click" onClick={() => open(v.name)} style={pick?.name === v.name ? { background: 'color-mix(in srgb, var(--accent) 14%, transparent)' } : undefined}>
                <td className="font-semibold"><i className="inline-block w-2.5 h-2.5 rounded-sm mr-2" style={{ background: colorOf(v.name) }} />{v.name}</td>
                <td className="r">{v.n}</td><td className="r">{rs(v.cost)}</td><td className="r">{pct(v.share)}</td><td className="r">{rs(v.avg)}</td>
                <td className="r">{v.median === null ? '-' : Math.round(v.median)}</td><td className="r" style={{ color: q ? c.warn : undefined }}>{q}</td><td>{f?.name} ({f?.n})</td>
              </tr>)
          })}</tbody>
        </table></div>
        <Caption>Median days only uses jobs with a receiving date. Average per job counts every line of the vendor, including lines billed together on one invoice.</Caption>
      </Card>

      <Card title="4 · Same kind of job, different vendor" sub="Same fault, same kW band and same motor type, done by 2 or more vendors (at least 2 billed jobs each)">
        {gaps.length ? (
          <div className="mo-scroll"><table className="mo-tbl">
            <thead><tr><th>Kind of job</th><th>Vendors: average cost (jobs)</th><th>Cheapest</th><th className="r">Gap (estimate)</th></tr></thead>
            <tbody>{gaps.map(g => (
              <tr key={g.label}><td className="font-semibold">{g.label}</td>
                <td>{g.vendors.map(v => <span key={v.name} className="inline-block mr-3 whitespace-nowrap">{v.name} <b>{rs(v.avg)}</b> ({v.n})</span>)}</td>
                <td>{g.cheapest}</td><td className="r">{rs(g.saving)}</td></tr>))}</tbody>
          </table></div>) : <p className="sub text-sm">No kind of job was done by two vendors often enough to compare.</p>}
        <Caption>{gaps.length ? `If the dearer vendors had charged the cheapest vendor's average, the bills would be about ${rs(gaps.reduce((a, g) => a + g.saving, 0))} lower. This is a guide: no two motors are exactly alike.` : 'Add more vendor quotes for the same job to make this comparison possible.'}</Caption>
      </Card>
      <ReconSummary onPick={open} />
      <DetailDrawer pick={pick} onClose={() => setPick(null)} onPick={setPick} />
    </div>
  )
}
