import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { DEPTS, type DeptKey } from '../departments'
import { MONTHS, rs, sum } from '../lib/metrics'
import { jobsOf, monthsOf, summarise, CURRENT } from '../motor/model'

type Go = DeptKey | 'motor'

/** SVG path of a gear: `teeth` teeth between radius r1 (root) and r2 (tip), centred at 0,0. */
function gearPath(teeth: number, r1: number, r2: number) {
  const pts: string[] = []
  const step = (Math.PI * 2) / teeth
  for (let i = 0; i < teeth; i++) {
    const a = i * step
    const p = (r: number, t: number) => `${(r * Math.cos(a + t * step)).toFixed(2)},${(r * Math.sin(a + t * step)).toFixed(2)}`
    pts.push(p(r1, 0), p(r1, 0.12), p(r2, 0.3), p(r2, 0.55), p(r1, 0.73))
  }
  return `M${pts.join('L')}Z`
}

export function Gear({ teeth = 12, r = 40, hole = 0.32, className = '', style, fill = 'currentColor' }: { teeth?: number; r?: number; hole?: number; className?: string; style?: React.CSSProperties; fill?: string }) {
  const d = useMemo(() => gearPath(teeth, r * 0.8, r), [teeth, r])
  return (
    <svg viewBox={`${-r - 2} ${-r - 2} ${2 * r + 4} ${2 * r + 4}`} className={className} style={style} aria-hidden>
      <path d={d} fill={fill} />
      <circle r={r * 0.55} fill="none" stroke="rgba(0,0,0,.22)" strokeWidth={r * 0.06} />
      <circle r={r * hole} fill="#0b1418" />
      <rect x={-r * 0.06} y={-r * hole - r * 0.08} width={r * 0.12} height={r * 0.1} fill="#0b1418" />
    </svg>
  )
}

const BOLT = 'M54 4 L20 56 H45 L35 96 L80 38 H55 L66 4 Z'
export function Bolt({ className = '', style }: { className?: string; style?: React.CSSProperties }) {
  return <svg viewBox="0 0 100 100" className={className} style={style} aria-hidden><path d={BOLT} fill="url(#boltG)" stroke="#fff6c2" strokeWidth="2" strokeLinejoin="round" />
    <defs><linearGradient id="boltG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff3a0" /><stop offset=".5" stopColor="#ffcc1a" /><stop offset="1" stopColor="#ff8a00" /></linearGradient></defs></svg>
}

/** A jagged lightning stroke from the top edge to y. */
function zigzag(x0: number, seed: number) {
  let x = x0, y = 0, d = `M${x} ${y}`, s = seed
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280)
  while (y < 100) { y += 6 + rnd() * 9; x += (rnd() - 0.5) * 14; d += ` L${x.toFixed(1)} ${Math.min(y, 100).toFixed(1)}` }
  return d
}

function Screw({ style }: { style: React.CSSProperties }) {
  return <svg viewBox="-20 -20 40 40" className="mi-screw" style={style} aria-hidden>
    <circle r="17" fill="url(#steel)" stroke="#2b3b41" strokeWidth="1.5" />
    <path d="M-9 0H9M0 -9V9" stroke="#1b2529" strokeWidth="4" strokeLinecap="round" />
    <defs><radialGradient id="steel" cx=".35" cy=".3"><stop offset="0" stopColor="#f3f7f8" /><stop offset=".6" stopColor="#9fb1b7" /><stop offset="1" stopColor="#5d7177" /></radialGradient></defs>
  </svg>
}

