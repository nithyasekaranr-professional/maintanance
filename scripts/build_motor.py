"""
Build src/motor/data.json from "Motor service report 2020-2026.xlsx" (sheets 2024, 2025, 2026).

Usage:  python scripts/build_motor.py "../motor service/Motor service report 2020-2026.xlsx"

The register is typed by hand, so the script cleans it:
  * month  = the month block the line sits in (the register's own month header; its "Total" row is used to check us)
  * dates  = Excel turned many dd.mm dates into mm.dd; the month / day is swapped back using the month block
             (sending date) and "must be after sending date, nearest" (receiving date). Typo years are fixed.
  * amount = number; "Mech paid" / blank = not billed here (null); "NIL" / 0 = no charge (0)
  * vendor, motor type, machine area, kW, fault type are normalised with rules (see below)
"""
import json, re, sys, datetime as dt
from pathlib import Path
import openpyxl

SRC = Path(sys.argv[1] if len(sys.argv) > 1 else '../motor service/Motor service report 2020-2026.xlsx')
OUT = Path(__file__).resolve().parent.parent / 'src' / 'motor' / 'data.json'
YEARS = [2024, 2025, 2026]


# ---------------------------------------------------------------- dates
def parse_text_date(s, ref_year):
    """'07.12.23' '5.07.2025' '16/062025' '29.1124' '10/10/12026' -> date or None"""
    s = str(s).strip().rstrip('.').replace(' ', '')
    m = re.match(r'^(\d{1,2})[./-](\d{1,2})[./-]?(\d{2,5})$', s)
    if not m:
        return None
    d, mo, y = int(m[1]), int(m[2]), m[3]
    y = int(y[-4:]) if len(y) == 5 else (2000 + int(y) if len(y) == 2 else int(y))
    try:
        return dt.date(y, mo, d)
    except ValueError:
        return None


def candidates(v, ref_year):
    """every possible date a cell can mean: as read, and day/month swapped"""
    if isinstance(v, dt.datetime):
        v = v.date()
    if isinstance(v, dt.date):
        out = [v]
        if v.day <= 12:
            try:
                out.append(dt.date(v.year, v.day, v.month))
            except ValueError:
                pass
        return out
    if v is None:
        return []
    d = parse_text_date(v, ref_year)
    return [d] if d else []


def pick_sent(v, year, month):
    c = candidates(v, year)
    for d in c:
        if d.month == month:                       # sits in this month block
            return d
    # sent late last month (e.g. 07.12.23 booked in Jan-24) - keep the one closest before the block
    best = None
    for d in c:
        gap = (dt.date(year, month, 1) - d).days
        if 0 <= gap <= 60 and (best is None or gap < best[0]):
            best = (gap, d)
    return best[1] if best else None


def pick_received(v, sent, year):
    if sent is None:
        return None
    best = None
    for d in candidates(v, year):
        # typo years (27/5/2027, 2028 ...) -> same year as the sending date
        if d.year > sent.year + 1 or (d.year > sent.year and d.month > sent.month and d.year - sent.year >= 1 and (d - sent).days > 300):
            try:
                d = d.replace(year=sent.year)
            except ValueError:
                continue
        gap = (d - sent).days
        if 0 <= gap <= 220 and (best is None or gap < best[0]):
            best = (gap, d)
    return best[1] if best else None


# ---------------------------------------------------------------- vocabularies
def vendor_of(s):
    t = (s or '').lower()
    for k, n in [('current', 'Current Electro Mech'), ('spark', 'Spark Rewinding'), ('vinenergy', 'Vinenergy Electric'),
                 ('senthur', 'Senthur Rewinding'), ('lkm', 'LKM Electrical'), ('brayan', 'Brayan Engineering'),
                 ('intellect', 'Intellect Aqua')]:
        if k in t:
            return n
    return (s or 'Not stated').strip().title()


