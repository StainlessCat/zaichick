from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from openpyxl import Workbook
from openpyxl.utils import get_column_letter

from app.services.readiness_service import calculate_line_ndt_progress
from .common import (
    _ALIGN_BODY,
    _ALIGN_HEADER,
    _ALIGN_LEFT,
    _CELL_BORDER,
    _FONT_BODY,
    _FONT_HEADER,
    _HEADER_FILL,
    _configure_print_sheet,
    _ev,
    _style_header_range,
    _workbook_to_bytes,
    _write_table_rows,
    _write_title_block,
)

def build_joints_registry_workbook_bytes(joints: list[Any]) -> bytes:
    """Export normalized WeldJoint registry table cleanly to XLSX."""
    wb = Workbook()
    ws = wb.active
    ws.title = "Реестр стыков"
    headers = [
        "№ п/п",
        "Объект",
        "Шифр РД",
        "Линия",
        "№ стыка",
        "Диаметр, мм",
        "Стенка, мм",
        "Способ сварки",
        "Дата сварки",
        "Клеймо сварщика",
        "ТК",
        "ВИК рез-т",
        "ВИК акт №",
        "ВИК дата",
        "НК метод",
        "НК рез-т",
        "НК закл. №",
        "НК дата",
        "Ремонт",
        "Версия",
    ]
    start_row = _write_title_block(
        ws,
        title="РЕЕСТР СВАРНЫХ СОЕДИНЕНИЙ",
        subtitle=f"Всего записей: {len(joints)}",
        total_cols=len(headers),
    )
    for col, h in enumerate(headers, start=1):
        ws.cell(row=start_row, column=col, value=h)
        ws.column_dimensions[get_column_letter(col)].width = 20 if col in (2, 3) else 14
    ws.row_dimensions[start_row].height = 28
    _style_header_range(ws, min_row=start_row, max_row=start_row, max_col=len(headers))

    rows = [
        [
            idx,
            j.object_name,
            j.rd_code,
            j.line_number,
            j.joint_number,
            j.diameter_mm,
            j.wall_thickness,
            j.welding_type,
            j.welding_date.strftime("%d.%m.%Y") if j.welding_date else "",
            j.welder_stamp,
            j.tech_card_number,
            _ev(j.vik_result),
            j.vik_report_number or "",
            j.vik_date.strftime("%d.%m.%Y") if j.vik_date else "",
            _ev(j.ndt_type),
            _ev(j.ndt_result),
            j.ndt_report_number or "",
            j.ndt_date.strftime("%d.%m.%Y") if j.ndt_date else "",
            j.repair_action or "",
            j.version,
        ]
        for idx, j in enumerate(joints, start=1)
    ]
    _write_table_rows(ws, start_row=start_row + 1, rows=rows, left_align_cols={2, 3})
    _configure_print_sheet(ws, header_rows_end=start_row)
    return _workbook_to_bytes(wb)


def build_joints_template_workbook_bytes(
    *,
    rd_code: str = "0092.049.Р.13/1 0004 УКПГ.045.0077.001-ТХ3",
    line_number: str = "ФП1.2/1",
    lrv1_code: str = "ЛРВ-001ТХ3-0412",
    lrv2_code: str = "ЛРВ-001ТХ3-0415",
) -> bytes:
    """Generate clean XLSX import template for WeldJoint batch upload."""
    wb = Workbook()
    ws = wb.active
    ws.title = "Шаблон импорта стыков"
    headers = [
        "Шифр РД",
        "Номер линии",
        "Номер стыка",
        "Диаметр, мм",
        "Толщина стенки, мм",
        "Код ЛРВ 1",
        "Код ЛРВ 2",
        "Тип соединения (ГОСТ 16037-80)",
    ]
    widths = [40, 18, 16, 16, 20, 18, 18, 28]
    for col, (h, w) in enumerate(zip(headers, widths), start=1):
        ws.cell(row=1, column=col, value=h)
        ws.column_dimensions[get_column_letter(col)].width = w
    _style_header_range(ws, min_row=1, max_row=1, max_col=len(headers))
    ws.row_dimensions[1].height = 28

    sample_rows = [
        [rd_code, line_number, "010", 159, 8.0, lrv1_code, lrv2_code, "С17"],
        [rd_code, line_number, "020", 159, 8.0, lrv2_code, lrv1_code, "С17"],
    ]
    _write_table_rows(ws, start_row=2, rows=sample_rows, left_align_cols={1, 2, 6, 7})
    return _workbook_to_bytes(wb)


def _format_id_status_label(value: Any) -> str:
    raw = value.value if hasattr(value, "value") else str(value or "")
    return "Подписана" if raw.upper() == "SIGNED" else "В работе"


