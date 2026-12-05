"""Build src/departments/mechanical/data.json (+ plan.json) from 'mech data.xlsx'.

Source of truth: the 'raw data' sheet (all rows, objects 400029 + 400063, Jan-Oct 2026).
The other sheets are used only as reference: 'Application area' (spares) and
'Spending area' (service) are kept in machineInFile / purposeInFile and help pick the machine.
Machine, purpose, category and subtype are decided by the name rules below (no AI guessing at runtime).

Run:  python scripts/build_mechanical.py "../mech data.xlsx"
"""
import sys, re, json, datetime, collections, os
import openpyxl

SRC = sys.argv[1] if len(sys.argv) > 1 else '../mech data.xlsx'
OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'departments', 'mechanical')
EX = datetime.date(1899, 12, 30)
GEN_STOCK = 'General mechanical stock (no machine named)'
GEN_MAINT = 'General mechanical maintenance (machine not named)'

wb = openpyxl.load_workbook(SRC, read_only=True, data_only=True)
rows = list(wb['raw data'].iter_rows(values_only=True))
H = rows[0]
D = [dict(zip(H, r)) for r in rows[1:] if any(v is not None for v in r)]

def norm(s): return re.sub(r'\s+', ' ', str(s or '')).strip()

# ---------- reference sheets ----------
REF_SPARE = {}
for nm in ['400029 Spares', '400063 Spares', '400029&400063 Spares']:
    for r in list(wb[nm].iter_rows(values_only=True))[1:]:
        if r[1] and r[2]: REF_SPARE[norm(r[1]).lower()] = norm(r[2])
REF_SVC = {}
for r in list(wb['400029 & 400063 service'].iter_rows(values_only=True))[1:]:
    if r[0] and r[3]: REF_SVC[norm(r[2]).lower()] = norm(r[3])

# reference application area -> machine name used in the app
AREA = {
    'vrsg 12': 'VRSG 12 vertical machine', 'vrsg 05': 'VRSG 05 vertical machine', 'wassmer': 'Wassmer machine',
    'azs furnace': 'AZS furnace', 'jargal furnace': 'Jargal furnace', 'screw compressor': 'Screw compressor and air dryer',
    'dust collectors': 'Dust collectors', 'vacuum conveying': 'Vacuum and pneumatic conveying', 'abs pneumatic conveying': 'Vacuum and pneumatic conveying',
    'rn rt elevator': 'RN / RT elevators', 'rn rt elevators': 'RN / RT elevators', 'jargal elevator': 'Jargal elevator', 'abs z elevator': 'ABS Z elevator and tray feeder',
    'azs fork crane': 'AZS fork crane', 'annealing bay fork crane': 'Annealing bay fork crane and CT rail', 'annealing bay ct rail': 'Annealing bay fork crane and CT rail',
    'jargal tong crane': 'Jargal tong crane', 'crane wire rope': 'EOT cranes (general)', 'crane wheels': 'EOT cranes (general)', 'crane brake': 'EOT cranes (general)',
    'rt scalper': 'RT scalper', 'rn scalper': 'RN scalper', 'rt sand sieving': 'RT sand sieving', 'rt monorail': 'RT monorail', 'rt conveyor': 'RT conveyor',
    'articulating arm': 'Articulating arm', 'vbs': 'VBS trolley', 'vth': 'VTH machine', 'cnc': 'CNC machine', 'edge grinder': 'Edge grinder',
    'grit blasting': 'Grit blasting', 'grog topping trolley': 'Grog topping trolley', 'finishing pit purging': 'Finishing pit purging',
    'mouldshop rollover': 'Mouldshop and rollover', 'mouldshop': 'Mouldshop and rollover', 'stp': 'STP (sewage treatment)', 'aodd': 'AODD pumps',
    'lancing descaling pump': 'Lancing descaling pump', 'pumps': 'Water pumps (Kirloskar SP)', 'srm': 'SRM', 'rotating table gearbox': 'Rotating table gearbox',
    # reference "areas" that are not machines
    'lubricant': GEN_STOCK, 'tools': GEN_STOCK, 'steel': GEN_STOCK,
}