def kw_of(*texts):
    t = ' '.join(x for x in texts if x).lower().replace('\n', ' ')
    num = r'(\d*\.?\d+)'
    for pat, mul in [(r'kw\s*:\s*' + num, 1), (r'kw\s*/\s*hp\s*[-:]?\s*' + num, 1), (num + r'\s*kw', 1),
                     (r'hp\s*[:=]\s*' + num, .746), (num + r'\s*hp', .746), (num + r'\s*w\b', .001)]:
        m = re.search(pat, t)
        if m:
            v = float(m[1]) * mul
            if 0 < v <= 200:
                return round(v, 2)
    return None


def motor_type_of(motor, machine):
    t = f'{motor} {machine}'.lower()
    for name, rx in [
        ('Fan', r'fan'),
        ('Pump', r'pump|filter press|sludge|wassmer'),
        ('Vibro / feeder', r'vibro|feeder|scalper'),
        ('Crane / trolley / travel', r'trolley|carriage|crane|hoist|\bct motor|\blt |monorail|up/down|tram|brake motor'),
        ('Elevator / conveyor', r'elevator|conveyor'),
        ('Blower / compressor', r'blower|compressor'),
        ('Spindle / chuck / table', r'chuck|spindle|table|dc motor|drilling|thiknesss|planner'),
        ('Gearbox / HVLS', r'hvls|gear'),
    ]:
        if re.search(rx, t):
            return name
    return 'Other'


def area_of(machine, motor):
    t = f'{machine} {motor}'.lower()
    for name, rx in [
        ('Fans (wall / pedestal / exhaust)', r'\bfan\b|fan$|pedestal|exhaust'),
        ('Finishing: VRSG / VBS / VTH', r'vrsg|vbs|vth|finishing|\bbg ?#|\beg ?#|edge|markal|readial|radial|workshop'),
        ('Jargal line', r'jargal'),
        ('RT / RN sand plant', r'^rt\b|^rn\b|\brt\b|\brn\b|sand'),
        ('STP / water / effluent', r'stp|submersib|wtp|sludge|wassmer|aaqms|filter press|dosing'),
        ('Furnace and cranes', r'furnace|crane|azs|annealing|monorail|trafo'),
        ('Alumina topping', r'alumina'),
    ]:
        if re.search(rx, t):
            return name
    return 'Other shops and utilities'


def fault_of(problem, work):
    t = f'{problem or ""} {work or ""}'.lower()
    if re.search(r'space heater', t):
        return 'Accessory / heater'
    wind = re.search(r'wind|rewind|rewnd|short circ', t)
    bear = re.search(r'bearing|bearng', t)
    if wind and bear:
        return 'Winding + bearing'
    if wind:
        return 'Winding failure'
    if bear:
        return 'Bearing failure'
    if re.search(r'shaft|key|bed|cover|flange|wornout|worn out|play|leaf|damage|broken|cut', t):
        return 'Shaft / body damage'
    if re.search(r'seal|water|oil entry|oil seal', t):
        return 'Seal / water entry'
    if re.search(r'trip|overload|load|board|gear|brake|speed|alaign|alig', t):
        return 'Electrical / gear / brake'
    if re.search(r'overhaul|over hail|servic|noise|sound', t):
        return 'Overhaul / servicing'
    return 'Not stated'


def num(v):
    if isinstance(v, (int, float)):
        return float(v)
    if isinstance(v, str):
        try:
            return float(v.replace(',', '').strip())
        except ValueError:
            return None
    return None


