import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import { jobsOf, monthsOf, type Job, type Year } from './model'

/** Motor service is part of the Electrical department: its pages live under the Electrical route. */
export const MOTOR_ROOT = '/electrical/motor'

interface Ctx {
  year: Year
  /** where this year's pages live: /electrical/motor or /electrical/motor/2025 */
  base: string
  /** every line of the year */
  all: Job[]
  /** lines inside the chosen month range */
  jobs: Job[]
  /** months that have lines this year, and the chosen ones */
  avail: number[]
  months: number[]
  from: number; to: number
  setRange: (f: number, t: number) => void
}
const C = createContext<Ctx>(null as never)
export const useMotor = () => useContext(C)

export function MotorProvider({ year, children }: { year: Year; children: ReactNode }) {
  const avail = useMemo(() => monthsOf(year), [year])
  const [[from, to], setR] = useState<[number, number]>([avail[0], avail[avail.length - 1]])
  const value = useMemo<Ctx>(() => {
    const all = jobsOf(year)
    return {
      year, base: year === 2026 ? MOTOR_ROOT : `${MOTOR_ROOT}/${year}`, all, avail, from, to,
      jobs: all.filter(j => j.month >= from && j.month <= to), months: avail.filter(m => m >= from && m <= to),
      setRange: (f, t) => setR(f <= t ? [f, t] : [t, f]),
    }
  }, [year, avail, from, to])
  return <C.Provider value={value}>{children}</C.Provider>
}