# ---------- machine rules (first match wins; text = description + header name) ----------
MACHINE = [
    (r'manpower|man charges|mech\.?maint manpower', 'Plant-wide manpower contract'),
    (r'vrsg.?12|v-12|vrsg 12|turc', 'VRSG 12 vertical machine'),
    (r'taurus|vrsg.?05', 'VRSG 05 vertical machine'),
    (r'wassmer|hiwin|hgr55|hg-55|hgl55|metering unit|beka|pe120|dsbg', 'Wassmer machine'),
    (r'copper insert furnace d', 'Jargal furnace'),
    (r'furnace e|fur e|azs furnace(?! dust)|furnace hyd', 'AZS furnace'),
    (r'jargal vac|vaccum conveying|vacuum conv|pn\.conveying|y diverter|filter cartridge 500\*300mm vaccum', 'Vacuum and pneumatic conveying'),
    (r'dc amc|dust collector|bag ?filter|cage,ms|dc ducts|diaphragm,(main|secondary),solenoid', 'Dust collectors'),
    (r'ir sc|ir pt|ir comp|ultra coolant|fc600|in600|85574|compressor', 'Screw compressor and air dryer'),
    (r'z elevator|azs abs', 'ABS Z elevator and tray feeder'),
    (r'rt box dump elevator|elevator drum|elev,bucket|elevator bucket|flexc|rivet|belt,elevtr', 'RN / RT elevators'),
    (r'fork crane lt|fork crane-lt|forkcrane|annealing bay crane', 'Annealing bay fork crane and CT rail'),
    (r'eot|stahl|crane|hoist|wire rope|rope,wire|brake shoe|brake pad|barake pad|brkae', 'EOT cranes (general)'),
    (r'rt,rn|high pressure,rt', 'RT / RN high-pressure pump'),
    (r'\blancing', 'Lancing descaling pump'),
    (r'duromar', 'RN / RT elevators'),
    (r'sp ?2h|sp ?3a|sp3h|sp-2h|\b2h\b|kirlosk|pump servic', 'Water pumps (Kirloskar SP)'),
    
    (r'thompson valve|blasting', 'Grit blasting'),
    (r'vbs', 'VBS trolley'), (r'pd20a', 'AODD pumps'),
    (r'circular saw|pattern shop', 'Pattern shop (wood working)'),
    (r'bry|pre filter', 'Dehumidifier (Bry-Air)'),
    (r'crossfield|membranes', 'Water purifier (RO)'),
    (r'dock leveller|pallet truck', 'Pallet trucks and dock leveller'),
    (r'spout', 'Spout cleaning platform'),
    (r'ladle breaker|stacker cylinder|clamping cylinder|shoveling door', 'Hydraulic cylinders (ladle breaker, stacker, doors)'),
    (r'radial dril', 'Radial drilling machine'),
    (r'silo', 'RT silo'),
    (r'rt station', 'RT station'),
    (r'messer|fba,|regulator,da', GEN_STOCK),
    (r'wcm|skill center|dojo|vinayal|acarlic|acrylic|sticker|led sign|critical spare|flip chart|printer', 'WCM, skill centre and workplace'),
    (r'boom ?lift|\bhydra\b|om siva|mobile crane', 'Shutdown and lifting support (hydra / boom lift)'),
    (r'painting', 'Plant-wide painting contract'),
    (r'civil', 'Civil works'),
    (r'cms billing|vibration monitoring|air leak', 'Plant-wide condition monitoring'),
    (r'calibration|ph meter|measuring instrument|valve test', 'Measuring instruments and statutory tests'),
    (r'blower', 'Blowers'),
]