/** Full-screen intro played after a department is picked. */
function Intro({ k }: { k: Go }) {
  if (k === 'motor') return (
    <div className="mi-intro mi-motor" role="status" aria-label="Opening Motor service">
      <div className="mo-coil" />
      <Gear teeth={6} r={60} hole={0.22} className="mo-rotor" fill="#26c6b0" />
      <div className="mi-center">
        <div className="mi-title mo-title">MOTOR SERVICE</div>
        <div className="mi-subtitle">spinning up the register…</div>
      </div>
    </div>
  )
  if (k === 'electrical') return (
    <div className="mi-intro mi-elec" role="status" aria-label="Opening Electrical">
      <div className="mi-flash" />
      <svg className="mi-strikes" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        {[[22, 3, 0], [70, 11, 250], [46, 29, 520], [86, 41, 760], [10, 57, 900]].map(([x, s, d]) => (
          <g key={s} style={{ animationDelay: `${d}ms` }} className="mi-strike">
            <path d={zigzag(x, s)} className="mi-strike-glow" /><path d={zigzag(x, s)} className="mi-strike-core" />
          </g>))}
      </svg>
      <div className="mi-center">
        <div className="mi-ring" /><div className="mi-ring" style={{ animationDelay: '.25s' }} />
        <Bolt className="mi-bigbolt" />
        <div className="mi-title">ELECTRICAL</div>
        <div className="mi-subtitle">powering up the insights…</div>
      </div>
    </div>
  )
  return (
    <div className="mi-intro mi-mech" role="status" aria-label="Opening Mechanical">
      <div className="mi-gears">
        <Gear teeth={16} r={60} className="mi-g1" fill="#b9c7cc" />
        <Gear teeth={10} r={38} className="mi-g2" fill="#f2a600" />
        <Gear teeth={8} r={30} className="mi-g3" fill="#7f969d" />
      </div>
      {[['-38vw', '-34vh', 0], ['38vw', '-34vh', 120], ['-38vw', '34vh', 240], ['38vw', '34vh', 360]].map(([x, y, d], i) => (
        <Screw key={i} style={{ '--x': x, '--y': y, animationDelay: `${d}ms` } as React.CSSProperties} />))}
      <div className="mi-bars">{[38, 62, 45, 80, 55, 92, 70].map((h, i) => <i key={i} style={{ '--h': `${h}%`, animationDelay: `${500 + i * 70}ms` } as React.CSSProperties} />)}</div>
      <div className="mi-center mi-center-mech">
        <div className="mi-title mi-stamp">MECHANICAL</div>
        <div className="mi-subtitle">tightening every number…</div>
      </div>
    </div>
  )
}

