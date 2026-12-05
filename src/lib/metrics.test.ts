import { describe, it, expect } from 'vitest'
import data from '../departments/electrical/data.json'
import { aggregate, groups, monthly, rs, rsFull, unitCost, sum, type Row } from './metrics'
const rows = data as Row[]
const svc = rows.filter(r => r.type === 'Service'), spr = rows.filter(r => r.type === 'Spare')

describe('Indian money format', () => {
  it('formats', () => { expect(rsFull(125000)).toBe('Rs 1,25,000'); expect(rs(8026923)).toBe('Rs 80.3 L'); expect(rs(-5000)).toBe('Rs -5,000') })
})
describe('acceptance checks', () => {
  it('totals', () => {
    expect(rows.length).toBe(674)
    expect(Math.round(sum(rows.map(r => r.amount)))).toBe(8026923)
    expect(rs(sum(svc.map(r => r.amount)))).toBe('Rs 35.6 L')
    expect(rs(sum(spr.map(r => r.amount)))).toBe('Rs 44.7 L')
  })
  it('service vendors / items', () => {
    expect(new Set(svc.map(r => r.vendor)).size).toBe(33)
    expect(new Set(svc.map(r => r.item)).size).toBe(96)
  })
  it('monthly adds up', () => {
    expect(sum(monthly(rows, [1,2,3,4,5,6,7,8,9,10]))).toBeCloseTo(sum(rows.map(r => r.amount)), 2)
  })
  it('Antenna manpower merged', () => {
    const g = groups(svc, r => r.item, 'item').find(x => x.name === 'Antenna Engineering - Manpower')!
    expect(rs(g.amount)).toBe('Rs 12.6 L')
  })
  it('cables, lugs and glands', () => {
    const c = spr.filter(r => r.category === 'Cables, Lugs and Glands')
    expect(rs(sum(c.map(r => r.amount)))).toBe('Rs 10.6 L')
    expect(new Set(c.map(r => r.item)).size).toBe(60)
    const st = groups(c, r => r.subtype, 'docs')
    expect(st.length).toBe(11)
    expect(st[0].name).toBe('Control, power and spiral cables'); expect(rs(st[0].amount)).toBe('Rs 9.2 L')
  })
  it('repeat items', () => {
    const it = groups(spr, r => r.item, 'item')
    expect(it.filter(x => x.purchases >= 3).length).toBe(9)
    expect(it.filter(x => x.purchases >= 2).length).toBe(44)
  })
  it('PHILIPS driver', () => {
    const r = spr.filter(x => /PHILIPS LED Electronic driver/i.test(x.item))
    const a = aggregate(r, 'item')
    expect(a.purchases).toBe(5); expect(a.qty).toBe(45); expect(Math.round(a.amount)).toBe(128250)
    expect(new Set(r.map(x => x.vendor)).size).toBe(1)
    expect(unitCost(r)).toBeCloseTo(128250 / 45, 2)
  })
  it('top missions', () => {
    const m = groups(rows, r => r.mission, 'docs').slice(0, 4).map(g => g.name + ' ' + rs(g.amount))
    expect(m).toEqual(['Plant-wide manpower contract Rs 14.5 L', 'Jargal furnace and batching Rs 11.6 L', 'Substation and power distribution Rs 7.7 L', 'Air conditioning Rs 6.9 L'])
  })
})