def build_linelist_workbook_bytes(
    lines: list[Any],
    *,
    joints: list[Any] | None = None,
    is_template: bool = False,
) -> bytes:
    """Export ProjectLine list or Excel template to XLSX."""
    from app.services.readiness_service import compute_line_list_item_status

    wb = Workbook()
    ws = wb.active
    ws.title = "Проект (лайнлист)"
    base_headers = [
        "Объект",
        "Шифр РД",
        "Номер линии",
        "Наименование линии",
        "Продукт",
        "Испытательный контур",
        "НТД на сварку",
        "НТД на контроль",
        "Уровень качества",
        "Категория трубопровода",
        "Рабочее давление",
        "Рабочая температура",
        "РК (%)",
        "УЗК (%)",
        "ПВК (%)",
    ]
    base_widths = [26, 36, 16, 28, 18, 20, 24, 24, 16, 18, 16, 18, 10, 10, 10]
    if is_template:
        headers = [*base_headers, "Статус ИД", "Ответственный ПТО"]
        widths = [*base_widths, 16, 24]
    else:
        headers = [
            *base_headers,
            "Готовность по стыкам, %",
            "Готовность по EDI, %",
            "Статус ИД",
            "Ответственный ПТО",
        ]
        widths = [*base_widths, 22, 20, 16, 24]

    for col, (h, w) in enumerate(zip(headers, widths), start=1):
        ws.cell(row=1, column=col, value=h)
        ws.column_dimensions[get_column_letter(col)].width = w
    _style_header_range(ws, min_row=1, max_row=1, max_col=len(headers))
    ws.row_dimensions[1].height = 28

    if is_template:
        rows = [
            [
                "УКПГ-2В Бованенковское НГКМ",
                "0092.049.Р.13/1 0004 УКПГ.045.0077.001-ТХ3",
                "ФП1.2/1",
                "Факельная линия высокого давления",
                "Газ природный",
                "Контур №1",
                "СТО Газпром 15-1.1-002-2023",
                "СТО Газпром 15-1.1-002-2023",
                "A",
                "I",
                "4.0 МПа",
                "-45..+50 °C",
                100,
                100,
                0,
                "В работе",
                "Иванов И.И.",
            ]
        ]
        left_cols = {1, 2, 4, 7, 8, 17}
    else:
        all_joints = joints or []
        rows = []
        for line_item in lines:
            st = compute_line_list_item_status(line_item, all_joints)
            rows.append(
                [
                    line_item.object_name,
                    line_item.rd_code,
                    line_item.line_number,
                    line_item.line_name,
                    line_item.product,
                    line_item.test_contour,
                    line_item.welding_ntd,
                    line_item.control_ntd,
                    line_item.quality_level,
                    line_item.pipeline_category,
                    line_item.working_pressure,
                    line_item.working_temperature,
                    line_item.rk_percent,
                    line_item.uzk_percent,
                    line_item.pvk_percent,
                    st.joints_readiness_pct if st.total_joints > 0 else "",
                    st.edi_readiness_pct if st.total_joints > 0 else "",
                    _format_id_status_label(getattr(line_item, "id_status", None)),
                    getattr(line_item, "responsible_pto", None) or "",
                ]
            )
        left_cols = {1, 2, 4, 7, 8, 19}
    _write_table_rows(ws, start_row=2, rows=rows, left_align_cols=left_cols)
    return _workbook_to_bytes(wb)


def _summarize_lrv_batches(spec_qty: float, batches: list[dict[str, Any]]) -> tuple[str, float, float, float, float]:
    accepted = 0.0
    rejected = 0.0
    replaced = 0.0
    for b in batches:
        verdict = str(b.get("verdict") or "")
        qty = float(b.get("quantity") or 0.0)
        if verdict == "accepted":
            accepted += qty
        elif verdict == "rejected":
            rejected += qty
        elif verdict == "replaced":
            replaced += qty
    pending = max(0.0, float(spec_qty or 0.0) - (accepted + rejected + replaced))
    if not batches or (accepted == 0 and rejected == 0 and replaced == 0):
        status_label = "Ожидает контроля"
    elif rejected > 0:
        status_label = "Выявлен брак"
    elif spec_qty > 0 and replaced >= spec_qty:
        status_label = "Заменена по письму"
    elif spec_qty > 0 and (accepted + replaced) >= spec_qty:
        status_label = "Годен к монтажу"
    else:
        status_label = "Частичный допуск"
    return status_label, accepted, rejected, replaced, pending


