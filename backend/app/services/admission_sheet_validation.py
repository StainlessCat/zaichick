"""Structured Admission Sheet (Допускной лист КСС) selection and scope validation.

Mirrors `src/utils/admissionSheetValidation.ts` on the FastAPI backend:
- Picks the best matching Admission Sheet per welder by welding method, date, object, Ø/S, steel, position, seam, elements, coating
- Validates chronology (welding_date >= sheet.date) as a blocking error
- Validates scope parameters (method, Ø, S for both edges, steel group, welding position, seam type, element combination, electrode coating) as warnings
- Enforces STO Gazprom footnotes:
  - `**`: unequal wall-thickness ratio Smax / Smin <= max_wall_thickness_ratio (default 2.0)
  - `***`: mandatory inner root backweld reminder for unequal-wall joints DN >= 1000
"""

from __future__ import annotations

from datetime import date, datetime
from typing import Any

from app.services.naks_scope_validation import (
    does_steel_group_match,
    joint_kind_to_seam_code,
    normalize_coating_code,
    resolve_joint_steel_group_key,
)


_CAMEL_MAP: dict[str, str] = {
    "object_name": "objectName",
    "naks_cert_number": "naksCertNumber",
    "welding_type": "weldingType",
    "scope_welding_type": "scopeWeldingType",
    "scope_element_combinations": "scopeElementCombinations",
    "scope_seam_types": "scopeSeamTypes",
    "scope_weld_layers": "scopeWeldLayers",
    "scope_steel_groups": "scopeSteelGroups",
    "scope_electrode_coatings": "scopeElectrodeCoatings",
    "scope_min_wall_thickness_mm": "scopeMinWallThicknessMm",
    "scope_max_wall_thickness_mm": "scopeMaxWallThicknessMm",
    "scope_min_diameter_mm": "scopeMinDiameterMm",
    "scope_max_diameter_mm": "scopeMaxDiameterMm",
    "scope_positions": "scopePositions",
    "scope_joint_root_types": "scopeJointRootTypes",
    "max_wall_thickness_ratio": "maxWallThicknessRatio",
    "require_inner_root_backweld_dn1000": "requireInnerRootBackweldDn1000",
}


def _sheet_val(sheet: Any, key: str, default: Any = None) -> Any:
    camel = _CAMEL_MAP.get(key)
    if isinstance(sheet, dict):
        val = sheet.get(key)
        if val is None and camel:
            val = sheet.get(camel)
        return default if val is None else val
    val = getattr(sheet, key, None)
    if val is None and camel:
        val = getattr(sheet, camel, None)
    return default if val is None else val


def _parse_iso_date(raw: Any) -> date | None:
    if raw is None or raw == "":
        return None
    if isinstance(raw, datetime):
        return raw.date()
    if isinstance(raw, date):
        return raw
    text = str(raw).strip()
    if not text:
        return None
    for fmt in ("%Y-%m-%d", "%d.%m.%Y", "%d.%m.%y"):
        try:
            return datetime.strptime(text[:10], fmt).date()
        except ValueError:
            continue
    return None


def _fmt_date(d: date | None) -> str:
    return d.strftime("%d.%m.%y") if d else ""


def _fmt_range(min_v: float | None, max_v: float | None, prefix: str) -> str:
    if min_v is not None and max_v is not None:
        return f"{prefix}{min_v:g}–{max_v:g} мм"
    if min_v is not None:
        return f"{prefix} от {min_v:g} мм и выше"
    if max_v is not None:
        return f"{prefix} до {max_v:g} мм"
    return ""


def _does_method_match(sheet_method: str, joint_method: str) -> bool:
    sm = (sheet_method or "").strip().upper()
    jm = (joint_method or "").strip().upper()
    if not sm or not jm:
        return True
    if sm == jm:
        return True
    if sm == "РАД+РД" and jm in ("РАД", "РД"):
        return True
    return False


def _does_position_match(joint_pos_raw: str, scope_positions: list[str]) -> bool:
    pos = joint_pos_raw.strip().upper()
    if not pos or not scope_positions:
        return True
    allowed = [str(p).strip().upper() for p in scope_positions if p and str(p).strip()]
    if not allowed:
        return True
    if pos in allowed:
        return True
    if pos == "С":
        return "Н45" in allowed or ("В1" in allowed and "Н1" in allowed)
    if pos != "В2" and "Н45" in allowed:
        return True
    return False