# ---------- category / subtype rules for spares: (regex, category, subtype) ----------
SPARE = [
    (r'blasting', 'Tools and Workshop Consumables', 'Blasting nozzles and hoses'),
    (r'circular saw', 'Machine-tool Parts', 'Wood-working machine parts'),
    (r'dock leveller', 'Hydraulics', 'Hydraulic valves, motors and gauges'),
    (r'bush,', 'Power Transmission', 'Bushes'),
    (r'rollover', 'Power Transmission', 'Wheels and rollers'),
    (r'upright,column', 'Workplace and General Items', 'Racks, trolleys and general items'),
    (r'^ ?dry ice|banian|waste|wd40|descaling agent|maxclean', 'Tools and Workshop Consumables', 'Cleaning agents and cotton waste'),
    (r'electrode,weld|welding electrode|electrode,welding|welding blanket', 'Tools and Workshop Consumables', 'Welding electrodes and blankets'),
    (r'wheel,cut|wheel,grind|wheel,buff|buffing|cutting,14|oil stone|drill bit', 'Tools and Workshop Consumables', 'Cutting, grinding and drilling consumables'),
    (r'wrench|spanner|hammer|vise|tube cutter|bender|feeler|grease gun|jack|spring balancer|clamp,toggle|fba,|regulator,da|nozzle,da', 'Tools and Workshop Consumables', 'Hand and power tools'),
    (r'ultra coolant', 'Lubricants and Lube Systems', 'Compressor coolant'),
    (r'board timed|probe|auto drain', 'Filters and Filtration', 'Compressor drain and dryer parts'),
    (r'foot valve', 'Pipes, Valves and Fittings', 'Valves'),
    (r'pump,element', 'Lubricants and Lube Systems', 'Lube pumps, metering units and cartridges'),
    (r'element|filter|separator|strainer|membrane|cage,ms|bagfilter', 'Filters and Filtration', 'Filter elements, bags and strainers'),
    (r'grease hose|metering unit|pump,element|lubrication|cenlub|hose stud|manifold|banjo', 'Lubricants and Lube Systems', 'Lube pumps, metering units and cartridges'),
    (r'grease|lgmt|lgep|mobilith', 'Lubricants and Lube Systems', 'Greases'),
    (r'oil, ?synthetic|oil, ?mineral|omala|hydraulic oil|lube,wire rope', 'Lubricants and Lube Systems', 'Gear, hydraulic and rope oils'),
    (r'loctite|teflon|shellac|seal,m,', 'Seals, O-rings and Gaskets', 'Sealants, thread lockers and tapes'),
    (r'oil ?seal|oilseal|u seal|labyrinth|tsn ?51', 'Seals, O-rings and Gaskets', 'Oil seals'),
    (r'o-ring|o ring', 'Seals, O-rings and Gaskets', 'O-rings'),
    (r'gasket', 'Seals, O-rings and Gaskets', 'Gaskets and foam strips'),
    (r'seal kit|packing set|seal,pu|seal,lm', 'Seals, O-rings and Gaskets', 'Seal kits and packings'),
    (r'impeller|lantern|stuffing|gland follower|deflector', 'Pump Spares', 'Impellers, glands and deflectors'),
    (r'sleeve,pump|shaft sleeve|pump shaft|shaft,pump', 'Pump Spares', 'Pump shafts and sleeves'),
    (r'cylinder,pump|valve set,pump|plunger|nozzle,pump', 'Pump Spares', 'High-pressure pump parts'),
    (r'pump,polyprop|gear pump|air kit|diaphragm,santoprene', 'Pump Spares', 'Pumps and AODD kits'),
    (r'pillow|plummer|ucp|ukp|flanged,fc', 'Bearings and Housings', 'Pillow blocks and plummer blocks'),
    (r'adapter sleeve|sleeve,adopter|sleeve,taper|sleeve h-|sleeve for bearing', 'Bearings and Housings', 'Adapter sleeves'),
    (r'lm bearing', 'Machine-tool Parts', 'LM guides, blocks and seals'),
    (r'needle', 'Bearings and Housings', 'Needle bearings'),
    (r'\bnu ?2|\bnj ?2|cylindrical', 'Bearings and Housings', 'Cylindrical roller bearings'),
    (r'sperical|spherical|\b22[23]\d\d|\b232\d\d', 'Bearings and Housings', 'Spherical roller bearings'),
    (r'taper|tapper|hh840|ee435|\b3[0-3]\d{3}\b', 'Bearings and Housings', 'Taper roller bearings'),
    (r'\b7313|\b53313|\b3309|angular', 'Bearings and Housings', 'Angular contact and thrust bearings'),
    (r'bearing|\b1210k', 'Bearings and Housings', 'Deep groove and self-aligning ball bearings'),
    (r'rail,lm|block,lm|bloack,lm|clamping cone|brush,l-650', 'Machine-tool Parts', 'LM guides, blocks and seals'),
    (r'ballscrew|ball screw|nut ina|screw,lead|leadscrew|kgf', 'Machine-tool Parts', 'Ball screws and lead screws'),
    (r'rack|taurus', 'Machine-tool Parts', 'Racks'),
    (r'valve', None, None),  # decided below (pneumatic / hydraulic / pipe valves)
]
SPARE2 = [
    (r'coupling,jaw|spider|coupling flex|half geared|geared ?coupling', 'Power Transmission', 'Couplings and spiders'),
    (r'gearbox', 'Power Transmission', 'Gearboxes'),
    (r'gear|pinion|worm', 'Power Transmission', 'Gears, pinions and worm drives'),
    (r'sprocket|chain', 'Power Transmission', 'Chains and sprockets'),
    (r'belt,v', 'Power Transmission', 'V-belts'),
    (r'clutch|torque limiter', 'Power Transmission', 'Clutch and torque limiters'),
    (r'shaft|spline|locknut', 'Power Transmission', 'Shafts'),
    (r'wire rope|rope,wire|rope dia|ms wire rope', 'Crane Parts', 'Wire ropes'),
    (r'crane rail', 'Crane Parts', 'Crane rails'),
    (r'brake|electromagnetic', 'Crane Parts', 'Brakes and brake shoes'),
    (r'wheel,ct|lt wheel|crane lt', 'Crane Parts', 'Crane wheels'),
    (r'belt|bucket|rivet|retainer collar|bolt,elevator', 'Conveyor, Elevator and Screen Parts', 'Belts, buckets and fasteners (Flexco)'),
    (r'mesh|screen|punching|sieving', 'Conveyor, Elevator and Screen Parts', 'Screens and meshes'),
    (r'bellow|cloth', 'Conveyor, Elevator and Screen Parts', 'Bellows and covers'),
    (r'uhmwpe|sheet,pu|link,chain', 'Conveyor, Elevator and Screen Parts', 'Liners and chain links'),
    (r'copper insert|clamp,band|electrode, ?fur', 'Furnace Parts', 'Copper inserts and electrode clamps'),
    (r'hose.*(hyd|bar|lube|steel braided|sn-19|2sn|r1at)|hydraulic hose|hose,hyd|rubber hose|braided hose|hose.ptfe', 'Hydraulics', 'Hydraulic hoses'),
    (r'accumulator', 'Hydraulics', 'Accumulators'),
    (r'motor,hydraulic|pressure gauge.*bar|pressure gauge 63', 'Hydraulics', 'Hydraulic valves, motors and gauges'),
    (r'ferrule.*hydraulic|elbow,16mm|hydraulic pipe|pipe,16mm', 'Hydraulics', 'Hydraulic pipes and ferrules'),
    (r'dcv,rd', 'Hydraulics', 'Hydraulic valves, motors and gauges'),
    (r'solenoid|dcv|pov', 'Pneumatics', 'Solenoid valves, diaphragms and DCVs'),
    (r'diaphragm', 'Pneumatics', 'Solenoid valves, diaphragms and DCVs'),
    (r'kitec|composite pipe', 'Pipes, Valves and Fittings', 'Composite pipes and fittings'),
    (r'frl|regulator|muffler|silencer|ferrule|pu hose|pu elbow|pu male|connector|elbow,male|union,straight|ss tube|pneumatic elbow|dummy plug|hose nylon|hose pu duct|hose,pvc', 'Pneumatics', 'FRLs, PU hoses and push-in fittings'),
    (r'pneu|cyl\.|cylinder|clevis|foot mounting|dsnu|dsbg|rotary clamp', 'Pneumatics', 'Pneumatic cylinders and mountings'),
    (r'gauge', 'Pipes, Valves and Fittings', 'Pressure gauges'),
    (r'pipe|flange|bend|tee|elbow|nipple|reducer|union|coupling|couping|tank|hose', 'Pipes, Valves and Fittings', 'Pipes, bends and fittings'),
    (r'bolt|nut|washer|screw|threaded', 'Fasteners', 'Bolts, nuts and washers'),
    (r'sheet|plate|angle|channel|shs|ismc|isa|chequered|bin bottom', 'Steel and Fabrication Material', 'Plates, sheets and sections'),
    (r'dojo|flip chart|net green|caster|trolley|hinge|cover,motor|spring', 'Workplace and General Items', 'Racks, trolleys and general items'),
]
SPARE_PURPOSE = {
    'Bearings and Housings': 'Replace worn bearings', 'Seals, O-rings and Gaskets': 'Stop oil, air and water leaks',
    'Power Transmission': 'Drive and power transmission repair', 'Lubricants and Lube Systems': 'Lubrication and coolant top-up',
    'Filters and Filtration': 'Filter and dust-bag replacement', 'Hydraulics': 'Hydraulic system repair', 'Pneumatics': 'Pneumatic system repair',
    'Crane Parts': 'Crane operation and safety', 'Conveyor, Elevator and Screen Parts': 'Conveyor, elevator and screen upkeep',
    'Pump Spares': 'Pump repair', 'Furnace Parts': 'Furnace upkeep', 'Machine-tool Parts': 'Machine-tool precision parts',
    'Steel and Fabrication Material': 'Fabrication and structural repair', 'Pipes, Valves and Fittings': 'Piping, valves and utility lines',
    'Tools and Workshop Consumables': 'Tools, safety and consumables', 'Fasteners': 'Fasteners and fixing',
    'Workplace and General Items': 'Workplace and WCM upkeep', 'Billing Adjustments': 'Billing correction',
}

