import raw from './data.json'
import planJson from './plan.json'
import type { Row } from '../../lib/metrics'
import type { DeptConfig, Plan } from '../types'

export const electrical: DeptConfig = {
  key: 'electrical',
  name: 'Electrical',
  icon: '⚡',
  period: 'Jan - Oct 2026',
  months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  manpowerPurpose: 'Manpower and labour',
  generalMissions: ['General electrical stock (no machine named)', 'General electrical maintenance (machine not named)'],
  repeatExample: 'PHILIPS LED Electronic driver',
  planSource: 'Estimates from the 2025 vs 2026 workbook',
  repeatServicing: {
    title: 'Same equipment serviced again and again',
    source: 'Source: 2025 vs 2026 workbook (2026 Jan-Oct only) · same equipment, name normalised',
    hintPurpose: 'Motor, fan and pump servicing',
    advice: 'Compare the cumulative service cost with the price of a new motor or pump, and fix the root cause (water, overload, bearings).',
  },
  hints: [
    ['Cables, Lugs and Glands', 'Cables'], ['Drives and Power Supplies', 'VFD'], ['Switchgear and Protection', 'VFD'], ['Contactors, Relays and Timers', 'VFD'],
    ['Sensors and Instruments', 'Sensors'], ['Crane Electrics', 'Crane electrics'], ['Lighting', 'Lighting'], ['Motors, Fans and Bearings', 'Motors/bearings'],
    ['Automation and IT', 'Boards'], ['Batteries, Chargers and Power Backup', 'Batteries'], ['AC and Cooling Parts', 'AC parts'], ['DG Engine and Filters', 'DG/oil'],
    ['Tools, Safety and Consumables', 'Hardware'], ['Switches, Sockets and Plugs', 'Batteries'], ['Push Buttons and Control Devices', 'Batteries'], ['Enclosures, Boxes and Terminals', 'Batteries'],
    ['Manpower and labour', 'Manpower contracts'], ['Motor, fan and pump servicing', 'Motor/fan/pump service'], ['Annual maintenance contract (AMC)', 'AMC consolidation'],
    ['AC servicing, repair and installation', 'AMC consolidation'], ['Testing and calibration', 'Testing'], ['Other service', 'Other service'], ['Repair, fitting and installation work', 'Other service'],
    ['Equipment hire (boom lift/crane)', 'Crane/lift rental'],
  ],
  machineGroups: [
    ['Furnaces and ovens', /furnace|oven/i],
    ['Power supply (substation, DG, earthing)', /Substation|DG sets|Earthing/],
    ['AC and fans', /Air conditioning|fans/i],
    ['Controls, CCTV and weighing', /Automation|CCTV|Weigh/],
    ['General (no machine named)', /^General /],
    ['Plant-wide contracts and civil', /Plant-wide manpower|Civil works|Canteen/],
  ],
  purposeTab: true,
  year: 2026,
  base: '/electrical',
  rows: raw as Row[],
  plan: planJson as unknown as Plan,
}
