"""Motor service register vs SAP cost lines (Electrical + Mechanical files) -> src/motor/recon.json

Shown in the app when a vendor is opened on the Motor service > Vendors page.
Run from the maintenance-insights folder:  python scripts/build_recon.py

How the check works
  SAP bills = the cost lines of the same vendors in the Electrical and Mechanical data (2025 + 2026), grouped by SAP document.
  A register line is matched to a bill when the vendor is the same, the amount is the same (within Rs 1) and the bill date is
  from 10 days before to 7 months after the sending date. Matching is 1 line : 1 bill, several lines : 1 bill (billed together)
  or 1 line : several bills (paid in parts).
"""
import collections, datetime as dt, itertools, json, os, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SRC = os.path.join(ROOT, 'src')
J = lambda p: json.load(open(os.path.join(SRC, p), encoding='utf-8'))
SAP_END = dt.date(2026, 10, 31)   # the SAP files end on 30-Oct-2026
SAP_START = dt.date(2025, 1, 1)

FAM = [('CURRENT ELECTRO', 'Current Electro Mech'), ('VINENERGY', 'Vinenergy Electric'), ('SENTHUR', 'Senthur Rewinding'),
       ('LKM', 'LKM Electrical'), ('BRAYAN', 'Brayan Engineering'), ('INTELLECT', 'Intellect Aqua'), ('SPARK REWIND', 'Spark Rewinding')]
def fam(v):
    u = v.upper()
    for k, n in FAM:
        if k in u: return n
    return None

# ---------- SAP bills of the motor vendors ----------
sap = []
for path, src, yr in [('departments/electrical/data2025.json', 'Elec', 2025), ('departments/electrical/data.json', 'Elec', 2026),
                      ('departments/mechanical/data2025.json', 'Mech', 2025), ('departments/mechanical/data.json', 'Mech', 2026)]:
    g = collections.defaultdict(list)
    for r in J(path):
        f = fam(r['vendor'])
        if f: g[(f, r['doc'])].append(r)
    for (f, doc), rs in g.items():
        d = rs[0]['docDate'] or rs[0]['date']
        date = dt.date.fromisoformat(d) if len(d) == 10 else dt.date(int(d[:4]), int(d[5:7]), 15)
        sap.append(dict(id=f'{src[0]}{doc}', src=src, vendor=f, doc=str(doc), date=date, exact=len(d) == 10,
                        amount=round(sum(x['amount'] for x in rs), 2), desc='; '.join(sorted({x['description'] for x in rs}))[:160],
                        category=rs[0]['category'], match=None))

# ---------- register lines ----------
jobs = J('motor/data.json')
reg = []
for i, j in enumerate(jobs):
    if not j['amount'] or j['amount'] <= 0: continue
    sent = dt.date.fromisoformat(j['sent']) if j['sent'] else dt.date(j['year'], j['month'], 15)
    reg.append(dict(id=i, vendor=j['vendor'], sent=sent, amount=round(j['amount'], 2), status=j['status'], match=None))

def ok_time(r, s, back=10, fwd=210): return -back <= (s['date'] - r['sent']).days <= fwd
TOL = 1.0
for s in sorted(sap, key=lambda x: x['date']):                         # 1 line : 1 bill
    c = [r for r in reg if r['match'] is None and r['vendor'] == s['vendor'] and abs(r['amount'] - s['amount']) <= TOL and ok_time(r, s)]
    if c:
        r = min(c, key=lambda r: abs((s['date'] - r['sent']).days - 20)); r['match'] = [s['id']]; s['match'] = [r['id']]
for s in sorted(sap, key=lambda x: x['date']):                         # several lines : 1 bill
    if s['match']: continue
    c = sorted([r for r in reg if r['match'] is None and r['vendor'] == s['vendor'] and ok_time(r, s)], key=lambda r: abs((s['date'] - r['sent']).days))[:14]
    hit = next((k for n in (2, 3, 4, 5) for k in itertools.combinations(c, n) if abs(sum(r['amount'] for r in k) - s['amount']) <= TOL), None)
    if hit:
        for r in hit: r['match'] = [s['id']]
        s['match'] = [r['id'] for r in hit]
