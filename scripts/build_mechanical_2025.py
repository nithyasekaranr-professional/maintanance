"""Build src/departments/mechanical/data2025.json from "mech 2025 data.xlsx" (Sheet1, orders 400029 + 400063, Jan-Dec 2025),
and add the Jan-Oct 2025 vs Jan-Oct 2026 figures (like, svcCat, sprCat) to mechanical/plan.json.

Every line gets the same fields as the 2026 rows, using the 2026 vocabulary so the years can be compared:
  * the machine / category / purpose RULES are read from build_mechanical.py itself (not copied), so both years use one rule set
  * a 2025 line whose description is the same (or nearly the same) as a 2026 line takes that line's type, category, machine and item name
  * otherwise service vs spare is read from the description (charges, service, AMC, manpower, machining ... = service)

The 2025 sheet has no quantity, posting date, material or machine column: quantity is 0 (unit cost n/a), the date is the month only
(from "Key (CE Ref + Month)"), and object numbers are never written out. "Exp Nature" = "Mechanical One time" -> nature One-time.

Usage:  python scripts/build_mechanical_2025.py "../mech 2025 data.xlsx"
"""
import ast, collections, json, re, sys
from pathlib import Path
import openpyxl

HERE = Path(__file__).resolve().parent
SRC = sys.argv[1] if len(sys.argv) > 1 else '../mech 2025 data.xlsx'
OUT = HERE.parent / 'src' / 'departments' / 'mechanical'
I = re.IGNORECASE

# ---------- the 2026 rule set, loaded from build_mechanical.py without running it ----------
WANT = {'GEN_STOCK', 'GEN_MAINT', 'MACHINE', 'SPARE', 'SPARE2', 'SPARE_PURPOSE', 'SERVICE', 'ITEM_FIX', 'norm', 'first'}
tree = ast.parse((HERE / 'build_mechanical.py').read_text(encoding='utf-8'))
keep = [n for n in tree.body if (isinstance(n, ast.Assign) and any(getattr(t, 'id', None) in WANT for t in n.targets))
        or (isinstance(n, ast.FunctionDef) and n.name in WANT)]
R = {'re': re}
exec(compile(ast.Module(body=keep, type_ignores=[]), 'build_mechanical.py (rules)', 'exec'), R)
missing = WANT - set(R)
assert not missing, f'rules not found in build_mechanical.py: {missing}'
norm, first = R['norm'], R['first']
GEN_STOCK, GEN_MAINT = R['GEN_STOCK'], R['GEN_MAINT']

