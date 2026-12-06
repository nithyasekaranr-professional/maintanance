"""Build src/departments/electrical/data2025.json from the "2025 data" sheet of
"Maintenance_Cost 2025-electrical.xlsx" (orders 400031 regular + 400064 one-time, Jan-Dec 2025).

Every line gets the same fields as the 2026 rows (type, category, subtype, purpose, machine, item),
using the 2026 vocabulary so the two years can be compared. Where a 2025 description closely matches a
2026 one, the 2026 item name is reused so the same item lines up across years.

The 2025 sheet has no quantity, posting date, machine or purpose column: quantity is left at 0 (unit
cost n/a), date is the month only, machine is read from the description, purposeInFile is blank.

It also adds `nature` (Regular / One-time, from "Exp Nature") to the 2026 rows in data.json.

Usage:  python scripts/build_electrical_2025.py "../Maintenance_Cost 2025-electrical.xlsx" "../raw data-electrical.xlsx"
"""
import json, re, sys, collections
from pathlib import Path
import openpyxl

SRC25 = sys.argv[1] if len(sys.argv) > 1 else '../Maintenance_Cost 2025-electrical.xlsx'
SRC26 = sys.argv[2] if len(sys.argv) > 2 else '../raw data-electrical.xlsx'
OUT = Path(__file__).resolve().parent.parent / 'src' / 'departments' / 'electrical'

norm = lambda s: re.sub(r'[^a-z0-9]+', ' ', str(s or '').lower()).strip()
tok = lambda s: {w for w in norm(s).split() if len(w) > 1}
I = re.IGNORECASE

# ---------------------------------------------------------------- service
# (rule on header text + description, category, purpose)
SERVICE = [
    (r'antenna (labour|manpower)|man ?power|welder support|labour charges', 'Manpower/labour', 'Manpower and labour'),
    (r'civil work', 'Manpower/labour', 'Manpower and labour'),
    (r'\bAMC\b.*\b(AC|cabin)\b|\b(AC|cabin)\b.*\bAMC\b|panel ac amc', 'AC AMC/service/install', 'Annual maintenance contract (AMC)'),
    (r'\bAMC\b', 'Other AMC', 'Annual maintenance contract (AMC)'),
    (r'\bA/?C\b|cassette|cooler|inverter pcb|daikin|panel cooler', 'AC AMC/service/install', 'AC servicing, repair and installation'),
    (r'calibration|testing|thermography|partial discharge|CMS BILL', 'Testing/calibration', 'Testing and calibration'),
    (r'mobile crane|boom lift|crane charges', 'Crane/lift rental', 'Equipment hire (boom lift/crane)'),
    (r'motor|pump|fan|blower|rewind', 'Motor/fan/pump service', 'Motor, fan and pump servicing'),
    (r'fitting|installation|laying|removing|fixing|painting|overhaul|filtration', 'Other service', 'Repair, fitting and installation work'),
]
# 2025 header texts renamed to the 2026 item name, so the same service lines up across years
SERVICE_ITEM = [
    (r'antenna (labour|manpower)', 'Antenna Engineering - Manpower'),
    (r'welder support', 'Dakshina welder support'),
    (r'AC AMC charge', 'AC AMC'),
    (r'HVLS fan AMC', 'HVLS fan AMC'),
    (r'civil work', 'Civil Annual PR for manpower,materials'),
    (r'relay testing', 'Relay testing charges'),
    (r'(T/F|transformer) oil testing', 'Transformer oil testing charges'),
    (r'110KV Battery service', '110KV Battery service charges'),
    (r'almonard', 'ALMONARD WALL MOUNTING FAN SERVICE CHARG'),
]

