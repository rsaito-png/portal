"""レオ（児童発達支援・放課後等デイサービス）サービス提供実績記録票。
既存の国様式スプレッドシート（共有ドライブ「サービス提供実績記録表/令和８年/サービス提供実績記録R8年9月」）を
テンプレートとして使い、対象月のポータルデータ（leo_jisseki＋leo_nikki＋leo_day_flags＋保護者確認）を流し込む。"""
import datetime, os
from copy import copy
import openpyxl
from openpyxl.utils import column_index_from_string as CI
from xl import zen, era_label, DOW

FIRST = 12  # 明細の最初の行

def safe_title(name):
    return str(name).replace(' ', '').replace('　', '')[:28]

def top_left(ws, coord):
    for m in ws.merged_cells.ranges:
        if coord in m:
            return ws.cell(row=m.min_row, column=m.min_col)
    return ws[coord]

def setv(ws, coord, value):
    top_left(ws, coord).value = value

def find_total_row(ws):
    for r in range(FIRST, 80):
        if str(ws.cell(row=r, column=1).value or '').strip() == '合計':
            return r
    return None

def t(v):
    if not v: return None
    s = str(v)[:5]
    h, m = s.split(':')
    return datetime.time(int(h), int(m))

def jst_date(ts):
    if not ts: return None
    return datetime.datetime.fromisoformat(str(ts).replace('Z', '+00:00')).astimezone(datetime.timezone(datetime.timedelta(hours=9))).date()

def month_cell(ws):
    """テンプレート本来の「◯月分」セルを探す。児発の一部シートは C1 結合、ほかは A1 結合。
    結合範囲の左上のセルを返す。"""
    for c in ws[1]:
        if isinstance(c.value, str) and '月分' in c.value:
            return c
    return top_left(ws, 'A1')

def fix_header(ws, ym):
    """1行目の見出しを対象月に直す：本来の月分セルに対象月を書き、テンプレート（9月分）の「確認日：…」を消す。"""
    month_cell(ws).value = era_label(ym)
    for c in ws[1]:
        if isinstance(c.value, str) and c.value.strip().startswith('確認日'):
            c.value = None

