import type { Pal } from '../theme'
import { MONTHS, pct, rs, sum } from './metrics'
import { axisStyle } from '../components/Chart'

export interface BarItem { name: string; value: number; color?: string; tip: string; hatch?: boolean; label?: string; share?: number }

/** Horizontal ranked bars: thin, rounded data end, direct value labels. Returns option + suggested height. */
export function hbar(c: Pal, items: BarItem[], valueFmt: (n: number) => string = rs, color?: string) {
  const data = items.map(i => ({
    value: i.value, name: i.name, tip: i.tip,
    itemStyle: { color: i.color ?? color ?? c.svc, borderRadius: [0, 5, 5, 0],
      ...(i.hatch ? { decal: { symbol: 'rect', dashArrayX: [1, 0], dashArrayY: [2, 3], rotation: Math.PI / 4, color: 'rgba(255,255,255,.55)' } } : {}) },
  }))
  return {
    height: Math.max(160, items.length * 30 + 30),
    option: {
      grid: { left: 18, right: 118, top: 6, bottom: 6, containLabel: true },
      tooltip: { trigger: 'item', formatter: (p: any) => p.data.tip },
      xAxis: { type: 'value', show: false },
      yAxis: { type: 'category', inverse: true, data: items.map(i => i.name), ...axisStyle(c), axisLine: { show: false },
        axisLabel: { color: c.text, fontSize: 11, width: 150, overflow: 'truncate' } },
      series: [{ type: 'bar', data, barWidth: 14, label: { show: true, position: 'right', color: c.sub, fontSize: 11, formatter: (p: any) => {
          const item = items[p.dataIndex]
          if (item.label) return item.label
          const base = valueFmt(p.value)
          return item.share != null ? `${base} (${pct(item.share)})` : base
        } },
        emphasis: { itemStyle: { shadowBlur: 12, shadowColor: 'rgba(0,0,0,.25)' } }, showBackground: true, backgroundStyle: { color: c.grid, opacity: 0.25, borderRadius: [0, 5, 5, 0] } }],
    },
  }
}

export function donut(c: Pal, data: { name: string; value: number; color?: string }[], center?: { top: string; bottom?: string }, fmt: (n: number) => string = rs) {
  return {
    tooltip: { trigger: 'item', formatter: (p: any) => `<b>${p.name}</b><br/>${fmt(p.value)} · ${p.percent}%` },
    series: [{
      type: 'pie', radius: ['58%', '82%'], center: ['50%', '50%'], padAngle: 2, avoidLabelOverlap: true,
      itemStyle: { borderRadius: 6, borderColor: c.surface, borderWidth: 2 },
      label: { show: true, position: 'inside', formatter: (p: any) => (p.percent >= 5 ? `${Math.round(p.percent)}%` : ''), color: '#fff', fontWeight: 700, fontSize: 11 },
      emphasis: { scale: true, scaleSize: 6, label: { show: true } },
      data: data.map((d, i) => ({ ...d, itemStyle: { color: d.color ?? c.series[i % c.series.length] } })),
    }],
    graphic: center ? [{ type: 'text', left: 'center', top: '42%', style: { text: center.top, fill: c.text, font: '800 20px Inter', textAlign: 'center' } },
      { type: 'text', left: 'center', top: '54%', style: { text: center.bottom ?? '', fill: c.sub, font: '500 11px Inter', textAlign: 'center' } }] : undefined,
  }
}

export function monthLine(c: Pal, months: number[], values: number[], color: string, label = 'Cost') {
  const total = sum(values)
  return {
    grid: { left: 8, right: 14, top: 14, bottom: 4, containLabel: true },
    tooltip: { trigger: 'axis', valueFormatter: (v: number) => `${rs(v)} (${pct(total ? v / total : 0)})` },
    xAxis: { type: 'category', data: months.map(m => MONTHS[m - 1]), ...axisStyle(c) },
    yAxis: { type: 'value', ...axisStyle(c), axisLabel: { color: c.sub, fontSize: 10, formatter: (v: number) => rs(v).replace('Rs ', '') } },
    series: [{ name: label, type: 'line', data: values, smooth: true, symbol: 'circle', symbolSize: 8, lineStyle: { width: 3, color }, itemStyle: { color, borderColor: c.surface, borderWidth: 2 },
      areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: color + '44' }, { offset: 1, color: color + '00' }] } } }],
  }
}
