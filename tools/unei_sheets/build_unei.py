#!/usr/bin/env python3
"""運営指導用：ポータル（Supabase）のデータから、月ごとの
  ・金斗雲　サービス提供実績記録票（居宅介護）スプレッドシート用 xlsx
  ・レオ　　利用者負担上限額管理結果票 スプレッドシート用 xlsx
  ・レオ　　サービス提供実績記録票（児発・放デイ、既存の国様式テンプレートを使用）xlsx
  ・茶夢　　サービス提供実績記録票（生活介護）xlsx
  ・金斗雲　署名画像入りPDF
を作る。読むだけで、ポータルのデータは書き換えない。Google への保存は別（Drive へアップロード）。

使い方:
  python3 build_unei.py --month 2026-11 --out /workspace/unei_out [--leo-template テンプレ.xlsx]
秘密：Supabase の鍵は /home/box/tools/supabase/service_role_key（表示しない）。
出力には実名・受給者証番号が入るので、リポジトリに入れない。
"""
import argparse, base64, datetime, html, json, os, subprocess, sys, urllib.request
import openpyxl
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kintoun, kekka

BASE = 'https://zvrardoyxocmqhvyddnf.supabase.co/rest/v1/'
KEYFILE = '/home/box/tools/supabase/service_role_key'

def api(path):
    key = os.environ.get('SUPABASE_SERVICE_KEY') or open(KEYFILE).read().strip()
    req = urllib.request.Request(BASE + path, headers={'apikey': key, 'Authorization': 'Bearer ' + key})
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read())

def month_range(ym):
    y, m = map(int, ym.split('-'))
    nxt = datetime.date(y + (m == 12), m % 12 + 1, 1)
    return f'{ym}-01', nxt.isoformat()

def reiwa(ym):
    y, m = map(int, ym.split('-'))
    return f'R{y - 2018}.{m}'

def safe(name):
    return str(name).replace('/', '／').replace('\\', '＼')[:28]

# ---------- 金斗雲 ----------
def kin_data(ym):
    a, b = month_range(ym)
    users = api('kin_user?select=id,name,jukyusha_no,city_no,supply_body_hours&order=id')
    visits = api(f'kin_visit?visit_date=gte.{a}&visit_date=lt.{b}&select=id,user_id,visit_date,start_time,end_time,actual_minutes,service,staff_name,sign_status,signed_at,signer_kind,signature_url,late_signed&order=user_id,visit_date,start_time')
    ids = sorted({v['signature_url'].split(':')[1] for v in visits if (v.get('signature_url') or '').startswith('kin_sign_log:')})
    logs = []
    for i in range(0, len(ids), 40):
        logs += api('kin_sign_log?id=in.(%s)&select=id,visit_id,signer_kind,signature,signed_at' % ','.join(ids[i:i + 40]))
    office = api('kin_office_setting?select=office_no&order=valid_from.desc&limit=1')
    return users, visits, {str(l['id']): l for l in logs}, (office[0]['office_no'] if office else '')

def build_kin(ym, out):
    users, visits, logs, office_no = kin_data(ym)
    wb = openpyxl.Workbook(); wb.remove(wb.active)
    made = []
    for u in users:
        vs = [v for v in visits if v['user_id'] == u['id']]
        if not vs:
            continue
        kintoun.build_sheet(wb, ym, u, vs, logs, office_no, safe(u['name']))
        made.append((u, vs))
    fn = os.path.join(out, f'金斗雲_サービス提供実績記録票_{reiwa(ym)}.xlsx')
    wb.save(fn)
    return fn, made, logs, office_no

# ---------- レオ 上限額管理結果票 ----------
def build_kekka(ym, out):
    kanri = api('leo_jg_kanri?select=child,kanri_office_no,other_offices,sort_no&order=sort_no')
    months = {m['child']: m for m in api(f'leo_jg_kanri_month?ym=eq.{ym}&select=child,status,result_kind,note')}
    results = api(f'leo_jg_result?ym=eq.{ym}&is_test=eq.false&select=*&order=child,version')
    kids = {k['name']: k for k in api('leo_children?select=name,jukyusha_no,city_no')}
    latest = {}
    for r in results:
        latest[r['child']] = r  # version 昇順なので最後が最新
    targets = [k for k in kanri if k.get('kanri_office_no') == '2450201047']
    wb = openpyxl.Workbook(); wb.remove(wb.active)
    summary = []
    for k in targets:
        child = k['child']
        res = latest.get(child)
        info = dict(kids.get(child) or {})
        info['status'] = (months.get(child) or {}).get('status') or ''
        kekka.build_sheet(wb, ym, child, res, info, safe(child))
        summary.append(dict(child=child, has_result=res is not None, version=res and res.get('version'),
                            provisional=res and res.get('provisional'), status=info['status']))
    fn = os.path.join(out, f'レオ_利用者負担上限額管理結果票_{reiwa(ym)}.xlsx')
    wb.save(fn)
    return fn, summary