# 2025 spellings the 2026 rules do not cover. Tried first, then the 2026 rules. Same category names as 2026.
SERVICE_2025 = [  # (regex, item or None, category, purpose)
    (r'dust collector amc', 'Dust collector AMC (AZS and Jargal)', 'AMC', 'Annual maintenance contract (AMC)'),
    (r'ferrocare amc', 'Ferrocare AMC', 'AMC', 'Annual maintenance contract (AMC)'),
    (r'\d+ ?t crane (charges|transport)|crane transport', None, 'Crane/lift rental', 'Equipment hire (hydra / boom lift)'),
    (r'monitoring', None, 'Inspection and monitoring', 'Alignment, monitoring and inspection'),
    (r'balancing', None, 'Inspection and monitoring', 'Alignment, monitoring and inspection'),
    (r'pum service|pump service', None, 'Pump servicing', 'Pump servicing'),
    (r'certific', None, 'Testing/calibration', 'Testing and calibration'),
    (r'erection|shifting|refurbi|door work|moulding|core cutting|cooling tower cleaning', None, 'Fabrication and repair', 'Fabrication and repair work'),
]
SPARE_2025 = [  # (regex, category, subtype)
    (r'seal,? ?oil|gland rope|rope,gland', 'Seals, O-rings and Gaskets', 'Oil seals'),
    (r'insulation|tape,ceramic', 'Seals, O-rings and Gaskets', 'Gaskets and foam strips'),
    (r'^\d{4,5}[- ]|^\s*6\d{3}\b|beaing|\bt20\d', 'Bearings and Housings', 'Deep groove and self-aligning ball bearings'),
    (r'sleeve,? ?(adapter|h ?3)|sleeve,h', 'Bearings and Housings', 'Adapter sleeves'),
    (r'guide wheel|rope guide|guide,rope|pulley,compensat', 'Crane Parts', 'Crane wheels'),
    (r'circlip|key rod|u clamp|thimble|rope clamp|turnbuckle|earthing clamp', 'Fasteners', 'Bolts, nuts and washers'),
    (r'tap set|hack ?saw|chisel|allen key|vernier|socket combination|tool box|electrode holder|grinding wheel|emery|nozzle,cutting', 'Tools and Workshop Consumables', 'Hand and power tools'),
    (r'welding rod|welding inspection|joint inspection', 'Tools and Workshop Consumables', 'Welding electrodes and blankets'),
    (r'anchoring chemical|araldite|tape,double|hypochlorite|citric acid', 'Tools and Workshop Consumables', 'Cleaning agents and cotton waste'),
    (r'ms flat|square box|ms square', 'Steel and Fabrication Material', 'Plates, sheets and sections'),
    (r'frc-|pilot|3/2', 'Pneumatics', 'Solenoid valves, diaphragms and DCVs'),
    (r'cpvc|tube,10mm,ss', 'Pipes, Valves and Fittings', 'Pipes, bends and fittings'),
    (r'refrigerant|compressor oil|poe', 'Lubricants and Lube Systems', 'Compressor coolant'),
    (r'desiccant|paper,collector', 'Filters and Filtration', 'Filter elements, bags and strainers'),
    (r'pump,? ?0\.37|oil barrel pump', 'Pump Spares', 'Pumps and AODD kits'),
    (r'electrode clamp', 'Furnace Parts', 'Copper inserts and electrode clamps'),
    (r'\bnrv\b', 'Pipes, Valves and Fittings', 'Valves'),
    (r'rod end', 'Pneumatics', 'Pneumatic cylinders and mountings'),
    (r'sleeve,cn|johnson', 'Pump Spares', 'Pump shafts and sleeves'),
    (r'rope,nylon', 'Tools and Workshop Consumables', 'Hand and power tools'),
    (r'book|caster|castor|mirror|tiltbin|brush,nylon', 'Workplace and General Items', 'Racks, trolleys and general items'),
]

MACHINE_2025 = [  # tried before the 2026 machine rules; 2026 machine names only
    (r'\bcms\b', 'Plant-wide condition monitoring'),
    (r'dc duct|dust collector', 'Dust collectors'),
    (r'\brt\b.*elevator|elevator.*\brt\b', 'RN / RT elevators'),
    (r'tools ?& ?tackles|certificat', 'Measuring instruments and statutory tests'),
]

SERVICE_WORDS = (r'certific|balancing|refurbi|core cutting|cooling tower cleaning|charges?\b|servic|\bamc\b|man ?power|labou?r|\bworks?\b(?! ?book)|rental|\bhire\b|machining|fabricat|repair|reapir|'
                 r'painting|calibration|overhaul|refurbish|lagging|alignment|cms bill|improvement|testing|rectif|recondition|modification|'
                 r'erection|dismantl|installation|annual pr')


def spare_class(desc):
    """2025 spellings first, then the same steps as build_mechanical.py for a spare line."""
    s = first(SPARE_2025, desc)
    if s: return tuple(s)
    s = first(R['SPARE'], desc)
    if s and s[0] is None:  # a valve: which system is it?
        if re.search(r'proportional|check valve|dcv,rd', desc, I): s = ('Hydraulics', 'Hydraulic valves, motors and gauges')
        elif re.search(r'solenoid|5/2|3/2|valve,sol|dcv|pinch|angle seat|switch,ds|inline slide|flow control|no/off|pneu', desc, I): s = ('Pneumatics', 'Solenoid valves, diaphragms and DCVs')
        else: s = ('Pipes, Valves and Fittings', 'Valves')
    if not s: s = first(R['SPARE2'], desc)
    return tuple(s) if s else None


