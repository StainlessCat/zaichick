"""Structured NAKS welder certification scope resolution and validation helpers.

Handles:
- Canonical steel group parsing (including Gazprom indices `1(М01)`, `2(М03)` and dissimilar joints `М03+М01`)
- Strict dissimilar steel matching (prevents false approval of `М01` on `М03+М01`)
- Multi-certificate selection for the same welding method (ОПО vs ПАО «Газпром»)
- Per-steel-group diameter/wall-thickness bounds with open upper bounds («от X и выше»)
- 6-month continuous work confirmation tracking (стр. 4 of NAKS certificate)
"""

from __future__ import annotations

import calendar
import re
from datetime import date
from typing import Any


def _enum_str(val: Any) -> str:
    if val is None:
        return ""
    return val.value if hasattr(val, "value") else str(val)


def requires_gazprom_attestation(ntd: str | None) -> bool:
    if not ntd:
        return False
    lower = str(ntd).lower()
    return "газпром" in lower or "gazprom" in lower


def _infer_steel_group_from_grade(raw: str) -> str | None:
    trans = str.maketrans("ACEKMOPTX", "АСЕКМОРТХ")
    upper = raw.upper().translate(trans)
    if re.search(r"12Х18Н|08Х18Н|10Х17Н|03Х17Н|AISI\s*3\d{2}|304L?|316L?|321", upper):
        return "М11"
    if re.search(r"\bА500С\b|\bА400\b|\bА240\b|А-?III|35ГС|25Г2С", upper):
        return "М07"
    if re.search(r"\bК(5[2-9]|6\d|7\d)\b|10Г2ФБЮ|09Г2ФБ|13Г1С-?У|\bХ(5[2-9]|6\d|7\d|8\d)\b", upper):
        return "М03"
    if re.search(
        r"\bК(3[48]|4[028]|50)\b|09Г2С|17Г1С|13ХФА|09ГСФ|20А|20ЮЧ|СТ\.?\s*20|СТАЛЬ\s*20|\b20\b|СТ\.?\s*3|09Г2",
        upper,
    ):
        return "М01"
    return None


def extract_canonical_steel_groups(raw: str | None) -> list[str]:
    if not raw or not str(raw).strip():
        return []
    text = re.sub(r"M(?=\d{2})", "М", str(raw).upper())
    matches = re.findall(r"М\d{2}", text)
    if matches:
        return sorted(set(matches))

    parts = [p.strip() for p in re.split(r"[+/]", text) if p.strip()]
    inferred: list[str] = []
    for part in parts:
        g = _infer_steel_group_from_grade(part)
        if g:
            inferred.append(g)
    if inferred:
        return sorted(set(inferred))

    single = _infer_steel_group_from_grade(text)
    return [single] if single else []


def canonicalize_steel_group_key(raw: str | None) -> str:
    tokens = extract_canonical_steel_groups(raw)
    if tokens:
        return "+".join(tokens)
    text = re.sub(r"M(?=\d{2})", "М", str(raw or "").upper())
    text = re.sub(r"\s+", "", text).replace("/", "+").strip()
    return text


def resolve_joint_steel_group_key(
    *,
    steel_group: str | None = None,
    elem1_material: str | None = None,
    elem2_material: str | None = None,
) -> str:
    elem_tokens = sorted(
        set(extract_canonical_steel_groups(elem1_material))
        | set(extract_canonical_steel_groups(elem2_material))
    )
    explicit_tokens = extract_canonical_steel_groups(steel_group)
    if len(elem_tokens) >= 2:
        return "+".join(elem_tokens)
    if explicit_tokens:
        return "+".join(explicit_tokens)
    if len(elem_tokens) == 1:
        return elem_tokens[0]
    return canonicalize_steel_group_key(steel_group)


def does_steel_group_match(joint_steel_key: str, allowed_raw: str) -> bool:
    j_key = canonicalize_steel_group_key(joint_steel_key)
    a_key = canonicalize_steel_group_key(allowed_raw)
    if not j_key or not a_key:
        return False
    return j_key == a_key


def add_six_months(base_date: date) -> date:
    month_idx = base_date.month - 1 + 6
    target_year = base_date.year + month_idx // 12
    target_month = (month_idx % 12) + 1
    max_day = calendar.monthrange(target_year, target_month)[1]
    return date(target_year, target_month, min(base_date.day, max_day))


