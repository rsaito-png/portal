"""小さな表組みヘルパー：細い列の格子に、結合セルで国の様式らしい枠を作る。
列番号・行番号はすべて 1 始まり。"""
from openpyxl.styles import Alignment, Border, Side, Font
from openpyxl.utils import get_column_letter as L

THIN = Side(style='thin', color='000000')
MED = Side(style='medium', color='000000')
ZEN = str.maketrans('0123456789', '０１２３４５６７８９')
DOW = '月火水木金土日'

def zen(x):
    return str(x).translate(ZEN)

def era_label(ym):
    y, m = map(int, ym.split('-'))
    return f'令和　{zen(y - 2018)}年　{zen(m)}月分'

def setup(ws, ncols, col_width=1.38, orientation='portrait'):
    for i in range(1, ncols + 1):
        ws.column_dimensions[L(i)].width = col_width
    ws.page_setup.paperSize = ws.PAPERSIZE_A4
    ws.page_setup.orientation = orientation
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.page_margins.left = ws.page_margins.right = 0.4
    ws.page_margins.top = ws.page_margins.bottom = 0.5
    ws.page_margins.header = ws.page_margins.footer = 0.2
    ws.print_options.horizontalCentered = True
    ws.sheet_view.showGridLines = False

def put(ws, r1, c1, r2, c2, value=None, size=8, bold=False, h='center', v='center', wrap=True, font='MS UI Gothic', fmt=None):
    if (r1, c1) != (r2, c2):
        ws.merge_cells(start_row=r1, start_column=c1, end_row=r2, end_column=c2)
    c = ws.cell(row=r1, column=c1)
    if value is not None:
        c.value = value
    c.font = Font(name=font, size=size, bold=bold)
    c.alignment = Alignment(horizontal=h, vertical=v, wrap_text=wrap)
    if fmt:
        c.number_format = fmt
    return c

def box(ws, r1, c1, r2, c2, outer=None):
    """範囲の外周を outer（なければ thin）、内側の格子線は描かない（結合前提）。結合セルの罫線は全セルに付ける。"""
    o = outer or THIN
    for r in range(r1, r2 + 1):
        for c in range(c1, c2 + 1):
            cell = ws.cell(row=r, column=c)
            b = cell.border
            cell.border = Border(
                left=o if c == c1 else b.left,
                right=o if c == c2 else b.right,
                top=o if r == r1 else b.top,
                bottom=o if r == r2 else b.bottom)

def grid(ws, r1, c1, r2, c2):
    """範囲内の全セルに細線（結合していない格子用）"""
    for r in range(r1, r2 + 1):
        for c in range(c1, c2 + 1):
            ws.cell(row=r, column=c).border = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)

def digits(ws, r1, r2, c1, number, n):
    """番号を1桁ずつ n マスに入れる（右詰め・前ゼロ保持）"""
    s = ('' if number is None else str(number)).strip()
    s = s.rjust(n)[-n:] if s else ' ' * n
    for i in range(n):
        put(ws, r1, c1 + i, r2, c1 + i, s[i].strip() or None, size=9)
        box(ws, r1, c1 + i, r2, c1 + i)

def height(ws, r, h):
    ws.row_dimensions[r].height = h
