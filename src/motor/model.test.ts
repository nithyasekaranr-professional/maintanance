import { describe, expect, it } from 'vitest'
import { ALL, bandOf, jobsOf, priceGaps, quickReturns, repeatUnits, summarise, total, unitKey } from './model'

// Month totals written in the register (its "Total" rows); the builder checks all 34 months, these are spot checks.
const REGISTER = { 2026: { 1: 8593, 2: 37634, 4: 55267, 9: 155189, 10: 21911 }, 2025: { 1: 54960, 4: 42591, 10: 40765 }, 2024: { 1: 29041, 11: 32909 } } as Record<number, Record<number, number>>

describe('motor service data', () => {
  it('has the three years', () => {
    expect(jobsOf(2026).length).toBe(79)
    expect(jobsOf(2025).length).toBe(44)
    expect(jobsOf(2024).length).toBe(54)
  })
  it('month totals match the register', () => {
    for (const [y, ms] of Object.entries(REGISTER)) for (const [m, t] of Object.entries(ms))
      expect(Math.round(total(ALL.filter(j => j.year === +y && j.month === +m)))).toBe(t)
  })
  it('year totals', () => {
    expect(Math.round(total(jobsOf(2026)))).toBe(467480)
    expect(Math.round(total(jobsOf(2025)))).toBe(371704)
    expect(Math.round(total(jobsOf(2024)))).toBe(323167)
  })
  it('no amount is not counted as zero cost, and "Mech paid" is kept as a note', () => {
    const mech = jobsOf(2025).find(j => j.note === 'Paid by Mechanical')!
    expect(mech.amount).toBeNull()
  })
  it('dates are inside a sane window and receiving is never before sending', () => {
    for (const j of ALL) {
      if (j.lead !== null) { expect(j.lead).toBeGreaterThanOrEqual(0); expect(j.lead).toBeLessThanOrEqual(220) }
      if (j.sent && j.year === 2026) expect(j.sent >= '2026-01-01' && j.sent <= '2026-12-31').toBe(true)
    }
  })
  it('swapped Excel dates are fixed from the month block (Jan-26 "07.01.2026" read as 1 Jul)', () => {
    const j = jobsOf(2026).find(x => x.month === 1 && /Tubular/.test(x.motor))!
    expect(j.sent).toBe('2026-01-07')
    expect(j.received).toBe('2026-01-30')
  })
})

describe('rules', () => {
  it('kW bands', () => {
    expect(bandOf(0.25)).toBe('Under 1 kW'); expect(bandOf(2.2)).toBe('1 to 3 kW'); expect(bandOf(7.5)).toBe('3 to 8 kW')
    expect(bandOf(11)).toBe('8 to 25 kW'); expect(bandOf(37)).toBe('Over 25 kW'); expect(bandOf(null)).toBe('Not stated')
  })
  it('unit key ignores case, spaces and #', () => {
    expect(unitKey({ machine: 'Vbs # 2A', motor: 'Trolley  motor' } as never)).toBe(unitKey({ machine: 'vbs#2a', motor: 'trolley motor' } as never))
  })
  it('repeat units leave fans out and need 2+ visits', () => {
    for (const u of repeatUnits(jobsOf(2026))) { expect(u.times).toBeGreaterThanOrEqual(2); expect(u.jobs.every(j => j.type !== 'Fan')).toBe(true) }
  })
  it('quick returns are a subset of the year and include register re-services', () => {
    const js = jobsOf(2026), q = quickReturns(js)
    expect(q.every(j => js.includes(j))).toBe(true)
    expect(js.filter(j => j.reservice).every(j => q.includes(j))).toBe(true)
  })
  it('summary average shares the cost over the motors serviced', () => {
    const js = jobsOf(2026), s = summarise(js)
    expect(s.avg).toBeCloseTo(total(js) / js.filter(j => j.status === 'Received' && j.note !== 'Paid by Mechanical').length)
  })
  it('quick returns only use numbered motors or register re-service flags', () => {
    for (const j of quickReturns(jobsOf(2026))) expect(j.reservice || /\d/.test(j.machine + j.motor)).toBe(true)
  })
  it('price gaps are never negative', () => {
    for (const g of priceGaps(jobsOf(2026))) { expect(g.saving).toBeGreaterThanOrEqual(0); expect(g.vendors.length).toBeGreaterThanOrEqual(2) }
  })
})
