import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { dept } from './departments'
import type { Row } from './lib/metrics'

export type Mode = 'light' | 'dark'
const SERIES = {
  light: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'],
  dark: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'],
}
const SEQ = {
  light: ['#e8f1fd', '#b6d5f8', '#84b9f3', '#519ced', '#257de0', '#1757ac', '#0e3d7e'],
  dark: ['#1d2c50', '#25508f', '#1b64be', '#257de0', '#519ced', '#84b9f3', '#cce3fd'],
}
export function palette(mode: Mode) {
  const d = mode === 'dark'
  return {
    mode, series: SERIES[mode], seq: SEQ[mode],
    svc: SERIES[mode][0], spr: SERIES[mode][1],
    text: d ? '#eef2fb' : '#121826', sub: d ? '#9aa6bd' : '#5a6577',
    grid: d ? '#243052' : '#dfe5f2', surface: d ? '#18213f' : '#f3f6fd',
    good: d ? '#2fd06a' : '#0a8f3c', warn: d ? '#f0b429' : '#b87500', bad: d ? '#ff6b6c' : '#d63a3b',
  }
}
export type Pal = ReturnType<typeof palette>

interface Ctx { mode: Mode; toggle: () => void; c: Pal; from: number; to: number; setRange: (f: number, t: number) => void; rows: Row[]; nMonths: number; months: number[] }
const C = createContext<Ctx>(null as never)
export const useApp = () => useContext(C)

export function AppProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<Mode>(() => (localStorage.getItem('mci-theme') as Mode) || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'))
  const [[from, to], setR] = useState<[number, number]>(() => [dept.months[0], dept.months[dept.months.length - 1]])
  useEffect(() => { document.documentElement.dataset.theme = mode; localStorage.setItem('mci-theme', mode) }, [mode])
  const value = useMemo<Ctx>(() => {
    const months = dept.months.filter(m => m >= from && m <= to)
    return {
      mode, toggle: () => setMode(m => (m === 'dark' ? 'light' : 'dark')), c: palette(mode), from, to,
      setRange: (f, t) => setR(f <= t ? [f, t] : [t, f]),
      rows: dept.rows.filter(r => r.month >= from && r.month <= to), nMonths: months.length, months,
    }
  }, [mode, from, to])
  return <C.Provider value={value}>{children}</C.Provider>
}

/** mix hex colour with another by t (0..1) */
export function mix(a: string, b: string, t: number) {
  const p = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
  const [x, y] = [p(a), p(b)]
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')
}
