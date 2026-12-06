import { useSyncExternalStore } from 'react'

// ---- the "2025 data" option: off by default; when off, no 2025 number is shown anywhere ----
const KEY = 'mci-show-2025'
const subs = new Set<() => void>()
const read = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }
export function setShow2025(on: boolean) {
  try { localStorage.setItem(KEY, on ? '1' : '0') } catch { /* private mode */ }
  subs.forEach(f => f())
}
export const useShow2025 = () => useSyncExternalStore(cb => { subs.add(cb); return () => { subs.delete(cb) } }, read, () => false)

const MON = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*'
/**
 * Key that matches the same item across years: lower case, year numbers and month-year ranges removed,
 * so "AC AMC 2026" and "AC AMC" or "Panel AC AMC Aug'26-Jul'27" and "Panel AC AMC" line up.
 */
export const matchKey = (s: string) => s.toLowerCase()
  .replace(new RegExp(`\\b${MON}\\s*'?(20)?2[4-7]\\b`, 'g'), ' ')
  .replace(/\b20(2[4-7])\b|'2[4-7]\b/g, ' ')
  .replace(/[^a-z0-9]+/g, ' ').trim()
