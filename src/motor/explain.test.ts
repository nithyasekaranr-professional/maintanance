import { describe, expect, it } from 'vitest'
import { by, explain } from './explain'
import { jobsOf, monthsOf, YEARS } from './model'

describe('motor details drawer text', () => {
  it('explains a fault, a vendor and a month in every year', () => {
    for (const y of YEARS) {
      const all = jobsOf(y), months = monthsOf(y)
      for (const p of [by('Fault', j => j.fault, all[0].fault), by('Vendor', j => j.vendor, all[0].vendor), { kind: 'Month', name: 'm', match: (j: (typeof all)[0]) => j.month === months[0] }]) {
        const sub = all.filter(p.match), r = explain(p, sub, all, months, y)
        expect(r.lines.length).toBeGreaterThanOrEqual(4)
        expect(r.action.length).toBeGreaterThan(20)
        expect(r.lines.join(' ')).not.toMatch(/NaN|undefined|Infinity/)
      }
    }
  })

  it('uses the fault advice when a fault is picked', () => {
    const all = jobsOf(2026)
    const r = explain(by('Fault', j => j.fault, 'Bearing failure'), all.filter(j => j.fault === 'Bearing failure'), all, monthsOf(2026), 2026)
    expect(r.action).toMatch(/Grease/)
  })
})