export default function Landing() {
  const nav = useNavigate()
  const [sp] = useSearchParams()
  const pre = sp.get('open') // #/?open=mechanical plays the intro straight away (shareable link)
  const [go, setGo] = useState<Go | null>(pre && (pre in DEPTS || pre === 'motor') ? (pre as Go) : null)
  useEffect(() => { document.documentElement.dataset.theme = 'dark'; document.title = 'Maintenance Cost Insights - 2026' }, [])
  useEffect(() => {
    if (!go) return
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const t = setTimeout(() => nav(`/${go}`), reduce ? 150 : 2100)
    return () => clearTimeout(t)
  }, [go, nav])

  const stats = useMemo(() => (Object.keys(DEPTS) as DeptKey[]).map(k => {
    const d = DEPTS[k], rows = d.rows, total = sum(rows.map(r => r.amount))
    const svc = sum(rows.filter(r => r.type === 'Service').map(r => r.amount))
    const spr = sum(rows.filter(r => r.type === 'Spare').map(r => r.amount))
    const monthRange = d.months.length ? `${MONTHS[d.months[0] - 1]} - ${MONTHS[d.months[d.months.length - 1] - 1]}` : ''
    return { k, d, total, rows: rows.length, svcShare: total ? svc / total : 0, sprShare: total ? spr / total : 0, monthRange }
  }), [])
  const motor = useMemo(() => {
    const S = summarise(jobsOf(CURRENT)), ms = monthsOf(CURRENT)
    return { S, range: `${MONTHS[ms[0] - 1]} - ${MONTHS[ms[ms.length - 1] - 1]}` }
  }, [])

  return (
    <div className="mi-landing min-h-screen text-white relative overflow-hidden">
      <div className="mi-grid" aria-hidden />
      <div className="relative z-10 max-w-[1100px] mx-auto px-4 sm:px-6 py-10 sm:py-16 min-h-screen flex flex-col justify-center">
        <p className="text-xs font-bold tracking-[.3em] text-white/50 text-center">JAN - OCT 2026</p>
        <h1 className="text-center font-black text-4xl sm:text-5xl mt-2 leading-tight">Maintenance Cost</h1>
        <h2 className="text-center font-bold text-xl sm:text-2xl mt-2 text-white/85">Choose a department</h2>
        <p className="text-center text-white/60 mt-2 text-sm sm:text-base">Same analysis for both: summary, service, spare, month-wise drill-down and savings plan. Motor service has its own analysis below.</p>
        <div className="grid md:grid-cols-2 gap-5 sm:gap-7 mt-10">
          {stats.map(({ k, d, total, rows, svcShare, sprShare, monthRange }, i) => (
            <button key={k} onClick={() => setGo(k)} disabled={!!go} className={`mi-card ${k === 'electrical' ? 'mi-card-elec' : 'mi-card-mech'} fade-up text-left`} style={{ animationDelay: `${150 + i * 150}ms` }}>
              <div className="mi-card-art" aria-hidden>
                {k === 'electrical'
                  ? <><Bolt className="mi-card-bolt" /><span className="mi-spark" style={{ left: '22%', top: '30%' }} /><span className="mi-spark" style={{ left: '74%', top: '58%', animationDelay: '.6s' }} /><span className="mi-spark" style={{ left: '60%', top: '18%', animationDelay: '1.1s' }} /></>
                  : <><Gear teeth={14} r={50} className="mi-card-g1" fill="#b9c7cc" /><Gear teeth={9} r={32} className="mi-card-g2" fill="#f2a600" /></>}
              </div>
              <div className="relative">
                <div className="text-xs font-bold tracking-[.25em] opacity-70">{d.icon} DEPARTMENT</div>
                <div className="font-black text-3xl sm:text-4xl mt-1">{d.name}</div>
                <div className="font-extrabold text-2xl sm:text-3xl mt-4 tabular-nums">{rs(total)}</div>
                <div className="text-sm opacity-70">total maintenance cost · {monthRange} 2026 · {rows} bill lines</div>
                <div className="grid grid-cols-2 gap-2 mt-5 text-xs">
                  <div className="mi-pill"><b>{Math.round(svcShare * 100)}%</b><span>service</span></div>
                  <div className="mi-pill"><b>{Math.round(sprShare * 100)}%</b><span>spare</span></div>
                </div>
                <div className="mi-open mt-6">Open {d.name} insights <span>→</span></div>
              </div>
            </button>
          ))}
          <button onClick={() => setGo('motor')} disabled={!!go} className="mi-card mi-card-motor fade-up text-left md:col-span-2 !min-h-0" style={{ animationDelay: '450ms' }}>
            <div className="mi-card-art" aria-hidden><Gear teeth={6} r={50} hole={0.22} className="mi-card-g1" fill="#26c6b0" /></div>
            <div className="relative grid md:grid-cols-[1fr_auto] gap-5 items-end">
              <div>
                <div className="text-xs font-bold tracking-[.25em] opacity-70">⟳ ANALYSIS · MOTOR SERVICE REGISTER</div>
                <div className="font-black text-3xl sm:text-4xl mt-1">Motor service</div>
                <div className="font-extrabold text-2xl sm:text-3xl mt-4 tabular-nums">{rs(motor.S.cost)}</div>
                <div className="text-sm opacity-70">motor rewinding and repair · {motor.range} {CURRENT} · {motor.S.n} motors sent out</div>
                <div className="grid grid-cols-3 gap-2 mt-5 text-xs max-w-[460px]">
                  <div className="mi-pill"><b>{Math.round(motor.S.n ? (motor.S.bearing + motor.S.both) / motor.S.n * 100 : 0)}%</b><span>bearing faults</span></div>
                  <div className="mi-pill"><b>{motor.S.leadMedian === null ? 'n/a' : `${Math.round(motor.S.leadMedian)} days`}</b><span>turnaround</span></div>
                  <div className="mi-pill"><b>{motor.S.quick}</b><span>quick returns</span></div>
                </div>
              </div>
              <div className="mi-open">Open motor service analysis <span>→</span></div>
            </div>
          </button>
        </div>
        <p className="text-center text-white/40 text-xs mt-10">Tip: you can switch department any time from the header.</p>
      </div>
      {go && <Intro k={go} />}
    </div>
  )
}
