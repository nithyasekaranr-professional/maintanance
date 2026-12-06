import { describe, expect, it } from 'vitest'
import { isManpower, lineDays, manpowerByVendor, vendorRates, workingDays } from './manpower'
import { electrical } from '../departments/electrical'
import { mechanical } from '../departments/mechanical'

const mp = (rows: typeof electrical.rows) => rows.filter(r => isManpower(r, 'Manpower and labour'))

describe('manpower vendors', () => {
  it('counts working days Monday to Saturday', () => {
    expect(workingDays(2026, 2, 'All days')).toBe(28)
    expect(workingDays(2026, 2, 'Mon-Sat')).toBe(24) // Feb 2026 has 4 Sundays
  })

  it('reads man-days only where the bill gives a day count', () => {
    const m = mp(mechanical.rows)
    expect(lineDays(m.find(r => r.vendor.startsWith('DAKSINA') && r.month === 1)!)).toBe(103)
    expect(lineDays(m.find(r => r.vendor.startsWith('JAYA GANESH'))!)).toBeNull() // 1 PU lump sum
    expect(lineDays(mp(electrical.rows).find(r => r.vendor === 'ANTENNA ENGINEERING' && r.unit === 'EA')!)).toBeNull() // qty = amount
  })

  it('finds each vendor day rate from its own bills', () => {
    const r = vendorRates(mp(mechanical.rows))
    expect(r.get('DAKSINA TECHNO FAB and ENGINEERING')!.rate!).toBeCloseTo(1110, -1)
    expect(Math.round(r.get('SRI VALLABAI ENGINEERINGS')!.rate!)).toBe(1329)
    expect(r.get('JAYA GANESH ENGINEERING')!.rateFrom).toBe('department average')
    expect(vendorRates(mp(electrical.rows)).get('ANTENNA ENGINEERING')!.basis).toBe('Mixed')
  })

  it('keeps every rupee and splits a month into single days', () => {
    for (const d of [electrical, mechanical]) {
      const rows = mp(d.rows), vs = manpowerByVendor(rows, rows, d.months, d.year, 'Mon-Sat')
      expect(Math.round(vs.reduce((a, v) => a + v.pay, 0))).toBe(Math.round(rows.reduce((a, r) => a + r.amount, 0)))
      for (const v of vs) for (const x of v.months) expect(x.payPerDay * x.workDays).toBeCloseTo(x.pay, 6)
    }
  })
})