for r in sorted(reg, key=lambda x: x['sent']):                         # 1 line : several bills
    if r['match']: continue
    c = sorted([s for s in sap if s['match'] is None and s['vendor'] == r['vendor'] and ok_time(r, s)], key=lambda s: abs((s['date'] - r['sent']).days))[:12]
    for n in (2, 3):
        hit = next((k for k in itertools.combinations(c, n) if abs(sum(s['amount'] for s in k) - r['amount']) <= TOL), None)
        if hit:
            r['match'] = [s['id'] for s in hit]
            for s in hit: s['match'] = [r['id']]
            break

S = {s['id']: s for s in sap}
R = {r['id']: r for r in reg}

# ---------- decisions checked by hand (see the report) ----------
# register line without an amount, paid from Mechanical -> the Mechanical "cutter pump servicing" bill
mech_paid = [i for i, j in enumerate(jobs) if j['note'] == 'Paid by Mechanical']
for s in sap:
    if s['match']: s['kind'] = 'matched'
    elif s['vendor'] == 'Brayan Engineering': s['kind'] = 'other'; s['why'] = 'HVLS fan AMC / geared motors - not a motor service line'
    elif s['category'] == 'Machine overhaul': s['kind'] = 'other'; s['why'] = 'VRSG 12 spindle overhaul - machine work'
    elif s['category'] == 'Inspection and monitoring': s['kind'] = 'other'; s['why'] = 'Blower balancing - machine work'
    elif s['vendor'] == 'Intellect Aqua': s['kind'] = 'other'; s['why'] = 'WTP spares'
    elif s['src'] == 'Mech' and 'cutter pump' in s['desc'].lower() and mech_paid:
        s['kind'] = 'matched'; s['match'] = [mech_paid[0]]
    elif abs(s['amount'] - 16095) < 1: s['kind'] = 'probable'; s['why'] = 'Probably the Dec-2024 sludge pump: register has Rs 13,689'
    else: s['kind'] = 'extra'; s['why'] = 'Motor service bill with no job in the register'

out_jobs = {}
for i, j in enumerate(jobs):
    r = R.get(i)
    if i in mech_paid:
        b = [s['id'] for s in sap if s['match'] == [i]]
        out_jobs[i] = dict(r='ok', bills=b); continue
    if not r: continue
    if r['match']: res = 'ok'
    elif abs(r['amount'] - 13689) < 1: res = 'diff'
    elif r['sent'] < dt.date(2024, 11, 1) or r['vendor'] == 'Spark Rewinding': res = 'pre'
    elif r['status'] == 'In progress' or r['sent'] >= dt.date(2026, 9, 1): res = 'wait'
    else: res = 'missing'
    bills = r['match'] or ([s['id'] for s in sap if s['kind'] == 'probable'] if res == 'diff' else [])
    out_jobs[i] = dict(r=res, bills=bills)

bills = [dict(id=s['id'], vendor=s['vendor'], src=s['src'], doc=s['doc'], date=s['date'].isoformat() if s['exact'] else s['date'].isoformat()[:7],
              amount=s['amount'], desc=s['desc'], kind=s['kind'], why=s.get('why', ''), jobs=[x for x in (s['match'] or []) if isinstance(x, int)])
         for s in sorted(sap, key=lambda x: x['date'])]
# lines of a "diff" job point to a bill that is not matched: link back
for b in bills:
    if b['kind'] == 'probable': b['jobs'] = [i for i, o in out_jobs.items() if o['r'] == 'diff']

json.dump(dict(sapFrom=SAP_START.isoformat(), sapEnd=SAP_END.isoformat(), jobs={str(k): v for k, v in out_jobs.items()}, bills=bills),
          open(os.path.join(SRC, 'motor', 'recon.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

# ---------- print a check ----------
print('jobs', collections.Counter(o['r'] for o in out_jobs.values()), 'bills', collections.Counter(b['kind'] for b in bills))
for v in sorted({j['vendor'] for j in jobs}):
    rg = [(i, o) for i, o in out_jobs.items() if jobs[i]['vendor'] == v and o['r'] != 'pre']
    sp = [b for b in bills if b['vendor'] == v and b['kind'] != 'other']
    print(f"{v:22} reg {round(sum(jobs[i]['amount'] or 0 for i, o in rg)):>8,}  SAP elec {round(sum(b['amount'] for b in sp if b['src'] == 'Elec')):>8,} mech {round(sum(b['amount'] for b in sp if b['src'] == 'Mech')):>8,}")
