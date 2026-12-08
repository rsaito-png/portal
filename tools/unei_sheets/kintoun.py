"""金斗雲（居宅介護）サービス提供実績記録票：国の様式（様式第六）に近づけた利用者ごとのシート。"""
import datetime
from openpyxl.worksheet.pagebreak import Break
from xl import setup, put, box, digits, height, zen, era_label, DOW, MED, THIN

NCOL = 52
JST = datetime.timezone(datetime.timedelta(hours=9))
# 列の区切り（1始まり・両端含む）
C = dict(day=(1, 2), dow=(3, 4), svc=(5, 9), ps=(10, 12), pe=(13, 15), ph=(16, 18),
         rs=(19, 21), re=(22, 24), rh=(25, 27), nin=(28, 29), conf=(30, 42), biko=(43, 52))
ROWS_PER_PAGE = 20

def to_min(t):
    if not t: return None
    p = str(t).split(':')
    return int(p[0]) * 60 + int(p[1])

def band(start):
    a = to_min(start)
    if a is None: return ''
    if 360 <= a < 480: return '早朝'
    if 480 <= a < 1080: return '日中'
    if 1080 <= a < 1320: return '夜間'
    return '深夜'

def santei_hours(minutes):
    """算定時間数（時間）。30分未満=0.5、以降30分ごとに0.5ずつ増える（ポータル kin_jisseki.js の区分と同じ）"""
    if minutes is None: return None
    if minutes < 30: return 0.5
    return (minutes // 30) * 0.5

def jst_md(ts):
    if not ts: return ''
    d = datetime.datetime.fromisoformat(str(ts).replace('Z', '+00:00')).astimezone(JST)
    return f'{d.month}/{d.day}'

def confirm_text(v, log=None):
    if v.get('sign_status') != '署名済み':
        return '未署名'
    kind = (log or {}).get('signer_kind') or v.get('signer_kind') or ''
    when = jst_md((log or {}).get('signed_at') or v.get('signed_at'))
    late = ''  # 後日署名かどうかは運営指導用の一覧では出さない（全件が後日署名のため）
    return '・'.join(x for x in ['署名済み', when, kind] if x) + late

def hm(t):
    return str(t)[:5] if t else None

def header(ws, ym, u, office_no):
    setup(ws, NCOL, 2.6, 'landscape')
    height(ws, 1, 26)
    put(ws, 1, 1, 1, 12, era_label(ym), size=11)
    put(ws, 1, 13, 1, 40, '居宅介護サービス提供実績記録票', size=16)
    # 受給者証・氏名
    for r in (2, 3): height(ws, r, 14)
    put(ws, 2, 1, 3, 5, '受給者証\n番　　号', size=8); box(ws, 2, 1, 3, 5)
    for i in range(10):
        box(ws, 2, 6 + i, 3, 6 + i)
    digits(ws, 2, 3, 6, u.get('jukyusha_no'), 10)
    put(ws, 2, 16, 3, 23, '支給決定障害者等\n氏　　名', size=8); box(ws, 2, 16, 3, 23)
    put(ws, 2, 24, 3, 36, u.get('name'), size=11); box(ws, 2, 24, 3, 36)
    put(ws, 2, 37, 3, 41, '事業所番号', size=8); box(ws, 2, 37, 3, 41)
    digits(ws, 2, 3, 42, office_no, 10)
    # 契約支給量・事業者
    for r in (4, 5, 6): height(ws, r, 13)
    put(ws, 4, 1, 6, 5, '契約支給量', size=8); box(ws, 4, 1, 6, 5)
    sb = u.get('supply_body_hours')
    txt = f'身体介護　{zen(("%g" % float(sb))) if sb not in (None, "") else "　　"}　時間／月'
    put(ws, 4, 6, 6, 23, txt, size=9, h='left'); box(ws, 4, 6, 6, 23)
    put(ws, 4, 24, 6, 29, '事業者及び\nその事業所', size=8); box(ws, 4, 24, 6, 29)
    put(ws, 4, 30, 6, 52, '一般社団法人　心理社会的リハビリテーション・星心会　居宅介護　金斗雲', size=9, h='left'); box(ws, 4, 30, 6, 52)
    height(ws, 7, 6)
    # 明細見出し
    for r in (8, 9, 10): height(ws, r, 14)
    def hb(key, r1, r2, lab, size=8):
        put(ws, r1, C[key][0], r2, C[key][1], lab, size=size); box(ws, r1, C[key][0], r2, C[key][1])
    hb('day', 8, 10, '日付'); hb('dow', 8, 10, '曜日'); hb('svc', 8, 10, 'サービス\n内容')
    put(ws, 8, C['ps'][0], 8, C['ph'][1], '計　　画'); box(ws, 8, C['ps'][0], 8, C['ph'][1])
    put(ws, 8, C['rs'][0], 8, C['nin'][1], 'サービス提供実績'); box(ws, 8, C['rs'][0], 8, C['nin'][1])
    for key in ('ps', 'pe', 'rs', 're'):
        hb(key, 9, 10, '開始時間' if key in ('ps', 'rs') else '終了時間', 7)
    for key in ('ph', 'rh'):
        hb(key, 9, 10, '算定\n時間数', 7)
    hb('nin', 9, 10, '派遣\n人数', 7)
    hb('conf', 8, 10, '利用者\n確認欄'); hb('biko', 8, 10, '備考')

def cell(ws, r, key, value, size=9, fmt=None, h='center'):
    put(ws, r, C[key][0], r, C[key][1], value, size=size, fmt=fmt, h=h)

def detail_row(ws, r, v, logs, prev_day):
    height(ws, r, 17)
    d = datetime.date.fromisoformat(v['visit_date'])
    same = prev_day == v['visit_date']
    cell(ws, r, 'day', None if same else zen(d.day), size=9)
    cell(ws, r, 'dow', None if same else DOW[d.weekday()], size=9)
    cell(ws, r, 'svc', v.get('service') or '', size=8)
    cell(ws, r, 'rs', hm(v.get('start_time')), size=9)
    cell(ws, r, 're', hm(v.get('end_time')), size=9)
    h = santei_hours(v.get('actual_minutes'))
    cell(ws, r, 'rh', h, size=9, fmt='0.0')
    cell(ws, r, 'nin', 1, size=9)
    log = logs.get(str((v.get('signature_url') or '').split(':')[-1])) if (v.get('signature_url') or '').startswith('kin_sign_log:') else None
    cell(ws, r, 'conf', confirm_text(v, log), size=7)
    b = band(v.get('start_time'))
    cell(ws, r, 'biko', '' if b in ('', '日中') else f'{b}', size=8, h='left')
    for k in C.values():
        box(ws, r, k[0], r, k[1])
    return h

def footer(ws, r, visits, hours_total):
    height(ws, r, 6); r += 1
    height(ws, r, 18)
    put(ws, r, 1, r, C['svc'][1], '合　　計', size=8); box(ws, r, 1, r, C['svc'][1])
    put(ws, r, C['ps'][0], r, C['pe'][1], '身体介護', size=8); box(ws, r, C['ps'][0], r, C['pe'][1])
    put(ws, r, C['ph'][0], r, C['ph'][1] + 2, f'{hours_total:.1f} 時間', size=9); box(ws, r, C['ph'][0], r, C['ph'][1] + 2)
    c0 = C['ph'][1] + 3
    put(ws, r, c0, r, c0 + 3, f'{len(visits)} 回', size=9); box(ws, r, c0, r, c0 + 3)
    signed = sum(1 for v in visits if v.get('sign_status') == '署名済み')
    c1 = c0 + 4
    put(ws, r, c1, r, NCOL, f'署名済み {signed} 回　／　未署名 {len(visits) - signed} 回', size=8, h='left'); box(ws, r, c1, r, NCOL)


PAGE_ROWS = 23    # 1ページ（見出しあり）に入れる明細行数。Google スプレッドシートの書き出しで実測23行

def build_sheet(wb, ym, u, visits, logs, office_no, title):
    """1利用者＝1シート。訪問が多くて1ページに入らないときは、続きを「名前（2）」などの別シートにして、
    どのシートも先頭に見出し（1〜10行）が来るようにする。
    Google スプレッドシートは印刷タイトル・手動改ページを取り込まず、1枚に縮める設定も文字が小さくなるため。"""
    chunks = []
    rest = list(visits)
    while len(rest) > PAGE_ROWS:
        chunks.append(rest[:PAGE_ROWS]); rest = rest[PAGE_ROWS:]
    chunks.append(rest)
    # 最後のページに合計が入らないときは、前のページから 2 行を最後のページへ回す
    if len(chunks[-1]) > PAGE_ROWS - 2:
        if len(chunks) == 1:
            chunks = [chunks[0][:-2], chunks[0][-2:]]
        else:
            moved = chunks[-2][-2:]
            chunks[-2] = chunks[-2][:-2]
            chunks[-1] = moved + chunks[-1]
    total = sum(santei_hours(v.get('actual_minutes')) or 0 for v in visits)
    made = []
    for ci, chunk in enumerate(chunks):
        name = title if ci == 0 else f'{title[:25]}（{zen(ci + 1)}）'
        ws = wb.create_sheet(name)
        header(ws, ym, u, office_no)
        ws.page_setup.fitToWidth = 1
        ws.page_setup.fitToHeight = 1
        ws.sheet_properties.pageSetUpPr.fitToPage = True
        r = 11
        prev = None
        for v in chunk:
            detail_row(ws, r, v, logs, prev)
            prev = v['visit_date']
            r += 1
        if ci == len(chunks) - 1:
            footer(ws, r, visits, total)
        made.append(ws)
    return made[0]

def header_copy(ws, top):
    """1〜10行の見出しを top 行から複製する（値・書式・結合・行高）"""
    from copy import copy
    from openpyxl.utils import get_column_letter as L
    off = top - 1
    merges = [m for m in list(ws.merged_cells.ranges) if m.min_row >= 1 and m.max_row <= 10]
    for r in range(1, 11):
        if ws.row_dimensions[r].height:
            ws.row_dimensions[r + off].height = ws.row_dimensions[r].height
        for c in range(1, NCOL + 1):
            src = ws.cell(row=r, column=c)
            dst = ws.cell(row=r + off, column=c)
            dst.value = src.value
            if src.has_style:
                dst.font = copy(src.font); dst.border = copy(src.border); dst.alignment = copy(src.alignment)
                dst.fill = copy(src.fill); dst.number_format = src.number_format
    for m in merges:
        ws.merge_cells(start_row=m.min_row + off, start_column=m.min_col, end_row=m.max_row + off, end_column=m.max_col)
