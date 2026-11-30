from __future__ import annotations

import math
import re
from dataclasses import dataclass
from datetime import date
from typing import Any

from app.models.enums import ControlResultEnum, NdtMethodEnum
from app.services.admission_sheet_validation import (
    validate_welder_admission_sheet_scope,
)
from app.services.naks_scope_validation import (
    add_six_months,
    does_steel_group_match,
    get_cert_steel_groups,
    joint_kind_to_seam_code,
    normalize_coating_code,
    requires_gazprom_attestation,
    resolve_cert_bounds_for_steel,
    resolve_joint_steel_group_key,
    select_best_naks_cert,
)
from app.services.pipe_calc import (
    detect_lrv_element_type,
    get_max_weld_ends_for_element,
    get_steel_class,
    is_second_repair_forbidden,
    validate_preheat_temperature,
)


@dataclass(frozen=True, slots=True)
class ValidationIssue:
    id: str
    category: str  # 'chronology' | 'tech' | 'ndt' | 'referential' | 'boundary'
    severity: str  # 'error' | 'warning'
    field: str | None
    title: str
    message: str


@dataclass(frozen=True, slots=True)
class JointValidationSummary:
    is_valid_to_save: bool
    errors: list[ValidationIssue]
    warnings: list[ValidationIssue]
    all_issues: list[ValidationIssue]


def normalize_stamp(stamp: str | None) -> str:
    return re.sub(r"\s+", "", (stamp or "")).upper()


def parse_stamps(welder_stamp: str | None, welder_stamps_list: list[str] | None) -> list[str]:
    if welder_stamps_list:
        return [s.strip() for s in welder_stamps_list if s and s.strip()]
    if welder_stamp:
        return [s.strip() for s in re.split(r"[,;/+]+", welder_stamp) if s and s.strip()]
    return []


def _parse_decimal(val: Any) -> float | None:
    if val is None or val == "":
        return None
    if isinstance(val, (int, float)):
        f = float(val)
        return None if math.isnan(f) else f
    clean = str(val).strip().replace(",", ".")
    if not clean:
        return None
    try:
        return float(clean)
    except ValueError:
        return None


def _enum_str(val: Any) -> str:
    if val is None:
        return ""
    return val.value if hasattr(val, "value") else str(val)


def _fmt_date(d: date | None) -> str:
    return d.strftime("%d.%m.%y") if d else ""


def extract_rd_suffix(rd_code: str) -> str:
    trimmed = (rd_code or "").strip()
    if not trimmed:
        return ""
    last_dot = trimmed.rfind(".")
    if last_dot == -1:
        return trimmed
    tail = trimmed[last_dot + 1 :].strip()
    prefix = trimmed[:last_dot].strip()
    if prefix.endswith("045.0077") and "0092.049" in prefix:
        return tail
    tokens = [t for t in re.split(r"[.\s/]+", prefix) if t]
    ignored = {"0092", "049", "р", "13", "1", "0004", "045", "0077"}
    distinctive = "-".join([t for t in tokens if t.lower() not in ignored][-2:])
    return f"{distinctive}-{tail}" if distinctive else tail


def build_unique_line_id(rd_code: str, line_number: str) -> str:
    suffix = extract_rd_suffix(rd_code)
    clean_line = (line_number or "").strip()
    if not suffix and not clean_line:
        return ""
    if not suffix:
        return clean_line
    if not clean_line:
        return suffix
    return f"{suffix}-{clean_line}"


def check_welder_method_compliance(welder: Any, welding_type: str | None) -> bool:
    weld_method = (welding_type or "").strip()
    if not weld_method:
        return True
    allowed = list(getattr(welder, "allowed_methods", None) or [])
    if not allowed:
        return True
    if weld_method in allowed:
        return True
    if weld_method == "РАД+РД":
        return "РАД+РД" in allowed or ("РАД" in allowed and "РД" in allowed)
    if weld_method in ("РАД", "РД") and "РАД+РД" in allowed:
        return True
    return False