# ---------- service: (regex, item name or None, category, purpose) ----------
SERVICE = [
    (r'onetime imp|one ?time imp', 'One-time improvement manpower', 'Manpower/labour', 'Manpower and labour'),
    (r'manpower|man charges', 'Mechanical maintenance manpower (contract)', 'Manpower/labour', 'Manpower and labour'),
    (r'dc amc', 'Dust collector AMC (AZS and Jargal)', 'AMC', 'Annual maintenance contract (AMC)'),
    (r'compressor amc', 'Screw compressor AMC', 'AMC', 'Annual maintenance contract (AMC)'),
    (r'boom ?lift', 'Boom lift monthly rental', 'Crane/lift rental', 'Equipment hire (hydra / boom lift)'),
    (r'\bhydra\b|om siva', 'Hydra (mobile crane) rental', 'Crane/lift rental', 'Equipment hire (hydra / boom lift)'),
    (r'vrsg|v-12|turc', None, 'Machine overhaul', 'Machine overhaul and rebuild'),
    (r'painting|duromar|anto corrosive|blasting', None, 'Painting and coating', 'Painting and coating'),
    (r'lagging|rubber line', None, 'Rubber lagging and lining', 'Rubber lagging and lining'),
    (r'brake|barake|brkae|stahl|crane lt|crane wheel|annealing bay crane|rope drum', None, 'Crane repair', 'Crane repair and upkeep'),
    (r'hyd|cylinder', None, 'Hydraulic servicing', 'Hydraulic servicing'),
    (r'laser|alignment|cms|velocity|balancing|vibration', None, 'Inspection and monitoring', 'Alignment, monitoring and inspection'),
    (r'pump', None, 'Pump servicing', 'Pump servicing'),
    (r'calibration|test certificate', None, 'Testing/calibration', 'Testing and calibration'),
    (r'civil', 'Civil annual contract (manpower and materials)', 'Civil work', 'Civil work'),
    (r'wcm|vinayal|acarlic|acrylic|sign board|skill|critical spare', None, 'WCM and workplace', 'WCM and workplace improvement'),
    (r'lathe|machin|slotting|cutting|jig', None, 'Machining', 'Machining and lathe work'),
    (r'fabricat|repair|reapir|platform|bend', None, 'Fabrication and repair', 'Fabrication and repair work'),
    (r'.', None, 'Other service', 'Other service visits'),
]
ITEM_FIX = [  # service item name clean-up (same job, different spelling)
    (r'^lathe machi+ning charges$|^machining charges|^mech machining charges', 'Lathe machining charges'),
    (r'^hyd cylinders servicing', 'Hydraulic cylinder servicing'),
    (r'^cms billing', 'Condition monitoring (vibration and air-leak survey)'),
    (r'^painting - annual', 'Painting - annual contract'),
    (r'barake pad servicing|brake pad servicing', 'Crane brake pad servicing'),
]