def _does_object_match(sheet_obj: str | None, joint_obj: str | None) -> str:
    s = (sheet_obj or "").strip().lower()
    j = (joint_obj or "").strip().lower()
    if not s or not j:
        return "unknown"
    if s == j or s in j or j in s:
        return "match"
    return "mismatch"


def _classify_element_role(name: str) -> str:
    n = name.lower()
    if "труба" in n or "секц" in n or "патруб" in n:
        return "Труба"
    if any(tok in n for tok in ("кран", "задвижк", "клапан", "зра", "флан")):
        return "ЗРА"
    return "СДТ"


def to_admission_element_combo_code(
    elem1_name: str | None,
    elem2_name: str | None,
) -> str | None:
    n1 = (elem1_name or "").strip()
    n2 = (elem2_name or "").strip()
    if not n1 or not n2:
        return None
    t1 = _classify_element_role(n1)
    t2 = _classify_element_role(n2)
    if t1 == "Труба" and t2 == "Труба":
        return "Т+Т"
    if (t1 == "Труба" and t2 == "СДТ") or (t1 == "СДТ" and t2 == "Труба"):
        return "Т+СДТ"
    if t1 == "СДТ" and t2 == "СДТ":
        return "СДТ+СДТ"
    if (t1 == "Труба" and t2 == "ЗРА") or (t1 == "ЗРА" and t2 == "Труба"):
        return "Т+ЗРА"
    return "СДТ+ЗРА"


def select_best_admission_sheet(
    welder: Any,
    *,
    welding_type: str | None = None,
    welding_date: date | None = None,
    object_name: str | None = None,
    diameter_mm: float = 0.0,
    wall_thickness: float = 0.0,
    joint_steel_key: str = "",
    elem1_name: str | None = None,
    elem2_name: str | None = None,
    joint_kind: str | None = None,
    welding_position: str | None = None,
    electrode_coating_type: str | None = None,
) -> Any | None:
    sheets = list(getattr(welder, "admission_sheets", None) or [])
    if not sheets:
        return None
    if len(sheets) == 1:
        return sheets[0]

    weld_method = (welding_type or "").strip()
    req_seam = joint_kind_to_seam_code(joint_kind)
    req_pos = (welding_position or "").strip().upper()
    req_combo = to_admission_element_combo_code(elem1_name, elem2_name)
    req_coating = normalize_coating_code(electrode_coating_type)

    best = sheets[0]
    best_score = -10**9
    best_date = date.min

    for sheet in sheets:
        score = 0
        sheet_method = str(
            _sheet_val(sheet, "scope_welding_type")
            or _sheet_val(sheet, "welding_type")
            or ""
        ).strip()
        sheet_date = _parse_iso_date(_sheet_val(sheet, "date"))

        if weld_method:
            if sheet_method.upper() == weld_method.upper():
                score += 150
            elif _does_method_match(sheet_method, weld_method):
                score += 120
            else:
                score -= 120

        if welding_date is not None and sheet_date is not None:
            score += 60 if sheet_date <= welding_date else -80

        obj_st = _does_object_match(_sheet_val(sheet, "object_name"), object_name)
        if obj_st == "match":
            score += 50
        elif obj_st == "mismatch":
            score -= 15

        min_d = _sheet_val(sheet, "scope_min_diameter_mm")
        max_d = _sheet_val(sheet, "scope_max_diameter_mm")
        if diameter_mm > 0 and (min_d is not None or max_d is not None):
            d_ok = (min_d is None or diameter_mm >= float(min_d)) and (
                max_d is None or diameter_mm <= float(max_d)
            )
            score += 25 if d_ok else -25

        min_s = _sheet_val(sheet, "scope_min_wall_thickness_mm")
        max_s = _sheet_val(sheet, "scope_max_wall_thickness_mm")
        if wall_thickness > 0 and (min_s is not None or max_s is not None):
            s_ok = (min_s is None or wall_thickness >= float(min_s)) and (
                max_s is None or wall_thickness <= float(max_s)
            )
            score += 25 if s_ok else -25

        scope_steels = list(_sheet_val(sheet, "scope_steel_groups") or [])
        if joint_steel_key and scope_steels:
            sg_ok = any(does_steel_group_match(joint_steel_key, str(g)) for g in scope_steels)
            score += 25 if sg_ok else -25

        scope_positions = list(_sheet_val(sheet, "scope_positions") or [])
        if req_pos and scope_positions:
            score += 15 if _does_position_match(req_pos, scope_positions) else -15

        scope_seams = [str(s).strip().upper() for s in (_sheet_val(sheet, "scope_seam_types") or []) if s]
        if req_seam and scope_seams:
            score += 15 if req_seam in scope_seams else -15

        scope_combos = [
            str(c).strip().upper()
            for c in (_sheet_val(sheet, "scope_element_combinations") or [])
            if c
        ]
        if req_combo and scope_combos:
            score += 10 if req_combo.upper() in scope_combos else -10

        scope_coatings = [
            normalize_coating_code(str(c))
            for c in (_sheet_val(sheet, "scope_electrode_coatings") or [])
            if c
        ]
        if req_coating and scope_coatings:
            score += 10 if req_coating in scope_coatings else -10

        cmp_date = sheet_date or date.min
        if score > best_score or (score == best_score and cmp_date > best_date):
            best_score = score
            best = sheet
            best_date = cmp_date

    return best