def validate_welder_naks_attestation(
    welder: Any,
    *,
    diameter_mm: float,
    wall_thickness: float,
    welding_type: str | None = None,
    steel_group: str | None = None,
    elem1_material: str | None = None,
    elem2_material: str | None = None,
    ntd: str | None = None,
    welding_date: date | None = None,
    joint_kind: str | None = None,
    electrode_coating_type: str | None = None,
    welding_position: str | None = None,
) -> list[ValidationIssue]:
    """Validate NAKS scope (Gazprom/OPO contour, per-steel-group diameter & wall thickness with open upper bounds, steel group, seam type, electrode coating, welding position)."""
    issues: list[ValidationIssue] = []
    if welder is None:
        return issues

    joint_steel_key = resolve_joint_steel_group_key(
        steel_group=steel_group,
        elem1_material=elem1_material,
        elem2_material=elem2_material,
    )
    specific_cert = select_best_naks_cert(
        welder,
        welding_type=welding_type,
        ntd=ntd,
        joint_steel_key=joint_steel_key,
        diameter_mm=diameter_mm,
        wall_thickness=wall_thickness,
        welding_date=welding_date,
        joint_kind=joint_kind,
        electrode_coating_type=electrode_coating_type,
        welding_position=welding_position,
    )

    stamp = getattr(welder, "stamp", "")
    cert_hint = (
        f" по удостоверению {getattr(specific_cert, 'cert_number', '')}"
        if specific_cert is not None and getattr(specific_cert, "cert_number", None)
        else ""
    )

    # 0. Gazprom contour check (when NTD requires ПАО «Газпром» and welder uses structured OPO/Gazprom certs)
    if requires_gazprom_attestation(ntd) and specific_cert is not None:
        naks_certs = list(getattr(welder, "naks_certs", None) or [])
        has_structured_contours = any(
            bool(getattr(c, "is_gazprom_attested", False))
            or bool(getattr(c, "opo_groups", None))
            for c in naks_certs
        )
        if has_structured_contours and not bool(getattr(specific_cert, "is_gazprom_attested", False)):
            issues.append(
                ValidationIssue(
                    id=f"naks-gazprom-{stamp}",
                    category="tech",
                    severity="warning",
                    field="welder_stamp",
                    title=f"Нет допуска ПАО «Газпром» ({stamp})",
                    message=(
                        f"Для НТД «{ntd}» требуется аттестация с учётом требований ПАО «Газпром». "
                        f"У сварщика {stamp} подобрано общепромышленное удостоверение "
                        f"{getattr(specific_cert, 'cert_number', '')}."
                    ),
                )
            )

    min_d, max_d, min_s, max_s, scope_label = resolve_cert_bounds_for_steel(
        specific_cert, welder, joint_steel_key
    )
    steel_hint = f" для {scope_label}" if scope_label else ""

    # 1. Diameter bounds (independent min and max — supports open upper bound «от X и выше»)
    if diameter_mm > 0:
        d_below = min_d is not None and diameter_mm < float(min_d)
        d_above = max_d is not None and diameter_mm > float(max_d)
        if d_below or d_above:
            range_str = (
                f"от Ø{min_d:g} мм и выше"
                if min_d is not None and max_d is None
                else f"до Ø{max_d:g} мм"
                if min_d is None and max_d is not None
                else f"Ø{min_d:g}–{max_d:g} мм"
            )
            issues.append(
                ValidationIssue(
                    id=f"naks-diam-{stamp}",
                    category="tech",
                    severity="warning",
                    field="welder_stamp",
                    title=f"Диаметр вне области аттестации НАКС ({stamp})",
                    message=(
                        f"Диаметр стыка Ø{diameter_mm:g} мм выходит за границы аттестации "
                        f"НАКС сварщика {stamp} ({range_str}{steel_hint}){cert_hint}."
                    ),
                )
            )

    # 2. Wall thickness bounds (independent min and max — supports open upper bound «от X и выше»)
    if wall_thickness > 0:
        s_below = min_s is not None and wall_thickness < float(min_s)
        s_above = max_s is not None and wall_thickness > float(max_s)
        if s_below or s_above:
            range_str = (
                f"от S{min_s:g} мм и выше"
                if min_s is not None and max_s is None
                else f"до S{max_s:g} мм"
                if min_s is None and max_s is not None
                else f"S{min_s:g}–{max_s:g} мм"
            )
            issues.append(
                ValidationIssue(
                    id=f"naks-wall-{stamp}",
                    category="tech",
                    severity="warning",
                    field="welder_stamp",
                    title=f"Толщина стенки вне области аттестации НАКС ({stamp})",
                    message=(
                        f"Толщина стенки S{wall_thickness:g} мм выходит за границы аттестации "
                        f"НАКС сварщика {stamp} ({range_str}{steel_hint}){cert_hint}."
                    ),
                )
            )

    # 3. Steel group scope (strict canonical match — prevents false approval on dissimilar M03+M01)
    if joint_steel_key:
        allowed_groups = get_cert_steel_groups(specific_cert, welder)
        if allowed_groups:
            if not any(does_steel_group_match(joint_steel_key, g) for g in allowed_groups):
                issues.append(
                    ValidationIssue(
                        id=f"naks-steel-{stamp}",
                        category="tech",
                        severity="warning",
                        field="welder_stamp",
                        title=f"Группа стали вне области НАКС ({stamp})",
                        message=(
                            f"Группа стали стыка ({steel_group or joint_steel_key}) не входит в аттестованные "
                            f"группы сварщика {stamp} ({', '.join(allowed_groups)}){cert_hint}."
                        ),
                    )
                )

    # 4. Seam type check (СШ / УШ)
    req_seam = joint_kind_to_seam_code(joint_kind)
    cert_seams = [
        str(s).strip().upper()
        for s in (getattr(specific_cert, "seam_types", None) or [])
        if s
    ]
    if req_seam and cert_seams and req_seam not in cert_seams:
        issues.append(
            ValidationIssue(
                id=f"naks-seam-{stamp}",
                category="tech",
                severity="warning",
                field="welder_stamp",
                title=f"Вид шва вне области НАКС ({stamp})",
                message=(
                    f"Вид шва стыка ({req_seam}) не входит в допуск сварщика {stamp} "
                    f"({', '.join(cert_seams)}){cert_hint}."
                ),
            )
        )

    # 5. Electrode coating type check (Б, Р, РЦ, Ц...) for РД / РАД+РД
    req_coating = normalize_coating_code(electrode_coating_type)
    weld_method_str = (welding_type or "").strip()
    is_rd_method = not weld_method_str or "РД" in weld_method_str
    cert_coatings = [
        normalize_coating_code(c)
        for c in (getattr(specific_cert, "electrode_coating_types", None) or [])
        if c
    ]
    if is_rd_method and req_coating and cert_coatings and req_coating not in cert_coatings:
        issues.append(
            ValidationIssue(
                id=f"naks-coating-{stamp}",
                category="tech",
                severity="warning",
                field="welding_materials",
                title=f"Тип покрытия электрода вне области НАКС ({stamp})",
                message=(
                    f"Тип покрытия электрода «{req_coating}» не входит в область аттестации "
                    f"сварщика {stamp} ({', '.join(cert_coatings)}){cert_hint}."
                ),
            )
        )

    # 6. Welding position check (В1, Г, Н1, Н2, Н45, П1, П2)
    req_pos = (welding_position or "").strip().upper()
    cert_positions = [
        str(p).strip().upper()
        for p in (getattr(specific_cert, "welding_positions", None) or [])
        if p
    ]
    if req_pos and cert_positions and req_pos not in cert_positions:
        issues.append(
            ValidationIssue(
                id=f"naks-pos-{stamp}",
                category="tech",
                severity="warning",
                field="welder_stamp",
                title=f"Положение сварки вне области НАКС ({stamp})",
                message=(
                    f"Положение сварки «{req_pos}» не входит в область аттестации "
                    f"сварщика {stamp} ({', '.join(cert_positions)}){cert_hint}."
                ),
            )
        )

    return issues


