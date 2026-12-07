import raw from './data.json'
import planJson from './plan.json'
import type { Row } from '../../lib/metrics'
import type { DeptConfig, Plan } from '../types'

// Built by scripts/build_mechanical.py from "mech data.xlsx" (raw data sheet, orders 400029 + 400063).
export const mechanical: DeptConfig = {
  key: 'mechanical',
  name: 'Mechanical',
  icon: '⚙',
  period: 'Jan - Oct 2026',
  months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  manpowerPurpose: 'Manpower and labour',
  generalMissions: ['General mechanical stock (no machine named)', 'General mechanical maintenance (machine not named)'],
  repeatExample: 'Bearing 32010 JR',
  planSource: 'Estimates built from the 2026 Jan-Oct mechanical data',
  likeNeedsOption: true, // the 2025 figures on the Savings page show only with the "2025 data" option on
  repeatServicing: {
    title: 'Same machine serviced again and again',
    source: 'From the data: distinct service documents per machine, Jan-Oct 2026 (manpower, rental, painting, WCM, civil and AMC left out)',
    hintPurpose: 'Crane repair and upkeep',
    advice: 'Compare the repeat service cost with a planned overhaul or a new part, and fix the root cause (alignment, lubrication, wear).',
  },
  hints: [
    ['Manpower and labour', 'Manpower'], ['Manpower/labour', 'Manpower'], ['Machine overhaul and rebuild', 'Machine overhaul'], ['Machine overhaul', 'Machine overhaul'],
    ['Bearings and Housings', 'Bearings'], ['Replace worn bearings', 'Bearings'], ['Lubricants and Lube Systems', 'Lubrication'], ['Lubrication and coolant top-up', 'Lubrication'],
    ['Filters and Filtration', 'Filters'], ['Filter and dust-bag replacement', 'Filters'], ['Annual maintenance contract (AMC)', 'AMC'], ['AMC', 'AMC'],
    ['Crane Parts', 'Cranes'], ['Crane operation and safety', 'Cranes'], ['Crane repair and upkeep', 'Cranes'], ['Crane repair', 'Cranes'],
    ['Conveyor, Elevator and Screen Parts', 'Conveyor'], ['Conveyor, elevator and screen upkeep', 'Conveyor'], ['Rubber lagging and lining', 'Conveyor'],
    ['Power Transmission', 'Power transmission'], ['Drive and power transmission repair', 'Power transmission'],
    ['Hydraulics', 'Hydraulics'], ['Pneumatics', 'Hydraulics'], ['Hydraulic system repair', 'Hydraulics'], ['Pneumatic system repair', 'Hydraulics'], ['Hydraulic servicing', 'Hydraulics'],
    ['Machining and lathe work', 'Machining'], ['Fabrication and repair work', 'Machining'], ['Machining', 'Machining'], ['Fabrication and repair', 'Machining'],
    ['Equipment hire (hydra / boom lift)', 'Hydra'], ['Crane/lift rental', 'Hydra'],
    ['Tools and Workshop Consumables', 'Tools'], ['Tools, safety and consumables', 'Tools'], ['Fasteners', 'Tools'], ['Fasteners and fixing', 'Tools'], ['Workplace and General Items', 'Tools'],
    ['Pipes, Valves and Fittings', 'Pipes'], ['Piping, valves and utility lines', 'Pipes'], ['Steel and Fabrication Material', 'Pipes'], ['Fabrication and structural repair', 'Pipes'],
    ['Painting and coating', 'Painting'], ['WCM and workplace improvement', 'Painting'], ['WCM and workplace', 'Painting'],
    ['Machine-tool Parts', 'Machine-tool'], ['Machine-tool precision parts', 'Machine-tool'], ['Furnace Parts', 'Furnace'], ['Furnace upkeep', 'Furnace'],
    ['Pump Spares', 'Pumps'], ['Pump repair', 'Pumps'], ['Pump servicing', 'Pumps'], ['Seals, O-rings and Gaskets', 'Pumps'], ['Stop oil, air and water leaks', 'Pumps'],
  ],
  machineGroups: [
    ['Cranes and hoists (all)', /crane|monorail|hoist/i],
    ['Elevators, conveyors and screens', /elevator|conveyor|conveying|feeder|scalper|sieving/i],
    ['Vertical machines (VRSG, VTH)', /VRSG|VTH/],
    ['Machine tools (CNC, drilling)', /CNC|drilling/i],
    ['Furnaces', /furnace/i],
    ['Pumps', /pump/i],
    ['Compressed air, blowers and dryers', /compressor|blower|dehumidifier/i],
    ['Water treatment (STP, RO)', /STP|purifier/i],
    ['Trolleys and material handling', /trolley|pallet|articulating/i],
    ['RT station and silo', /^RT (silo|station)$/],
    ['General (no machine named)', /^General /],
    ['Plant-wide contracts and support', /Plant-wide|Shutdown and lifting|WCM|Measuring instruments/],
  ],
  purposeTab: false,
  year: 2026,
  base: '/mechanical',
  rows: raw as Row[],
  plan: planJson as unknown as Plan,
}
