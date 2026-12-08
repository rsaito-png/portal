"""レオ 利用者負担上限額管理結果票（上限額管理結果票）：児童ごとのシート。
データはポータル上限管理受付所の leo_jg_result（最新版）。"""
from xl import setup, put, box, height, zen, era_label, MED

NCOL = 48
KIND_TEXT = {
    1: '管理事業所で利用者負担額を充当したため、他事業所の利用者負担は発生しない。',
    2: '利用者負担額の合算額が、負担上限月額以下のため、調整事務は行わない。',
    3: '利用者負担額の合算額が、負担上限月額を超過するため、下記のとおり調整した。'}
# 集計・調整欄の列
K = dict(no=(1, 3), ono=(4, 11), name=(12, 25), total=(26, 32), burden=(33, 40), after=(41, 48))

def yen(n):
    return '' if n is None else f'{int(n):,}'

def build_sheet(wb, ym, child, res, info, title):
    ws = wb.create_sheet(title)
    setup(ws, NCOL, 1.7, 'portrait')
    height(ws, 1, 30)
    put(ws, 1, 1, 1, 34, '利用者負担上限額管理結果票', size=16)
    put(ws, 1, 35, 1, 48, era_label(ym), size=11)
    sheet = (res or {}).get('sheet') or {}
    r = 3
    meta = [
        ('市町村番号', sheet.get('city_no') or info.get('city_no') or ''),
        ('受給者証番号', sheet.get('jukyusha_no') or info.get('jukyusha_no') or ''),
        ('支給決定保護者氏名', sheet.get('guardian') or ''),
        ('支給決定に係る障害児氏名', child),
        ('利用者負担上限月額', (yen(sheet.get('cap')) + ' 円') if sheet.get('cap') is not None else ''),
    ]
    for lab, val in meta:
        height(ws, r, 20)
        put(ws, r, 1, r, 14, lab, size=9, h='left'); box(ws, r, 1, r, 14)
        put(ws, r, 15, r, 48, ('　' + str(val)) if val != '' else '', size=10, h='left'); box(ws, r, 15, r, 48)
        r += 1
    height(ws, r, 8); r += 1
    height(ws, r, 20)
    put(ws, r, 1, r, 14, '管理事業所', size=9, h='left'); box(ws, r, 1, r, 14)
    put(ws, r, 15, r, 48, '　指定事業所番号　2450201047　　　名称　レオ', size=10, h='left'); box(ws, r, 15, r, 48)
    r += 2
    kind = (res or {}).get('result_kind')
    height(ws, r, 20)
    put(ws, r, 1, r, 48, f'利用者負担上限額管理結果　　　　　【 {kind if kind else "　"} 】', size=10, h='left')
    r += 1
    for k in (1, 2, 3):
        height(ws, r, 18)
        mark = '◎' if k == kind else '　'
        put(ws, r, 1, r, 48, f'{mark}　{k}　{KIND_TEXT[k]}', size=9, h='left', bold=(k == kind))
        r += 1
    r += 1
    height(ws, r, 18)
    put(ws, r, 1, r, 48, '■ 利用者負担額集計・調整欄', size=9, h='left')
    r += 1
    height(ws, r, 24)
    for key, lab in (('no', '項番'), ('ono', '事業所番号'), ('name', '事業所名称'), ('total', '総費用額'), ('burden', '利用者負担額'), ('after', '管理結果後\n利用者負担額')):
        put(ws, r, K[key][0], r, K[key][1], lab, size=8); box(ws, r, K[key][0], r, K[key][1])
    r += 1
    lines = list(sheet.get('lines') or (res or {}).get('lines') or [])
    for i in range(max(4, len(lines))):
        height(ws, r, 20)
        l = lines[i] if i < len(lines) else None
        vals = {'no': (l.get('no') if l else ''), 'ono': l.get('office_no') if l else '', 'name': l.get('name') if l else '',
                'total': yen(l.get('total')) if l else '', 'burden': yen(l.get('burden')) if l else '', 'after': yen(l.get('after')) if l else ''}
        for key in K:
            put(ws, r, K[key][0], r, K[key][1], vals[key], size=9, h='right' if key in ('total', 'burden', 'after') else 'center')
            box(ws, r, K[key][0], r, K[key][1])
        r += 1
    height(ws, r, 20)
    put(ws, r, 1, r, K['name'][1], '合計', size=9); box(ws, r, 1, r, K['name'][1])
    for key, sk in (('total', 'sumTotal'), ('burden', 'sumBurden'), ('after', 'sumAfter')):
        put(ws, r, K[key][0], r, K[key][1], yen(sheet.get(sk)) if lines else '', size=9, h='right'); box(ws, r, K[key][0], r, K[key][1])
    r += 2
    notes = []
    if res is None:
        notes.append('※ この月の結果票はまだポータルで作られていません。' + (info.get('status') or ''))
    else:
        if res.get('provisional'):
            notes.append('※ 見込み（暫定）の結果票です。' + (res.get('note') or ''))
        notes.append(f"第{res.get('version') or 1}版　作成日 {str(sheet.get('made_on') or '').replace('-', '/')}")
    for n in notes:
        height(ws, r, 18)
        put(ws, r, 1, r, 48, n.strip(), size=9, h='left')
        r += 1
    ws.page_setup.fitToHeight = 1
    return ws