def validate_weld_joint_comprehensive(
    *,
    joint: Any,
    all_joints: list[Any],
    matched_line: Any | None = None,
    lrv_catalog: list[Any] | None = None,
    welders: list[Any] | None = None,
    tech_cards: list[Any] | None = None,
    welding_materials: list[Any] | None = None,
    max_allowed_year: int = 2027,
) -> JointValidationSummary:
    """
    Python port of validateWeldJointComprehensive (Blocks 1-5):
    chronology, NAKS certs/methods/scope, WPS & preheat, LRV quotas, STO repair rules,
    NDT/VIK rules, duplicate number check, factory ends, and geometric/physical boundaries.
    """
    issues: list[ValidationIssue] = []
    lrv_catalog = lrv_catalog or []
    welders = welders or []
    tech_cards = tech_cards or []
    welding_materials = welding_materials or []

    diam = float(getattr(joint, "diameter_mm", 0) or 0)
    wall = float(getattr(joint, "wall_thickness", 0) or 0)
    elem1_wall = float(getattr(joint, "elem1_wall_thickness", None) or wall)
    elem2_wall = float(getattr(joint, "elem2_wall_thickness", None) or wall)

    # BLOCK 5: Boundary checks
    if diam < 10 or diam > 2520:
        issues.append(
            ValidationIssue(
                id="bnd-diam-range",
                category="boundary",
                severity="error",
                field="diameter_mm",
                title="Недопустимый диаметр стыка",
                message=f"Диаметр стыка ({diam:g} мм) выходит за допустимые пределы (10…2520 мм).",
            )
        )

    if wall < 1.0 or wall > 150.0:
        issues.append(
            ValidationIssue(
                id="bnd-wall-range",
                category="boundary",
                severity="error",
                field="wall_thickness",
                title="Недопустимая толщина стенки",
                message=f"Толщина стенки ({wall:g} мм) должна быть в диапазоне от 1.0 до 150.0 мм.",
            )
        )
    elif diam > 0 and wall >= diam / 2:
        issues.append(
            ValidationIssue(
                id="bnd-wall-vs-diam",
                category="boundary",
                severity="error",
                field="wall_thickness",
                title="Физически невозможная геометрия трубы",
                message=(
                    f"Толщина стенки ({wall:g} мм) не может быть больше или равна половине "
                    f"наружного диаметра ({diam / 2:g} мм)."
                ),
            )
        )

    len1_raw = getattr(joint, "elem1_length", None)
    len1_num = _parse_decimal(len1_raw)
    if len1_raw and str(len1_raw).strip() != "":
        if len1_num is None or len1_num <= 0 or len1_num > 36.0:
            issues.append(
                ValidationIssue(
                    id="bnd-len1",
                    category="boundary",
                    severity="error",
                    field="elem1_length",
                    title="Некорректная длина Элемента 1",
                    message=f"Длина Элемента 1 («{len1_raw}» м) должна быть числом от 0.01 до 36.0 м.",
                )
            )

    len2_raw = getattr(joint, "elem2_length", None)
    len2_num = _parse_decimal(len2_raw)
    if len2_raw and str(len2_raw).strip() != "":
        if len2_num is None or len2_num <= 0 or len2_num > 36.0:
            issues.append(
                ValidationIssue(
                    id="bnd-len2",
                    category="boundary",
                    severity="error",
                    field="elem2_length",
                    title="Некорректная длина Элемента 2",
                    message=f"Длина Элемента 2 («{len2_raw}» м) должна быть числом от 0.01 до 36.0 м.",
                )
            )

    amb_num = getattr(joint, "ambient_temp_c", None)
    if amb_num is not None and (float(amb_num) < -65 or float(amb_num) > 60):
        issues.append(
            ValidationIssue(
                id="bnd-amb-temp",
                category="boundary",
                severity="error",
                field="ambient_temp_c",
                title="Экстремальная температура воздуха",
                message=(
                    f"Температура окружающего воздуха ({amb_num} °C) выходит за пределы "
                    "климатических норм (-65…+60 °C)."
                ),
            )
        )

    preheat_raw = getattr(joint, "preheat_temp", None)
    if preheat_raw and str(preheat_raw).strip() != "" and str(preheat_raw).strip().lower() != "н/п":
        preheat_num = _parse_decimal(preheat_raw)
        if preheat_num is None or preheat_num < 0 or preheat_num > 450:
            issues.append(
                ValidationIssue(
                    id="bnd-preheat-temp",
                    category="boundary",
                    severity="error",
                    field="preheat_temp",
                    title="Недопустимая температура подогрева",
                    message=(
                        f"Температура подогрева («{preheat_raw}» °C) должна находиться "
                        "в пределах от 0 до +450 °C или 'н/п'."
                    ),
                )
            )

    # BLOCK 1: Chronology, NAKS expiry/method/scope, materials QC
    w_date: date | None = getattr(joint, "welding_date", None)
    v_date: date | None = getattr(joint, "vik_date", None)
    n_date: date | None = getattr(joint, "ndt_date", None)
    d_date: date | None = getattr(joint, "dup_ndt_date", None)

    for label, dt in (
        ("Дата сварки", w_date),
        ("Дата ВИК", v_date),
        ("Дата НК", n_date),
        ("Дата дублирующего НК", d_date),
    ):
        if dt and dt.year > max_allowed_year:
            issues.append(
                ValidationIssue(
                    id=f"chr-future-{label}",
                    category="chronology",
                    severity="warning",
                    field=None,
                    title="Подозрительная дата из будущего",
                    message=f"{label} ({_fmt_date(dt)}) превышает горизонт {max_allowed_year} г.",
                )
            )

    vik_res = _enum_str(getattr(joint, "vik_result", ControlResultEnum.NOT_CONDUCTED))
    ndt_type = _enum_str(getattr(joint, "ndt_type", NdtMethodEnum.NOT_REQUIRED))
    ndt_res = _enum_str(getattr(joint, "ndt_result", ControlResultEnum.NOT_CONDUCTED))
    dup_type = _enum_str(getattr(joint, "dup_ndt_type", NdtMethodEnum.NOT_REQUIRED))
    dup_res = _enum_str(getattr(joint, "dup_ndt_result", ControlResultEnum.NOT_CONDUCTED))

    if w_date and v_date and vik_res != ControlResultEnum.NOT_CONDUCTED.value and v_date < w_date:
        issues.append(
            ValidationIssue(
                id="chr-vik-before-weld",
                category="chronology",
                severity="warning",
                field="vik_date",
                title="Нарушение хронологии: ВИК раньше сварки",
                message=f"Дата ВИК ({_fmt_date(v_date)}) раньше даты сварки ({_fmt_date(w_date)}).",
            )
        )

    if (
        v_date
        and n_date
        and ndt_type != NdtMethodEnum.NOT_REQUIRED.value
        and ndt_res != ControlResultEnum.NOT_CONDUCTED.value
        and n_date < v_date
    ):
        issues.append(
            ValidationIssue(
                id="chr-ndt-before-vik",
                category="chronology",
                severity="warning",
                field="ndt_date",
                title="Нарушение хронологии: НК раньше ВИК",
                message=f"Дата НК ({_fmt_date(n_date)}) раньше даты ВИК ({_fmt_date(v_date)}).",
            )
        )
    elif (
        w_date
        and n_date
        and ndt_type != NdtMethodEnum.NOT_REQUIRED.value
        and ndt_res != ControlResultEnum.NOT_CONDUCTED.value
        and n_date < w_date
    ):
        issues.append(
            ValidationIssue(
                id="chr-ndt-before-weld",
                category="chronology",
                severity="warning",
                field="ndt_date",
                title="Нарушение хронологии: НК раньше сварки",
                message=f"Дата НК ({_fmt_date(n_date)}) раньше даты сварки ({_fmt_date(w_date)}).",
            )
        )

    if (
        n_date
        and d_date
        and dup_type != NdtMethodEnum.NOT_REQUIRED.value
        and dup_res != ControlResultEnum.NOT_CONDUCTED.value
        and d_date < n_date
    ):
        issues.append(
            ValidationIssue(
                id="chr-dup-before-ndt",
                category="chronology",
                severity="warning",
                field="dup_ndt_date",
                title="Нарушение хронологии: Дублирующий НК раньше первичного НК",
                message=(
                    f"Дата дублирующего контроля ({_fmt_date(d_date)}) раньше даты "
                    f"первичного НК ({_fmt_date(n_date)})."
                ),
            )
        )

    welding_type = (getattr(joint, "welding_type", "") or "").strip()
    active_stamps = parse_stamps(
        getattr(joint, "welder_stamp", None), getattr(joint, "welder_stamps_list", None)
    )
    selected_tc = next(
        (tc for tc in tech_cards if tc.number == getattr(joint, "tech_card_number", "")),
        None,
    )

    effective_ntd = (
        getattr(selected_tc, "ntd", None)
        or (getattr(matched_line, "welding_ntd", None) if matched_line is not None else None)
    )
    elem1_mat = getattr(joint, "elem1_material", None)
    elem2_mat = getattr(joint, "elem2_material", None)
    joint_steel_key = resolve_joint_steel_group_key(
        steel_group=getattr(selected_tc, "steel_group", None),
        elem1_material=elem1_mat,
        elem2_material=elem2_mat,
    )

    for stamp in active_stamps:
        welder = next(
            (w for w in welders if normalize_stamp(w.stamp) == normalize_stamp(stamp)),
            None,
        )
        if welder is None:
            continue

        specific_cert = select_best_naks_cert(
            welder,
            welding_type=welding_type,
            ntd=effective_ntd,
            joint_steel_key=joint_steel_key,
            diameter_mm=diam,
            wall_thickness=wall,
            welding_date=w_date,
        )
        cert_num = (
            getattr(specific_cert, "cert_number", None)
            if specific_cert is not None and getattr(specific_cert, "cert_number", None)
            else welder.cert_number
        )

        exp_date = (
            getattr(specific_cert, "expiry_date", None)
            if specific_cert is not None and getattr(specific_cert, "expiry_date", None) is not None
            else getattr(welder, "cert_expiry_date", None)
        )
        if w_date and exp_date and w_date > exp_date:
            issues.append(
                ValidationIssue(
                    id=f"chr-naks-expired-{stamp}",
                    category="chronology",
                    severity="error",
                    field="welder_stamp",
                    title=f"Истек срок удостоверения НАКС ({welder.stamp})",
                    message=(
                        f"На дату сварки ({_fmt_date(w_date)}) срок действия НАКС № "
                        f"{cert_num} сварщика {welder.full_name} истёк ({_fmt_date(exp_date)})."
                    ),
                )
            )

        iss_date = (
            getattr(specific_cert, "issue_date", None)
            if specific_cert is not None and getattr(specific_cert, "issue_date", None) is not None
            else getattr(welder, "cert_issue_date", None)
        )
        if w_date and iss_date and w_date < iss_date:
            issues.append(
                ValidationIssue(
                    id=f"chr-naks-not-issued-{stamp}",
                    category="chronology",
                    severity="error",
                    field="welder_stamp",
                    title=f"Дата сварки раньше выдачи НАКС ({welder.stamp})",
                    message=(
                        f"Дата сварки ({_fmt_date(w_date)}) раньше даты выдачи НАКС № "
                        f"{cert_num} ({_fmt_date(iss_date)})."
                    ),
                )
            )

        wm_name_for_adm = getattr(joint, "welding_materials", "") or ""
        matched_mat_for_adm = next(
            (m for m in welding_materials if m.brand_and_diameter == wm_name_for_adm), None
        )
        joint_kind_for_adm = _enum_str(getattr(joint, "joint_kind", None)) or _enum_str(
            getattr(selected_tc, "joint_kind", None)
        )
        has_structured_sheets, adm_issue_dicts = validate_welder_admission_sheet_scope(
            welder,
            welding_type=welding_type,
            welding_date=w_date,
            object_name=getattr(joint, "object_name", None),
            diameter_mm=diam,
            wall_thickness=wall,
            elem1_wall_thickness=elem1_wall,
            elem2_wall_thickness=elem2_wall,
            steel_group=getattr(selected_tc, "steel_group", None),
            elem1_material=elem1_mat,
            elem2_material=elem2_mat,
            elem1_name=getattr(joint, "elem1_name", None),
            elem2_name=getattr(joint, "elem2_name", None),
            joint_kind=joint_kind_for_adm,
            welding_position=getattr(joint, "welding_position", None),
            electrode_coating_type=getattr(matched_mat_for_adm, "electrode_coating_type", None),
        )
        if has_structured_sheets:
            for item in adm_issue_dicts:
                issues.append(
                    ValidationIssue(
                        id=item["id"],
                        category=item["category"],
                        severity=item["severity"],
                        field=item["field"],
                        title=item["title"],
                        message=item["message"],
                    )
                )
        else:
            adm_date = (
                getattr(specific_cert, "admission_sheet_date", None)
                if specific_cert is not None and getattr(specific_cert, "admission_sheet_date", None) is not None
                else getattr(welder, "admission_sheet_date", None)
            )
            adm_num = (
                getattr(specific_cert, "admission_sheet_number", None)
                if specific_cert is not None and getattr(specific_cert, "admission_sheet_number", None)
                else getattr(welder, "admission_sheet_number", None)
            )
            if w_date and adm_date and w_date < adm_date:
                issues.append(
                    ValidationIssue(
                        id=f"chr-admission-sheet-{stamp}",
                        category="chronology",
                        severity="error",
                        field="welder_stamp",
                        title=f"Сварка раньше даты допускного листа ({welder.stamp})",
                        message=(
                            f"Дата сварки ({_fmt_date(w_date)}) раньше оформления допускного листа № "
                            f"{adm_num or 'б/н'} ({_fmt_date(adm_date)})."
                        ),
                    )
                )

        # 6-month continuous work confirmation check (стр. 4 удостоверения НАКС)
        conf_date = (
            getattr(specific_cert, "last_work_confirmation_date", None)
            if specific_cert is not None and getattr(specific_cert, "last_work_confirmation_date", None) is not None
            else getattr(welder, "last_work_confirmation_date", None)
        )
        if w_date and conf_date:
            due_date = add_six_months(conf_date)
            if w_date > due_date:
                issues.append(
                    ValidationIssue(
                        id=f"chr-naks-work-conf-{stamp}",
                        category="chronology",
                        severity="warning",
                        field="welder_stamp",
                        title=f"Просрочено подтверждение работы 6 мес. ({welder.stamp})",
                        message=(
                            f"На дату сварки ({_fmt_date(w_date)}) истёк 6-месячный срок отметки о работе "
                            f"по удостоверению НАКС № {cert_num} (отметка от {_fmt_date(conf_date)}, "
                            f"действовала до {_fmt_date(due_date)})."
                        ),
                    )
                )

        if welding_type and not check_welder_method_compliance(welder, welding_type):
            allowed = ", ".join(getattr(welder, "allowed_methods", []) or [])
            issues.append(
                ValidationIssue(
                    id=f"tech-welder-method-{stamp}",
                    category="tech",
                    severity="error",
                    field="welding_type",
                    title=f"Способ сварки не входит в допуск НАКС ({welder.stamp})",
                    message=(
                        f"Сварщик {welder.full_name} ({welder.stamp}) аттестован на [{allowed}], "
                        f"но для стыка указан способ «{welding_type}»."
                    ),
                )
            )

        wm_name_for_naks = getattr(joint, "welding_materials", "") or ""
        matched_mat_for_naks = next(
            (m for m in welding_materials if m.brand_and_diameter == wm_name_for_naks), None
        )
        joint_kind_str = _enum_str(getattr(joint, "joint_kind", None)) or _enum_str(
            getattr(selected_tc, "joint_kind", None)
        )
        issues.extend(
            validate_welder_naks_attestation(
                welder,
                diameter_mm=diam,
                wall_thickness=wall,
                welding_type=welding_type,
                steel_group=getattr(selected_tc, "steel_group", None),
                elem1_material=elem1_mat,
                elem2_material=elem2_mat,
                ntd=effective_ntd,
                welding_date=w_date,
                joint_kind=joint_kind_str,
                electrode_coating_type=getattr(matched_mat_for_naks, "electrode_coating_type", None),
            )
        )

    # Welding material certificate check
    wm_name = getattr(joint, "welding_materials", "") or ""
    matched_mat = next((m for m in welding_materials if m.brand_and_diameter == wm_name), None)
    if matched_mat is not None:
        if _enum_str(matched_mat.status) == "На испытании":
            issues.append(
                ValidationIssue(
                    id="chr-mat-testing",
                    category="chronology",
                    severity="warning",
                    field="welding_materials",
                    title="Сварочный материал находится «На испытании»",
                    message=(
                        f"Партия «{matched_mat.brand_and_diameter}» (серт. "
                        f"{matched_mat.certificate_number}) еще не допущена в производство."
                    ),
                )
            )
        vk_date = getattr(matched_mat, "incoming_control_date", None)
        if w_date and vk_date and w_date < vk_date:
            issues.append(
                ValidationIssue(
                    id="chr-mat-vk-date",
                    category="chronology",
                    severity="warning",
                    field="welding_materials",
                    title="Сварка раньше даты входного контроля СМ",
                    message=(
                        f"Дата сварки ({_fmt_date(w_date)}) раньше даты акта ВК № "
                        f"{matched_mat.incoming_control_act} ({_fmt_date(vk_date)})."
                    ),
                )
            )
        if requires_gazprom_attestation(effective_ntd):
            directory_tracks_gazprom = any(
                bool(getattr(m, "is_gazprom_approved", False))
                or bool(getattr(m, "gazprom_registry_number", None))
                for m in welding_materials
            )
            if (
                directory_tracks_gazprom
                and not bool(getattr(matched_mat, "is_gazprom_approved", False))
                and not bool(getattr(matched_mat, "gazprom_registry_number", None))
            ):
                issues.append(
                    ValidationIssue(
                        id="tech-mat-gazprom-registry",
                        category="tech",
                        severity="warning",
                        field="welding_materials",
                        title="Сварочный материал не отмечен в Реестре ПАО «Газпром»",
                        message=(
                            f"Для НТД «{effective_ntd}» требуются сварочные материалы из Реестра ПАО «Газпром». "
                            f"У материала «{matched_mat.brand_and_diameter}» отсутствует отметка о включении в Реестр."
                        ),
                    )
                )

    # BLOCK 2: WPS / TechCard & preheat
    if selected_tc is not None:
        if diam < float(selected_tc.min_diameter_mm) or diam > float(selected_tc.max_diameter_mm):
            issues.append(
                ValidationIssue(
                    id="tech-tc-diam-range",
                    category="tech",
                    severity="warning",
                    field="tech_card_number",
                    title="Диаметр стыка не соответствует техкарте (ТК)",
                    message=(
                        f"Диаметр Ø{diam:g} мм вне диапазона ТК {selected_tc.number} "
                        f"(Ø{selected_tc.min_diameter_mm:g}…{selected_tc.max_diameter_mm:g} мм)."
                    ),
                )
            )
        if wall < float(selected_tc.min_wall_thickness_mm) or wall > float(selected_tc.max_wall_thickness_mm):
            issues.append(
                ValidationIssue(
                    id="tech-tc-wall-range",
                    category="tech",
                    severity="warning",
                    field="tech_card_number",
                    title="Толщина стенки не соответствует техкарте (ТК)",
                    message=(
                        f"Толщина S={wall:g} мм вне диапазона ТК {selected_tc.number} "
                        f"({selected_tc.min_wall_thickness_mm:g}…{selected_tc.max_wall_thickness_mm:g} мм)."
                    ),
                )
            )

        preheat_res = validate_preheat_temperature(
            preheat_raw,
            amb_num,
            selected_tc.number,
            getattr(selected_tc, "preheat_rules", None),
        )
        if not preheat_res.is_valid and w_date is not None:
            issues.append(
                ValidationIssue(
                    id="tech-preheat-mismatch",
                    category="tech",
                    severity="warning",
                    field="preheat_temp",
                    title="Несоблюдение режима подогрева по ТК",
                    message=preheat_res.message,
                )
            )

    mat1 = getattr(joint, "elem1_material", "") or ""
    mat2 = getattr(joint, "elem2_material", "") or ""
    cls1, cls2 = get_steel_class(mat1), get_steel_class(mat2)
    if cls1 != "other" and cls2 != "other" and cls1 != cls2:
        issues.append(
            ValidationIssue(
                id="tech-dissimilar-steels",
                category="tech",
                severity="warning",
                field="elem2_material",
                title="Сварка разнородных сталей",
                message=f"Элемент 1 ({mat1}) и Элемент 2 ({mat2}) относятся к разным классам сталей.",
            )
        )

    wall_diff = abs(elem1_wall - elem2_wall)
    if wall_diff > 1.5:
        issues.append(
            ValidationIssue(
                id="tech-wall-diff",
                category="tech",
                severity="warning",
                field="elem2_wall_thickness",
                title=f"Разнотолщинность элементов (ΔS = {wall_diff:.1f} мм)",
                message=(
                    f"Толщины стенок Элемента 1 ({elem1_wall:g} мм) и Элемента 2 "
                    f"({elem2_wall:g} мм) отличаются на {wall_diff:.1f} мм."
                ),
            )
        )

    # LRV spec consumption in meters
    rd_code = getattr(joint, "rd_code", "") or ""
    joint_id = getattr(joint, "id", None)
    for elem_idx, lrv_code, len_num in (
        (1, getattr(joint, "lrv1_code", ""), len1_num),
        (2, getattr(joint, "lrv2_code", ""), len2_num),
    ):
        if not lrv_code:
            continue
        lrv_item = next(
            (i for i in lrv_catalog if i.lrv_code == lrv_code and i.rd_code == rd_code),
            None,
        ) or next((i for i in lrv_catalog if i.lrv_code == lrv_code), None)
        if lrv_item is None:
            continue
        if _enum_str(lrv_item.unit) == "м" and len_num is not None and len_num > 0:
            used_m = len_num
            for other in all_joints:
                if joint_id and getattr(other, "id", None) == joint_id:
                    continue
                if lrv_item.rd_code and getattr(other, "rd_code", None) and other.rd_code != lrv_item.rd_code:
                    continue
                if getattr(other, "lrv1_code", None) == lrv_code:
                    used_m += _parse_decimal(getattr(other, "elem1_length", None)) or 0.0
                if getattr(other, "lrv2_code", None) == lrv_code:
                    used_m += _parse_decimal(getattr(other, "elem2_length", None)) or 0.0
            if used_m > float(lrv_item.spec_qty):
                issues.append(
                    ValidationIssue(
                        id=f"tech-lrv-overuse-m-{elem_idx}",
                        category="tech",
                        severity="warning",
                        field=f"elem{elem_idx}_length",
                        title=f"Превышение лимита по спецификации ЛРВ ({lrv_code})",
                        message=(
                            f"Расход труб по коду {lrv_code} ({used_m:.2f} м) превышает "
                            f"спецификацию ({lrv_item.spec_qty:g} м)."
                        ),
                    )
                )

    for elem_idx, elem_name, len_num in (
        (1, getattr(joint, "elem1_name", ""), len1_num),
        (2, getattr(joint, "elem2_name", ""), len2_num),
    ):
        if not elem_name or len_num is None:
            continue
        cat = detect_lrv_element_type(elem_name)
        if cat in ("Отвод", "Фланец", "Заглушка", "Тройник", "Переход") and len_num > 2.5:
            issues.append(
                ValidationIssue(
                    id=f"tech-fitting-length-{elem_idx}",
                    category="tech",
                    severity="warning",
                    field=f"elem{elem_idx}_length",
                    title=f"Нетипично большая длина для фасонной детали ({cat})",
                    message=f"Для Элемента {elem_idx} «{elem_name}» указана длина {len_num:g} м.",
                )
            )

    # BLOCK 3: VIK / NDT / STO repair rules
    if (
        ndt_type != NdtMethodEnum.NOT_REQUIRED.value
        and ndt_res == ControlResultEnum.FIT.value
        and vik_res != ControlResultEnum.FIT.value
    ):
        issues.append(
            ValidationIssue(
                id="ndt-valid-without-vik",
                category="ndt",
                severity="error",
                field="ndt_result",
                title="Положительный НК без годного ВИК",
                message=(
                    f"По физическому контролю ({ndt_type}) выставлено «Годен», "
                    f"но по ВИК статус «{vik_res}»."
                ),
            )
        )

    if (
        vik_res == ControlResultEnum.REPAIR.value or ndt_res == ControlResultEnum.REPAIR.value
    ) and (
        dup_type == NdtMethodEnum.NOT_REQUIRED.value
        or dup_res == ControlResultEnum.NOT_CONDUCTED.value
    ):
        issues.append(
            ValidationIssue(
                id="ndt-repair-needs-dup",
                category="ndt",
                severity="warning",
                field="dup_ndt_result",
                title="Требуется дублирующий контроль после ремонта",
                message="По стыку назначен «Ремонт»; необходимо указать дублирующий/повторный контроль.",
            )
        )

    # Repair sampling length check: <= pi * D / 6 per p. 19.4 STO 15-1.1-002
    repair_len = getattr(joint, "repair_length_mm", None)
    if repair_len is not None and float(repair_len) > 0 and diam > 0:
        max_repair_len = math.pi * diam / 6.0
        if float(repair_len) > max_repair_len:
            issues.append(
                ValidationIssue(
                    id="ndt-repair-length-limit",
                    category="ndt",
                    severity="error",
                    field="repair_length_mm",
                    title="Превышена допустимая длина выборки дефекта (п. 19.4 СТО)",
                    message=(
                        f"Длина выборки при ремонте ({float(repair_len):.1f} мм) превышает "
                        f"допустимые 1/6 периметра шва (π·D/6 = {max_repair_len:.1f} мм). Требуется вырезка стыка."
                    ),
                )
            )

    if is_second_repair_forbidden(joint) and getattr(joint, "repair_action", None) != "Вырезано":
        issues.append(
            ValidationIssue(
                id="ndt-second-repair-forbidden",
                category="ndt",
                severity="error",
                field="repair_action",
                title="Запрет повторного ремонта сварного соединения (Правило 1 ремонта)",
                message=(
                    "Стык уже подвергался ремонту и не прошёл повторный контроль качества. "
                    "По СТО Газпром 15-1.1-002-2023 п. 11.4 и ГОСТ 32569-2013 повторный ремонт запрещён — "
                    "допускается только вырезка («Вырезано»)."
                ),
            )
        )

    if matched_line is not None:
        requires_100 = (
            float(getattr(matched_line, "rk_percent", 0) or 0) == 100
            or float(getattr(matched_line, "uzk_percent", 0) or 0) == 100
            or float(getattr(matched_line, "pvk_percent", 0) or 0) == 100
        )
        if requires_100 and ndt_type == NdtMethodEnum.NOT_REQUIRED.value:
            issues.append(
                ValidationIssue(
                    id="ndt-linelist-100pct",
                    category="ndt",
                    severity="warning",
                    field="ndt_type",
                    title="Нарушение проектного объема НК по лайнлисту",
                    message=(
                        f"По лайнлисту линии «{matched_line.line_number}» требуется 100% НК, "
                        "но выбрано «Не требуется»."
                    ),
                )
            )

    # BLOCK 4: Referential uniqueness (duplicate joint_number on same line & factory ends)
    target_line_id = getattr(joint, "line_id", None)
    target_unique_line = (getattr(joint, "unique_line_id", "") or "").strip().lower()
    cand_num_norm = (getattr(joint, "joint_number", "") or "").strip().lower()
    if cand_num_norm:
        for other in all_joints:
            if joint_id and getattr(other, "id", None) == joint_id:
                continue
            same_line = (
                target_line_id is not None and getattr(other, "line_id", None) == target_line_id
            ) or (
                target_unique_line
                and (getattr(other, "unique_line_id", "") or "").strip().lower() == target_unique_line
            )
            if same_line and (getattr(other, "joint_number", "") or "").strip().lower() == cand_num_norm:
                issues.append(
                    ValidationIssue(
                        id=f"ref-duplicate-joint-number-{getattr(other, 'id', '')}",
                        category="referential",
                        severity="error",
                        field="joint_number",
                        title="Дубликат номера стыка на линии",
                        message=(
                            f"Стык № «{getattr(joint, 'joint_number', '')}» уже зарегистрирован "
                            f"на линии «{getattr(joint, 'line_number', '') or getattr(joint, 'unique_line_id', '')}»."
                        ),
                    )
                )
                break

    for elem_idx, fac_num, elem_name in (
        (1, getattr(joint, "elem1_factory_number", None), getattr(joint, "elem1_name", "")),
        (2, getattr(joint, "elem2_factory_number", None), getattr(joint, "elem2_name", "")),
    ):
        clean_fac = (fac_num or "").strip()
        if not clean_fac or clean_fac == "—" or clean_fac.lower() == "б/н":
            continue
        max_ends = get_max_weld_ends_for_element(elem_name)
        used_in: list[str] = []
        for other in all_joints:
            if joint_id and getattr(other, "id", None) == joint_id:
                continue
            f1 = (getattr(other, "elem1_factory_number", None) or "").strip()
            f2 = (getattr(other, "elem2_factory_number", None) or "").strip()
            if f1.lower() == clean_fac.lower() or f2.lower() == clean_fac.lower():
                used_in.append(f"№{getattr(other, 'joint_number', '')}")
        if len(used_in) >= max_ends:
            cat = detect_lrv_element_type(elem_name)
            issues.append(
                ValidationIssue(
                    id=f"ref-factory-num-ends-{elem_idx}",
                    category="referential",
                    severity="warning",
                    field=f"elem{elem_idx}_factory_number",
                    title=f"Исчерпано число свариваемых торцов детали ({clean_fac})",
                    message=(
                        f"Деталь «{elem_name}» ({cat}, макс. торцов: {max_ends}) с № «{clean_fac}» "
                        f"уже использована в стыках: {', '.join(used_in)}."
                    ),
                )
            )

    errors = [i for i in issues if i.severity == "error"]
    warnings = [i for i in issues if i.severity == "warning"]
    return JointValidationSummary(
        is_valid_to_save=len(errors) == 0,
        errors=errors,
        warnings=warnings,
        all_issues=issues,
    )
