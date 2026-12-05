import { describe, it, expect } from 'vitest'
import data from '../departments/electrical/data.json'
import { describeGroup, describeItem, returnInfo, whyMonth } from './describe'
import { groupBy, type Row } from './metrics'
const rows = data as Row[]
const M = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

describe('narratives run on every group without errors', () => {
  for (const type of ['Service', 'Spare'] as const) {
    const r = rows.filter(x => x.type === type)
    it(`${type}: items, vendors, machines, months`, () => {
      for (const [, g] of groupBy(r, x => x.item)) expect(describeItem(g, type).what.length).toBeGreaterThan(5)
      for (const [, g] of groupBy(r, x => x.vendor)) expect(describeGroup(g, 'vendor', M).length).toBeGreaterThan(1)
      for (const [, g] of groupBy(r, x => x.mission)) expect(describeGroup(g, 'machine', M).length).toBeGreaterThan(1)
      for (const m of M) expect(whyMonth(r, m, M).lines.length).toBeGreaterThan(1)
    })
  }
  it('peak month is Jan overall; return rate is a share', () => {
    expect(whyMonth(rows, 1, M).peak).toBe(true)
    const ri = returnInfo(rows); expect(ri.lines).toBe(8); expect(ri.rate).toBeGreaterThan(0); expect(ri.rate).toBeLessThan(1)
  })
  it('PHILIPS driver explains repeat purchases', () => {
    const d = describeItem(rows.filter(x => /PHILIPS LED Electronic driver/i.test(x.item)), 'Spare')
    expect(d.why.length).toBeGreaterThan(2)
  })
})