def build_lrv_workbook_bytes(items: list[Any], *, is_template: bool = False) -> bytes:
    """Export LRV catalog or Excel template to XLSX."""
    wb = Workbook()
    ws = wb.active
    ws.title = "База материалов"
    base_headers = [
        "Код ЛРВ",
        "Шифр РД",
        "Объект",
        "Краткое наименование",
        "Маркировка",
        "Полное наименование",
        "Категория",
        "Давление PN, МПа",
        "Тип подсоединения",
        "Материал",
        "НТД",
        "Завод-изготовитель",
        "DN 1",
        "Ø1, мм",
        "S1, мм",
        "DN 2",
        "Ø2, мм",
        "S2, мм",
        "Кол-во",
        "Ед. изм.",
    ]
    base_widths = [20, 36, 26, 30, 20, 38, 16, 18, 18, 18, 20, 22, 12, 14, 14, 12, 14, 14, 12, 10]
    if is_template:
        headers = base_headers
        widths = base_widths
    else:
        headers = base_headers + [
            "Статус контроля",
            "Допущено",
            "Брак",
            "Заменено",
            "Остаток",
            "Актов ВК",
        ]
        widths = base_widths + [20, 12, 10, 12, 12, 10]

    for col, (h, w) in enumerate(zip(headers, widths), start=1):
        ws.cell(row=1, column=col, value=h)
        ws.column_dimensions[get_column_letter(col)].width = w
    _style_header_range(ws, min_row=1, max_row=1, max_col=len(headers))
    ws.row_dimensions[1].height = 28

    if is_template:
        rows = [
            [
                "ЛРВ-001ТХ3-0601",
                "0092.049.Р.13/1 0004 УКПГ.045.0077.001-ТХ3",
                "УКПГ-2В Бованенковское НГКМ",
                "Труба электросварная 159х8",
                "Тр-159х8-09Г2С",
                "Труба электросварная 159х8, 09Г2С, ГОСТ 10704-91",
                "Труба",
                "16,0",
                "приварной",
                "09Г2С",
                "ГОСТ 10704-91",
                "ПАО «ЧТПЗ»",
                150,
                159,
                8.0,
                "",
                "",
                "",
                120,
                "м",
            ]
        ]
    else:
        rows = []
        act_rows: list[list[Any]] = []
        verdict_map = {
            "accepted": "Пройден",
            "rejected": "Не пройден",
            "replaced": "Заменена по письму",
            "pending": "Ожидает контроля",
        }
        for it in items:
            raw_batches = getattr(it, "batches", None) or []
            batches = raw_batches if isinstance(raw_batches, list) else []
            status_label, acc, rej, repl, pend = _summarize_lrv_batches(float(it.spec_qty or 0.0), batches)
            rows.append(
                [
                    it.lrv_code,
                    it.rd_code,
                    it.object_name,
                    it.short_name,
                    getattr(it, "marking", None) or "",
                    getattr(it, "full_name", None) or "",
                    _ev(it.category),
                    getattr(it, "pn_mpa", None) or "",
                    it.connection_type or "",
                    it.material,
                    it.ntd,
                    it.manufacturer or "",
                    it.dn1 if it.dn1 is not None else "",
                    it.diameter_mm,
                    it.wall_thickness,
                    it.dn2 if it.dn2 is not None else "",
                    it.diameter_mm2 if it.diameter_mm2 is not None else "",
                    it.wall_thickness2 if it.wall_thickness2 is not None else "",
                    it.spec_qty,
                    _ev(it.unit),
                    status_label,
                    acc,
                    rej,
                    repl,
                    pend,
                    len(batches),
                ]
            )
            for b in batches:
                if not isinstance(b, dict):
                    continue
                serials = b.get("serialNumbers")
                serials_str = ", ".join(str(s) for s in serials) if isinstance(serials, list) else ""
                act_rows.append(
                    [
                        it.lrv_code,
                        it.rd_code,
                        it.short_name,
                        b.get("actNumber") or "",
                        b.get("actDate") or "",
                        b.get("certificateNumber") or "",
                        b.get("heatNumber") or "",
                        serials_str,
                        b.get("quantity") or 0,
                        b.get("unit") or _ev(it.unit),
                        verdict_map.get(str(b.get("verdict") or ""), str(b.get("verdict") or "")),
                        b.get("inspectorName") or "",
                        b.get("rejectionReason") or "",
                        b.get("replacementLetter") or "",
                        b.get("notes") or "",
                    ]
                )

        ws_acts = wb.create_sheet(title="Акты входного контроля")
        act_headers = [
            "Код ЛРВ",
            "Шифр РД",
            "Наименование",
            "Номер акта ВК",
            "Дата акта",
            "Сертификаты, паспорта",
            "Плавка / партия",
            "Заводские номера",
            "Кол-во",
            "Ед. изм.",
            "Результат контроля",
            "Контролёр",
            "Причина отбраковки",
            "Письмо замены",
            "Примечания",
        ]
        act_widths = [18, 34, 28, 16, 14, 24, 18, 26, 10, 10, 20, 20, 30, 22, 30]
        for col, (h, w) in enumerate(zip(act_headers, act_widths), start=1):
            ws_acts.cell(row=1, column=col, value=h)
            ws_acts.column_dimensions[get_column_letter(col)].width = w
        _style_header_range(ws_acts, min_row=1, max_row=1, max_col=len(act_headers))
        ws_acts.row_dimensions[1].height = 28
        _write_table_rows(
            ws_acts,
            start_row=2,
            rows=act_rows,
            left_align_cols={1, 2, 3, 4, 6, 7, 8, 11, 12, 13, 14, 15},
        )

    _write_table_rows(ws, start_row=2, rows=rows, left_align_cols={1, 2, 3, 4, 5, 6, 10, 11, 12, 21})
    return _workbook_to_bytes(wb)
