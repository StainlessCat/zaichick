from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from app.models.enums import ControlResultEnum, NdtMethodEnum
from app.services.pipe_calc import calculate_equivalent_dia_inch, inch_string_to_numeric, mm_to_inch_diameter

from .common import (
    _has_text,
    _is_conducted,
    _s,
    calculate_line_ndt_progress,
    is_joint_currently_in_repair,
    is_joint_defective,
    is_joint_fully_accepted,
    is_joint_welded,
)
from .quotas_and_lines import _joint_edi_value

@dataclass(frozen=True, slots=True)
class ReadinessRow:
    group_key: str
    sub_label: str
    total_joints: int
    supplementary_joints: int
    welded_count: int
    vik_passed_count: int
    ndt_passed_count: int
    dup_ndt_passed_count: int
    repair_count: int
    fully_completed_count: int
    welding_pct: int
    readiness_pct: int
    total_equiv_diameter_mm: float
    total_nominal_inches: float
    total_equiv_inches: float
    welded_equiv_inches: float
    equiv_welding_pct: int
    ndt_not_required_count: int = 0
    total_lines_count: int = 0
    signed_id_lines_count: int = 0
    id_readiness_pct: int = 0
    line_id_status: str | None = None
    test_allowance_status: str | None = None


def _clean_contour_text(val: Any) -> str:
    txt = str(val or "").strip()
    if not txt or txt in ("—", "-"):
        return ""
    return txt


def _is_line_id_signed(line: Any, doc_by_line_id: dict[str, Any]) -> bool:
    line_id = str(getattr(line, "id", "") or "")
    doc = doc_by_line_id.get(line_id)
    if doc is not None:
        st = _s(getattr(doc, "id_status", None)).strip().upper()
        return st in ("SIGNED", "ПОДПИСАНА")
    line_st = _s(getattr(line, "id_status", None)).strip().upper()
    return line_st in ("SIGNED", "ПОДПИСАНА")


def _resolve_test_allowance_status(
    *,
    total_joints: int,
    fully_completed_count: int,
    repair_count: int,
    total_lines_count: int,
    signed_id_lines_count: int,
) -> str:
    if total_lines_count == 0 and total_joints == 0:
        return "no_lines"
    all_id_signed = total_lines_count > 0 and signed_id_lines_count == total_lines_count
    welding_completed = (
        total_joints > 0 and fully_completed_count == total_joints and repair_count == 0
    )
    if all_id_signed and welding_completed:
        return "allowed"
    if not all_id_signed and welding_completed:
        return "welding_done_id_pending"
    if all_id_signed and not welding_completed:
        return "id_signed_welding_pending"
    return "in_work"


