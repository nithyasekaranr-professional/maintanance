import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { DEPTS, setDept } from '../departments'
import { groups, groupBy, monthly, rs, rsFull, sum } from './metrics'
import { describeGroup, describeItem, savingHint, whyMonth } from './describe'

const d = DEPTS.mechanical
const rows = d.rows
const M = d.months
const svc = rows.filter(r => r.type === 'Service'), spr = rows.filter(r => r.type === 'Spare')

describe('Mechanical acceptance (raw data sheet, orders 400029 + 400063)', () => {
  beforeAll(() => setDept('mechanical'))
  afterAll(() => setDept('electrical'))

  it('totals', () => {
    expect(rows.length).toBe(868)
    expect(rsFull(sum(rows.map(r => r.amount)))).toBe('Rs 1,87,27,738')
    expect(rs(sum(svc.map(r => r.amount)))).toBe('Rs 86.4 L')
    expect(rs(sum(spr.map(r => r.amount)))).toBe('Rs 1.01 Cr')
    expect(Math.round((sum(svc.map(r => r.amount)) / sum(rows.map(r => r.amount))) * 100)).toBe(46)
    expect(new Set(svc.map(r => r.vendor)).size).toBe(34)
  })
  it('monthly totals add up; Apr is the highest month, Jan the lowest', () => {
    const m = monthly(rows, M)
    expect(Math.round(sum(m))).toBe(Math.round(sum(rows.map(r => r.amount))))
    expect(M[m.indexOf(Math.max(...m))]).toBe(4)
    expect(M[m.indexOf(Math.min(...m))]).toBe(1)
  })
  it('every row has a machine, purpose and category; spares have a subtype', () => {
    for (const r of rows) { expect(r.mission).toBeTruthy(); expect(r.purpose).toBeTruthy(); expect(r.category).toBeTruthy() }
    for (const r of spr) expect(r.subtype).toBeTruthy()
  })
  it('one-time order rows are kept (nature), never shown as object numbers', () => {
    expect(rsFull(sum(rows.filter(r => r.nature === 'One-time').map(r => r.amount)))).toBe('Rs 26,85,778')
    for (const r of rows) expect(JSON.stringify(r)).not.toMatch(/4000(29|63)\b/)
  })
  it('returns are netted: 4 credit lines', () => {
    expect(rows.filter(r => r.isReturn === 1).length).toBe(4)
  })
  it('biggest machines and repeat purchases', () => {
    const g = groups(rows, r => r.mission, 'docs').slice(0, 3).map(x => `${x.name} ${rs(x.amount)}`)
    expect(g).toEqual(['Plant-wide manpower contract Rs 37.5 L', 'VRSG 12 vertical machine Rs 22.4 L', 'General mechanical stock (no machine named) Rs 21.2 L'])
    const it3 = groups(spr, r => r.item, 'item').filter(i => i.purchases >= 3)
    expect(it3.length).toBe(35)
    const b = groups(spr, r => r.item, 'item').find(i => i.name === d.repeatExample)!
    expect(b.purchases).toBe(5)
  })
  it('narratives and savings hints work for Mechanical', () => {
    for (const type of ['Service', 'Spare'] as const) {
      const r = rows.filter(x => x.type === type)
      for (const [, g] of groupBy(r, x => x.item)) expect(describeItem(g, type).what.length).toBeGreaterThan(5)
      for (const [, g] of groupBy(r, x => x.mission)) expect(describeGroup(g, 'machine', M).length).toBeGreaterThan(1)
      for (const m of M) expect(whyMonth(r, m, M).lines.length).toBeGreaterThan(1)
    }
    expect(whyMonth(rows, 4, M).peak).toBe(true)
    expect(savingHint('Bearings and Housings')?.idea).toMatch(/^Bearings/)
    expect(d.plan.ideas.length).toBe(18)
    expect(d.plan.like).not.toBeNull()        // 2025 file added: Jan-Oct 2025 vs Jan-Oct 2026
    expect(d.likeNeedsOption).toBe(true)      // ...shown on Savings only with the "2025 data" option on
  })
})