_CAMEL_ALIASES: dict[str, str] = {
    "steel_group": "steelGroup",
    "steel_groups": "steelGroups",
    "detail_types": "detailTypes",
    "seam_types": "seamTypes",
    "welding_positions": "weldingPositions",
    "electrode_coating_types": "electrodeCoatingTypes",
    "min_diameter_mm": "minDiameterMm",
    "max_diameter_mm": "maxDiameterMm",
    "min_wall_thickness_mm": "minWallThicknessMm",
    "max_wall_thickness_mm": "maxWallThicknessMm",
    "is_rebar_diameter": "isRebarDiameter",
}


def _scope_field(scope: Any, key: str) -> Any:
    camel = _CAMEL_ALIASES.get(key)
    if isinstance(scope, dict):
        val = scope.get(key)
        if val is None and camel:
            val = scope.get(camel)
        return val
    val = getattr(scope, key, None)
    if val is None and camel:
        val = getattr(scope, camel, None)
    return val


def get_cert_steel_groups(cert: Any, welder: Any) -> list[str]:
    raw: list[str] = []
    if cert is not None:
        cols = getattr(cert, "scope_columns", None) or []
        for col in cols:
            col_groups = _scope_field(col, "steel_groups") or []
            for g in col_groups:
                if g and str(g).strip():
                    raw.append(str(g).strip())
        scopes = getattr(cert, "material_scopes", None) or []
        for sc in scopes:
            sg = _scope_field(sc, "steel_group")
            if sg and str(sg).strip():
                raw.append(str(sg).strip())
        c_groups = getattr(cert, "steel_groups", None) or []
        for g in c_groups:
            if g and str(g).strip():
                raw.append(str(g).strip())
    if not raw and welder is not None:
        w_groups = getattr(welder, "steel_groups", None) or []
        if w_groups:
            raw.extend(str(g).strip() for g in w_groups if g and str(g).strip())
        else:
            area = getattr(welder, "attestation_area", "") or ""
            raw.extend(re.findall(r"[МM]\d{2}(?:\s*[+/]\s*[МM]\d{2})?", area, re.IGNORECASE))

    seen: set[str] = set()
    unique: list[str] = []
    for item in raw:
        key = canonicalize_steel_group_key(item)
        if key and key not in seen:
            seen.add(key)
            unique.append(item)
    return unique