def first(rules, text):
    for rx, *rest in rules:
        if re.search(rx, text, re.I): return rest
    return None

def iso(n): return (EX + datetime.timedelta(days=int(n))).isoformat()

out = []
unclassified = collections.Counter()
for r in sorted(D, key=lambda r: (r['Posting Date'], r['Document Number'], r['Posting row'])):
    amt = round(float(r['Val.in rep.cur.']), 2)
    qty = float(r['Total quantity'] or 0)
    spare = bool(r['Material'])
    desc = norm(r['Material Description'] if spare else (r['Purchase order text'] or r['Column1']))
    name = norm(r['Name'])
    dtype = r['Document type']
    adjust = dtype in ('RB', 'SD')
    vendor = norm(r['Vendor Name']) or 'Accounting adjustment (no vendor)'
    text = f'{desc} | {name}'
    ref_area = REF_SPARE.get(desc.lower(), '') if spare else REF_SVC.get(desc.lower(), '')

    # machine
    m = first(MACHINE, text)
    machine = m[0] if m else None
    if spare and ref_area and ref_area.lower() in AREA and AREA[ref_area.lower()] != GEN_STOCK:
        machine = AREA[ref_area.lower()]  # the reference sheet names the machine: trust it
    if not spare and 'vrsg' in ref_area.lower() and machine in (GEN_MAINT, 'Grit blasting', None): machine = 'VRSG 12 vertical machine'
    if not machine:
        if ref_area and ref_area.lower() in AREA: machine = AREA[ref_area.lower()]
        else: machine = GEN_STOCK if spare else GEN_MAINT

    if spare:
        item = desc
        if adjust and qty == 0:
            cat, sub = 'Billing Adjustments', 'Invoice price difference'
        else:
            s = first(SPARE, desc)
            if s and s[0] is None:  # a valve: which system is it?
                if re.search(r'proportional|check valve|dcv,rd', desc, re.I): s = ('Hydraulics', 'Hydraulic valves, motors and gauges')
                elif re.search(r'solenoid|5/2|3/2|valve,sol|dcv|pinch|angle seat|switch,ds|inline slide|flow control|no/off|pneu', desc, re.I): s = ('Pneumatics', 'Solenoid valves, diaphragms and DCVs')
                else: s = ('Pipes, Valves and Fittings', 'Valves')
            if not s: s = first(SPARE2, desc)
            if not s: unclassified[desc] += 1; s = ('Workplace and General Items', 'Workplace, trolley and general items')
            cat, sub = s
        purpose = SPARE_PURPOSE[cat]
        typ = 'Spare'
        verified = 'Name-based rule'
    else:
        typ = 'Service'
        if not desc:  # GL rectification / reversal without text
            item, cat, purpose = 'Accounting rectification (opex re-posting)', 'Billing adjustment', 'Billing correction'
            machine = GEN_MAINT
        else:
            s = first(SERVICE, desc)
            if s[1] == 'Other service': s = first(SERVICE, text)
            fixed, cat, purpose = s
            item = fixed or desc
            fx = first(ITEM_FIX, item)
            if fx and not fixed: item = fx[0]
            item = item[0].upper() + item[1:]
        sub, verified = '', ''
        if adjust and qty == 0 and desc: cat, purpose = 'Billing adjustment', 'Billing correction'

    pdate, ddate = int(r['Posting Date']), int(r['Document Date'])
    is_ret = 1 if amt < 0 else 0
    is_pur = 1 if (amt > 0 and not adjust) else 0
    real_qty = qty if (qty > 0 and amt > 0 and abs(qty - amt) > 1e-6 and not adjust) else 0.0
    out.append({
        'date': iso(pdate), 'docDate': iso(ddate), 'lagDays': pdate - ddate, 'month': int(r['Period']),
        'doc': int(r['Document Number']), 'vendor': vendor, 'description': desc or name, 'item': item,
        'machineInFile': ref_area if spare else name, 'mission': machine, 'purpose': purpose,
        'purposeInFile': '' if spare else ref_area, 'quantity': qty, 'unit': norm(r['Posted unit of meas.']),
        'amount': amt, 'type': typ, 'category': cat, 'subtype': sub, 'verifiedOnline': verified,
        'realQty': real_qty, 'realQtyAmount': amt if real_qty else 0.0, 'isReturn': is_ret, 'isPurchase': is_pur,
        'nature': 'One-time' if r['Object'] == 400063 else 'Regular',
    })