# ---------------------------------------------------------------- spare
# (rule, category, subtype) - first match wins
SPARE = [
    (r'reverse wrongly posted', 'Billing Adjustments', 'Misc billing and corrections'),
    # cranes
    (r'ZAR[CBT]\d|radio remote|itowa|pendant|XACA|XENG|joystick|mushroom head', 'Crane Electrics', 'Radio remote and pendant parts'),
    (r'current collector', 'Crane Electrics', 'Current collectors'),
    (r'cable trolley|C profile rail|e-chain|towing trolley|track coupler', 'Crane Electrics', 'Festoon trolleys, rails and couplers'),
    (r'\bbrake\b', 'Crane Electrics', 'Brakes and brake parts'),
    # AC
    (r'outdoor unit|indoor unit|blue star|whirlpool|\bA/?C\b.*\b(unit|stand)\b', 'AC and Cooling Parts', 'AC units, heat exchangers and stands'),
    (r'gas compressor|compressor accessories|drier filter|HP switch|capell?ery|toshiba gmcc|suction filter|OG filter|heat exchanger coil|daikin display|mounting duct', 'AC and Cooling Parts', 'AC compressors and refrigeration parts'),
    (r'refrigerant|gas r\d', 'AC and Cooling Parts', 'Refrigerant gas'),
    (r'copper (tube|pipe).*ac|ac white roll|insulat\w* foam|black foam', 'AC and Cooling Parts', 'Copper pipe and insulation foam'),
    (r'outdoor .*fan motor|fan blade|fan leaf', 'AC and Cooling Parts', 'AC fan motors and blades'),
    (r'capacitor', 'AC and Cooling Parts', 'Capacitors'),
    (r'heater|heating element|enclosure cooling', 'AC and Cooling Parts', 'Heaters, heating elements and cooling filters'),
    # DG
    (r'valvoline|engine oil|coolant|inhibitor corrosion', 'DG Engine and Filters', 'Engine oil and coolant'),
    (r'B CHECK KIT|air cleaner', 'DG Engine and Filters', 'Engine service kits'),
    (r'filter|separator|strainer', 'DG Engine and Filters', 'Filters, separators and strainers'),
    (r'fuel level gauge|hose clamp|plain hose|hose plain|diesel filling pump|PAINT ENAMEL', 'DG Engine and Filters', 'DG fittings and paint'),
    # power supplies and drives
    (r'VFD|ATV\d|solar drive', 'Drives and Power Supplies', 'VFDs'),
    (r'SMPS|power supply', 'Drives and Power Supplies', 'SMPS (control power supplies)'),
    (r'transformer \d|control transformer|\d+ ?VA TRANSFORMER|TRANSFORMER \d+VA', 'Drives and Power Supplies', 'Control transformers'),
    # backup power
    (r'\bUPS\b|battery rack', 'Batteries, Chargers and Power Backup', 'UPS and battery racks'),
    (r'charger', 'Batteries, Chargers and Power Backup', 'Chargers and power packs'),
    (r'batter', 'Batteries, Chargers and Power Backup', 'Batteries'),
    # substation / transformer
    (r'transformer oil|PTss|tripping coil|closing coi|spring charging motor|gas pipe line|L/R switch|TNC switch', 'Switchgear and Protection', 'VCB, breaker and transformer parts'),
    # switchgear
    (r'\bRCCB\b', 'Switchgear and Protection', 'RCCB'),
    (r'\bMCCB\b|rotary handle', 'Switchgear and Protection', 'MCCB and handles'),
    (r'\bMCB\b|auxill?iary contact|A9N26909|segment DB|A9HPGD', 'Switchgear and Protection', 'MCB'),
    (r'fuse', 'Switchgear and Protection', 'Fuses'),
    (r'isolator|SALZER|on/off switch|switch d|LB232|INS63', 'Switchgear and Protection', 'Isolators and transfer switches'),
    # contactors / relays / timers
    (r'contactor|LC1D|LCID|interlock LAD|busbar LAD|MPCB|GVAE', 'Contactors, Relays and Timers', 'Contactors'),
    (r'relay', 'Contactors, Relays and Timers', 'Relays and relay bases'),
    (r'timer', 'Contactors, Relays and Timers', 'Timers'),
    # push buttons
    (r'push ?button|legend plate|\bPB\b|enclosure XALD|2BP ENCLOSURE|pb enclosure|XALD', 'Push Buttons and Control Devices', 'Push buttons and enclosures'),
    (r'potentiometer|knob pot', 'Push Buttons and Control Devices', 'Potentiometers and knobs'),
    (r'buzzer|sounder|strobe', 'Push Buttons and Control Devices', 'Sounders and beacons'),
    (r'toggle switch|padlock', 'Push Buttons and Control Devices', 'Push buttons and enclosures'),
    # sensors
    (r'proximity|capacitive sensor|photo sensor', 'Sensors and Instruments', 'Proximity and photo sensors'),
    (r'load cell|weighing scale|levell?ing foot|weigh', 'Sensors and Instruments', 'Weighing indicators'),
    (r'camera', 'Sensors and Instruments', 'Cameras'),
    (r'pH (sensor|\d)|buffer solution', 'Sensors and Instruments', 'pH sensors and buffer solutions'),
    (r'pressure (sensor|transmitter)|level transmitter|universal transmitter|transducer|flow switch|level switch|oil level|programming font|controller|pyrometer', 'Sensors and Instruments', 'Level and signal transmitters'),
    (r'safety interlock|micro switch|position|spring limit|limit switch|SENTRON', 'Sensors and Instruments', 'Limit and safety switches'),
    (r'connecting line|connector cable|M12|sensor plate', 'Sensors and Instruments', 'Sensor fittings and adapters'),
    (r'lan tester|fluke|multimeter|tester', 'Sensors and Instruments', 'Test instruments'),
    # automation / IT
    (r'PLC|SIMATIC|ET200|prog\.? ?cable|HMI|LSV-HAN|PCB', 'Automation and IT', 'PLC and panel servers'),
    (r'phone|face detector|biomax|EM lock|TV stand|label printer|ferrule printing', 'Automation and IT', 'Network and IT devices'),
    # lighting
    (r'LED|light|lamp|ballast|highbay', 'Lighting', 'Tube lights, lamps and fittings'),
    # motors and fans
    (r'bearing', 'Motors, Fans and Bearings', 'Bearings'),
    (r'geared motor|\d ?kw.*motor|motor.*\d ?kw', 'Motors, Fans and Bearings', 'Servo and AC motors'),
    (r'fan|blower|W2E200|DC BRUSHLESS', 'Motors, Fans and Bearings', 'Fans and blowers'),
    (r'motor', 'Motors, Fans and Bearings', 'Servo and AC motors'),
    # sockets and switches
    (r'plug|mennekes|3 pin socket|16A SOCKET', 'Switches, Sockets and Plugs', 'Industrial plugs and sockets'),
    (r'legrand.*socket|6A socket', 'Switches, Sockets and Plugs', 'Wall sockets'),
    (r'switch box|module.*box|one way switch|legrand.*switch|outdoor box|2M switch box', 'Switches, Sockets and Plugs', 'Wall switches'),
    # enclosures and terminals
    (r'terminal|\bTB\b|WAGO', 'Enclosures, Boxes and Terminals', 'Terminal blocks'),
    (r'enclosure|hensel|rittal|\bbox\b', 'Enclosures, Boxes and Terminals', 'Boxes and enclosures'),
    # cables
    (r'locknut', 'Cables, Lugs and Glands', 'Gland locknuts'),
    (r'gland', 'Cables, Lugs and Glands', 'Cable glands'),
    (r'end sleeve', 'Cables, Lugs and Glands', 'End sleeves and ferrules'),
    (r'socket|lug', 'Cables, Lugs and Glands', 'Cable lugs and sockets'),
    (r'ribbon|tube\(100M|tube \(100M|fleximark|label printer tape|casio', 'Cables, Lugs and Glands', 'Wire-marking tubes and ribbons'),
    (r'RJ45|connector', 'Cables, Lugs and Glands', 'Connectors and crimp accessories'),
    (r'cable tray|conduit|pvc (pipe|bend|wiring)|wiring bend|junction|casing|cable rack|din rail|cable tie|tie,|PVC BEND', 'Cables, Lugs and Glands', 'Conduits, trays and casing'),
    (r'copper wire|SWG|braided copper', 'Cables, Lugs and Glands', 'Bare copper wire'),
    (r'1 ?core|1C |wire coil|1c 2\.5|pink wire|white wire', 'Cables, Lugs and Glands', 'Single-core and flexible wire'),
    (r'cable|olflex|chainflex|sq\.? ?mm|sqmm|hiprosiltape', 'Cables, Lugs and Glands', 'Control, power and spiral cables'),
    # tools and consumables
    (r'GI (flat|earth)|earth flat|bolt|nut,|screw|anchor', 'Tools, Safety and Consumables', 'Fasteners and earthing flats'),
    (r'gloves|LOTO|safety', 'Tools, Safety and Consumables', 'Safety items'),
    (r'spanner|stripper|blower GBL|cordless|soldering|soldron|screwdriver|crimping|panel door key', 'Tools, Safety and Consumables', 'Hand tools'),
    (r'chequered plate|MS angle|angle MS|GI sheet|G I Sheet|plate', 'Tools, Safety and Consumables', 'Steel, sheets and plates'),
    (r'loctite|CRC|tape|silica|felt|wooden|register|log book|anchoring chemical|putty', 'Tools, Safety and Consumables', 'Consumables'),
    # valves / hoses
    (r'hose|pipe', 'Valves and Hoses', 'Hoses and fittings'),
    (r'valve', 'Valves and Hoses', 'Solenoid valves'),
    (r'resistor|crn', 'Other Electrical Components', 'Resistors'),
]
SPARE_PURPOSE = {
    'AC and Cooling Parts': 'Air-conditioning and cooling upkeep', 'Automation and IT': 'Automation, IT and communication',
    'Batteries, Chargers and Power Backup': 'Backup power', 'Billing Adjustments': 'Billing correction',
    'Cables, Lugs and Glands': 'Cabling and wiring (connect and protect cables)', 'Contactors, Relays and Timers': 'Switch and control machines',
    'Crane Electrics': 'Crane operation and safety', 'DG Engine and Filters': 'DG set upkeep', 'Drives and Power Supplies': 'Run motors and supply control power',
    'Enclosures, Boxes and Terminals': 'House and terminate wiring', 'Lighting': 'Lighting', 'Motors, Fans and Bearings': 'Replace rotating parts',
    'Other Electrical Components': 'General electrical repair', 'Push Buttons and Control Devices': 'Operator control and signalling',
    'Sensors and Instruments': 'Sense, measure and monitor', 'Switches, Sockets and Plugs': 'Everyday power points and switches',
    'Switchgear and Protection': 'Protect and isolate circuits', 'Tools, Safety and Consumables': 'Tools, safety and consumables', 'Valves and Hoses': 'Fluid and air control',
}

