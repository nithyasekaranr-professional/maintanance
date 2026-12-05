import { describe, it, expect } from 'vitest'
import { DEPTS } from '../departments'
import { groups, rsFull, sum } from './metrics'
import { filePurpose } from '../pages/PurposeWise'

// Totals of the Purpose column in "raw data-electrical.xlsx" (service + spare together)
describe('Electrical purpose-wise (Purpose column of the raw data file)', () => {
  const rows = DEPTS.electrical.rows
  const g = Object.fromEntries(groups(rows, filePurpose, 'docs').map(x => [x.name, rsFull(x.amount)]))
  it('matches the file', () => {
    expect(DEPTS.electrical.purposeTab).toBe(true)
    expect(DEPTS.mechanical.purposeTab).toBe(false)
    expect(rsFull(sum(rows.map(r => r.amount)))).toBe('Rs 80,26,923')
    expect(g['Maintenance']).toBe('Rs 39,38,820')
    expect(g['Labour']).toBe('Rs 14,85,048')
    expect(g['Motor service']).toBe('Rs 4,13,611')
    expect(g['Project']).toBe('Rs 7,56,263') // "Project" and "Project " (trailing space) in the file are one purpose
    expect(g['Not stated in file']).toBe('Rs 6,40,503')
  })
})