# ---------- 金斗雲 署名画像入りPDF ----------
def build_kin_sign_pdf(ym, out, made, logs, office_no):
    css = '''@page{size:A4 landscape;margin:10mm}body{font-family:"BIZ UDPGothic","IPAGothic",sans-serif;font-size:10px;color:#000}
    h2{font-size:16px;text-align:center;margin:2px 0 6px}.era{font-size:12px}
    table{border-collapse:collapse;width:100%}td,th{border:1px solid #000;padding:2px 4px;text-align:center;vertical-align:middle}
    th{font-weight:normal;background:#f3f3f3}thead{display:table-header-group}tr{page-break-inside:avoid}.meta td:first-child{background:#f7f7f7}
    img.sig{max-height:30px;max-width:120px}.pg{page-break-after:always}.small{font-size:8px;color:#333}'''
    parts = [f'<!doctype html><html lang="ja"><head><meta charset="utf-8"><style>{css}</style></head><body>']
    for u, vs in made:
        parts.append('<div class="pg">')
        parts.append(f'<div class="era">{html.escape(kintoun.era_label(ym))}</div><h2>居宅介護サービス提供実績記録票（署名画像入り）</h2>')
        parts.append('<table class="meta"><tr><td>受給者証番号</td><td>%s</td><td>支給決定障害者等氏名</td><td>%s</td><td>事業所番号</td><td>%s</td><td>事業所</td><td>居宅介護　金斗雲</td></tr></table><br>' % (
            html.escape(u.get('jukyusha_no') or '（未登録）'), html.escape(u['name']), html.escape(office_no)))
        parts.append('<table><thead><tr><th>日付</th><th>曜日</th><th>サービス内容</th><th>開始時間</th><th>終了時間</th><th>算定時間数</th><th>担当ヘルパー</th><th>利用者確認欄（署名）</th></tr></thead><tbody>')
        prev = None
        for v in vs:
            d = datetime.date.fromisoformat(v['visit_date'])
            same = prev == v['visit_date']
            ref = v.get('signature_url') or ''
            log = logs.get(ref.split(':')[-1]) if ref.startswith('kin_sign_log:') else None
            img = ''
            if log and str(log.get('signature') or '').startswith('data:image/'):
                img = f'<img class="sig" src="{log["signature"]}">'
            txt = kintoun.confirm_text(v, log)
            h = kintoun.santei_hours(v.get('actual_minutes'))
            parts.append('<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s<div class="small">%s</div></td></tr>' % (
                '' if same else kintoun.zen(d.day), '' if same else kintoun.DOW[d.weekday()], html.escape(v.get('service') or ''),
                kintoun.hm(v.get('start_time')) or '', kintoun.hm(v.get('end_time')) or '', '' if h is None else f'{h:.1f}',
                html.escape(v.get('staff_name') or ''), img, html.escape(txt)))
            prev = v['visit_date']
        signed = sum(1 for v in vs if v.get('sign_status') == '署名済み')
        parts.append(f'</tbody></table><p>合計 {len(vs)} 回　署名済み {signed} 回　／　未署名 {len(vs) - signed} 回</p></div>')
    parts.append('</body></html>')
    hp = os.path.join(out, '_kin_sign.html')
    open(hp, 'w').write(''.join(parts))
    pdf = os.path.join(out, f'金斗雲_サービス提供実績記録票_署名画像入り_{reiwa(ym)}.pdf')
    subprocess.run(['google-chrome', '--headless', '--disable-gpu', '--no-sandbox', '--no-pdf-header-footer', f'--print-to-pdf={pdf}', 'file://' + hp],
                   check=True, capture_output=True)
    os.remove(hp)
    return pdf

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--month', required=True, help='YYYY-MM')
    ap.add_argument('--out', required=True)
    ap.add_argument('--leo-template')
    ap.add_argument('--skip-sign-pdf', action='store_true')
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    report = {}
    fn, made, logs, office_no = build_kin(a.month, a.out)
    report['kin'] = dict(file=fn, users=[u['name'] for u, _ in made], visits=sum(len(v) for _, v in made))
    if not a.skip_sign_pdf:
        report['kin_sign_pdf'] = build_kin_sign_pdf(a.month, a.out, made, logs, office_no)
    fn2, summ = build_kekka(a.month, a.out)
    report['kekka'] = dict(file=fn2, children=summ)
    if a.leo_template:
        import leo
        report['leo'] = leo.build(a.month, a.out, a.leo_template, api)
        import chamu
        report['chamu'] = chamu.build(a.month, a.out, a.leo_template, api)
    print(json.dumps(report, ensure_ascii=False, indent=1))

if __name__ == '__main__':
    main()
