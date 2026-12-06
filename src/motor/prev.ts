import { useSyncExternalStore } from 'react'

// ---- the "2024 & 2025 data" option for Motor service: off by default; when off, no 2024 / 2025 number is shown anywhere ----
const KEY = 'mci-show-motor-prev'
const subs = new Set<() => void>()
const read = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }
export function setShowPrev(on: boolean) {
  try { localStorage.setItem(KEY, on ? '1' : '0') } catch { /* private mode */ }
  subs.forEach(f => f())
}
export const useShowPrev = () => useSyncExternalStore(cb => { subs.add(cb); return () => { subs.delete(cb) } }, read, () => false)
