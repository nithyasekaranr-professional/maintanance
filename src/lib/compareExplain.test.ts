import { describe, expect, it } from 'vitest'
import { DEPTS, setDept } from '../departments'
import { explainChange } from './compareExplain'
import { explainYears } from '../motor/compareDetail'
import { jobsOf, LIKE_MONTHS } from '../motor/model'

const clean = (xs: string[]) => expect(xs.join(' ')).not.toMatch(/NaN|undefined|Infinity/)

describe('2025 vs 2026 details text (Electrical)', () => {
  setDept('electrical')
  const B = DEPTS.electrical.rows, A = DEPTS.electrical.prev!.rows.filter(r => r.month <= 10), months = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
  it('explains the total, a category and a month', () => {
    for (const [name, kind, f] of [['Total cost', 'Total', () => true], ['Cables, Lugs and Glands', 'Category', (r: (typeof B)[0]) => r.category === 'Cables, Lugs and Glands'], ['Jun', 'Month', (r: (typeof B)[0]) => r.month === 6]] as const) {
      const x = explainChange(name, kind, A.filter(f), B.filter(f), months)
      expect(x.lines.length).toBeGreaterThanOrEqual(3); expect(x.action.length).toBeGreaterThan(20); clean(x.lines)
    }
  })
  it('says when one-time spend drives the rise', () => {
    expect(explainChange('Total cost', 'Total', A, B, months).action).toMatch(/one-time/)
  })
  it('handles items new in 2026', () => {
    expect(explainChange('x', 'Item', [], B.slice(0, 1), months).lines[0]).toMatch(/New in 2026/)
  })
})

describe('2024 vs 2025 vs 2026 details text (Motor service)', () => {
  const J = { 2024: jobsOf(2024), 2025: jobsOf(2025), 2026: jobsOf(2026) }
  for (const y of [2024, 2025, 2026] as const) J[y] = J[y].filter(j => LIKE_MONTHS.includes(j.month))
  it('explains a fault, a vendor and a month across the years', () => {
    for (const p of [{ kind: 'Fault', name: 'Winding failure', match: (j: (typeof J)[2026][0]) => j.fault === 'Winding failure' },
      { kind: 'Vendor', name: 'Current Electro Mech', match: (j: (typeof J)[2026][0]) => j.vendor === 'Current Electro Mech' },
      { kind: 'Month', name: 'May', match: (j: (typeof J)[2026][0]) => j.month === 5 }]) {
      const x = explainYears(p, J)
      expect(x.lines.length).toBeGreaterThanOrEqual(4); expect(x.action.length).toBeGreaterThan(20); clean(x.lines)
    }
  })
})