def calculate_readiness_report(
    joints: list[Any],
    condition: str,
    *,
    lines: list[Any] | None = None,
    test_circuits: list[Any] | None = None,
    executive_docs: list[Any] | None = None,
    exclude_empty_groups: bool = False,
) -> list[ReadinessRow]:
    lines_list = list(lines or [])
    circuits_list = list(test_circuits or [])
    doc_by_line_id: dict[str, Any] = {
        str(getattr(d, "line_id", "")): d for d in (executive_docs or []) if getattr(d, "line_id", None)
    }

    circuit_by_id: dict[str, Any] = {}
    circuit_by_name: dict[str, Any] = {}
    for c in circuits_list:
        cname = _clean_contour_text(getattr(c, "name", None))
        if not cname:
            continue
        cid = str(getattr(c, "id", "") or "")
        if cid:
            circuit_by_id[cid] = c
        circuit_by_name.setdefault(cname, c)

    line_by_id: dict[str, Any] = {}
    line_by_unique: dict[str, Any] = {}
    line_by_rd_num: dict[str, Any] = {}
    for ln in lines_list:
        lid = str(getattr(ln, "id", "") or "")
        ulid = getattr(ln, "unique_line_id", None) or ""
        rd = getattr(ln, "rd_code", None) or ""
        lnum = getattr(ln, "line_number", None) or ""
        if lid:
            line_by_id[lid] = ln
        if ulid:
            line_by_unique[ulid] = ln
        if rd and lnum:
            line_by_rd_num[f"{rd}::{lnum}"] = ln

    def _find_line(j: Any) -> Any | None:
        lid = str(getattr(j, "line_id", "") or "")
        if lid and lid in line_by_id:
            return line_by_id[lid]
        ulid = getattr(j, "unique_line_id", None) or ""
        if ulid and ulid in line_by_unique:
            return line_by_unique[ulid]
        rd = getattr(j, "rd_code", None) or ""
        lnum = getattr(j, "line_number", None) or ""
        if rd and lnum:
            return line_by_rd_num.get(f"{rd}::{lnum}")
        return None

    def _joint_contour(j: Any, matched_line: Any | None) -> str:
        tcid = str(getattr(j, "test_circuit_id", "") or "")
        if tcid and tcid in circuit_by_id:
            cname = _clean_contour_text(getattr(circuit_by_id[tcid], "name", None))
            if cname:
                return cname
        direct = _clean_contour_text(getattr(j, "contour", None))
        if direct:
            return direct
        if matched_line is not None:
            l_contour = _clean_contour_text(getattr(matched_line, "test_contour", None))
            if l_contour:
                return l_contour
        return "Без контура"

    extra_contours_by_line: dict[str, set[str]] = {}
    for j in joints:
        matched = _find_line(j)
        cname = _joint_contour(j, matched)
        if cname and cname != "Без контура":
            lkey = (
                str(getattr(matched, "id", "") or getattr(matched, "unique_line_id", ""))
                if matched is not None
                else (getattr(j, "unique_line_id", None) or f"{getattr(j, 'rd_code', '')}::{getattr(j, 'line_number', '')}")
            )
            if lkey:
                extra_contours_by_line.setdefault(lkey, set()).add(cname)

    attr_map = {
        "objectName": "object_name",
        "rdCode": "rd_code",
        "uniqueLineId": "unique_line_id",
        "contour": "contour",
    }
    attr = attr_map.get(condition, "object_name")

    buckets: dict[str, dict[str, Any]] = {}

    def _get_bucket(key: str) -> dict[str, Any]:
        b = buckets.get(key)
        if b is None:
            b = {
                "joints": [],
                "lines": {},  # line_key -> dict(is_signed, line_number, contour)
                "rd_codes": set(),
                "contours": set(),
                "object_names": set(),
            }
            buckets[key] = b
        return b

    # 1. Seed test circuits so empty circuits appear in contour view
    if condition == "contour":
        for c in circuits_list:
            cname = _clean_contour_text(getattr(c, "name", None))
            if not cname:
                continue
            b = _get_bucket(cname)
            fac = getattr(c, "facility", None)
            obj_name = getattr(fac, "name", None) if fac is not None else getattr(c, "object_name", None)
            if obj_name:
                b["object_names"].add(obj_name)
    elif condition == "objectName":
        for c in circuits_list:
            cname = _clean_contour_text(getattr(c, "name", None))
            fac = getattr(c, "facility", None)
            obj_name = getattr(fac, "name", None) if fac is not None else getattr(c, "object_name", None)
            if obj_name and cname:
                _get_bucket(obj_name)["contours"].add(cname)

    # 2. Distribute ProjectLine items
    for ln in lines_list:
        lkey = str(getattr(ln, "id", "") or getattr(ln, "unique_line_id", ""))
        is_signed = _is_line_id_signed(ln, doc_by_line_id)
        l_contours: set[str] = set()
        tc = _clean_contour_text(getattr(ln, "test_contour", None))
        if tc:
            l_contours.add(tc)
        l_contours.update(extra_contours_by_line.get(lkey, set()))
        primary_contour = sorted(l_contours)[0] if l_contours else ""
        meta = {
            "is_signed": is_signed,
            "line_number": getattr(ln, "line_number", None) or "",
            "contour": primary_contour,
        }
        obj_name = getattr(ln, "object_name", None) or ""
        rd_code = getattr(ln, "rd_code", None) or ""

        if condition == "objectName":
            b = _get_bucket(obj_name or "Не указано")
            b["lines"][lkey] = meta
            if rd_code:
                b["rd_codes"].add(rd_code)
            b["contours"].update(l_contours)
        elif condition == "rdCode":
            b = _get_bucket(rd_code or "Не указано")
            b["lines"][lkey] = meta
            if obj_name:
                b["object_names"].add(obj_name)
            b["contours"].update(l_contours)
        elif condition == "uniqueLineId":
            ulid = getattr(ln, "unique_line_id", None) or "Не указано"
            b = _get_bucket(ulid)
            b["lines"][lkey] = meta
            if rd_code:
                b["rd_codes"].add(rd_code)
            if obj_name:
                b["object_names"].add(obj_name)
            b["contours"].update(l_contours)
        elif condition == "contour":
            targets = sorted(l_contours) if l_contours else ["Без контура"]
            for cname in targets:
                b = _get_bucket(cname)
                b["lines"][lkey] = meta
                if rd_code:
                    b["rd_codes"].add(rd_code)
                if obj_name:
                    b["object_names"].add(obj_name)

    # 3. Distribute WeldJoint items
    for j in joints:
        matched = _find_line(j)
        cname = _joint_contour(j, matched)
        key = cname if condition == "contour" else (getattr(j, attr, None) or "Не указано")
        b = _get_bucket(key)
        b["joints"].append(j)
        if getattr(j, "rd_code", None):
            b["rd_codes"].add(j.rd_code)
        if getattr(j, "object_name", None):
            b["object_names"].add(j.object_name)
        if cname and cname != "Без контура":
            b["contours"].add(cname)

        lkey = (
            str(getattr(matched, "id", "") or getattr(matched, "unique_line_id", ""))
            if matched is not None
            else (getattr(j, "unique_line_id", None) or f"{getattr(j, 'rd_code', '')}::{getattr(j, 'line_number', '')}")
        )
        if lkey and lkey not in b["lines"]:
            b["lines"][lkey] = {
                "is_signed": _is_line_id_signed(matched, doc_by_line_id) if matched is not None else False,
                "line_number": getattr(j, "line_number", None) or "",
                "contour": "" if cname == "Без контура" else cname,
            }

    fit = ControlResultEnum.FIT.value
    rep = ControlResultEnum.REPAIR.value
    not_req = NdtMethodEnum.NOT_REQUIRED.value

    rows: list[ReadinessRow] = []
    for group_key, b in buckets.items():
        items = b["joints"]
        total = len(items)
        if exclude_empty_groups and total == 0:
            continue
        supp = 0
        for i in items:
            try:
                num = int(str(i.joint_number).strip())
                if num % 10 != 0:
                    supp += 1
            except ValueError:
                pass
        welded = sum(1 for i in items if is_joint_welded(i))
        vik_passed = sum(
            1
            for i in items
            if is_joint_welded(i)
            and (
                _s(i.vik_result) == fit
                or (
                    _s(i.vik_result) == rep
                    and (
                        _s(i.repair_vik_result) == fit
                        or (_s(i.dup_ndt_type) != not_req and _s(i.dup_ndt_result) == fit)
                    )
                )
            )
        )
        ndt_passed = sum(
            1
            for i in items
            if is_joint_welded(i)
            and (
                _s(i.ndt_result) == fit
                or (
                    _s(i.ndt_result) == rep
                    and (
                        _s(i.repair_ndt_result) == fit
                        or (_s(i.dup_ndt_type) != not_req and _s(i.dup_ndt_result) == fit)
                    )
                )
            )
        )
        ndt_not_req = sum(
            1
            for i in items
            if is_joint_welded(i)
            and (not _s(i.ndt_type) or _s(i.ndt_type) == not_req)
            and not is_joint_currently_in_repair(i)
        )
        dup_passed = sum(
            1 for i in items if _s(i.dup_ndt_result) == fit or _s(i.dup_ndt_type) == not_req
        )
        repair_cnt = sum(1 for i in items if is_joint_currently_in_repair(i))
        fully_done = sum(1 for i in items if is_joint_fully_accepted(i))

        welding_pct = round((welded / total) * 100) if total > 0 else 0
        readiness_pct = round((fully_done / total) * 100) if total > 0 else 0
        total_diam_mm = sum(float(i.diameter_mm or 0) for i in items)

        def _nom_inch(j: Any) -> float:
            d_in = j.diameter_inch or mm_to_inch_diameter(j.diameter_mm)
            return inch_string_to_numeric(d_in)

        def _edi(j: Any) -> float:
            if j.equiv_diameter_inch is not None:
                return float(j.equiv_diameter_inch)
            return calculate_equivalent_dia_inch(j.diameter_inch or j.diameter_mm, j.wall_thickness)

        total_nom_in = round(sum(_nom_inch(i) for i in items) * 10) / 10
        total_eq_in = round(sum(_edi(i) for i in items) * 10) / 10
        welded_eq_in = round(
            sum(_edi(i) for i in items if is_joint_welded(i)) * 10
        ) / 10
        equiv_welding_pct = round((welded_eq_in / total_eq_in) * 100) if total_eq_in > 0 else 0

        total_lines_cnt = len(b["lines"])
        signed_id_cnt = sum(1 for m in b["lines"].values() if m["is_signed"])
        id_pct = round((signed_id_cnt / total_lines_cnt) * 100) if total_lines_cnt > 0 else 0

        line_id_status = (
            ("SIGNED" if signed_id_cnt > 0 else "IN_WORK")
            if condition == "uniqueLineId"
            else None
        )
        test_allowance = (
            _resolve_test_allowance_status(
                total_joints=total,
                fully_completed_count=fully_done,
                repair_count=repair_cnt,
                total_lines_count=total_lines_cnt,
                signed_id_lines_count=signed_id_cnt,
            )
            if condition == "contour"
            else None
        )

        first = items[0] if items else None
        first_meta = next(iter(b["lines"].values()), None)
        if condition == "objectName":
            c_cnt = len(b["contours"])
            sub_label = (
                f"Шифров РД: {len(b['rd_codes'])} · Контуров: {c_cnt}"
                if c_cnt > 0
                else f"Шифров РД: {len(b['rd_codes'])}"
            )
        elif condition == "uniqueLineId":
            ln_num = (first_meta["line_number"] if first_meta else "") or (getattr(first, "line_number", "") if first else "")
            ln_cnt = (next(iter(b["contours"]), "") or (first_meta["contour"] if first_meta else "") or (getattr(first, "contour", "") if first else ""))
            parts = [f"Линия {ln_num}" if ln_num else "", ln_cnt]
            sub_label = " · ".join(p for p in parts if p)
        else:
            sub_label = next(iter(b["object_names"]), "") or (getattr(first, "object_name", "") if first else "")

        rows.append(
            ReadinessRow(
                group_key=group_key,
                sub_label=sub_label,
                total_joints=total,
                supplementary_joints=supp,
                welded_count=welded,
                vik_passed_count=vik_passed,
                ndt_passed_count=ndt_passed,
                dup_ndt_passed_count=dup_passed,
                repair_count=repair_cnt,
                fully_completed_count=fully_done,
                welding_pct=welding_pct,
                readiness_pct=readiness_pct,
                total_equiv_diameter_mm=total_diam_mm,
                total_nominal_inches=total_nom_in,
                total_equiv_inches=total_eq_in,
                welded_equiv_inches=welded_eq_in,
                equiv_welding_pct=equiv_welding_pct,
                ndt_not_required_count=ndt_not_req,
                total_lines_count=total_lines_cnt,
                signed_id_lines_count=signed_id_cnt,
                id_readiness_pct=id_pct,
                line_id_status=line_id_status,
                test_allowance_status=test_allowance,
            )
        )

    rows.sort(
        key=lambda r: (
            1 if (condition == "contour" and r.group_key == "Без контура") else 0,
            -r.total_joints,
            -r.total_lines_count,
            r.group_key,
        )
    )
    return rows


