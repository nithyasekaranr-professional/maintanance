import { describe, it, expect, afterAll } from 'vitest'
import { DEPTS, dept, setDept, electrical2025 } from '../departments'
import { rsFull, sum, groups, monthly } from './metrics'
import { describeGroup, describeItem, whyMonth } from './describe'
import { matchKey } from './compare'

const r25 = electrical2025.rows
const r26 = DEPTS.electrical.rows
const like = DEPTS.electrical.plan.like!
const t = (xs: typeof r25) => sum(xs.map(r => r.amount))

describe('Electrical 2025 data ("2025 data" sheet, Jan-Dec 2025)', () => {
  afterAll(() => setDept('electrical'))
  it('totals match the sheet and the earlier like-for-like figures', () => {
    expect(r25.length).toBe(707)
    expect(rsFull(t(r25))).toBe('Rs 92,51,662')
    expect(Math.round(t(r25.filter(r => r.month <= 10)))).toBe(Math.round(like.total25))
    expect(Math.round(t(r25.filter(r => r.month <= 10 && r.nature === 'One-time')))).toBe(Math.round(like.onetime25))
    expect(Math.round(t(r26.filter(r => r.nature === 'One-time')))).toBe(Math.round(like.onetime26))
    expect(new Set(r25.map(r => r.month)).size).toBe(12)
  })
  it('every line is classified with the 2026 vocabulary and has no object number', () => {
    const cats26 = new Set(r26.map(r => r.category))
    for (const r of r25) {
      expect(r.type === 'Service' || r.type === 'Spare').toBe(true)
      expect(r.mission && r.purpose && r.category && r.item).toBeTruthy()
      expect(r.subtype).not.toBe('Not matched')
      expect(cats26.has(r.category)).toBe(true)
      expect(JSON.stringify(r)).not.toMatch(/4000(31|64)\b/)
    }
  })
  it('2025 view: own year, 12 months, no Savings plan figures mixed in, and only Electrical has it', () => {
    setDept('electrical', 2025)
    expect(dept.year).toBe(2025)
    expect(dept.months.length).toBe(12)
    expect(dept.base).toBe('/electrical/2025')
    expect(sum(monthly(dept.rows, dept.months))).toBeCloseTo(t(r25), 0)
    expect(dept.plan.repeatServicing.every(x => x.times >= 2)).toBe(true)
    expect(DEPTS.mechanical.prev).toBeUndefined()
    setDept('electrical')
    expect(dept.year).toBe(2026)
  })
  it('narratives work on 2025 rows', () => {
    setDept('electrical', 2025)
    for (const type of ['Service', 'Spare'] as const) {
      const r = r25.filter(x => x.type === type)
      for (const g of groups(r, x => x.item, 'item').slice(0, 20)) expect(describeItem(g.rows, type).what.length).toBeGreaterThan(5)
      for (const g of groups(r, x => x.mission, 'docs')) expect(describeGroup(g.rows, 'machine', dept.months).length).toBeGreaterThan(1)
      for (const m of dept.months) expect(whyMonth(r, m, dept.months).lines.length).toBeGreaterThan(0)
    }
  })
  it('items are matched across years by name, ignoring year numbers', () => {
    expect(matchKey('AC AMC 2026')).toBe(matchKey('AC AMC'))
    expect(matchKey("Panel AC AMC Aug'26-Jul'27")).toBe(matchKey('Panel AC AMC'))
    expect(matchKey('SCHNEIDER MCB 25A')).toBe('schneider mcb 25a')
    const k26 = new Set(r26.map(r => `${r.type}|${matchKey(r.item)}`))
    const shared = new Set(r25.map(r => `${r.type}|${matchKey(r.item)}`).filter(k => k26.has(k)))
    expect(shared.size).toBeGreaterThan(80)
    expect(shared.has(`Service|${matchKey('Antenna Engineering - Manpower')}`)).toBe(true)
  })
})
