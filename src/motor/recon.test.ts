import { describe, expect, it } from 'vitest'
import { vendorCheck } from './recon'

describe('motor service register vs SAP', () => {
  it('Vinenergy matches to the rupee', () => {
    const v = vendorCheck('Vinenergy Electric')
    expect(Math.round(v.reg)).toBe(130510); expect(Math.round(v.sap)).toBe(130510); expect(Math.round(v.diff)).toBe(0)
  })
  it('Senthur: register is higher by the jobs with no bill yet', () => {
    const v = vendorCheck('Senthur Rewinding')
    expect(Math.round(v.reg)).toBe(238825); expect(Math.round(v.sap)).toBe(201137)
    expect(Math.round(v.missingAmt + v.waitAmt)).toBe(37688)
    expect(Math.round(v.reg - v.sap)).toBe(37688)
  })
  it('Current Electro Mech splits SAP into Electrical and Mechanical', () => {
    const v = vendorCheck('Current Electro Mech')
    expect(Math.round(v.elec)).toBe(420554); expect(Math.round(v.mech)).toBe(36463)
    expect(Math.round(v.diff)).toBe(2326)
  })
  it('2024-only vendor cannot be checked', () => {
    expect(vendorCheck('Spark Rewinding').checked.length).toBe(0)
  })
})