def resolve_cert_bounds_for_steel(
    cert: Any,
    welder: Any,
    joint_steel_key: str,
) -> tuple[float | None, float | None, float | None, float | None, str | None]:
    """Return (min_d, max_d, min_s, max_s, matched_label)."""
    cols = list(getattr(cert, "scope_columns", None) or []) if cert is not None else []
    if cols:
        matched_cols = []
        if joint_steel_key:
            for col in cols:
                c_groups = _scope_field(col, "steel_groups") or []
                if any(does_steel_group_match(joint_steel_key, str(g)) for g in c_groups if g):
                    matched_cols.append(col)
        if not matched_cols and not joint_steel_key:
            # Prefer pipe/plate column when no specific steel is queried
            pipe_cols = [c for c in cols if not bool(_scope_field(c, "is_rebar_diameter"))]
            matched_cols = pipe_cols or cols[:1]
        if matched_cols:
            col = matched_cols[0]
            min_d = _scope_field(col, "min_diameter_mm")
            max_d = _scope_field(col, "max_diameter_mm")
            min_s = _scope_field(col, "min_wall_thickness_mm")
            max_s = _scope_field(col, "max_wall_thickness_mm")
            if any(v is not None for v in (min_d, max_d, min_s, max_s)):
                c_groups = _scope_field(col, "steel_groups") or []
                label = ", ".join(str(g) for g in c_groups if g) or None
                return (min_d, max_d, min_s, max_s, label)

    scopes = list(getattr(cert, "material_scopes", None) or []) if cert is not None else []

    def _has_bounds(sc: Any) -> bool:
        return any(
            _scope_field(sc, k) is not None
            for k in (
                "min_diameter_mm",
                "max_diameter_mm",
                "min_wall_thickness_mm",
                "max_wall_thickness_mm",
            )
        )

    if scopes:
        exact = None
        if joint_steel_key:
            for sc in scopes:
                sg = _scope_field(sc, "steel_group")
                if sg and does_steel_group_match(joint_steel_key, str(sg)):
                    exact = sc
                    break
        elif len(scopes) == 1:
            exact = scopes[0]

        if exact is not None and _has_bounds(exact):
            return (
                _scope_field(exact, "min_diameter_mm"),
                _scope_field(exact, "max_diameter_mm"),
                _scope_field(exact, "min_wall_thickness_mm"),
                _scope_field(exact, "max_wall_thickness_mm"),
                str(_scope_field(exact, "steel_group") or ""),
            )

        # Dissimilar steel without explicit bounds on the combined row -> intersection of component bounds
        comp_tokens = extract_canonical_steel_groups(joint_steel_key)
        if len(comp_tokens) >= 2:
            comp_scopes = []
            for tok in comp_tokens:
                for sc in scopes:
                    sg = _scope_field(sc, "steel_group")
                    if sg and canonicalize_steel_group_key(str(sg)) == tok and _has_bounds(sc):
                        comp_scopes.append(sc)
                        break
            if comp_scopes:
                min_ds = [float(_scope_field(s, "min_diameter_mm")) for s in comp_scopes if _scope_field(s, "min_diameter_mm") is not None]
                max_ds = [float(_scope_field(s, "max_diameter_mm")) for s in comp_scopes if _scope_field(s, "max_diameter_mm") is not None]
                min_ss = [float(_scope_field(s, "min_wall_thickness_mm")) for s in comp_scopes if _scope_field(s, "min_wall_thickness_mm") is not None]
                max_ss = [float(_scope_field(s, "max_wall_thickness_mm")) for s in comp_scopes if _scope_field(s, "max_wall_thickness_mm") is not None]
                return (
                    max(min_ds) if min_ds else None,
                    min(max_ds) if max_ds else None,
                    max(min_ss) if min_ss else None,
                    min(max_ss) if max_ss else None,
                    str(_scope_field(exact, "steel_group")) if exact is not None else joint_steel_key,
                )

    min_d = (
        getattr(cert, "min_diameter_mm", None)
        if cert is not None and getattr(cert, "min_diameter_mm", None) is not None
        else getattr(welder, "min_diameter_mm", None)
    )
    max_d = (
        getattr(cert, "max_diameter_mm", None)
        if cert is not None and getattr(cert, "max_diameter_mm", None) is not None
        else getattr(welder, "max_diameter_mm", None)
    )
    min_s = (
        getattr(cert, "min_wall_thickness_mm", None)
        if cert is not None and getattr(cert, "min_wall_thickness_mm", None) is not None
        else getattr(welder, "min_wall_thickness_mm", None)
    )
    max_s = (
        getattr(cert, "max_wall_thickness_mm", None)
        if cert is not None and getattr(cert, "max_wall_thickness_mm", None) is not None
        else getattr(welder, "max_wall_thickness_mm", None)
    )

    area = getattr(welder, "attestation_area", "") or ""
    if min_d is None and max_d is None and area:
        d_match = re.search(r"Ø\s*(\d+(?:[.,]\d+)?)\s*[-–—]\s*(\d+(?:[.,]\d+)?)", area, re.IGNORECASE)
        if d_match:
            min_d = float(d_match.group(1).replace(",", "."))
            max_d = float(d_match.group(2).replace(",", "."))
        else:
            d_open = re.search(r"Ø\s*(?:от|>=|≥)\s*(\d+(?:[.,]\d+)?)", area, re.IGNORECASE)
            if d_open:
                min_d = float(d_open.group(1).replace(",", "."))

    if min_s is None and max_s is None and area:
        s_match = re.search(r"S\s*(\d+(?:[.,]\d+)?)\s*[-–—]\s*(\d+(?:[.,]\d+)?)", area, re.IGNORECASE)
        if s_match:
            min_s = float(s_match.group(1).replace(",", "."))
            max_s = float(s_match.group(2).replace(",", "."))
        else:
            s_open = re.search(r"S\s*(?:от|>=|≥)\s*(\d+(?:[.,]\d+)?)", area, re.IGNORECASE)
            if s_open:
                min_s = float(s_open.group(1).replace(",", "."))

    return (min_d, max_d, min_s, max_s, None)


def joint_kind_to_seam_code(joint_kind: str | None) -> str | None:
    if not joint_kind:
        return None
    val = str(joint_kind).strip().upper()
    if val in ("СШ", "УШ"):
        return val
    if "СТЫК" in val:
        return "СШ"
    if "УГЛОВ" in val or "ТАВР" in val or "НАХЛЕСТ" in val:
        return "УШ"
    return None


