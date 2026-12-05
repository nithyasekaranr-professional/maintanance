import { electrical } from './electrical'
import { mechanical } from './mechanical'
import type { DeptConfig } from './types'

export type { DeptConfig, Plan } from './types'
export const DEPTS = { electrical, mechanical } as const
export type DeptKey = keyof typeof DEPTS

/**
 * The department being viewed. It is a live ES-module binding: pages import `dept`
 * and always see the current one. DeptRoute calls setDept() before any page renders,
 * and the whole page tree is remounted (keyed by department) when it changes.
 */
export let dept: DeptConfig = electrical
export function setDept(k: DeptKey) { dept = DEPTS[k] }

/** The machine group a machine belongs to (e.g. every crane goes to the cranes group). */
export const machineGroup = (mission: string) => dept.machineGroups.find(([, re]) => re.test(mission))?.[0] ?? mission
/** Groups that are not one machine (general stock, plant-wide contracts). */
export const isGeneralGroup = (name: string) => /^General |^Plant-wide /.test(name)