def service_class(desc, text):
    """2025 spellings first, then the same steps as build_mechanical.py for a service line: (item, category, purpose)."""
    s = first(SERVICE_2025, desc) or first(R['SERVICE'], desc)
    if s[1] == 'Other service': s = first(R['SERVICE'], text)
    fixed, cat, purpose = s
    item = fixed or desc
    fx = first(R['ITEM_FIX'], item)
    if fx and not fixed: item = fx[0]
    return item[0].upper() + item[1:], cat, purpose


tok = lambda s: {w for w in re.sub(r'[^a-z0-9]+', ' ', str(s or '').lower()).split() if len(w) > 1}


def main():
    d26 = json.load(open(OUT / 'data.json', encoding='utf-8'))
    exact = {}
    for x in d26:
        exact.setdefault(norm(x['description']).lower(), x)
    ref = [(tok(x['description']), x) for x in d26 if x['amount'] > 0]

    def match26(desc):
        k = norm(desc).lower()
        if k in exact: return 1.0, exact[k]
        t = tok(desc)
        if not t: return 0, None
        return max(((len(t & a) / len(t | a), x) for a, x in ref), key=lambda p: p[0], default=(0, None))

    wb = openpyxl.load_workbook(SRC, read_only=True, data_only=True)
    rows = list(wb.worksheets[0].iter_rows(values_only=True))
    ix = {k: i for i, k in enumerate(rows[0])}
    g = lambda r, k: r[ix[k]]
    out, general, matched, unclassified = [], 0, 0, collections.Counter()
    for r in rows[1:]:
        if not any(v is not None for v in r): continue
        amount = round(float(g(r, 'Val.in rep.cur.') or 0), 2)
        desc = norm(g(r, 'Purchase order text'))
        name = norm(g(r, 'Name'))
        vendor = norm(g(r, 'Vendor Name')) or 'Accounting adjustment (no vendor)'
        month = int(re.sub(r'\D', '', str(g(r, 'Key (CE Ref + Month)'))))
        text = f'{desc} | {name}'
        sim, m26 = match26(desc)

        if m26 is not None and sim >= 0.75:   # the same item / job as a 2026 line: line up with it
            matched += 1
            typ, cat, sub, purpose, mission = m26['type'], m26['category'], m26['subtype'], m26['purpose'], m26['mission']
            item = m26['item']
            if cat in ('Billing Adjustments', 'Billing adjustment'):   # a 2026 price-difference line is not a category for 2025
                typ = 'Spare' if typ == 'Spare' else 'Service'
                if typ == 'Spare':
                    cat, sub = spare_class(desc) or ('Workplace and General Items', 'Workplace, trolley and general items')
                    purpose, item = R['SPARE_PURPOSE'][cat], desc
                else:
                    item, cat, purpose = service_class(desc, text); sub = ''
        else:
            typ = 'Service' if re.search(SERVICE_WORDS, desc, I) else 'Spare'
            if typ == 'Spare':
                s = spare_class(desc)
                if not s:
                    unclassified[desc] += 1
                    s = ('Workplace and General Items', 'Workplace, trolley and general items')
                cat, sub = s
                purpose, item = R['SPARE_PURPOSE'][cat], desc
            else:
                item, cat, purpose = service_class(desc, text)
                sub = ''
            m = first(MACHINE_2025, text) or first(R['MACHINE'], text)
            mission = m[0] if m else None
            if mission is None and m26 is not None and sim >= 0.6 and not m26['mission'].startswith('General'):
                mission = m26['mission']          # nearly the same part as a 2026 line: same machine
            if mission is None:
                mission = GEN_STOCK if typ == 'Spare' else GEN_MAINT
        if mission in (GEN_STOCK, GEN_MAINT):
            mission = GEN_STOCK if typ == 'Spare' else GEN_MAINT
            general += 1

        out.append({
            'date': f'2025-{month:02d}', 'docDate': '', 'lagDays': 0, 'month': month, 'doc': int(g(r, 'Ref. document number') or 0),
            'vendor': vendor, 'description': desc or name, 'item': item, 'machineInFile': '', 'mission': mission, 'purpose': purpose,
            'purposeInFile': '', 'quantity': 0, 'unit': '', 'amount': amount, 'type': typ, 'category': cat, 'subtype': sub,
            'verifiedOnline': 'Name-based rule' if typ == 'Spare' else '', 'realQty': 0, 'realQtyAmount': 0,
            'isReturn': 1 if amount < 0 else 0, 'isPurchase': 1 if amount > 0 else 0, 'firstTimeItemInDoc': 0, 'firstTimeCategoryInDoc': 0,
            'nature': 'One-time' if 'one time' in str(g(r, 'Exp Nature')).lower() else 'Regular',
        })

    out.sort(key=lambda o: (o['month'], o['doc']))
    seen_i, seen_c = set(), set()
    for o in out:
        if not o['isPurchase']: continue
        ki, kc = (o['doc'], o['item']), (o['doc'], o['category'])
        if ki not in seen_i: seen_i.add(ki); o['firstTimeItemInDoc'] = 1
        if kc not in seen_c: seen_c.add(kc); o['firstTimeCategoryInDoc'] = 1
    json.dump(out, open(OUT / 'data2025.json', 'w', encoding='utf-8'), ensure_ascii=False)

    # ---------- Jan-Oct 2025 vs Jan-Oct 2026 (same months only) -> plan.json ----------
    s = lambda xs: round(sum(x['amount'] for x in xs), 2)
    j25 = [x for x in out if x['month'] <= 10]
    j26 = [x for x in d26 if x['month'] <= 10]
    like = {'total25': s(j25), 'total26': s(j26),
            'svc25': s([x for x in j25 if x['type'] == 'Service']), 'svc26': s([x for x in j26 if x['type'] == 'Service']),
            'spr25': s([x for x in j25 if x['type'] == 'Spare']), 'spr26': s([x for x in j26 if x['type'] == 'Spare']),
            'onetime25': s([x for x in j25 if x['nature'] == 'One-time']), 'onetime26': s([x for x in j26 if x['nature'] == 'One-time'])}

    def cats(typ, n=10):
        c = collections.defaultdict(lambda: [0.0, 0.0])
        for x in j25:
            if x['type'] == typ: c[x['category']][0] += x['amount']
        for x in j26:
            if x['type'] == typ: c[x['category']][1] += x['amount']
        top = sorted(c.items(), key=lambda kv: -max(kv[1]))
        return [{'name': k, 'y25': round(a, 2), 'y26': round(b, 2)} for k, (a, b) in top[:n] if k not in ('Billing adjustment', 'Billing Adjustments')]

    plan = json.load(open(OUT / 'plan.json', encoding='utf-8'))
    plan['like'], plan['svcCat'], plan['sprCat'] = like, cats('Service'), cats('Spare')
    json.dump(plan, open(OUT / 'plan.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

    # ---------- report ----------
    print(f"2025 rows {len(out)}  total {s(out):,.0f}  Jan-Oct {like['total25']:,.0f}  (2026 Jan-Oct {like['total26']:,.0f})")
    print(f"  service Jan-Oct {like['svc25']:,.0f} vs {like['svc26']:,.0f}   spare {like['spr25']:,.0f} vs {like['spr26']:,.0f}   one-time {like['onetime25']:,.0f} vs {like['onetime26']:,.0f}")
    print(f'  lined up with a 2026 line: {matched}   general machine: {general}')
    for k in ('type', 'category', 'mission'):
        c = collections.Counter()
        for o in out: c[o[k]] += o['amount']
        print(f'\n== {k}'); [print(f'  {v:12,.0f}  {n}') for n, v in c.most_common(25)]
    print('\nUNCLASSIFIED spares', sum(unclassified.values())); [print('  ', u, n) for u, n in unclassified.most_common()]


if __name__ == '__main__':
    main()