# ---------------------------------------------------------------- machine (2026 machine names), read from the text
MACHINE = [
    (r'manpower|labour|welder support', 'Plant-wide manpower contract'),
    (r'civil work', 'Civil works (manpower and materials)'),
    (r'painting', 'General electrical maintenance (machine not named)'),
    (r'\bA/?C\b|cassette|panel cooler|cooler repair|dehumidifier|refrigerant|blue star|whirlpool|daikin|capell?ery|gas compressor|drier filter|HP switch|suction filter|OG filter|AC white roll|copper tube for ac|toshiba gmcc|heat exchanger coil|outdoor unit|indoor unit|enclosure cooling|mounting duct', 'Air conditioning'),
    (r'HVLS', 'HVLS fans'),
    (r'almonard|wall mount|pedestal fan|wall fan', 'Wall fans and blowers (plant-wide)'),
    (r'VRSG|chuck motor|spindle motor', 'VRSG'),
    (r'wassmer', 'Wassmer'),
    (r'\bAZS\b|azs furnace', 'AZS furnace'),
    (r'jargal|batching|de flasking', 'Jargal furnace and batching'),
    (r'GWS|oven|felder', 'GWS oven'),
    (r'VBS|merkal', 'VBS'),
    (r'finish', 'Finishing'),
    (r'\bRT\b|monorail|scalper|vibro', 'RT station'),
    (r'canteen|dosa|steam generator|kichen|kitchen', 'Canteen'),
    (r'filter ?press|fliterpress', 'Filter press'),
    (r'RN compressor|compressor drive', 'Compressors'),
    (r'\bDG\b|kva|valvoline|engine|fuel|diesel|B CHECK KIT|air cleaner|lube oil|bypass filter|oil filter|water filter|inhibitor|onan', 'DG sets'),
    (r'110 ?KV|VCB|ACB|SF6|transformer oil|T/F|relay testing|substation|\bSS\b|trafo|PTss|tripping coil|closing coi|spring charging|L/R switch|TNC switch|gas pipe line', 'Substation and power distribution'),
    (r'earth pit|lightning|\bLA\b', 'Earthing and lightning protection'),
    (r'weigh|load cell|levelling foot', 'Weighbridge and weighing'),
    (r'camera|CCTV|face detector|biomax|EM lock|intercom|telephone|phone', 'CCTV and security'),
    (r'crane|ZAR[CBT]\d|itowa|pendant|XACA|XENG|current collector|cable trolley|C profile rail|e-chain|joystick|festoon', 'Cranes'),
    (r'sludge|water pump|sump|STP|UV lamp|UV ballast|pH |buffer solution|cutter pump|underwater', 'Water systems (STP, WTP, pumps)'),
    (r'pattern|workshop|work shop|thickness planner', 'Patternshop and workshop'),
    (r'PLC|SIMATIC|ET200|HMI|prog\.? ?cable', 'Automation and controls'),
    (r'light|lamp|LED|highbay', 'Lighting'),
]
GENERAL = {'Spare': 'General electrical stock (no machine named)', 'Service': 'General electrical maintenance (machine not named)'}