def build(ym, out, template, api):
    a = f'{ym}-01'
    y, m = map(int, ym.split('-'))
    b = datetime.date(y + (m == 12), m % 12 + 1, 1).isoformat()
    rows = api(f'leo_jisseki?day=gte.{a}&day=lt.{b}&select=day,child,status,start_time,end_time&order=child,day')
    nikki = {(n['day'], n['child']): n for n in api(f'leo_nikki?day=gte.{a}&day=lt.{b}&select=day,child,pick_car,drop_car,meal,snack')}
    flags = {(f['day'], f['child']): f for f in api(f'leo_day_flags?day=gte.{a}&day=lt.{b}&select=day,child,absent_support,kosodate')}
    kids = {k['name']: k for k in api('leo_children?select=name,kind,jukyusha_no,contract_days')}
    conf = {}
    for l in api(f'leo_confirm_links?month=eq.{ym}&select=child,token'):
        conf[l['child']] = l['token']
    confs = {}
    if conf:
        toks = ','.join('"%s"' % x for x in conf.values())
        bytok = {c['token']: c for c in api(f'leo_confirmations?token=in.({toks})&select=token,confirm,submitted_at')}
        for child, tok in conf.items():
            if tok in bytok: confs[child] = bytok[tok]

    wb = openpyxl.load_workbook(template)
    by_child = {}
    for r in rows:
        by_child.setdefault(r['child'], []).append(r)
    report = []
    # テンプレートのシート名 → 児童名
    sheet_child = {}
    for ws in wb.worksheets:
        nm = str(ws['AA2'].value or '').replace('\u3000', ' ').strip()
        sheet_child[ws.title] = nm
    for ws in list(wb.worksheets):
        child = sheet_child[ws.title]
        recs = by_child.get(child, [])
        if not recs:
            wb.remove(ws)
            report.append(dict(child=child, sheet='削除（この月の記録なし）'))
            continue
        total_row = find_total_row(ws)
        slots = total_row - FIRST
        if len(recs) > slots:
            report.append(dict(child=child, error=f'明細行が足りない {len(recs)}>{slots}'))
            continue
        # 見出し
        fix_header(ws, ym)
        k = kids.get(child) or {}
        jn = str(k.get('jukyusha_no') or '').rjust(10)[-10:]
        for i, col in enumerate(['G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P']):
            ws[f'{col}2'].value = jn[i] if k.get('jukyusha_no') else None
        if k.get('contract_days'):
            setv(ws, 'G4', f'\u3000{zen(k["contract_days"])}日/月')
        # 明細クリア
        cols = ['A', 'D', 'G', 'M', 'Q', 'U', 'X', 'AA', 'AF', 'AK', 'AO', 'AS', 'AX']
        for r in range(FIRST, total_row):
            for c in cols:
                setv(ws, f'{c}{r}', None)
        pick = drop = absent = 0
        for i, r0 in enumerate(recs):
            r = FIRST + i
            d = datetime.date.fromisoformat(r0['day'])
            setv(ws, f'A{r}', zen(d.day)); setv(ws, f'D{r}', DOW[d.weekday()])
            n = nikki.get((r0['day'], child)) or {}
            f = flags.get((r0['day'], child)) or {}
            if r0.get('status') == '欠席':
                setv(ws, f'G{r}', '欠席' + ('（欠席時対応加算）' if f.get('absent_support') else ''))
                absent += 1
            else:
                setv(ws, f'M{r}', t(r0.get('start_time'))); setv(ws, f'Q{r}', t(r0.get('end_time')))
                if n.get('pick_car'): setv(ws, f'U{r}', '◯'); pick += 1
                if n.get('drop_car'): setv(ws, f'X{r}', '◯'); drop += 1
        # 保護者確認（月1回・確認リンク）
        c = confs.get(child)
        if c:
            dd = jst_date(c.get('submitted_at'))
            setv(ws, f'AS{FIRST}', f"確認済\n{dd.month}/{dd.day}" if dd else '確認済')
        # 合計（送迎）
        setv(ws, f'U{total_row}', f'{pick + drop} 回' if (pick + drop) else '回')
        report.append(dict(child=child, days=len(recs), absent=absent, pick=pick, drop=drop, confirmed=bool(c)))
    missing = [c for c in by_child if c not in sheet_child.values()]
    for c in missing:
        k = kids.get(c) or {}
        # 同じサービス種別のシートを複製して、名前と番号を差し替える
        src = None
        for ws in wb.worksheets:
            title = str(ws['V1'].value or '')
            if (k.get('kind') == '児発' and '児童発達支援' in title) or (k.get('kind') == '放デイ' and '放課後等デイ' in title):
                src = ws; break
        if src is None:
            report.append(dict(child=c, sheet='テンプレートに同じ種別のシートがない')); continue
        ws = wb.copy_worksheet(src)
        ws.title = safe_title(c)
        fix_header(ws, ym)
        setv(ws, 'AA2', c.replace(' ', '　'))
        jn = str(k.get('jukyusha_no') or '').rjust(10)[-10:]
        for i, col in enumerate(['G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P']):
            ws[f'{col}2'].value = jn[i] if k.get('jukyusha_no') else None
        if k.get('contract_days'):
            setv(ws, 'G4', f'　{zen(k["contract_days"])}日/月')
        total_row = find_total_row(ws)
        for r in range(FIRST, total_row):
            for cc in ['A', 'D', 'G', 'M', 'Q', 'U', 'X', 'AA', 'AF', 'AK', 'AO', 'AS', 'AX']:
                setv(ws, f'{cc}{r}', None)
        pick = drop = absent = 0
        for i, r0 in enumerate(by_child[c]):
            r = FIRST + i
            d = datetime.date.fromisoformat(r0['day'])
            setv(ws, f'A{r}', zen(d.day)); setv(ws, f'D{r}', DOW[d.weekday()])
            n = nikki.get((r0['day'], c)) or {}
            f = flags.get((r0['day'], c)) or {}
            if r0.get('status') == '欠席':
                setv(ws, f'G{r}', '欠席' + ('（欠席時対応加算）' if f.get('absent_support') else '')); absent += 1
            else:
                setv(ws, f'M{r}', t(r0.get('start_time'))); setv(ws, f'Q{r}', t(r0.get('end_time')))
                if n.get('pick_car'): setv(ws, f'U{r}', '◯'); pick += 1
                if n.get('drop_car'): setv(ws, f'X{r}', '◯'); drop += 1
        cf = confs.get(c)
        if cf:
            dd = jst_date(cf.get('submitted_at'))
            setv(ws, f'AS{FIRST}', f"確認済\n{dd.month}/{dd.day}" if dd else '確認済')
        setv(ws, f'U{total_row}', f'{pick + drop} 回' if (pick + drop) else '回')
        report.append(dict(child=c, sheet='複製して追加', days=len(by_child[c]), absent=absent, pick=pick, drop=drop, confirmed=bool(cf)))
    # テンプレートには様式の外（BK列以降・46行目以降）に空の書式が残っていて、印刷すると白紙ページになる。印刷範囲を様式だけにする。
    for ws in wb.worksheets:
        ws.print_area = 'A1:BJ45'
        ws.page_setup.fitToWidth = 1; ws.page_setup.fitToHeight = 1
        ws.sheet_properties.pageSetUpPr.fitToPage = True
        for k in list(ws.row_dimensions.keys()):
            if k > 45:
                del ws.row_dimensions[k]
    fn = os.path.join(out, f'レオ_サービス提供実績記録票_R{y - 2018}.{m}.xlsx')
    wb.save(fn)
    return dict(file=fn, children=report)
