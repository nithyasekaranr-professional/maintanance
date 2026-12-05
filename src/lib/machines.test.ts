import { describe, it, expect, afterAll } from 'vitest'
import { DEPTS, machineGroup, setDept, type DeptKey } from '../departments'
import { groupBy, sum } from './metrics'

describe('Machines page grouping (service + spare combined)', () => {
  afterAll(() => setDept('electrical'))
  for (const k of Object.keys(DEPTS) as DeptKey[]) {
    it(`${k}: every row lands in exactly one group and totals add up`, () => {
      setDept(k)
      const rows = DEPTS[k].rows
      const g = groupBy(rows, r => machineGroup(r.mission))
      expect(Math.round(sum([...g.values()].map(rs => sum(rs.map(r => r.amount)))))).toBe(Math.round(sum(rows.map(r => r.amount))))
      expect(g.size).toBeLessThan(new Set(rows.map(r => r.mission)).size)
    })
  }
  it('mechanical: every crane goes to the cranes group, with service and spare', () => {
    setDept('mechanical')
    const cranes = DEPTS.mechanical.rows.filter(r => machineGroup(r.mission) === 'Cranes and hoists (all)')
    expect(new Set(cranes.map(r => r.mission))).toEqual(new Set(['EOT cranes (general)', 'Annealing bay fork crane and CT rail', 'AZS fork crane', 'Jargal tong crane', 'RT monorail']))
    expect(new Set(cranes.map(r => r.type))).toEqual(new Set(['Service', 'Spare']))
  })
})
