import type { Row } from '../lib/metrics'

export interface Idea { idea: string; type: string; base: number; low: number; high: number; why: string }
export interface Plan {
  ideas: Idea[]
  oneTime: { base: number; low: number; high: number; note: string }
  methods: { method: string; what: string; pattern: string; first: string }[]
  svcCat: { name: string; y25: number; y26: number }[]
  sprCat: { name: string; y25: number; y26: number }[]
  repeatServicing: { equipment: string; times: number; total: number; avg: number }[]
  /** Jan-Oct last year vs Jan-Oct this year; null when no earlier-year file exists */
  like: { total25: number; total26: number; svc25: number; svc26: number; spr25: number; spr26: number; onetime25: number; onetime26: number } | null
  annualise: number
  target: number
}

export interface DeptConfig {
  key: 'electrical' | 'mechanical'
  name: string
  icon: string
  period: string
  months: number[]
  manpowerPurpose: string
  generalMissions: string[]
  repeatExample: string
  planSource: string
  /** Savings page: show the Jan-Oct 2025 comparison only while the "2025 data" option is on */
  likeNeedsOption?: boolean
  repeatServicing: { title: string; source: string; hintPurpose: string; advice: string }
  /** category / purpose name -> start of the savings idea that applies to it */
  hints: [string, string][]
  /** Machines page: [group name, rule on the machine name]. First match wins; an unmatched machine is its own group. */
  machineGroups: [string, RegExp][]
  /** Show the Purpose-wise tab (uses the Purpose column of the raw data file) */
  purposeTab: boolean
  /** Year of the data and the route the pages live under (e.g. /electrical or /electrical/2025) */
  year: number
  base: string
  /** The data has no posting dates (billing lag is not known) */
  noDates?: boolean
  /** Earlier year of the same department, shown only when the "2025 data" option is on */
  prev?: DeptConfig
  rows: Row[]
  plan: Plan
}
