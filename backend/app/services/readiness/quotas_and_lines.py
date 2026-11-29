from __future__ import annotations

import math
from collections import defaultdict
from dataclasses import dataclass
from typing import Any

from app.models.enums import ControlResultEnum, NdtMethodEnum
from app.services.domain_validation import normalize_stamp, parse_stamps
from app.services.pipe_calc import calculate_equivalent_dia_inch

from .common import (
    _has_text,
    _s,
    is_joint_defective,
    is_joint_fully_accepted,
    is_joint_welded,
)

@dataclass(frozen=True, slots=True)
class WelderNdtQuotaReport:
    stamp: str
    full_name: str
    total_welded: int
    inspected_count: int
    passed_count: int
    defect_count: int
    actual_ndt_pct: float
    required_ndt_pct: float
    is_compliant: bool
    has_minimum_joint_inspected: bool
    penalty_required_joints: int
    status: str  # 'compliant' | 'warning' | 'penalty_required' | 'critical'
    details: str


def calculate_welder_ndt_quotas(
    joints: list[Any], lines: list[Any] | None = None
) -> list[WelderNdtQuotaReport]:
    line_map = {line_item.unique_line_id: line_item for line_item in (lines or []) if getattr(line_item, "unique_line_id", None)}
    stats: dict[str, dict[str, Any]] = {}
    finished_bad_excluded = {ControlResultEnum.NOT_CONDUCTED.value, ControlResultEnum.IN_WORK.value}
    bad_results = {ControlResultEnum.REPAIR.value, ControlResultEnum.CUT_OUT.value}
    fit = ControlResultEnum.FIT.value
    not_req = NdtMethodEnum.NOT_REQUIRED.value

    for j in joints:
        stamps = parse_stamps(getattr(j, "welder_stamp", None), getattr(j, "welder_stamps_list", None))
        if not stamps:
            continue

        line = line_map.get(getattr(j, "unique_line_id", ""))
        line_required_pct = 100.0
        if line is not None:
            cat = (getattr(line, "pipeline_category", "") or "").upper().strip()
            ql = (getattr(line, "quality_level", "") or "").upper().strip()
            if "III" in cat or "IV" in cat or ql in ("С", "C"):
                line_required_pct = max(
                    float(getattr(line, "rk_percent", 0) or 0),
                    float(getattr(line, "uzk_percent", 0) or 0),
                    20.0,
                )

        is_welded = getattr(j, "welding_date", None) is not None
        has_primary = (
            _s(j.ndt_result) not in finished_bad_excluded
            and _s(j.ndt_result) != ""
            and _s(j.ndt_type) != not_req
        )
        has_dup = (
            _s(j.dup_ndt_result) not in finished_bad_excluded
            and _s(j.dup_ndt_result) != ""
            and _s(j.dup_ndt_type) != not_req
        )
        has_rep = (
            _s(j.repair_ndt_result) not in finished_bad_excluded
            and _s(j.repair_ndt_result) != ""
            and _s(j.repair_ndt_type) not in ("", not_req)
        )
        is_defect = (
            _s(j.ndt_result) in bad_results
            or _s(j.vik_result) in bad_results
            or _s(j.dup_ndt_result) in bad_results
        )
        has_ndt = has_primary or has_dup or has_rep
        is_passed = is_joint_fully_accepted(j) or (
            not is_defect and (_s(j.ndt_result) == fit or _s(j.dup_ndt_result) == fit)
        )

        for stamp in stamps:
            key = normalize_stamp(stamp)
            if key not in stats:
                stats[key] = {
                    "stamp": stamp,
                    "full_name": getattr(j, "welder_full_name", "") or "",
                    "welded": 0,
                    "inspected": 0,
                    "defects": 0,
                    "passed": 0,
                    "required_pct": line_required_pct,
                }
            st = stats[key]
            if not st["full_name"] and getattr(j, "welder_full_name", None):
                st["full_name"] = j.welder_full_name
            if line_required_pct > st["required_pct"]:
                st["required_pct"] = line_required_pct
            if is_welded:
                st["welded"] += 1
            if has_ndt:
                st["inspected"] += 1
            if is_defect:
                st["defects"] += 1
            if is_passed and not is_defect:
                st["passed"] += 1

    reports: list[WelderNdtQuotaReport] = []
    for st in stats.values():
        total_w = st["welded"]
        insp = st["inspected"]
        defects = st["defects"]
        passed = st["passed"]
        req_pct = st["required_pct"]
        actual_pct = round((insp / total_w) * 1000) / 10 if total_w > 0 else 0.0
        has_min = total_w == 0 or insp >= 1

        penalty = defects * 2
        req_total_penalty = math.ceil((total_w * req_pct) / 100.0) + penalty
        penalty_ok = defects == 0 or (
            total_w >= req_total_penalty
            and insp >= req_total_penalty
            and passed >= math.ceil((total_w * req_pct) / 100.0)
        )

        is_compliant = True
        status_code = "compliant"
        details = "Нормативы неразрушающего контроля полностью выполнены."
        if total_w > 0 and insp == 0:
            is_compliant = False
            status_code = "critical"
            details = (
                f"Ни один из {total_w} сваренных стыков не проконтролирован! "
                f"Требуется не менее 1 стыка и {req_pct:g}%."
            )
        elif defects > 0 and not penalty_ok:
            is_compliant = False
            status_code = "penalty_required"
            details = (
                f"Выявлен брак ({defects} стык(ов)). По п. 5.7 СТО 15-1.3-004-2023 "
                f"назначен штрафной контроль (+{penalty} стык(ов))."
            )
        elif actual_pct < req_pct:
            is_compliant = False
            status_code = "warning"
            details = (
                f"Фактический объем контроля {actual_pct}% ниже требуемого ({req_pct:g}%). "
                f"Проконтролировано {insp} из {total_w}."
            )

        reports.append(
            WelderNdtQuotaReport(
                stamp=st["stamp"],
                full_name=st["full_name"],
                total_welded=total_w,
                inspected_count=insp,
                passed_count=passed,
                defect_count=defects,
                actual_ndt_pct=actual_pct,
                required_ndt_pct=req_pct,
                is_compliant=is_compliant,
                has_minimum_joint_inspected=has_min,
                penalty_required_joints=penalty,
                status=status_code,
                details=details,
            )
        )

    reports.sort(key=lambda r: (r.is_compliant, -r.total_welded))
    return reports