seen_i, seen_c = set(), set()
for o in out:
    ki, kc = (o['doc'], o['item']), (o['doc'], o['category'])
    o['firstTimeItemInDoc'] = 1 if (o['isPurchase'] and ki not in seen_i) else 0
    o['firstTimeCategoryInDoc'] = 1 if (o['isPurchase'] and kc not in seen_c) else 0
    if o['isPurchase']: seen_i.add(ki); seen_c.add(kc)

os.makedirs(OUT, exist_ok=True)
json.dump(out, open(os.path.join(OUT, 'data.json'), 'w', encoding='utf-8'), ensure_ascii=False)
if unclassified: print('UNCLASSIFIED spares:', unclassified)
tot = sum(o['amount'] for o in out)
print('rows', len(out), 'total', round(tot, 2))
for k in ('type', 'mission', 'purpose', 'category'):
    c = collections.Counter()
    for o in out: c[o[k]] += o['amount']
    print('\n==', k); [print(f'  {v:12,.0f}  {n}') for n, v in c.most_common()]

# ======================= savings plan (2026 Jan-Oct only; there is no 2025 mechanical file) =======================
def tot(pred): return round(sum(o['amount'] for o in out if pred(o)), 2)
def cat_in(*cs): return lambda o: o['category'] in cs
def vend_split(pred):
    c = collections.Counter()
    for o in out:
        if pred(o): c[o['vendor']] += o['amount']
    return c.most_common()
def months_of(pred):
    m = collections.Counter()
    for o in out:
        if pred(o): m[o['month']] += o['amount']
    return m
def L(n): return f"Rs {n/1e5:.1f} L"