# ---------------------------------------------------------------- read
wb = openpyxl.load_workbook(SRC, data_only=True)
rows, checks = [], []
for year in YEARS:
    ws = wb[str(year)]
    hdr = [re.sub(r'\s+', ' ', str(c.value or '')).strip().lower() for c in ws[2]]
    col = lambda *names: next((i for i, h in enumerate(hdr) if any(n in h for n in names)), None)
    C = dict(machine=col('machine name'), motor=col('motor name'), plate=col('name plate'), problem=col('problem'),
             sent=col('sending'), to=col('send to'), recv=col('receiving'), gate=col('gate'), jc=col('jc'),
             amt=col('amount'), rem=col('remarks'), inv=col('invoice'))
    # the register has no 'invoice status' header in 2024 (the extra column holds nothing there)
    month, month_sum, got, prev = None, 0, {}, None
    stated = {}

    def close_month():
        if month is not None:
            got[month] = month_sum

    for r in ws.iter_rows(min_row=3, values_only=True):
        cells = list(r)
        first = cells[0]
        others = [c for c in cells[1:] if c is not None]
        if isinstance(first, (dt.datetime, dt.date)) and not others:     # month header
            close_month()
            month, month_sum = first.month, 0
            continue
        if 'Total' in [str(c).strip() for c in cells if c is not None]:     # month total row
            t = [c for c in cells if isinstance(c, (int, float))]
            if month is not None and t:
                stated[month] = float(t[-1])
            continue
        if month is None:
            continue
        g = lambda k: (cells[C[k]] if C[k] is not None and C[k] < len(cells) else None)
        machine, motor = (g('machine') or ''), (g('motor') or '')
        if not str(motor).strip() and not str(machine).strip():
            continue
        if first is None and g('amt') is None and not g('jc'):
            continue
        machine, motor = re.sub(r'\s+', ' ', str(machine)).strip(), re.sub(r'\s+', ' ', str(motor)).strip()
        raw_amt = g('amt')
        amt = num(raw_amt)
        note = None
        if isinstance(raw_amt, str) and amt is None:
            note = 'Paid by Mechanical' if 'mech' in raw_amt.lower() else ('No charge' if raw_amt.strip().lower() in ('nil', '-') else raw_amt.strip())
            amt = 0.0 if note == 'No charge' else None
        remarks = str(g('rem') or '').strip()
        work = str(g('inv') or '').strip() if C['inv'] is not None else ''
        if year == 2024:                       # 2024 has no work-done column
            work = ''
        problem = re.sub(r'\s+', ' ', str(g('problem') or '')).strip()
        text = f'{remarks} {work} {problem}'.lower()
        sent = pick_sent(g('sent'), year, month)
        recv = pick_received(g('recv'), sent, year)
        cont = first is None and sent is None and prev is not None     # sub-row of the job above (same gate pass)
        if cont:
            sent = dt.date.fromisoformat(prev['sent']) if prev['sent'] else None
            recv = dt.date.fromisoformat(prev['received']) if prev['received'] else None
        if re.search(r"progress", text) or (g('recv') is None and amt is None and year == 2026 and month == 11):
            status = 'In progress'
        elif re.search(r"could ?n.?t|can.?t|not ready|not solved|couldn", text):
            status = 'Could not be repaired'
        else:
            status = 'Received'
        plate = str(g('plate') or '')
        lead = (recv - sent).days if sent and recv else None
        row = dict(
            year=year, month=month, machine=machine or '(not named)', motor=motor or '(not named)',
            plate=re.sub(r'\s+', ' ', plate).strip(), area=area_of(machine, motor), type=motor_type_of(motor, machine), kw=kw_of(plate, motor),
            problem=problem or 'Not stated', fault=fault_of(problem, work), work=work,
            vendor=prev['vendor'] if cont else vendor_of(str(g('to') or '')), sent=sent.isoformat() if sent else None,
            received=recv.isoformat() if recv else None, lead=lead,
            gate=str(g('gate') or '').strip(), jc=re.sub(r'\s+', ' ', str(g('jc') or '')).strip(),
            amount=amt, note=note, status=status,
            reservice=bool(re.search(r're-? ?servic|reservic', text)),
        )
        if cont:
            row['problem'] = prev['problem']; row['fault'] = prev['fault']; row['gate'] = prev['gate']; row['lead'] = prev['lead']
        month_sum += amt or 0
        rows.append(row)
        prev = row
    close_month()
    for m in sorted(got):
        checks.append((year, m, got[m], stated.get(m)))

# ---------------------------------------------------------------- report
print('rows', len(rows), {y: sum(1 for r in rows if r['year'] == y) for y in YEARS})
bad = [(y, m, g, s) for y, m, g, s in checks if s is not None and round(g) != round(s)]
print('months checked against the register totals:', len(checks), '| mismatches:', len(bad))
for b in bad:
    print('   MISMATCH', b)
for y in YEARS:
    print(y, 'total Rs', round(sum(r['amount'] or 0 for r in rows if r['year'] == y)))
OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(json.dumps(rows, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print('written', OUT, OUT.stat().st_size, 'bytes')
