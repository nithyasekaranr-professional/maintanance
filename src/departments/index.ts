import { electrical } from './electrical'
import { mechanical } from './mechanical'
import raw2025 from './electrical/data2025.json'
import rawMech2025 from './mechanical/data2025.json'
import { groupBy, sum, type Row } from '../lib/metrics'
import type { DeptConfig, Plan } from './types'

export type { DeptConfig, Plan } from './types'
export const DEPTS = { electrical, mechanical } as const
export type DeptKey = keyof typeof DEPTS

/** Same machine serviced on 2+ documents (manpower, AMC, civil and general groups left out), counted from the rows. */
function repeatServicing(rows: Row[], general: string[]): Plan['repeatServicing'] {
  const svc = rows.filter(r => r.type === 'Service' && r.purpose !== 'Manpower and labour' && !/AMC/.test(r.category) && !general.includes(r.mission) && !/Civil/.test(r.mission))
  return [...groupBy(svc, r => r.mission)].map(([equipment, rs]) => {
    const times = new Set(rs.filter(r => r.isPurchase === 1).map(r => r.doc)).size, total = sum(rs.map(r => r.amount))
    return { equipment, times, total, avg: times ? total / times : 0 }
  }).filter(x => x.times >= 2).sort((a, b) => b.times - a.times || b.total - a.total)
}

/**
 * Electrical 2025 (Jan-Dec), built by scripts/build_electrical_2025.py from "Maintenance_Cost 2025-electrical.xlsx".
 * Same pages as 2026; only shown when the "2025 data" option is on. Savings stays a 2026 page.
 */
const rows2025 = raw2025 as Row[]
export const electrical2025: DeptConfig = {
  ...electrical,
  year: 2025,
  base: '/electrical/2025',
  period: 'Jan - Dec 2025',
  months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  purposeTab: false, // the 2025 sheet has no Purpose column
  noDates: true, // month only, no posting date
  repeatServicing: { ...electrical.repeatServicing, title: 'Same machine serviced again and again',
    source: 'From the 2025 data: distinct service documents per machine, Jan-Dec 2025 (manpower, AMC, civil and general groups left out)' },
  rows: rows2025,
  plan: { ...electrical.plan, repeatServicing: repeatServicing(rows2025, electrical.generalMissions) },
  prev: undefined,
}
electrical.prev = electrical2025

/**
 * Mechanical 2025 (Jan-Dec), built by scripts/build_mechanical_2025.py from "mech 2025 data.xlsx" with the 2026 Mechanical rules.
 * Same pages as 2026; only shown when the "2025 data" option is on. Savings stays a 2026 page.
 */
const rowsMech2025 = rawMech2025 as Row[]
export const mechanical2025: DeptConfig = {
  ...mechanical,
  year: 2025,
  base: '/mechanical/2025',
  period: 'Jan - Dec 2025',
  months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  noDates: true, // month only, no posting date
  repeatServicing: { ...mechanical.repeatServicing,
    source: 'From the 2025 data: distinct service documents per machine, Jan-Dec 2025 (manpower, rental, painting, WCM, civil and AMC left out)' },
  rows: rowsMech2025,
  plan: { ...mechanical.plan, repeatServicing: repeatServicing(rowsMech2025, mechanical.generalMissions) },
  prev: undefined,
}
mechanical.prev = mechanical2025

/**
 * The department being viewed. It is a live ES-module binding: pages import `dept`
 * and always see the current one. DeptRoute calls setDept() before any page renders,
 * and the whole page tree is remounted (keyed by department and year) when it changes.
 */
export let dept: DeptConfig = electrical
export function setDept(k: DeptKey, year?: number) { dept = year && DEPTS[k].prev?.year === year ? DEPTS[k].prev! : DEPTS[k] }

/** The machine group a machine belongs to (e.g. every crane goes to the cranes group). */
export const machineGroup = (mission: string) => dept.machineGroups.find(([, re]) => re.test(mission))?.[0] ?? mission
/** Groups that are not one machine (general stock, plant-wide contracts). */
export const isGeneralGroup = (name: string) => /^General |^Plant-wide /.test(name)
