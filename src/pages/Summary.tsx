import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useApp, mix } from '../theme'
import { Card, Chart, axisStyle, fmtTip } from '../components/Chart'
import { Kpi, Badge } from '../components/ui'
import { donut, hbar } from '../lib/charts'
import { MONTHS, groups, monthly, pct, rs, rsFull, sum, groupBy, aggregate } from '../lib/metrics'
import { dept } from '../departments'

function Tile({ n, title, caption, children, delay }: { n: number; title: string; caption: string; children: React.ReactNode; delay: number }) {
  return (
    <Card lift delay={delay} className="flex flex-col"
      title={<span className="flex items-center gap-2"><span className="w-6 h-6 rounded-lg grid place-items-center text-xs text-white" style={{ background: 'var(--accent)' }}>{n}</span>{title}</span>}>
      <div className="flex-1">{children}</div>
      <p className="text-[13px] mt-2 pt-3 leading-snug" style={{ borderTop: '1px dashed var(--line)' }}>💡 {caption}</p>
    </Card>
  )
}

export default function Summary() {
  const { rows, c, months, mode } = useApp()
  const nav = useNavigate()
  const D = useMemo(() => {
    const total = sum(rows.map(r => r.amount))
    const svc = rows.filter(r => r.type === 'Service'), spr = rows.filter(r => r.type === 'Spare')
    const svcAmt = sum(svc.map(r => r.amount)), sprAmt = sum(spr.map(r => r.amount))
    return { total, svc, spr, svcAmt, sprAmt }
  }, [rows])
  const { total, svc, spr, svcAmt, sprAmt } = D
  const mSvc = monthly(svc, months), mSpr = monthly(spr, months)
  const label = months.length === 10 ? '10-month' : `${months.length}-month`

  // ----- Tile data -----
  const purposes = groups(svc, r => r.purpose, 'item', total)
  const cats = groups(spr, r => r.category, 'category', total)
  const vendorsSvc = groups(svc, r => r.vendor, 'docs', svcAmt)
  const machines = groups(rows, r => r.mission, 'docs', total)
  const top10 = machines.slice(0, 10)
  const items = groups(spr, r => r.item, 'item')
  const repeat = items.filter(i => i.purchases >= 2)
  const manpower = sum(svc.filter(r => r.purpose === dept.manpowerPurpose).map(r => r.amount))
  const manShare = svcAmt ? manpower / svcAmt : 0

  const treeNode = (name: string, kids: typeof purposes, base: string) => ({
    name, itemStyle: { color: base, borderColor: c.surface },
    children: kids.map((k, i) => ({ name: k.name, value: Math.max(0, k.amount), share: k.share,
      itemStyle: { color: mix(base, c.surface, Math.min(0.55, i * 0.07)), borderColor: c.surface } })),
  })
  const treemap = {
    tooltip: { formatter: (p: any) => `<b>${p.name}</b><br/>${rs(p.value)}${p.data.share != null ? ' · ' + pct(p.data.share) + ' of total' : ''}` },
    series: [{ type: 'treemap', roam: false, nodeClick: false, breadcrumb: { show: false }, width: '100%', height: '100%', top: 0, left: 0, right: 0, bottom: 0,
      upperLabel: { show: true, height: 22, color: '#fff', fontWeight: 700, fontSize: 12 }, visibleMin: 300,
      label: { color: '#fff', fontSize: 11, overflow: 'truncate', formatter: (p: any) => `${p.name}\n${rs(p.value)}${p.data.share != null ? ' (' + pct(p.data.share) + ')' : ''}` },
      itemStyle: { borderWidth: 2, gapWidth: 2, borderRadius: 4 },
      levels: [{ itemStyle: { borderWidth: 0, gapWidth: 3 } }, { itemStyle: { borderWidth: 3, gapWidth: 2 }, upperLabel: { show: true } }],
      data: [treeNode('Service by purpose', purposes, c.svc), treeNode('Spare by category', cats, c.spr)] }],
  }

  const hCats = groups(rows, r => r.category, 'category').slice(0, 10).map(g => g.name)
  const hData: [number, number, number][] = []
  let peak = { v: 0, cat: '', m: 0 }
  hCats.forEach((cat, yi) => months.forEach((m, xi) => {
    const v = sum(rows.filter(r => r.category === cat && r.month === m).map(r => r.amount))
    hData.push([xi, yi, Math.round(v)]); if (v > peak.v) peak = { v, cat, m }
  }))
  const heat = {
    grid: { left: 4, right: 10, top: 4, bottom: 38, containLabel: true },
    tooltip: { formatter: (p: any) => fmtTip([['Spend', rs(p.value[2])]], `${hCats[p.value[1]]} · ${MONTHS[months[p.value[0]] - 1]}`) },
    xAxis: { type: 'category', data: months.map(m => MONTHS[m - 1]), ...axisStyle(c), axisLabel: { color: c.sub, fontSize: 10, interval: 0 }, splitArea: { show: false } },
    yAxis: { type: 'category', data: hCats, inverse: true, ...axisStyle(c), axisLabel: { color: c.text, fontSize: 10, width: 120, overflow: 'truncate' } },
    visualMap: { min: 0, max: Math.max(1, ...hData.map(d => d[2])), calculable: false, orient: 'horizontal', left: 'center', bottom: 0, itemWidth: 10, itemHeight: 90, text: ['', ''],
      inRange: { color: c.seq }, textStyle: { color: c.sub }, formatter: (v: number) => rs(v) },
    series: [{ type: 'heatmap', data: hData, itemStyle: { borderColor: c.surface, borderWidth: 2, borderRadius: 3 }, emphasis: { itemStyle: { shadowBlur: 10, shadowColor: 'rgba(0,0,0,.3)' } } }],
  }

  const top5 = vendorsSvc.slice(0, 5)
  const otherV = vendorsSvc.slice(5)
  const vData = [...top5.map(v => ({ name: v.name, value: v.amount })), ...(otherV.length ? [{ name: `Other ${otherV.length} vendors`, value: sum(otherV.map(v => v.amount)), color: c.grid }] : [])]
  const top5Share = svcAmt ? sum(top5.map(v => v.amount)) / svcAmt : 0

  const genSet = new Set(dept.generalMissions)
  const missionBars = hbar(c, top10.map(m => ({ name: m.name, value: m.amount, share: m.share, hatch: genSet.has(m.name), color: genSet.has(m.name) ? c.series[2] : c.svc,
    tip: fmtTip([['Cost', rs(m.amount)], ['Share', pct(m.share)], ['Services', String(m.docs)]], m.name) + (genSet.has(m.name) ? '<div style="opacity:.7;margin-top:4px">General group - items not tied to one machine</div>' : '') })), rs)

  // label only a few bubbles (most repeated, then biggest) so names never pile up
  const labelled = new Set([...repeat].filter(i => i.purchases >= 3).sort((a, b) => b.purchases - a.purchases || b.amount - a.amount).slice(0, 5).map(i => i.name))
  const bubble = {
    grid: { left: 8, right: 16, top: 24, bottom: 8, containLabel: true },
    tooltip: { formatter: (p: any) => fmtTip([['Times bought', String(p.value[0])], ['Net amount', rs(p.value[1])]], p.data.name) },
    xAxis: { type: 'value', name: 'Times bought', nameLocation: 'middle', nameGap: 26, nameTextStyle: { color: c.sub, fontSize: 11 }, min: 1.5, minInterval: 1, ...axisStyle(c) },
    yAxis: { type: 'log', name: 'Net amount (log scale)', nameTextStyle: { color: c.sub, fontSize: 11, align: 'left' }, ...axisStyle(c), axisLabel: { color: c.sub, fontSize: 10, formatter: (v: number) => rs(v).replace('Rs ', '') } },
    series: [{ type: 'scatter', data: repeat.filter(i => i.amount > 0).map(i => ({ name: i.name, value: [i.purchases, i.amount], symbolSize: Math.min(46, 9 + Math.sqrt(i.qty || 1) * 2.6),
      itemStyle: { color: i.purchases >= 3 ? c.spr : c.series[0] + '99', borderColor: c.surface, borderWidth: 2, opacity: 0.9 } })),
      label: { show: true, position: 'right', color: c.text, fontSize: 10, formatter: (p: any) => (labelled.has(p.data.name) ? p.data.name.slice(0, 22) : ''), },
      labelLayout: { hideOverlap: true }, emphasis: { scale: 1.2, label: { show: true, formatter: (p: any) => p.data.name.slice(0, 28) } } }],
  }

  const gauge = {
    series: [{ type: 'gauge', startAngle: 210, endAngle: -30, min: 0, max: 100, radius: '92%', center: ['50%', '62%'],
      progress: { show: true, width: 16, roundCap: true, itemStyle: { color: c.svc } },
      axisLine: { lineStyle: { width: 16, color: [[1, c.grid]] }, roundCap: true }, axisTick: { show: false }, splitLine: { show: false }, axisLabel: { show: false }, pointer: { show: false },
      anchor: { show: false }, title: { show: true, offsetCenter: [0, '40%'], color: c.sub, fontSize: 11 },
      detail: { valueAnimation: true, offsetCenter: [0, '0%'], fontSize: 34, fontWeight: 800, color: c.text, formatter: '{value}%' },
      data: [{ value: +(manShare * 100).toFixed(1), name: 'of service cost' }] }],
  }

  const stacked = {
    grid: { left: 6, right: 6, top: 42, bottom: 4, containLabel: true },
    legend: { data: ['Service', 'Spare'], top: 0, right: 56 },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (ps: any[]) => {
      const i = ps[0].dataIndex, t = mSvc[i] + mSpr[i]
      return fmtTip([['Service', rs(mSvc[i])], ['Spare', rs(mSpr[i])], ['Month total', rs(t)], ['Share of ' + label + ' total', pct(total ? t / total : 0)]], MONTHS[months[i] - 1] + ' ' + dept.year) } },
    xAxis: { type: 'category', data: months.map(m => MONTHS[m - 1]), ...axisStyle(c) },
    yAxis: { type: 'value', ...axisStyle(c), axisLabel: { color: c.sub, fontSize: 10, formatter: (v: number) => rs(v).replace('Rs ', '') } },
    series: [
      { name: 'Service', type: 'bar', stack: 't', data: mSvc, barMaxWidth: 34, itemStyle: { color: c.svc, borderColor: c.surface, borderWidth: 1 } },
      { name: 'Spare', type: 'bar', stack: 't', data: mSpr, barMaxWidth: 34, itemStyle: { color: c.spr, borderRadius: [5, 5, 0, 0], borderColor: c.surface, borderWidth: 1 } },
      { name: 'Total', type: 'scatter', data: mSvc.map((v, i) => v + mSpr[i]), symbolSize: 1, itemStyle: { opacity: 0 }, tooltip: { show: false }, silent: true, z: 5,
        label: { show: true, position: 'top', distance: 6, color: c.text, fontSize: 10.5, fontWeight: 700, formatter: (p: any) => pct(total ? p.value / total : 0) } },
    ],
  }

  const missionTop3 = pct(sum(machines.slice(0, 3).map(m => m.share)))
  const topRepeat = [...repeat].sort((a, b) => b.purchases - a.purchases)[0]
  const vendorCount = new Set(rows.map(r => r.vendor)).size

  return (
    <div className="space-y-5">
      {/* KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="col-span-2 lg:col-span-1"><Kpi label="Total cost" value={total} fmt={rs} color="var(--text)" sub={<>{rsFull(total)} · net of returns</>} hint={rsFull(total)} /></div>
        <Link to="service" className="block"><Kpi label="Service cost" value={svcAmt} fmt={rs} color={c.svc} delay={80} sub={<b style={{ color: c.svc }}>{pct(total ? svcAmt / total : 0, 0)} of total · open →</b>} /></Link>
        <Link to="spare" className="block"><Kpi label="Spare cost" value={sprAmt} fmt={rs} color={c.spr} delay={160} sub={<b style={{ color: c.spr }}>{pct(total ? sprAmt / total : 0, 0)} of total · open →</b>} /></Link>
        <Kpi label="Bills analysed" value={rows.length} fmt={n => Math.round(n).toLocaleString('en-IN')} color={c.series[2]} delay={240} sub={`${vendorCount} vendors · ${new Set(rows.map(r => r.mission)).size} machines`} />
      </div>

      <div className="grid lg:grid-cols-5 gap-4">
        <Card className="lg:col-span-2" title="Service vs Spare" sub="Share of total cost · click Service or Spare to open its page" delay={100}>
          <Chart name="service-vs-spare" height={290} onClick={p => nav(p.name === 'Service' ? 'service' : 'spare')} option={donut(c, [{ name: 'Service', value: svcAmt, color: c.svc }, { name: 'Spare', value: sprAmt, color: c.spr }], { top: rs(total), bottom: 'total cost' })} />
          <div className="flex justify-center gap-5 text-sm -mt-1">
            <Link to="service" className="hover:underline"><i className="inline-block w-2.5 h-2.5 rounded-sm mr-1.5" style={{ background: c.svc }} />Service <b>{pct(total ? svcAmt / total : 0, 0)}</b> →</Link>
            <Link to="spare" className="hover:underline"><i className="inline-block w-2.5 h-2.5 rounded-sm mr-1.5" style={{ background: c.spr }} />Spare <b>{pct(total ? sprAmt / total : 0, 0)}</b> →</Link>
          </div>
        </Card>
        <Card className="lg:col-span-3" title="Month-wise cost" sub={`Labels show each month's % of the ${label} total · click a month for its details`} delay={180}>
          <Chart name="monthly-service-spare" height={320} option={stacked} onClick={p => p.dataIndex != null && nav(`months?m=${months[p.dataIndex]}`)} />
        </Card>
      </div>

      <div className="flex items-end justify-between pt-2">
        <div><h2 className="font-extrabold text-xl">Key findings</h2><p className="sub text-sm">Six pictures that explain where the money goes</p></div>
        <Badge tone="gray">hover any chart · ⬇ PNG on hover</Badge>
      </div>
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        <Tile n={1} delay={60} title="Where the money goes" caption={`${purposes[0]?.name} is the biggest service block (${rs(purposes[0]?.amount ?? 0)}, ${pct(purposes[0]?.share ?? 0)} of all spend); ${cats[0]?.name} leads the spares (${rs(cats[0]?.amount ?? 0)}).`}>
          <Chart name="treemap-spend" height={300} option={treemap} /></Tile>
        <Tile n={2} delay={120} title="Month × category heatmap" caption={`Hottest cell: ${peak.cat} in ${MONTHS[peak.m - 1] ?? '-'} at ${rs(peak.v)}. Darker = more spend.`}>
          <Chart name="heatmap-month-category" height={300} option={heat} /></Tile>
        <Tile n={3} delay={180} title="Vendor concentration (service)" caption={`Top 5 of ${vendorsSvc.length} service vendors take ${pct(top5Share, 0)} of service cost; ${top5[0]?.name} alone holds ${pct(top5[0]?.share ?? 0, 0)}.`}>
          <Chart name="vendor-concentration" height={300} option={{ ...donut(c, vData, { top: pct(top5Share, 0), bottom: 'top 5 vendors' }), legend: { show: false } }} />
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] sub justify-center">{vData.map((v, i) => <span key={v.name}><i className="inline-block w-2 h-2 rounded-sm mr-1" style={{ background: (v as any).color ?? c.series[i] }} />{v.name.slice(0, 22)} <b>{pct(svcAmt ? v.value / svcAmt : 0, 0)}</b></span>)}</div></Tile>
        <Tile n={4} delay={240} title="Top 10 machines by cost" caption={`${machines[0]?.name} leads at ${rs(machines[0]?.amount ?? 0)}; the top 3 machines take ${missionTop3} of all cost. Hatched bars = general groups (not tied to one machine).`}>
          <Chart name="top-machines" height={missionBars.height} option={missionBars.option} /></Tile>
        <Tile n={5} delay={300} title="Repeat purchases" caption={`${items.filter(i => i.purchases >= 3).length} spare items were bought on 3+ documents (orange) and ${repeat.length} on 2+. Most repeated: ${topRepeat?.name} (${topRepeat?.purchases}×).`}>
          <Chart name="repeat-bubbles" height={300} option={bubble} /></Tile>
        <Tile n={6} delay={360} title="Manpower contract share" caption={`Manpower and labour costs ${rs(manpower)} - ${pct(manShare)} of service cost. It is the single biggest lever in service.`}>
          <Chart name="manpower-gauge" height={300} option={gauge} /></Tile>
      </div>

    </div>
  )
}