mp = cat_in('Manpower/labour'); mpm = months_of(mp); mpv = vend_split(mp)
rent = cat_in('Crane/lift rental')
bear = cat_in('Bearings and Housings')
bear_lines = sum(1 for o in out if bear(o) and o['isPurchase'])
filt = cat_in('Filters and Filtration')
coolant = tot(lambda o: o['subtype'] == 'Compressor coolant')
vrsg = tot(lambda o: o['mission'] == 'VRSG 12 vertical machine')
IDEAS = [
    ('Manpower contracts - fixed headcount, overtime cap, job-based rate card', 'Service', mp, 0.08, 0.15,
     f"{len(mpv)} contractors ({', '.join(v for v, _ in mpv[:3])}) billed {L(tot(mp))}. Monthly labour bills swing from {L(min(mpm.values()))} to {L(max(mpm.values()))}. Fix the manning, approve overtime in advance and pay one-time improvement work per job."),
    ('Machine overhaul (VRSG 12) - planned overhaul with fixed-price scope', 'Service', cat_in('Machine overhaul'), 0.05, 0.15,
     f"VRSG 12 alone took {L(vrsg)} in spares and services (bearings, gears, spindle, doors, turcite). Freeze the overhaul scope, get 2-3 fixed-price quotes and track running hours after the rebuild."),
    ('Bearings - rate contract with authorised distributor, standard sizes, failure analysis', 'Spare', bear, 0.08, 0.15,
     f"{bear_lines} bearing lines ({L(tot(bear))}) from several shops. One rate contract with an authorised SKF/FAG/Timken distributor, fewer sizes, and a bearing-failure check (lubrication, alignment, contamination) before re-ordering."),
    ('Lubrication - consolidate oils/greases, oil-condition monitoring, extend change intervals', 'Spare', cat_in('Lubricants and Lube Systems'), 0.05, 0.12,
     f"Compressor coolant alone is {L(coolant)}. Test oil and coolant condition instead of changing by calendar, cut the number of grades and buy in bulk."),
    ('Filters and dust-collector bags - change on pressure drop, not by calendar', 'Spare', filt, 0.08, 0.15,
     f"{L(tot(filt))} on filter elements, bags, cages and strainers. Fit differential-pressure gauges and record bag life per dust collector."),
    ('AMC consolidation - one scope and penalty clauses per contract', 'Service', cat_in('AMC'), 0.05, 0.10,
     "Dust collector and screw compressor AMCs. Pay against uptime/response KPIs and remove items that are also bought as spares."),
    ('Cranes - laser alignment, wheel/rail wear tracking, brake-pad life', 'Spare', cat_in('Crane Parts', 'Crane repair'), 0.08, 0.15,
     "Crane wheels, rails, ropes, brakes and repairs. Misaligned rails wear wheels and shafts early; align once, then track wheel flange wear and rope life."),
    ('Conveyor and elevator parts - belt splicing, bucket/bolt standardisation', 'Spare', cat_in('Conveyor, Elevator and Screen Parts', 'Rubber lagging and lining'), 0.05, 0.12,
     "Elevator belts, buckets, Flexco rivets and screens. Standardise belt and bucket sizes across RN/RT/Jargal elevators and keep a vulcanised-splice kit."),
    ('Power transmission - coupling/gear standardisation and alignment', 'Spare', cat_in('Power Transmission'), 0.05, 0.10,
     "Gears, shafts, couplings and sprockets. Laser shaft alignment and correct lubrication extend gear and coupling life."),
    ('Hydraulics and pneumatics - leak management, standard hoses, cylinder repair vs new', 'Spare', cat_in('Hydraulics', 'Pneumatics', 'Hydraulic servicing'), 0.08, 0.15,
     "Hoses, valves, cylinders and fittings plus cylinder servicing. Run a monthly leak walk, keep standard-length hoses and compare repair cost with a new cylinder."),
    ('Machining and fabrication - annual rate card per job type', 'Service', cat_in('Machining', 'Fabrication and repair'), 0.05, 0.12,
     "Many small lathe and fabrication jobs from several shops. One rate card (per hour / per kg / per job type) and bundling jobs cuts the price."),
    ('Hydra and boom-lift rental - plan lifts together, buy-vs-rent check', 'Service', rent, 0.10, 0.25,
     f"{L(tot(rent))} on hydra and boom-lift hire. Group shutdown lifts into fewer call-outs and compare monthly boom-lift rent with owning one."),
    ('Tools, fasteners and consumables - tool crib and issue control', 'Spare', cat_in('Tools and Workshop Consumables', 'Fasteners', 'Workplace and General Items'), 0.10, 0.20,
     "Hand tools, cutting wheels, welding rods, bolts and general items bought in small lots. Issue against job cards and keep a min-max stock."),
    ('Pipes, valves and steel - buy against drawings, re-use offcuts', 'Spare', cat_in('Pipes, Valves and Fittings', 'Steel and Fabrication Material'), 0.05, 0.10,
     "Plates, sections, pipes and valves. Buy to a cutting list and keep a tagged offcut rack."),
    ('Painting, coating and WCM work - one annual scope', 'Service', cat_in('Painting and coating', 'WCM and workplace'), 0.10, 0.20,
     "Painting contract, silo painting, coatings, boards and prints. Put all of it into one planned annual scope with fixed rates."),
    ('Machine-tool precision parts - recondition LM rails/screws where possible', 'Spare', cat_in('Machine-tool Parts'), 0.05, 0.10,
     "Wassmer LM rails and blocks, VTH lead screws, VRSG 05 racks. Protect guides (wipers, bellows, lubrication) and recondition instead of replacing."),
    ('Furnace parts - copper insert reconditioning and life tracking', 'Spare', cat_in('Furnace Parts'), 0.03, 0.08,
     "Copper inserts and electrode clamps for AZS and Jargal furnaces. Track insert life per campaign and recondition where the supplier allows."),
    ('Pumps, seals and gaskets - repair kits, mechanical seals, root cause of repeats', 'Spare', cat_in('Pump Spares', 'Seals, O-rings and Gaskets', 'Pump servicing'), 0.08, 0.15,
     "Kirloskar SP pump impellers/sleeves, high-pressure pump parts, oil seals and O-rings. Find why the same pumps come back (cavitation, dry run, packing) and move to mechanical seals."),
]
ideas = [{'idea': i, 'type': t, 'base': tot(f), 'low': lo, 'high': hi, 'why': w} for i, t, f, lo, hi, w in IDEAS]

