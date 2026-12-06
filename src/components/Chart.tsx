import { useRef, type ReactNode } from 'react'
import ReactECharts from 'echarts-for-react'
import { useApp } from '../theme'

export const axisStyle = (c: ReturnType<typeof useApp>['c']) => ({
  axisLine: { lineStyle: { color: c.grid } }, axisTick: { show: false },
  axisLabel: { color: c.sub, fontSize: 11 }, splitLine: { lineStyle: { color: c.grid, type: 'dashed' as const, opacity: 0.7 } },
})

/**
 * onAxisClick: click anywhere in a category column (not only on a bar or point) and get that column's index.
 * Used for month charts with several thin bars or lines, where hitting the mark itself is fiddly.
 */
export function Chart({ option, height = 300, onClick, onAxisClick, name = 'chart' }: { option: any; height?: number; onClick?: (p: any) => void; onAxisClick?: (index: number) => void; name?: string }) {
  const { c } = useApp()
  const ref = useRef<ReactECharts>(null)
  const axisCb = useRef(onAxisClick)
  axisCb.current = onAxisClick
  const ready = (inst: any) => inst.getZr().on('click', (e: any) => {
    const pt = [e.offsetX, e.offsetY]
    if (!axisCb.current || !inst.containPixel('grid', pt)) return
    const [i] = inst.convertFromPixel({ gridIndex: 0 }, pt)
    if (Number.isFinite(i)) axisCb.current(Math.round(i))
  })
  const base = {
    textStyle: { fontFamily: 'Inter, system-ui, sans-serif', color: c.sub },
    animationDuration: 800, animationEasing: 'cubicOut', animationDurationUpdate: 400,
    ...option,
    tooltip: option.tooltip === false ? undefined : {
      backgroundColor: c.mode === 'dark' ? 'rgba(18,26,52,.72)' : 'rgba(255,255,255,.72)', borderColor: c.mode === 'dark' ? 'rgba(255,255,255,.14)' : 'rgba(255,255,255,.9)', borderWidth: 1, confine: true,
      textStyle: { color: c.text, fontSize: 12 }, padding: [8, 12],
      extraCssText: 'border-radius:14px;box-shadow:0 12px 34px -10px rgba(0,0,0,.4);backdrop-filter:blur(14px) saturate(170%);-webkit-backdrop-filter:blur(14px) saturate(170%);',
      ...option.tooltip,
    },
    legend: option.legend && { textStyle: { color: c.sub }, itemWidth: 10, itemHeight: 10, icon: 'roundRect', ...option.legend },
  }
  const download = () => {
    const url = ref.current?.getEchartsInstance().getDataURL({ type: 'png', pixelRatio: 2, backgroundColor: c.surface })
    if (!url) return
    const a = document.createElement('a'); a.href = url; a.download = `${name}.png`; a.click()
  }
  return (
    <div className="relative group">
      <button onClick={download} title="Download chart as PNG" aria-label="Download chart as PNG"
        className="absolute right-0 top-0 z-10 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity chip !px-2 !py-1 !text-[11px]">⬇ PNG</button>
      <ReactECharts ref={ref} option={base} notMerge style={{ height, width: '100%' }}
        onEvents={onClick ? { click: onClick } : undefined} onChartReady={onAxisClick ? ready : undefined} opts={{ renderer: 'canvas' }} />
    </div>
  )
}

export const fmtTip = (rows: [string, string][], title?: string) =>
  `<div style="font-weight:700;margin-bottom:4px">${title ?? ''}</div>` +
  rows.map(([k, v]) => `<div style="display:flex;justify-content:space-between;gap:18px"><span style="opacity:.7">${k}</span><b>${v}</b></div>`).join('')

export function Card({ title, sub, children, right, className = '', delay = 0, lift = false }: { title?: ReactNode; sub?: ReactNode; children: ReactNode; right?: ReactNode; className?: string; delay?: number; lift?: boolean }) {
  return (
    <section className={`card p-4 sm:p-5 fade-up ${lift ? 'lift' : ''} ${className}`} style={{ animationDelay: `${delay}ms` }}>
      {(title || right) && (
        <header className="flex items-start justify-between gap-3 mb-3">
          <div className="min-w-0">
            {title && <h3 className="font-bold text-[15px] leading-tight">{title}</h3>}
            {sub && <p className="sub text-xs mt-1">{sub}</p>}
          </div>
          {right}
        </header>
      )}
      {children}
    </section>
  )
}