def validate_welder_admission_sheet_scope(
    welder: Any,
    *,
    welding_type: str | None = None,
    welding_date: date | None = None,
    object_name: str | None = None,
    diameter_mm: float = 0.0,
    wall_thickness: float = 0.0,
    elem1_wall_thickness: float | None = None,
    elem2_wall_thickness: float | None = None,
    steel_group: str | None = None,
    elem1_material: str | None = None,
    elem2_material: str | None = None,
    elem1_name: str | None = None,
    elem2_name: str | None = None,
    joint_kind: str | None = None,
    welding_position: str | None = None,
    electrode_coating_type: str | None = None,
) -> tuple[bool, list[dict[str, Any]]]:
    """Validate joint against welder's structured admission sheets.

    Returns `(has_structured_sheets, issue_dicts)` where each dict has keys:
    `id`, `category`, `severity`, `field`, `title`, `message`.
    """
    sheets = list(getattr(welder, "admission_sheets", None) or [])
    if not sheets:
        return False, []

    joint_steel_key = resolve_joint_steel_group_key(
        steel_group=steel_group,
        elem1_material=elem1_material,
        elem2_material=elem2_material,
    )
    sheet = select_best_admission_sheet(
        welder,
        welding_type=welding_type,
        welding_date=welding_date,
        object_name=object_name,
        diameter_mm=diameter_mm,
        wall_thickness=wall_thickness,
        joint_steel_key=joint_steel_key,
        elem1_name=elem1_name,
        elem2_name=elem2_name,
        joint_kind=joint_kind,
        welding_position=welding_position,
        electrode_coating_type=electrode_coating_type,
    )
    if sheet is None:
        return False, []

    out: list[dict[str, Any]] = []
    stamp = str(getattr(welder, "stamp", "") or "")
    full_name = str(getattr(welder, "full_name", "") or "")
    sheet_num = str(_sheet_val(sheet, "number") or "б/н")
    sheet_date = _parse_iso_date(_sheet_val(sheet, "date"))
    sheet_label = f"Допускной лист № {sheet_num}" + (
        f" от {_fmt_date(sheet_date)}" if sheet_date else ""
    )

    # 1. Chronology check (error)
    if welding_date is not None and sheet_date is not None and welding_date < sheet_date:
        out.append(
            {
                "id": f"chr-admission-sheet-{stamp}",
                "category": "chronology",
                "severity": "error",
                "field": "welder_stamp",
                "title": f"Сварка раньше даты допускного листа ({stamp})",
                "message": (
                    f"Дата сварки ({_fmt_date(welding_date)}) раньше оформления "
                    f"{sheet_label.lower()}."
                ),
            }
        )

    # 2. Welding method check
    sheet_method = str(
        _sheet_val(sheet, "scope_welding_type") or _sheet_val(sheet, "welding_type") or ""
    ).strip()
    joint_method = (welding_type or "").strip()
    if joint_method and sheet_method and not _does_method_match(sheet_method, joint_method):
        out.append(
            {
                "id": f"tech-adm-method-{stamp}",
                "category": "tech",
                "severity": "warning",
                "field": "welding_type",
                "title": f"Способ сварки не входит в Допускной лист КСС ({stamp})",
                "message": (
                    f"Для сварщика {full_name} отсутствует Допускной лист КСС на способ "
                    f"«{joint_method}» (найден {sheet_label} на «{sheet_method}»)."
                ),
            }
        )

    # 3. Diameter bounds
    min_d = _sheet_val(sheet, "scope_min_diameter_mm")
    max_d = _sheet_val(sheet, "scope_max_diameter_mm")
    if diameter_mm > 0 and (min_d is not None or max_d is not None):
        below_min = min_d is not None and diameter_mm < float(min_d)
        above_max = max_d is not None and diameter_mm > float(max_d)
        if below_min or above_max:
            r_str = _fmt_range(
                float(min_d) if min_d is not None else None,
                float(max_d) if max_d is not None else None,
                "Ø",
            )
            out.append(
                {
                    "id": f"tech-adm-diameter-{stamp}",
                    "category": "tech",
                    "severity": "warning",
                    "field": "diameter_mm",
                    "title": f"Диаметр стыка вне области Допускного листа КСС ({stamp})",
                    "message": (
                        f"{sheet_label}: диаметр стыка Ø{diameter_mm:g} мм выходит "
                        f"за область распространения КСС ({r_str})."
                    ),
                }
            )

    # 4. Wall thickness bounds (check both edges)
    s1 = float(elem1_wall_thickness) if elem1_wall_thickness else float(wall_thickness or 0)
    s2 = float(elem2_wall_thickness) if elem2_wall_thickness else float(wall_thickness or 0)
    walls_to_check = sorted({w for w in (s1, s2) if w > 0})
    min_s = _sheet_val(sheet, "scope_min_wall_thickness_mm")
    max_s = _sheet_val(sheet, "scope_max_wall_thickness_mm")
    if walls_to_check and (min_s is not None or max_s is not None):
        bad_wall = next(
            (
                w
                for w in walls_to_check
                if (min_s is not None and w < float(min_s))
                or (max_s is not None and w > float(max_s))
            ),
            None,
        )
        if bad_wall is not None:
            r_str = _fmt_range(
                float(min_s) if min_s is not None else None,
                float(max_s) if max_s is not None else None,
                "S",
            )
            out.append(
                {
                    "id": f"tech-adm-thickness-{stamp}",
                    "category": "tech",
                    "severity": "warning",
                    "field": "wall_thickness",
                    "title": f"Толщина стенки вне области Допускного листа КСС ({stamp})",
                    "message": (
                        f"{sheet_label}: толщина стенки S={bad_wall:g} мм выходит "
                        f"за область распространения КСС ({r_str})."
                    ),
                }
            )

    # 5. Steel groups
    scope_steels = [str(g) for g in (_sheet_val(sheet, "scope_steel_groups") or []) if g]
    if joint_steel_key and scope_steels:
        if not any(does_steel_group_match(joint_steel_key, g) for g in scope_steels):
            out.append(
                {
                    "id": f"tech-adm-steel-{stamp}",
                    "category": "tech",
                    "severity": "warning",
                    "field": "welder_stamp",
                    "title": f"Группа стали не входит в Допускной лист КСС ({stamp})",
                    "message": (
                        f"{sheet_label}: группа стали стыка «{joint_steel_key}» не входит "
                        f"в область распространения КСС [{', '.join(scope_steels)}]."
                    ),
                }
            )

    # 6. Welding position
    req_pos = (welding_position or "").strip().upper()
    scope_positions = [str(p) for p in (_sheet_val(sheet, "scope_positions") or []) if p]
    if req_pos and scope_positions and not _does_position_match(req_pos, scope_positions):
        out.append(
            {
                "id": f"tech-adm-position-{stamp}",
                "category": "tech",
                "severity": "warning",
                "field": "welding_position",
                "title": f"Положение при сварке не входит в Допускной лист КСС ({stamp})",
                "message": (
                    f"{sheet_label}: положение «{req_pos}» не входит в область "
                    f"распространения КСС [{', '.join(scope_positions)}]."
                ),
            }
        )

    # 7. Seam type
    req_seam = joint_kind_to_seam_code(joint_kind)
    scope_seams = [str(s) for s in (_sheet_val(sheet, "scope_seam_types") or []) if s]
    if req_seam and scope_seams and req_seam not in [s.strip().upper() for s in scope_seams]:
        out.append(
            {
                "id": f"tech-adm-seam-{stamp}",
                "category": "tech",
                "severity": "warning",
                "field": "joint_kind",
                "title": f"Вид шва не входит в Допускной лист КСС ({stamp})",
                "message": (
                    f"{sheet_label}: вид шва стыка «{req_seam}» не входит в область "
                    f"распространения КСС [{', '.join(scope_seams)}]."
                ),
            }
        )

    # 8. Element combination
    req_combo = to_admission_element_combo_code(elem1_name, elem2_name)
    scope_combos = [
        str(c) for c in (_sheet_val(sheet, "scope_element_combinations") or []) if c
    ]
    if req_combo and scope_combos and req_combo.upper() not in [c.strip().upper() for c in scope_combos]:
        out.append(
            {
                "id": f"tech-adm-elements-{stamp}",
                "category": "tech",
                "severity": "warning",
                "field": "elem2_name",
                "title": f"Сочетание деталей не входит в Допускной лист КСС ({stamp})",
                "message": (
                    f"{sheet_label}: сочетание деталей «{req_combo}» не указано "
                    f"в области распространения КСС [{', '.join(scope_combos)}]."
                ),
            }
        )

    # 9. Electrode coating
    req_coating = normalize_coating_code(electrode_coating_type)
    scope_coatings = [
        str(c) for c in (_sheet_val(sheet, "scope_electrode_coatings") or []) if c
    ]
    if req_coating and scope_coatings and req_coating not in [normalize_coating_code(c) for c in scope_coatings]:
        out.append(
            {
                "id": f"tech-adm-coating-{stamp}",
                "category": "tech",
                "severity": "warning",
                "field": "welding_materials",
                "title": f"Тип покрытия электрода не входит в Допускной лист КСС ({stamp})",
                "message": (
                    f"{sheet_label}: тип покрытия «{req_coating}» не входит в область "
                    f"распространения КСС [{', '.join(scope_coatings)}]."
                ),
            }
        )

    # 10 & 11. Footnotes ** (wall thickness ratio) and *** (DN >= 1000 unequal-wall inner backweld)
    if s1 > 0 and s2 > 0 and abs(s1 - s2) > 0.01:
        max_s_edge = max(s1, s2)
        min_s_edge = min(s1, s2)
        ratio = max_s_edge / min_s_edge
        max_ratio_raw = _sheet_val(sheet, "max_wall_thickness_ratio", 2.0)
        max_allowed_ratio = float(max_ratio_raw) if max_ratio_raw is not None else 2.0
        if ratio > max_allowed_ratio + 1e-6:
            out.append(
                {
                    "id": f"tech-adm-wall-ratio-{stamp}",
                    "category": "tech",
                    "severity": "warning",
                    "field": "elem2_wall_thickness",
                    "title": f"Превышено соотношение толщин стенок по Допускному листу ({stamp})",
                    "message": (
                        f"{sheet_label}: отношение толщин стенок Smax/Smin = "
                        f"{max_s_edge:g}/{min_s_edge:g} = {ratio:.2f} превышает допустимый "
                        f"предел ≤ {max_allowed_ratio:.1f} по сноске ** СТО Газпром. "
                        "Требуется переходная катушка или дополнительный КСС."
                    ),
                }
            )

        req_backweld = _sheet_val(sheet, "require_inner_root_backweld_dn1000", True)
        if req_backweld is not False and diameter_mm >= 1000:
            out.append(
                {
                    "id": f"tech-adm-dn1000-backweld-{stamp}",
                    "category": "tech",
                    "severity": "warning",
                    "field": "elem2_wall_thickness",
                    "title": f"Требуется подварка корня шва изнутри трубы для DN ≥ 1000 ({stamp})",
                    "message": (
                        f"{sheet_label}: для разнотолщинного стыка Ø{diameter_mm:g} мм "
                        f"({s1:g} / {s2:g} мм, DN ≥ 1000) по сноске *** СТО Газпром "
                        "обязательна подварка корневого слоя изнутри трубы."
                    ),
                }
            )

    return True, out
