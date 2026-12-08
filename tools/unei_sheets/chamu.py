"""茶夢（生活介護）サービス提供実績記録票。レオの国様式テンプレートの見出し部分を使い、生活介護の列に組み替える。
データ：chamu_service_records（実績1件ごと。署名は signature_data）。"""
import datetime, os
import openpyxl
from xl import zen, DOW

FIRST = 12

def setv(ws, coord, value):
    for m in ws.merged_cells.ranges:
        if coord in m:
            ws.cell(row=m.min_row, column=m.min_col).value = value
            return
    ws[coord].value = value

def build(ym, out, template, api):
    y, m = map(int, ym.split('-'))
    a = f'{ym}-01'
    b = datetime.date(y + (m == 12), m % 12 + 1, 1).isoformat()
    recs = api(f'chamu_service_records?service_date=gte.{a}&service_date=lt.{b}&select=user_id,service_date,start_time,end_time,transport,meal,signed_at,signature_data&order=service_date')
    users = {u['id']: u for u in api('chamu_users?select=id,name,recipient_no,contract_days')}
    office = api('chamu_billing_settings?select=office_no,office_name&limit=1')
    office_no = office[0]['office_no'] if office else ''
    src = openpyxl.load_workbook(template)
    # 書式の元にするシート：放課後等デイサービスの様式（シート名は児童名なので、シート名ではなく V1 の様式名で選ぶ）
    base = next((w for w in src.worksheets if '放課後等デイサービス' in str(w['V1'].value or '')), None)
    if base is None:
        raise SystemExit('テンプレートに放課後等デイサービスの様式のシートがありません')
    wb = openpyxl.Workbook(); wb.remove(wb.active)
    by = {}
    for r in recs:
        by.setdefault(r['user_id'], []).append(r)
    report = []
    for uid, rs in by.items():
        u = users.get(uid) or {}
        ws = wb.create_sheet(str(u.get('name') or uid)[:28])
        # テンプレートの書式をコピー（値は差し替え）
        from copy import copy
        for row in base.iter_rows(min_row=1, max_row=45, max_col=62):
            for c in row:
                d = ws.cell(row=c.row, column=c.column)
                if c.has_style:
                    d.font = copy(c.font); d.border = copy(c.border); d.alignment = copy(c.alignment)
                    d.fill = copy(c.fill); d.number_format = c.number_format
                d.value = c.value
        for mg in base.merged_cells.ranges:
            if mg.max_row <= 45:
                ws.merge_cells(str(mg))
        from openpyxl.utils import get_column_letter as L
        for k, dim in base.column_dimensions.items():
            if dim.width:
                for ci in range(dim.min or 1, (dim.max or 1) + 1):
                    ws.column_dimensions[L(ci)].width = dim.width
        ws.print_area = 'A1:BJ45'
        for k, dim in base.row_dimensions.items():
            if k <= 45 and dim.height:
                ws.row_dimensions[k].height = dim.height
        ws.page_setup.orientation = base.page_setup.orientation
        ws.page_setup.paperSize = base.page_setup.paperSize
        ws.page_setup.fitToWidth = 1; ws.page_setup.fitToHeight = 1
        ws.sheet_properties.pageSetUpPr.fitToPage = True
        ws.sheet_view.showGridLines = False
        setv(ws, 'A1', f'令和　{zen(y - 2018)}年　{zen(m)}月分')
        setv(ws, 'V1', '生活介護サービス提供実績記録票')
        setv(ws, 'BA1', None)
        jn = str(u.get('recipient_no') or '').rjust(10)[-10:]
        for i, col in enumerate(['G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P']):
            ws[f'{col}2'].value = jn[i] if u.get('recipient_no') else None
        setv(ws, 'Q2', '支給決定障害者等\n氏　　名')
        setv(ws, 'AA2', str(u.get('name') or ''))
        for i, col in enumerate(['BA', 'BB', 'BC', 'BD', 'BE', 'BF', 'BG', 'BH', 'BI', 'BJ']):
            ws[f'{col}2'].value = office_no[i] if office_no else None
        setv(ws, 'AV3', '一般社団法人\n心理社会的リハビリテーション・星心会\n\n生活介護　茶夢')
        cd = u.get('contract_days')
        setv(ws, 'G4', f'\u3000{zen(cd)}日/月' if cd and str(cd).isdigit() else (f'\u3000{cd}' if cd else None))
        # 列見出しを生活介護向けに
        setv(ws, 'AS9', '利用者\n確認欄')
        setv(ws, 'U10', '送迎加算')
        setv(ws, 'AA10', '食事提供\n加算')
        setv(ws, 'AF10', None); setv(ws, 'AK10', None); setv(ws, 'AO10', None)
        setv(ws, 'AA11', None)
        # 明細クリア
        total_row = None
        for r in range(FIRST, 60):
            if str(ws.cell(row=r, column=1).value or '').strip() == '合計':
                total_row = r; break
        for r in range(FIRST, total_row):
            for c in ['A', 'D', 'G', 'M', 'Q', 'U', 'X', 'AA', 'AF', 'AK', 'AO', 'AS', 'AX']:
                setv(ws, f'{c}{r}', None)
        # テンプレートの明細行に残っている色付き文字・秒つき時刻書式をそろえる
        from copy import copy
        ref = ws[f'M{FIRST}']
        cols = set()
        for mg in ws.merged_cells.ranges:
            if FIRST <= mg.min_row < total_row:
                cols.add(mg.min_col)
        for r in range(FIRST, total_row):
            for ci in cols:
                c = ws.cell(row=r, column=ci)
                f = copy(c.font); f.color = copy(ref.font.color)
                c.font = f
                if ci in (13, 17):  # 開始・終了 時刻
                    c.number_format = ref.number_format
        signed = 0
        for i, r0 in enumerate(rs):
            r = FIRST + i
            d = datetime.date.fromisoformat(r0['service_date'])
            setv(ws, f'A{r}', zen(d.day)); setv(ws, f'D{r}', DOW[d.weekday()])
            for col, key in (('M', 'start_time'), ('Q', 'end_time')):
                v = r0.get(key)
                if v:
                    hh, mm = str(v)[:5].split(':')
                    setv(ws, f'{col}{r}', datetime.time(int(hh), int(mm)))
            tr = r0.get('transport') or ''
            if tr == '往復':
                setv(ws, f'U{r}', '◯'); setv(ws, f'X{r}', '◯')
            elif tr == '片道':
                setv(ws, f'AX{r}', '送迎 片道')
            if (r0.get('meal') or '') == 'あり':
                setv(ws, f'AA{r}', '◯')
            if r0.get('signature_data'):
                signed += 1
                sd = r0.get('signed_at')
                dd = datetime.datetime.fromisoformat(str(sd).replace('Z', '+00:00')).astimezone(datetime.timezone(datetime.timedelta(hours=9))) if sd else None
                setv(ws, f'AS{r}', '署名済み' + (f'・{dd.month}/{dd.day}' if dd else ''))
            else:
                setv(ws, f'AS{r}', '未署名')
        setv(ws, f'A{total_row}', f'合計　{len(rs)} 日　署名済み {signed} 日')
        report.append(dict(user=u.get('name'), days=len(rs), signed=signed))
    fn = os.path.join(out, f'茶夢_サービス提供実績記録票_R{y - 2018}.{m}.xlsx')
    wb.save(fn)
    return dict(file=fn, users=report)