@dataclass(slots=True)
class JournalCompletenessResult:
    is_fully_complete: bool
    total_joints: int
    joints_with_missing_data_count: int
    missing_summary: dict[str, int]
    missing_items: list[dict[str, Any]] = field(default_factory=list)


def validate_journal_completeness(
    joints: list[Any], standard: str = "СТО Газпром 15-1.1-002-2023"
) -> JournalCompletenessResult:
    is_sto = standard != "ГОСТ 32569-2013"
    summary = {
        "missingDates": 0,
        "missingWelders": 0,
        "missingTechCards": 0,
        "missingVikReports": 0,
        "missingNdtReports": 0,
        "missingDupNdtReports": 0,
        "missingRepairDetails": 0,
        "missingRepairVikReports": 0,
        "missingRepairNdtReports": 0,
        "missingRepairDupNdtReports": 0,
        "missingResponsiblePerson": 0,
    }
    missing_items: list[dict[str, Any]] = []
    not_req = NdtMethodEnum.NOT_REQUIRED.value
    not_cond = ControlResultEnum.NOT_CONDUCTED.value

    for j in joints:
        fields: list[dict[str, str]] = []
        if not getattr(j, "welding_date", None):
            fields.append({"field": "weldingDate", "label": "Дата сварки"})
            summary["missingDates"] += 1

        if not (getattr(j, "welder_stamps_list", None) or _has_text(getattr(j, "welder_stamp", None))):
            fields.append({"field": "welderStamp", "label": "Клеймо сварщика"})
            summary["missingWelders"] += 1

        if not _has_text(getattr(j, "tech_card_number", None)):
            fields.append({"field": "techCardNumber", "label": "Техкарта (ТК)"})
            summary["missingTechCards"] += 1

        # Primary VIK
        if _is_conducted(j.vik_result) or getattr(j, "vik_date", None) or _has_text(j.vik_report_number):
            vik_gap = False
            if not _has_text(j.vik_report_number):
                fields.append({"field": "vikReportNumber", "label": "Первичный ВИК: не указан номер заключения/акта"})
                vik_gap = True
            if not getattr(j, "vik_date", None):
                fields.append({"field": "vikDate", "label": "Первичный ВИК: не указана дата контроля"})
                vik_gap = True
            if not _s(j.vik_result) or _s(j.vik_result) == not_cond:
                fields.append({"field": "vikResult", "label": "Первичный ВИК: не указан результат контроля"})
                vik_gap = True
            if vik_gap:
                summary["missingVikReports"] += 1

        # Primary NDT
        ndt_t = _s(j.ndt_type)
        if ndt_t and ndt_t != not_req and (_is_conducted(j.ndt_result) or getattr(j, "ndt_date", None) or _has_text(j.ndt_report_number)):
            ndt_gap = False
            if not _has_text(j.ndt_report_number):
                fields.append({"field": "ndtReportNumber", "label": f"Первичный НК ({ndt_t}): не указан номер заключения"})
                ndt_gap = True
            if not getattr(j, "ndt_date", None):
                fields.append({"field": "ndtDate", "label": f"Первичный НК ({ndt_t}): не указана дата контроля"})
                ndt_gap = True
            if not _s(j.ndt_result) or _s(j.ndt_result) == not_cond:
                fields.append({"field": "ndtResult", "label": f"Первичный НК ({ndt_t}): не указан результат контроля"})
                ndt_gap = True
            if ndt_gap:
                summary["missingNdtReports"] += 1

        # Repeat/Dup NDT & Post-Repair controls for STO Gazprom
        if is_sto:
            is_primary_rep = _s(j.vik_result) in ("Ремонт", "Вырезать") or _s(j.ndt_result) in ("Ремонт", "Вырезать")
            dup_t = _s(j.dup_ndt_type)
            if not is_primary_rep and dup_t and dup_t != not_req and (_is_conducted(j.dup_ndt_result) or getattr(j, "dup_ndt_date", None) or _has_text(j.dup_ndt_report_number)):
                dup_gap = False
                if not _has_text(j.dup_ndt_report_number):
                    fields.append({"field": "dupNdtReportNumber", "label": f"Повторный/дублирующий НК ({dup_t}): не указан номер заключения"})
                    dup_gap = True
                if not getattr(j, "dup_ndt_date", None):
                    fields.append({"field": "dupNdtDate", "label": f"Повторный/дублирующий НК ({dup_t}): не указана дата контроля"})
                    dup_gap = True
                if not _is_conducted(j.dup_ndt_result):
                    fields.append({"field": "dupNdtResult", "label": f"Повторный/дублирующий НК ({dup_t}): не указан результат контроля"})
                    dup_gap = True
                if dup_gap:
                    summary["missingDupNdtReports"] += 1

            is_repair_trig = (
                is_joint_defective(j)
                or _has_text(j.repair_action)
                or getattr(j, "repair_date", None) is not None
                or _has_text(j.repair_tech_card)
                or _has_text(j.repair_welder_stamp)
            )
            if is_repair_trig:
                rep_gap = False
                is_cut = (
                    j.repair_action == "Вырезано"
                    or _s(j.vik_result) == "Вырезать"
                    or _s(j.ndt_result) == "Вырезать"
                    or _s(j.dup_ndt_result) == "Вырезать"
                )
                if not getattr(j, "repair_date", None):
                    fields.append({"field": "repairDate", "label": "Ремонт: не указана дата ремонта"})
                    rep_gap = True
                if not _has_text(j.repair_welder_stamp):
                    fields.append({"field": "repairWelderStamp", "label": "Ремонт: не указано клеймо сварщика ремонта"})
                    rep_gap = True
                if not is_cut and not _has_text(j.repair_tech_card):
                    fields.append({"field": "repairTechCard", "label": "Ремонт: не указана техкарта (ТК) на ремонт"})
                    rep_gap = True

                rep_vik_cond = _is_conducted(j.repair_vik_result) or getattr(j, "repair_vik_date", None) or _has_text(j.repair_vik_number)
                if rep_vik_cond:
                    rv_gap = False
                    if not _has_text(j.repair_vik_number):
                        fields.append({"field": "repairVikNumber", "label": "ВИК после ремонта: не указан номер заключения/акта"})
                        rv_gap = True
                    if not getattr(j, "repair_vik_date", None):
                        fields.append({"field": "repairVikDate", "label": "ВИК после ремонта: не указана дата контроля"})
                        rv_gap = True
                    if not _is_conducted(j.repair_vik_result):
                        fields.append({"field": "repairVikResult", "label": "ВИК после ремонта: не указан результат контроля"})
                        rv_gap = True
                    if rv_gap:
                        summary["missingRepairVikReports"] += 1
                        rep_gap = True

                rep_ndt_t = _s(j.repair_ndt_type)
                rep_ndt_cond = bool(rep_ndt_t) and rep_ndt_t != not_req and (_is_conducted(j.repair_ndt_result) or getattr(j, "repair_ndt_date", None) or _has_text(j.repair_ndt_number))
                if rep_ndt_cond:
                    rn_gap = False
                    if not _has_text(j.repair_ndt_number):
                        fields.append({"field": "repairNdtNumber", "label": f"НК после ремонта ({rep_ndt_t}): не указан номер заключения"})
                        rn_gap = True
                    if not getattr(j, "repair_ndt_date", None):
                        fields.append({"field": "repairNdtDate", "label": f"НК после ремонта ({rep_ndt_t}): не указана дата контроля"})
                        rn_gap = True
                    if not _is_conducted(j.repair_ndt_result):
                        fields.append({"field": "repairNdtResult", "label": f"НК после ремонта ({rep_ndt_t}): не указан результат контроля"})
                        rn_gap = True
                    if rn_gap:
                        summary["missingRepairNdtReports"] += 1
                        rep_gap = True

                rep_dup_t = _s(j.repair_dup_ndt_type)
                rep_dup_cond = bool(rep_dup_t) and rep_dup_t != not_req and (_is_conducted(j.repair_dup_ndt_result) or getattr(j, "repair_dup_ndt_date", None) or _has_text(j.repair_dup_ndt_number))
                if rep_dup_cond:
                    rd_gap = False
                    if not _has_text(j.repair_dup_ndt_number):
                        fields.append({"field": "repairDupNdtNumber", "label": f"Повторный/дублирующий НК после ремонта ({rep_dup_t}): не указан номер заключения"})
                        rd_gap = True
                    if not getattr(j, "repair_dup_ndt_date", None):
                        fields.append({"field": "repairDupNdtDate", "label": f"Повторный/дублирующий НК после ремонта ({rep_dup_t}): не указана дата контроля"})
                        rd_gap = True
                    if not _is_conducted(j.repair_dup_ndt_result):
                        fields.append({"field": "repairDupNdtResult", "label": f"Повторный/дублирующий НК после ремонта ({rep_dup_t}): не указан результат контроля"})
                        rd_gap = True
                    if rd_gap:
                        summary["missingRepairDupNdtReports"] += 1
                        rep_gap = True

                if not is_cut and not rep_vik_cond and not rep_ndt_cond and not rep_dup_cond:
                    fields.append({"field": "repairControlMissing", "label": "Контроль после ремонта: не внесены сведения о контроле после ремонта"})
                    rep_gap = True

                if rep_gap:
                    summary["missingRepairDetails"] += 1

        if not _has_text(j.responsible_person):
            fields.append({"field": "responsiblePerson", "label": "Ответственное лицо (мастер)"})
            summary["missingResponsiblePerson"] += 1

        if fields:
            missing_items.append(
                {
                    "jointId": str(j.id),
                    "jointNumber": j.joint_number,
                    "lineNumber": j.line_number,
                    "missingFields": fields,
                }
            )

    return JournalCompletenessResult(
        is_fully_complete=len(missing_items) == 0,
        total_joints=len(joints),
        joints_with_missing_data_count=len(missing_items),
        missing_summary=summary,
        missing_items=missing_items,
    )
