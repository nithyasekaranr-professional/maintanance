import { describe, it, expect, afterAll } from 'vitest'
import { DEPTS, dept, setDept, mechanical2025 } from '../departments'
import { rsFull, sum, groups, monthly } from './metrics'
import { describeGroup, describeItem, whyMonth } from './describe'

const r25 = mechanical2025.rows
const r26 = DEPTS.mechanical.rows
const like = DEPTS.mechanical.plan.like!
const t = (xs: typeof r25) => sum(xs.map(r => r.amount))

describe('Mechanical 2025 data ("mech 2025 data.xlsx", Jan-Dec 2025)', () => {
  afterAll(() => setDept('mechanical'))
  it('totals match the file, and the like-for-like figures use Jan-Oct only', () => {
    expect(r25.length).toBe(1156)
    expect(rsFull(t(r25))).toBe('Rs 1,65,14,361')
    expect(new Set(r25.map(r => r.month)).size).toBe(12)
    expect(Math.round(t(r25.filter(r => r.month <= 10)))).toBe(Math.round(like.total25))
    expect(Math.round(like.total26)).toBe(Math.round(t(r26)))     // 2026 is Jan-Oct already
    expect(Math.round(like.svc25 + like.spr25)).toBe(Math.round(like.total25))
    expect(Math.round(t(r25.filter(r => r.month <= 10 && r.nature === 'One-time')))).toBe(Math.round(like.onetime25))
  })
  it('the 2026 file is untouched by the 2025 build', () => {
    expect(r26.length).toBe(868)
    expect(rsFull(t(r26))).toBe('Rs 1,87,27,738')
  })
  it('every 2025 line uses the 2026 Mechanical vocabulary and shows no object number', () => {
    // 2026 names, plus civil work: a 2026 rule that only 2025 lines hit (no civil line in Jan-Oct 2026)
    const cats26 = new Set([...r26.map(r => r.category), 'Civil work']), missions26 = new Set([...r26.map(r => r.mission), 'Civil works'])
    for (const r of r25) {
      expect(r.type === 'Service' || r.type === 'Spare').toBe(true)
      expect(r.mission && r.purpose && r.category && r.item).toBeTruthy()
      expect(cats26.has(r.category)).toBe(true)
      expect(missions26.has(r.mission)).toBe(true)
      expect(JSON.stringify(r)).not.toMatch(/4000(29|63)\b/)
    }
  })
  it('2025 view: own year, 12 months, Savings stays a 2026 page', () => {
    setDept('mechanical', 2025)
    expect(dept.year).toBe(2025)
    expect(dept.base).toBe('/mechanical/2025')
    expect(dept.months.length).toBe(12)
    expect(sum(monthly(dept.rows, dept.months))).toBeCloseTo(t(r25), 0)
    expect(dept.plan.repeatServicing.every(x => x.times >= 2)).toBe(true)
    setDept('mechanical')
    expect(dept.year).toBe(2026)
    expect(DEPTS.mechanical.likeNeedsOption).toBe(true)          // 2025 figures on Savings only with the option on
    expect(DEPTS.electrical.likeNeedsOption).toBeFalsy()          // Electrical unchanged
  })
  it('narratives work on 2025 rows', () => {
    setDept('mechanical', 2025)
    for (const type of ['Service', 'Spare'] as const) {
      const r = r25.filter(x => x.type === type)
      for (const g of groups(r, x => x.item, 'item').slice(0, 20)) expect(describeItem(g.rows, type).what.length).toBeGreaterThan(5)
      for (const g of groups(r, x => x.mission, 'docs')) expect(describeGroup(g.rows, 'machine', dept.months).length).toBeGreaterThan(1)
      for (const m of dept.months) expect(whyMonth(r, m, dept.months).lines.length).toBeGreaterThan(0)
    }
  })
})
