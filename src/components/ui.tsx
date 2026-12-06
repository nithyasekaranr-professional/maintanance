import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Chart } from './Chart'
import { useApp } from '../theme'

export function useCountUp(target: number, ms = 1100) {
  const [v, setV] = useState(0)
  const from = useRef(0)
  useEffect(() => {
    const start = performance.now(), a = from.current
    let raf = 0
    const tick = (t: number) => {
      const p = Math.min(1, Math.max(0, (t - start) / ms)), e = 1 - Math.pow(1 - p, 3)
      setV(a + (target - a) * e); from.current = a + (target - a) * e
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return v
}

export function Kpi({ label, value, fmt, sub, color, delay = 0, hint }: { label: string; value: number; fmt: (n: number) => string; sub?: ReactNode; color?: string; delay?: number; hint?: string }) {
  const v = useCountUp(value)
  return (
    <div className="card lift p-4 sm:p-5 fade-up relative overflow-hidden" style={{ animationDelay: `${delay}ms` }}>
      <span className="absolute left-0 top-0 h-full w-1.5" style={{ background: color ?? 'var(--accent)' }} />
      <div className="sub text-xs font-semibold uppercase tracking-wider">{label}</div>
      <div className="text-2xl sm:text-[28px] font-extrabold mt-1 tabular-nums" title={hint}>{fmt(v)}</div>
      {sub && <div className="text-xs sub mt-1">{sub}</div>}
    </div>
  )
}

export function Badge({ children, tone = 'blue', title }: { children: ReactNode; tone?: 'blue' | 'orange' | 'green' | 'amber' | 'red' | 'gray'; title?: string }) {
  const m = { blue: ['#257de0', 'rgba(37,125,224,.14)'], orange: ['#e76624', 'rgba(244,114,48,.16)'], green: ['#0a8f3c', 'rgba(10,143,60,.14)'], amber: ['#b87500', 'rgba(242,166,0,.18)'], red: ['#d63a3b', 'rgba(236,70,71,.14)'], gray: ['var(--sub)', 'rgba(128,140,160,.16)'] }[tone]
  return <span className="badge" title={title} style={{ color: m[0], background: m[1] }}>{children}</span>
}
export const Repeat = () => <Badge tone="orange" title="Bought on 3 or more documents">↻ Bought 3+ times</Badge>
export const Verified = ({ v }: { v: string }) => (v.startsWith('Yes') ? <Badge tone="green" title={v}>✓ checked online</Badge> : null)

export function Tip({ children }: { children: ReactNode }) {
  return (
    <span className="relative group inline-flex align-middle ml-1">
      <span tabIndex={0} className="w-4 h-4 rounded-full border text-[10px] font-bold grid place-items-center cursor-help sub" style={{ borderColor: 'var(--line)' }}>?</span>
      <span className="pointer-events-none !absolute left-1/2 -translate-x-1/2 top-6 w-64 z-50 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition card p-3 text-xs font-normal normal-case tracking-normal" style={{ color: 'var(--text)' }}>{children}</span>
    </span>
  )
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: T[]; value: T; onChange: (t: T) => void }) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-1" role="tablist">
      {tabs.map(t => <button key={t} role="tab" aria-selected={t === value} className={`chip ${t === value ? 'on' : ''}`} onClick={() => onChange(t)}>{t}</button>)}
    </div>
  )
}

export function Drawer({ open, onClose, title, subtitle, badges, children }: { open: boolean; onClose: () => void; title: ReactNode; subtitle?: ReactNode; badges?: ReactNode; children: ReactNode }) {
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  }, [open, onClose])
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-[100]">
      <div className="absolute inset-0 bg-black/35 backdrop-blur-[3px] scrim" onClick={onClose} />
      <aside className="drawer glass-drawer absolute right-0 top-0 h-full w-full sm:w-[560px] overflow-y-auto">
        <div className="sticky top-0 z-10 p-4 sm:p-5 flex items-start gap-3 glass-head">
          <div className="min-w-0 flex-1">
            <h2 className="font-extrabold text-lg leading-tight break-words">{title}</h2>
            {subtitle && <p className="sub text-xs mt-1">{subtitle}</p>}
            {badges && <div className="flex flex-wrap gap-1.5 mt-2">{badges}</div>}
          </div>
          <button onClick={onClose} className="chip !px-3" aria-label="Close">✕</button>
        </div>
        <div className="p-4 sm:p-5 space-y-4">{children}</div>
      </aside>
    </div>, document.body)
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: string }) {
  return (
    <div className="rounded-xl p-3 glass">
      <div className="sub text-[11px] font-semibold uppercase tracking-wide">{label}</div>
      <div className="font-extrabold text-base mt-0.5 tabular-nums">{value}</div>
      {sub && <div className="sub text-[11px]">{sub}</div>}
    </div>
  )
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button className={`chip ${on ? 'on' : ''}`} onClick={() => onChange(!on)} aria-pressed={on}>{label}</button>
}

/** Tiny line sparkline for monthly activity */
export function Spark({ data, height = 70, color, name }: { data: number[]; height?: number; color?: string; name?: string }) {
  const { c, months } = useApp()
  return <Chart height={height} name={name} option={{
    grid: { left: 4, right: 4, top: 8, bottom: 4 }, xAxis: { type: 'category', show: false, data: months }, yAxis: { type: 'value', show: false },
    tooltip: { trigger: 'axis', valueFormatter: (v: number) => 'Rs ' + Math.round(v).toLocaleString('en-IN') },
    series: [{ type: 'line', data, smooth: true, symbol: 'circle', symbolSize: 6, lineStyle: { width: 2, color: color ?? c.svc }, itemStyle: { color: color ?? c.svc },
      areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: (color ?? c.svc) + '55' }, { offset: 1, color: (color ?? c.svc) + '00' }] } } }],
  }} />
}