@dataclass(frozen=True, slots=True)
class LineCompletionStatus:
    is_completed: bool
    total_joints: int
    welded_joints: int
    controlled_joints: int
    status_label: str
    ndt_status: str  # 'sufficient' | 'insufficient' | 'no_welding'
    ndt_status_badge: str
    rk_required: int
    rk_controlled: int
    uzk_required: int
    uzk_controlled: int
    welder_ndt_deficits: list[str]
    joints_readiness_pct: float = 0.0
    total_edi: float = 0.0
    welded_edi: float = 0.0
    edi_readiness_pct: float = 0.0


def _joint_edi_value(joint: Any) -> float:
    raw = getattr(joint, "equiv_diameter_inch", None)
    if raw is not None:
        try:
            val = float(raw)
            if not math.isnan(val) and val >= 0:
                return val
        except (TypeError, ValueError):
            pass
    diam_in = getattr(joint, "diameter_inch", None) or getattr(joint, "diameter_mm", 0)
    wall = float(getattr(joint, "wall_thickness", 0) or 0)
    return float(calculate_equivalent_dia_inch(diam_in, wall))


def compute_line_list_item_status(line: Any, all_joints: list[Any]) -> LineCompletionStatus:
    line_id = getattr(line, "id", None)
    unique_line_id = getattr(line, "unique_line_id", None)
    line_joints = [
        j for j in all_joints
        if (line_id is not None and getattr(j, "line_id", None) == line_id)
        or (unique_line_id is not None and getattr(j, "unique_line_id", None) == unique_line_id)
    ]
    rk_plan_pct = float(getattr(line, "rk_percent", 0) or 0)
    uzk_plan_pct = float(getattr(line, "uzk_percent", 0) or 0)

    if not line_joints:
        return LineCompletionStatus(
            is_completed=False,
            total_joints=0,
            welded_joints=0,
            controlled_joints=0,
            status_label=getattr(line, "manual_status", None) or "Стыки не внесены",
            ndt_status="no_welding",
            ndt_status_badge="Нет сварки",
            rk_required=0,
            rk_controlled=0,
            uzk_required=0,
            uzk_controlled=0,
            welder_ndt_deficits=[],
            joints_readiness_pct=0.0,
            total_edi=0.0,
            welded_edi=0.0,
            edi_readiness_pct=0.0,
        )

    total_joints = len(line_joints)
    welded_joints_list = [j for j in line_joints if is_joint_welded(j)]
    welded_count = len(welded_joints_list)
    controlled_joints = sum(1 for j in welded_joints_list if is_joint_fully_accepted(j))

    total_edi_raw = sum(_joint_edi_value(j) for j in line_joints)
    welded_edi_raw = sum(_joint_edi_value(j) for j in welded_joints_list)
    total_edi = round(total_edi_raw, 2)
    welded_edi = round(welded_edi_raw, 2)
    joints_readiness_pct = round((welded_count / total_joints) * 100.0, 1) if total_joints > 0 else 0.0
    edi_readiness_pct = round((welded_edi_raw / total_edi_raw) * 100.0, 1) if total_edi_raw > 0 else 0.0

    rk_required = math.ceil((welded_count * rk_plan_pct) / 100.0) if rk_plan_pct > 0 else 0
    uzk_required = math.ceil((welded_count * uzk_plan_pct) / 100.0) if uzk_plan_pct > 0 else 0

    fit = ControlResultEnum.FIT.value
    rk_controlled = sum(
        1
        for j in welded_joints_list
        if (_s(j.ndt_type) in ("РК", "РК+УЗК") and _s(j.ndt_result) == fit)
        or (_s(j.dup_ndt_type) == "РК" and _s(j.dup_ndt_result) == fit)
        or (_s(j.repair_ndt_type) == "РК" and _s(j.repair_ndt_result) == fit)
        or (_s(j.repair_dup_ndt_type) == "РК" and _s(j.repair_dup_ndt_result) == fit)
    )
    uzk_controlled = sum(
        1
        for j in welded_joints_list
        if (_s(j.ndt_type) in ("УЗК", "РК+УЗК") and _s(j.ndt_result) == fit)
        or (_s(j.dup_ndt_type) == "УЗК" and _s(j.dup_ndt_result) == fit)
        or (_s(j.repair_ndt_type) == "УЗК" and _s(j.repair_ndt_result) == fit)
        or (_s(j.repair_dup_ndt_type) == "УЗК" and _s(j.repair_dup_ndt_result) == fit)
    )

    # Per-welder check within the line
    welder_map: dict[str, dict[str, int]] = {}
    not_req = NdtMethodEnum.NOT_REQUIRED.value
    open_bad = {ControlResultEnum.REPAIR.value, ControlResultEnum.CUT_OUT.value}
    for j in welded_joints_list:
        stamps = parse_stamps(j.welder_stamp, j.welder_stamps_list)
        if not stamps:
            stamps = ["Б/К"]
        rep_ndt_closed = _s(j.repair_ndt_type) not in ("", not_req) and _s(j.repair_ndt_result) == fit
        rep_dup_closed = _s(j.repair_dup_ndt_type) not in ("", not_req) and _s(j.repair_dup_ndt_result) == fit
        has_open_defect = (_s(j.ndt_result) in open_bad or _s(j.dup_ndt_result) in open_bad) and not (
            rep_ndt_closed or rep_dup_closed
        )
        has_any_ndt = not has_open_defect and (
            (_s(j.ndt_type) != not_req and _s(j.ndt_result) == fit)
            or (_s(j.dup_ndt_type) != not_req and _s(j.dup_ndt_result) == fit)
            or rep_ndt_closed
            or rep_dup_closed
        )
        for st in stamps:
            cur = welder_map.setdefault(st, {"welded": 0, "controlled": 0})
            cur["welded"] += 1
            if has_any_ndt:
                cur["controlled"] += 1

    req_welder_pct = max(rk_plan_pct, uzk_plan_pct)
    welder_deficits: list[str] = []
    if req_welder_pct > 0:
        for stamp, st in welder_map.items():
            req_cnt = max(1, math.ceil((st["welded"] * req_welder_pct) / 100.0))
            if st["controlled"] < req_cnt:
                welder_deficits.append(f"{stamp}: {st['controlled']}/{st['welded']} (план ≥{req_cnt})")

    is_rk_ok = rk_controlled >= rk_required
    is_uzk_ok = uzk_controlled >= uzk_required
    is_welder_ok = len(welder_deficits) == 0

    if welded_count == 0:
        return LineCompletionStatus(
            is_completed=False,
            total_joints=total_joints,
            welded_joints=0,
            controlled_joints=0,
            status_label=f"В работе (стыки добавлены: {total_joints}, сварка не начата)",
            ndt_status="no_welding",
            ndt_status_badge="Нет сварки",
            rk_required=rk_required,
            rk_controlled=0,
            uzk_required=uzk_required,
            uzk_controlled=0,
            welder_ndt_deficits=[],
            joints_readiness_pct=0.0,
            total_edi=total_edi,
            welded_edi=0.0,
            edi_readiness_pct=0.0,
        )

    is_ndt_sufficient = is_rk_ok and is_uzk_ok and is_welder_ok
    ndt_status = "sufficient" if is_ndt_sufficient else "insufficient"
    ndt_badge = "Достаточно НК" if is_ndt_sufficient else "Недостаточно НК"
    is_completed = controlled_joints == total_joints

    details: list[str] = []
    if rk_required > 0:
        details.append(f"РК {rk_controlled}/{rk_required}")
    if uzk_required > 0:
        details.append(f"УЗК {uzk_controlled}/{uzk_required}")
    detail_info = f" ({', '.join(details)})" if details else ""
    deficit_note = f" [дефицит по клеймам: {', '.join(welder_deficits)}]" if welder_deficits else ""

    if is_completed and is_ndt_sufficient:
        status_label = f"Все стыки сварены и проконтролированы ({total_joints}/{total_joints}){detail_info}"
    elif is_completed:
        status_label = (
            f"Все стыки сварены и проконтролированы ({total_joints}/{total_joints})"
            f" — {ndt_badge}{detail_info}{deficit_note}"
        )
    else:
        status_label = (
            f"{ndt_badge} — Сдано {controlled_joints}/{total_joints} "
            f"(свар. {welded_count}){detail_info}{deficit_note}"
        )

    return LineCompletionStatus(
        is_completed=is_completed,
        total_joints=total_joints,
        welded_joints=welded_count,
        controlled_joints=controlled_joints,
        status_label=status_label,
        ndt_status=ndt_status,
        ndt_status_badge=ndt_badge,
        rk_required=rk_required,
        rk_controlled=rk_controlled,
        uzk_required=uzk_required,
        uzk_controlled=uzk_controlled,
        welder_ndt_deficits=welder_deficits,
        joints_readiness_pct=joints_readiness_pct,
        total_edi=total_edi,
        welded_edi=welded_edi,
        edi_readiness_pct=edi_readiness_pct,
    )