def first(rules, text):
    for rule in rules:
        if re.search(rule[0], text, I):
            return rule[1:]
    return None


def is_service(desc, name, vendor):
    """Service lines carry a header text (Name) or are labour/charges; spare lines are part descriptions."""
    n = (name or '').strip()
    if n and not re.search(r'mail approval|EXCESS GRN|approval in mail|reverse wrongly', n, I):
        return True
    return bool(re.search(r'labour|manpower|service charge|charges\b|AMC\b', desc or '', I))


def main():
    # ---------- 2026 rows: reference vocabulary, + nature from the raw file
    d26 = json.load(open(OUT / 'data.json', encoding='utf-8'))
    wb = openpyxl.load_workbook(SRC26, read_only=True, data_only=True)
    rr = list(wb.worksheets[0].iter_rows(values_only=True)); h = {k: i for i, k in enumerate(rr[0])}
    pool = collections.defaultdict(list)
    for r in rr[1:]:
        if any(r):
            pool[(r[h['Document Number']], round(r[h['Val.in rep.cur.']] or 0, 2))].append('One-time' if 'one time' in str(r[h['Exp Nature']]).lower() else 'Regular')
    miss = 0
    for x in d26:
        k = (x['doc'], round(x['amount'], 2))
        if pool.get(k): x['nature'] = pool[k].pop()
        else: x['nature'] = 'Regular'; miss += 1
    assert miss == 0, f'{miss} 2026 rows could not be matched for nature'
    json.dump(d26, open(OUT / 'data.json', 'w', encoding='utf-8'))

    ref = [(tok(x['description']) | tok(x['item']), x) for x in d26]
    def best26(desc, typ):
        t = tok(desc)
        if not t: return 0, None
        best = max(((len(t & a) / len(t | a), x) for a, x in ref if x['type'] == typ), key=lambda p: p[0], default=(0, None))
        return best

    # ---------- 2025 rows
    wb = openpyxl.load_workbook(SRC25, read_only=True, data_only=True)
    rows = list(wb['2025 data'].iter_rows(values_only=True)); ix = {k: i for i, k in enumerate(rows[0])}
    g = lambda r, k: r[ix[k]]
    out, unclassified = [], []
    for r in rows[1:]:
        if not any(r): continue
        amount = float(g(r, 'Val.in rep.cur.') or 0)
        desc = str(g(r, 'Purchase order text') or '').strip().strip('%').strip()
        name = str(g(r, 'Name') or '').strip()
        poi = str(g(r, 'PO Item Text') or '').strip()
        vendor = str(g(r, 'Vendor Name') or '').strip() or 'Not stated'
        month = int(re.sub(r'\D', '', str(g(r, 'Key (CE Ref + Month)'))))
        text = ' '.join([desc, name, poi])
        if not desc: desc = name
        typ = 'Service' if is_service(desc, name, vendor) else 'Spare'
        if re.search(r'reverse wrongly posted', text, I): typ = 'Spare'

        sim, m26 = best26(desc, typ)
        if typ == 'Service':
            cat, purpose = first(SERVICE, text) or ('Other service', 'Other service')
            sub = ''
            item = (first(SERVICE_ITEM, text) or (None,))[0] or desc
        else:
            hit = first(SPARE, text)
            if hit: cat, sub = hit
            elif m26 is not None and sim >= 0.34: cat, sub = m26['category'], m26['subtype']
            else: cat, sub = 'Other Electrical Components', 'Not matched'; unclassified.append(text)
            purpose = SPARE_PURPOSE[cat]
            # reuse the 2026 item name when it is clearly the same part
            item = m26['item'] if m26 is not None and sim >= 0.75 and m26['category'] == cat else desc
        mission = (first(MACHINE, text) or (None,))[0] or GENERAL[typ]
        out.append({
            'date': f'2025-{month:02d}', 'docDate': '', 'lagDays': 0, 'month': month, 'doc': int(g(r, 'Ref. document number') or 0),
            'vendor': vendor, 'description': desc, 'item': item, 'machineInFile': '', 'mission': mission, 'purpose': purpose, 'purposeInFile': '',
            'quantity': 0, 'unit': '', 'amount': round(amount, 2), 'type': typ, 'category': cat, 'subtype': sub, 'verifiedOnline': '',
            'realQty': 0, 'realQtyAmount': 0, 'isReturn': 1 if amount < 0 else 0, 'isPurchase': 1 if amount > 0 else 0,
            'firstTimeItemInDoc': 0, 'firstTimeCategoryInDoc': 0,
            'nature': 'One-time' if 'one time' in str(g(r, 'Exp Nature')).lower() else 'Regular',
        })
    # first time an item / category shows up in a document (= one purchase)
    seenI, seenC = set(), set()
    for x in out:
        if x['amount'] <= 0: continue
        ki, kc = (x['doc'], x['type'], x['item']), (x['doc'], x['type'], x['category'])
        if ki not in seenI: seenI.add(ki); x['firstTimeItemInDoc'] = 1
        if kc not in seenC: seenC.add(kc); x['firstTimeCategoryInDoc'] = 1
    json.dump(out, open(OUT / 'data2025.json', 'w', encoding='utf-8'))

    tot = lambda xs: round(sum(x['amount'] for x in xs))
    jo = [x for x in out if x['month'] <= 10]
    print(f'2025 rows {len(out)}  total {tot(out)}  Jan-Oct {tot(jo)}  service Jan-Oct {tot([x for x in jo if x["type"] == "Service"])}  spare Jan-Oct {tot([x for x in jo if x["type"] == "Spare"])}')
    print(f'one-time Jan-Oct {tot([x for x in jo if x["nature"] == "One-time"])}  2026 one-time {tot([x for x in d26 if x["nature"] == "One-time"])}')
    print('items shared with 2026:', len({x['item'] for x in out} & {x['item'] for x in d26}))
    print('general machine lines:', sum(1 for x in out if x['mission'] in GENERAL.values()))
    print('UNCLASSIFIED', len(unclassified)); [print('  ', u) for u in unclassified]


if __name__ == '__main__':
    main()