METHODS = [
    ('Root Cause Analysis / RCM (steel, cement, glass plants)', 'Find why parts fail again and fix the cause, not the symptom', 'Same bearings, seals, pump parts and crane wheels bought again and again', 'Pick the top 10 repeat items and do a 5-Why on each'),
    ('Vibration and condition monitoring (CMS)', 'Measure vibration, temperature and oil to replace parts just before failure', 'Bearing, gear and spindle spend on VRSG, cranes and elevators', 'Monthly vibration route on the top 20 rotating machines'),
    ('Lubrication excellence (right oil, right amount, right time)', 'Most bearing failures start with poor lubrication', 'High grease/oil and bearing spend together', 'Lube chart per machine, colour-coded fittings, auto-lubricators'),
    ('Precision alignment and balancing', 'Laser alignment of shafts, crane rails and fans', 'Crane wheel/rail wear, coupling and blower repairs', 'Align crane rails and the top 10 couplings once a year'),
    ('Spare-part standardisation and rationalisation', 'Fewer sizes and makes, interchangeable parts', 'Many bearing and seal sizes bought in ones and twos', 'Make one list of approved bearing/seal sizes per machine'),
    ('Rate contracts and vendor consolidation', 'Annual price for common items and jobs', 'Same items from many small shops at different prices', 'Rate contracts for bearings, hoses, machining and fabrication'),
    ('Repair vs replace (life-cycle cost)', 'Compare cumulative repair cost with a new unit', 'Pumps and cylinders serviced several times', 'Keep a cost history card for each pump and cylinder'),
    ('Total Productive Maintenance (TPM) / autonomous maintenance', 'Operators clean, inspect and tighten daily', 'Small breakdowns, leaks and loose fasteners', 'CIL (clean-inspect-lubricate) sheets on the top 5 machines'),
    ('Planned shutdown management', 'Group big jobs and lifts into planned shutdowns', 'Hydra and boom-lift hire spread across many months', 'One shutdown calendar with all lifting needs'),
    ('Inventory control (min-max, VMI)', 'Keep the right stock, let the supplier hold the rest', 'Urgent small orders for consumables and fasteners', 'Min-max levels for the top 50 consumables'),
    ('Contract manpower productivity', 'Pay for output, not only for days', 'Manpower is the biggest single cost', 'Job cards with standard hours for routine jobs'),
]
methods = [{'method': a, 'what': b, 'pattern': c, 'first': d} for a, b, c, d in METHODS]

SKIP = {'Plant-wide manpower contract', 'Shutdown and lifting support (hydra / boom lift)', 'Plant-wide painting contract', 'WCM, skill centre and workplace', 'Civil works', GEN_MAINT}
rep = collections.defaultdict(lambda: [set(), 0.0])
for o in out:
    if o['type'] == 'Service' and o['isPurchase'] and o['mission'] not in SKIP and o['category'] != 'AMC':
        rep[o['mission']][0].add(o['doc']); rep[o['mission']][1] += o['amount']
repeat = sorted(({'equipment': k, 'times': len(d), 'total': round(a, 2), 'avg': round(a / len(d), 2)} for k, (d, a) in rep.items() if len(d) >= 2),
                key=lambda r: (-r['times'], -r['total']))

plan = {
    'ideas': ideas,
    'oneTime': {'base': tot(lambda o: o['nature'] == 'One-time'), 'low': 0.10, 'high': 0.25,
                'note': 'One-time order rows are also inside the category lines above, so this is shown separately and NOT added to the total.'},
    'methods': methods, 'svcCat': [], 'sprCat': [], 'repeatServicing': repeat, 'like': None,
    'annualise': 1.2, 'target': 0.4,
}
json.dump(plan, open(os.path.join(OUT, 'plan.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('\nplan: ideas total', round(sum(i['base'] for i in ideas)), 'one-time', plan['oneTime']['base'])
for r in repeat: print('  repeat', r)