def normalize_coating_code(raw: str | None) -> str:
    if not raw:
        return ""
    s = str(raw).strip().upper()
    trans = str.maketrans({"A": "А", "B": "Б", "P": "Р", "C": "С"})
    return s.translate(trans)


def select_best_naks_cert(
    welder: Any,
    *,
    welding_type: str | None = None,
    ntd: str | None = None,
    joint_steel_key: str = "",
    diameter_mm: float = 0.0,
    wall_thickness: float = 0.0,
    welding_date: date | None = None,
    joint_kind: str | None = None,
    electrode_coating_type: str | None = None,
    welding_position: str | None = None,
) -> Any | None:
    """Choose the best matching certificate from welder.naks_certs (supports multiple certs for the same method)."""
    naks_certs = list(getattr(welder, "naks_certs", None) or [])
    if not naks_certs:
        return None

    weld_method = (welding_type or "").strip()
    if weld_method:
        candidates = [
            cert
            for cert in naks_certs
            if _enum_str(getattr(cert, "welding_type", None)) == weld_method
            or (weld_method in ("РАД", "РД") and _enum_str(getattr(cert, "welding_type", None)) == "РАД+РД")
        ]
    else:
        candidates = naks_certs

    if not candidates:
        return None
    if len(candidates) == 1:
        return candidates[0]

    needs_gazprom = requires_gazprom_attestation(ntd)
    ref_date = welding_date or date.today()
    req_seam = joint_kind_to_seam_code(joint_kind)
    req_coating = normalize_coating_code(electrode_coating_type)
    req_pos = (welding_position or "").strip().upper()

    best_cert = candidates[0]
    best_score = -10**9

    for cert in candidates:
        score = 0
        is_gp = bool(getattr(cert, "is_gazprom_attested", False))

        if needs_gazprom:
            score += 120 if is_gp else -60
        elif ntd:
            score += 10 if is_gp else 50

        exp = getattr(cert, "expiry_date", None) or getattr(welder, "cert_expiry_date", None)
        iss = getattr(cert, "issue_date", None) or getattr(welder, "cert_issue_date", None)
        if exp is not None:
            score += 40 if ref_date <= exp else -50
        if iss is not None and ref_date < iss:
            score -= 40

        if joint_steel_key:
            groups = get_cert_steel_groups(cert, welder)
            if any(does_steel_group_match(joint_steel_key, g) for g in groups):
                score += 35
            elif groups:
                score -= 25

        min_d, max_d, min_s, max_s, _ = resolve_cert_bounds_for_steel(cert, welder, joint_steel_key)
        if diameter_mm > 0:
            d_ok = (min_d is None or diameter_mm >= float(min_d)) and (
                max_d is None or diameter_mm <= float(max_d)
            )
            score += 15 if d_ok else -20
        if wall_thickness > 0:
            s_ok = (min_s is None or wall_thickness >= float(min_s)) and (
                max_s is None or wall_thickness <= float(max_s)
            )
            score += 15 if s_ok else -20

        # Seam type (СШ / УШ)
        cert_seams = [str(s).strip().upper() for s in (getattr(cert, "seam_types", None) or []) if s]
        if req_seam and cert_seams:
            score += 10 if req_seam in cert_seams else -15

        # Electrode coating type (Б, Р, РЦ, Ц...)
        cert_coatings = [
            normalize_coating_code(c) for c in (getattr(cert, "electrode_coating_types", None) or []) if c
        ]
        if req_coating and cert_coatings:
            score += 10 if req_coating in cert_coatings else -15

        # Welding position (В1, Г, Н1, Н2, Н45, П1, П2)
        cert_positions = [
            str(p).strip().upper() for p in (getattr(cert, "welding_positions", None) or []) if p
        ]
        if req_pos and cert_positions:
            score += 10 if req_pos in cert_positions else -15

        conf_base = (
            getattr(cert, "last_work_confirmation_date", None)
            or getattr(welder, "last_work_confirmation_date", None)
            or iss
        )
        if conf_base is not None:
            due = add_six_months(conf_base)
            score += 10 if ref_date <= due else -15

        if score > best_score:
            best_score = score
            best_cert = cert

    return best_cert

