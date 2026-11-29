from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Any

from app.models.enums import ControlResultEnum, NdtMethodEnum
from app.services.domain_validation import normalize_stamp, parse_stamps
from app.services.pipe_calc import calculate_equivalent_dia_inch, inch_string_to_numeric, mm_to_inch_diameter


def _s(val: Any) -> str:
    if val is None:
        return ""
    return val.value if hasattr(val, "value") else str(val)


def _has_text(val: Any) -> bool:
    return bool(val is not None and str(val).strip() != "")


def _is_conducted(val: Any) -> bool:
    return _s(val) in (
        ControlResultEnum.FIT.value,
        ControlResultEnum.REPAIR.value,
        ControlResultEnum.CUT_OUT.value,
    )


def is_joint_defective(joint: Any) -> bool:
    bad = (ControlResultEnum.REPAIR.value, ControlResultEnum.CUT_OUT.value)
    if any(
        _s(getattr(joint, attr, None)) in bad
        for attr in (
            "vik_result",
            "ndt_result",
            "dup_ndt_result",
            "repair_vik_result",
            "repair_ndt_result",
            "repair_dup_ndt_result",
        )
    ):
        return True
    if getattr(joint, "repair_action", None) in ("Ремонт", "Вырезано", "Требуется ремонт"):
        return True
    return False


def is_joint_welded(joint: Any) -> bool:
    if not getattr(joint, "welding_date", None):
        return False
    if _has_text(getattr(joint, "welder_stamp", None)):
        return True
    stamps_list = getattr(joint, "welder_stamps_list", None) or []
    return any(_has_text(s) for s in stamps_list)


def is_joint_fully_accepted(joint: Any) -> bool:
    if not is_joint_welded(joint):
        return False

    had_defect = is_joint_defective(joint)
    fit = ControlResultEnum.FIT.value
    not_req = NdtMethodEnum.NOT_REQUIRED.value
    not_cond = ControlResultEnum.NOT_CONDUCTED.value

    if not had_defect:
        primary_vik_ok = _s(getattr(joint, "vik_result", None)) == fit
        ndt_t = _s(getattr(joint, "ndt_type", None))
        primary_ndt_ok = not ndt_t or ndt_t == not_req or _s(getattr(joint, "ndt_result", None)) == fit
        dup_t = _s(getattr(joint, "dup_ndt_type", None))
        dup_r = _s(getattr(joint, "dup_ndt_result", None))
        dup_ok = not dup_t or dup_t == not_req or not dup_r or dup_r == not_cond or dup_r == fit
        return primary_vik_ok and primary_ndt_ok and dup_ok

    has_rep_vik = _has_text(getattr(joint, "repair_vik_result", None)) and _s(getattr(joint, "repair_vik_result", None)) != not_cond
    rep_ndt_t = _s(getattr(joint, "repair_ndt_type", None))
    has_rep_ndt = bool(rep_ndt_t) and rep_ndt_t != not_req and _has_text(getattr(joint, "repair_ndt_result", None)) and _s(getattr(joint, "repair_ndt_result", None)) != not_cond
    if has_rep_vik or has_rep_ndt:
        post_vik_ok = _s(getattr(joint, "repair_vik_result", None)) == fit
        post_ndt_ok = not rep_ndt_t or rep_ndt_t == not_req or _s(getattr(joint, "repair_ndt_result", None)) == fit
        rep_dup_t = _s(getattr(joint, "repair_dup_ndt_type", None))
        rep_dup_r = _s(getattr(joint, "repair_dup_ndt_result", None))
        post_dup_ok = not rep_dup_t or rep_dup_t == not_req or not rep_dup_r or rep_dup_r == not_cond or rep_dup_r == fit
        return post_vik_ok and post_ndt_ok and post_dup_ok

    had_primary_repair = _s(getattr(joint, "vik_result", None)) == ControlResultEnum.REPAIR.value or _s(getattr(joint, "ndt_result", None)) == ControlResultEnum.REPAIR.value
    dup_t = _s(getattr(joint, "dup_ndt_type", None))
    post_repair_passed = bool(dup_t) and dup_t != not_req and _s(getattr(joint, "dup_ndt_result", None)) == fit
    return had_primary_repair and post_repair_passed


def is_joint_currently_in_repair(joint: Any) -> bool:
    if not is_joint_defective(joint):
        return False
    return not is_joint_fully_accepted(joint)



@dataclass(frozen=True, slots=True)
class LineNdtProgress:
    unique_line_id: str
    total_joints: int
    welded_joints: int
    inspected_rk_count: int
    inspected_uzk_count: int
    required_rk_pct: float
    required_uzk_pct: float
    actual_rk_pct: float
    actual_uzk_pct: float
    is_rk_fulfilled: bool
    is_uzk_fulfilled: bool


def calculate_line_ndt_progress(joints: list[Any], line: Any) -> LineNdtProgress:
    line_joints = [j for j in joints if getattr(j, "unique_line_id", None) == line.unique_line_id]
    total_joints = len(line_joints)
    welded_joints = sum(1 for j in line_joints if is_joint_welded(j))
    fit = ControlResultEnum.FIT.value

    inspected_rk = 0
    inspected_uzk = 0
    for j in line_joints:
        ndt_t, ndt_r = _s(j.ndt_type), _s(j.ndt_result)
        dup_t, dup_r = _s(j.dup_ndt_type), _s(j.dup_ndt_result)
        rep_t, rep_r = _s(j.repair_ndt_type), _s(j.repair_ndt_result)
        rdup_t, rdup_r = _s(j.repair_dup_ndt_type), _s(j.repair_dup_ndt_result)

        if (
            (ndt_t in ("РК", "РК+УЗК") and ndt_r == fit)
            or (dup_t == "РК" and dup_r == fit)
            or (rep_t == "РК" and rep_r == fit)
            or (rdup_t == "РК" and rdup_r == fit)
        ):
            inspected_rk += 1

        if (
            (ndt_t in ("УЗК", "РК+УЗК") and ndt_r == fit)
            or (dup_t == "УЗК" and dup_r == fit)
            or (rep_t == "УЗК" and rep_r == fit)
            or (rdup_t == "УЗК" and rdup_r == fit)
        ):
            inspected_uzk += 1

    req_rk = float(getattr(line, "rk_percent", 0) or 0)
    req_uzk = float(getattr(line, "uzk_percent", 0) or 0)
    actual_rk = round((inspected_rk / welded_joints) * 1000) / 10 if welded_joints > 0 else 0.0
    actual_uzk = round((inspected_uzk / welded_joints) * 1000) / 10 if welded_joints > 0 else 0.0

    return LineNdtProgress(
        unique_line_id=line.unique_line_id,
        total_joints=total_joints,
        welded_joints=welded_joints,
        inspected_rk_count=inspected_rk,
        inspected_uzk_count=inspected_uzk,
        required_rk_pct=req_rk,
        required_uzk_pct=req_uzk,
        actual_rk_pct=actual_rk,
        actual_uzk_pct=actual_uzk,
        is_rk_fulfilled=actual_rk >= req_rk,
        is_uzk_fulfilled=actual_uzk >= req_uzk,
    )



