from __future__ import annotations

from datetime import datetime, timezone
from io import BytesIO
from typing import Any

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.worksheet import Worksheet

from app.services.journal_formatter import (
    GOST_32569_HEADERS,
    STO_GAZPROM_COLUMNS,
    format_gost_32569_row,
    format_sto_gazprom_row,
)
from app.services.readiness_service import (
    calculate_line_ndt_progress,
    calculate_readiness_report,
    calculate_welder_ndt_quotas,
)

_THIN_SIDE = Side(style="thin", color="475569")
_CELL_BORDER = Border(left=_THIN_SIDE, right=_THIN_SIDE, top=_THIN_SIDE, bottom=_THIN_SIDE)
_HEADER_FILL = PatternFill(start_color="E2E8F0", end_color="E2E8F0", fill_type="solid")
_NUM_FILL = PatternFill(start_color="F8FAFC", end_color="F8FAFC", fill_type="solid")
_ALERT_RED_FILL = PatternFill(start_color="FEE2E2", end_color="FEE2E2", fill_type="solid")
_ALERT_AMBER_FILL = PatternFill(start_color="FEF3C7", end_color="FEF3C7", fill_type="solid")
_ALERT_GREEN_FILL = PatternFill(start_color="DCFCE7", end_color="DCFCE7", fill_type="solid")

_FONT_TITLE = Font(name="Calibri", size=13, bold=True, color="0F172A")
_FONT_META = Font(name="Calibri", size=10, italic=True, color="334155")
_FONT_HEADER = Font(name="Calibri", size=9, bold=True, color="0F172A")
_FONT_BODY = Font(name="Calibri", size=9, color="0F172A")

_ALIGN_HEADER = Alignment(horizontal="center", vertical="center", wrap_text=True)
_ALIGN_BODY = Alignment(horizontal="center", vertical="center", wrap_text=True)
_ALIGN_LEFT = Alignment(horizontal="left", vertical="center", wrap_text=True)


def _ev(val: Any) -> str:
    if val is None:
        return ""
    return val.value if hasattr(val, "value") else str(val)


def _configure_print_sheet(ws: Worksheet, *, header_rows_end: int) -> None:
    ws.views.sheetView[0].showGridLines = True
    ws.page_setup.orientation = ws.ORIENTATION_LANDSCAPE
    ws.page_setup.paperSize = ws.PAPERSIZE_A3
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_title_rows = f"1:{header_rows_end}"


def _write_title_block(
    ws: Worksheet,
    *,
    title: str,
    subtitle: str,
    total_cols: int,
) -> int:
    end_col = get_column_letter(total_cols)
    ws.merge_cells(f"A1:{end_col}1")
    ws["A1"] = title
    ws["A1"].font = _FONT_TITLE
    ws["A1"].alignment = _ALIGN_LEFT
    ws.row_dimensions[1].height = 24

    ws.merge_cells(f"A2:{end_col}2")
    ws["A2"] = subtitle
    ws["A2"].font = _FONT_META
    ws["A2"].alignment = _ALIGN_LEFT
    ws.row_dimensions[2].height = 18
    return 4


def _write_table_rows(
    ws: Worksheet,
    *,
    start_row: int,
    rows: list[list[Any]],
    left_align_cols: set[int] | None = None,
) -> None:
    left_cols = left_align_cols or set()
    for r_offset, row_vals in enumerate(rows):
        row_idx = start_row + r_offset
        max_lines = 1
        for c_idx, val in enumerate(row_vals, start=1):
            cell = ws.cell(row=row_idx, column=c_idx, value=val)
            cell.font = _FONT_BODY
            cell.border = _CELL_BORDER
            cell.alignment = _ALIGN_LEFT if c_idx in left_cols else _ALIGN_BODY
            if isinstance(val, str):
                max_lines = max(max_lines, val.count("\n") + 1)
        ws.row_dimensions[row_idx].height = max(20, min(90, max_lines * 14 + 6))


def _style_header_range(ws: Worksheet, *, min_row: int, max_row: int, max_col: int) -> None:
    for r in range(min_row, max_row + 1):
        for c in range(1, max_col + 1):
            cell = ws.cell(row=r, column=c)
            cell.font = _FONT_HEADER
            cell.fill = _HEADER_FILL if r < max_row else _NUM_FILL
            cell.alignment = _ALIGN_HEADER
            cell.border = _CELL_BORDER


def _build_sto_header(ws: Worksheet, *, start_row: int) -> int:
    r_top = start_row
    r_sub = start_row + 1
    r_lbl = start_row + 2
    r_num = start_row + 3

    for meta in STO_GAZPROM_COLUMNS:
        col = meta.col_number
        ws.column_dimensions[get_column_letter(col)].width = max(9, meta.width)
        ws.cell(row=r_top, column=col, value=meta.top_group or meta.label)
        ws.cell(row=r_sub, column=col, value=meta.sub_group or meta.label)
        ws.cell(row=r_lbl, column=col, value=meta.label)
        ws.cell(row=r_num, column=col, value=col)

    _style_header_range(ws, min_row=r_top, max_row=r_num, max_col=len(STO_GAZPROM_COLUMNS))

    # Horizontal merges on topGroup / subGroup rows and vertical merges for standalone columns
    col = 1
    total = len(STO_GAZPROM_COLUMNS)
    while col <= total:
        meta = STO_GAZPROM_COLUMNS[col - 1]
        if meta.top_group is None and meta.sub_group is None:
            ws.merge_cells(start_row=r_top, start_column=col, end_row=r_lbl, end_column=col)
            col += 1
            continue

        top_end = col
        while top_end < total and STO_GAZPROM_COLUMNS[top_end].top_group == meta.top_group:
            top_end += 1
        if top_end > col:
            ws.merge_cells(start_row=r_top, start_column=col, end_row=r_top, end_column=top_end)

        sub_c = col
        while sub_c <= top_end:
            sub_meta = STO_GAZPROM_COLUMNS[sub_c - 1]
            if sub_meta.sub_group is None:
                ws.merge_cells(start_row=r_sub, start_column=sub_c, end_row=r_lbl, end_column=sub_c)
                sub_c += 1
            else:
                sub_end = sub_c
                while sub_end < top_end and STO_GAZPROM_COLUMNS[sub_end].sub_group == sub_meta.sub_group:
                    sub_end += 1
                if sub_end > sub_c:
                    ws.merge_cells(start_row=r_sub, start_column=sub_c, end_row=r_sub, end_column=sub_end)
                sub_c = sub_end + 1

        col = top_end + 1

    ws.row_dimensions[r_top].height = 24
    ws.row_dimensions[r_sub].height = 36
    ws.row_dimensions[r_lbl].height = 42
    ws.row_dimensions[r_num].height = 18
    return r_num + 1


def _workbook_to_bytes(wb: Workbook) -> bytes:
    buf = BytesIO()
    wb.save(buf)
    return buf.getvalue()


