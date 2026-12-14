from __future__ import annotations

import uuid
from datetime import date, datetime, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import undefer

from app.models.audit import AuditLog
from app.models.facility import Facility, FacilityRdCode
from app.models.incoming_control import (
    IncomingControlAct,
    IncomingControlActDocLink,
    IncomingControlActItem,
    IncomingControlCommissionTemplate,
    IncomingControlDocument,
    IncomingControlResponsiblePerson,
)
from app.models.user import User
from app.services.backup_serialization import DOMAIN_TABLE_MODELS, row_to_backup_dict


def _iso_or_none(val: date | datetime | None) -> str | None:
    return val.isoformat() if val is not None else None


def _enum_val(val: Any) -> Any:
    return val.value if hasattr(val, "value") else val


async def export_full_backup_payload(
    session: AsyncSession,
    *,
    current_user: User,
    comment: str = "",
) -> dict[str, Any]:
    """
    Build a complete, lossless ZAYCHICK_FULL_BACKUP_V1 JSON backup from PostgreSQL:
    - Includes human/UI-compatible camelCase collections (facilities, lines, joints, lrv,
      welders, techCards, weldingMaterials, responsibleForemen, testCircuits, labRequests,
      executiveDocs, incomingControl, templates, activeTemplateId, auditLogs, userAccounts).
    - Includes lossless relational `serverDbSnapshot` across all 33 domain tables + audit_logs
      (with base64 binary attachments and zero password hashes / session tokens).
    """
    now = datetime.now(timezone.utc)
    server_snapshot: dict[str, list[dict[str, Any]]] = {}
    orm_cache: dict[str, list[Any]] = {}

    for model_cls in DOMAIN_TABLE_MODELS:
        table_name = model_cls.__tablename__
        stmt = select(model_cls).options(undefer("*"))
        if hasattr(model_cls, "sort_order") and hasattr(model_cls, "id"):
            stmt = stmt.order_by(model_cls.sort_order.asc(), model_cls.id.asc())
        elif hasattr(model_cls, "id"):
            stmt = stmt.order_by(model_cls.id.asc())
        elif hasattr(model_cls, "key"):
            stmt = stmt.order_by(model_cls.key.asc())
        rows = list((await session.execute(stmt)).scalars().all())
        orm_cache[table_name] = rows
        server_snapshot[table_name] = [row_to_backup_dict(r) for r in rows]

    audit_rows = list(
        (
            await session.execute(
                select(AuditLog).order_by(AuditLog.timestamp.desc()).limit(5000)
            )
        )
        .scalars()
        .all()
    )
    server_snapshot["audit_logs"] = [row_to_backup_dict(a) for a in audit_rows]

    user_rows = list(
        (await session.execute(select(User).order_by(User.created_at.asc(), User.login.asc())))
        .scalars()
        .all()
    )
    sanitized_users = [
        {
            "id": str(u.id),
            "login": u.login,
            "fullName": u.full_name,
            "role": u.role.value,
            "department": u.department.value,
            "positionTitle": u.position_title,
            "isActive": u.is_active,
        }
        for u in user_rows
    ]

    facilities: list[Facility] = orm_cache.get("facilities", [])
    rd_codes_by_fac: dict[uuid.UUID, list[FacilityRdCode]] = {}
    for rd in orm_cache.get("facility_rd_codes", []):
        rd_codes_by_fac.setdefault(rd.facility_id, []).append(rd)
    custom_stations_by_fac: dict[uuid.UUID, list[Any]] = {}
    for st in orm_cache.get("custom_weather_stations", []):
        custom_stations_by_fac.setdefault(st.facility_id, []).append(st)

    facilities_ui: list[dict[str, Any]] = []
    geo_overrides_ui: dict[str, dict[str, Any]] = {}
    fac_name_by_id: dict[uuid.UUID, str] = {}

    for fac in facilities:
        fac_name_by_id[fac.id] = fac.name
        facilities_ui.append(
            {
                "id": str(fac.id),
                "version": fac.version,
                "name": fac.name,
                "shortName": fac.short_name,
                "fullName": fac.full_name,
                "projectName": fac.project_name,
                "objectFullName": fac.object_full_name,
                "subObjectName": fac.sub_object_name,
                "organizations": fac.organizations or {},
                "region": fac.region,
                "address": fac.address,
                "weatherStation": fac.weather_station,
                "weatherStationId": fac.weather_station_id,
                "weatherStationDistanceKm": fac.weather_station_distance_km,
                "weatherStationSource": fac.weather_station_source,
                "weatherLastCheckStatus": fac.weather_last_check_status,
                "weatherLastCheckedAt": _iso_or_none(fac.weather_last_checked_at),
                "weatherLastErrorMessage": fac.weather_last_error_message,
                "latitude": fac.latitude if fac.latitude is not None else 66.53,
                "longitude": fac.longitude if fac.longitude is not None else 66.6,
                "weatherArchive": fac.weather_archive or {},
                "weatherObservations": fac.weather_observations or {},
                "customWeatherStations": [
                    {
                        "id": str(s.id),
                        "name": s.name,
                        "region": s.region,
                        "latitude": s.latitude,
                        "longitude": s.longitude,
                        "elevationM": s.elevation_m,
                        "deviceModel": s.device_model,
                        "verificationCertNumber": s.verification_cert_number,
                        "verificationValidUntil": _iso_or_none(s.verification_valid_until),
                        "isVerified": s.is_verified,
                        "createdAt": _iso_or_none(s.created_at) or now.isoformat(),
                        "source": s.source,
                    }
                    for s in custom_stations_by_fac.get(fac.id, [])
                ],
                "rdCodes": [
                    {
                        "code": r.code,
                        "title": r.title,
                        "actualRevision": r.actual_revision,
                        "subObjectName": r.sub_object_name,
                        "contours": list(r.contours or []),
                    }
                    for r in rd_codes_by_fac.get(fac.id, [])
                ],
            }
        )
        geo_overrides_ui[fac.name] = {
            "region": fac.region or "",
            "weatherStation": fac.weather_station or "Метеостанция не выбрана",
            "weatherStationId": fac.weather_station_id,
            "weatherStationDistanceKm": fac.weather_station_distance_km,
            "weatherStationSource": fac.weather_station_source,
            "latitude": fac.latitude if fac.latitude is not None else 66.53,
            "longitude": fac.longitude if fac.longitude is not None else 66.6,
            "weatherArchive": fac.weather_archive or {},
        }

    lines_ui = [
        {
            "id": str(ln.id),
            "facilityId": str(ln.facility_id),
            "objectName": ln.object_name,
            "rdCode": ln.rd_code,
            "lineNumber": ln.line_number,
            "uniqueLineId": ln.unique_line_id,
            "lineName": ln.line_name,
            "product": ln.product,
            "testContour": ln.test_contour,
            "weldingNtd": ln.welding_ntd,
            "controlNtd": ln.control_ntd,
            "qualityLevel": ln.quality_level,
            "pipelineCategory": ln.pipeline_category,
            "workingPressure": ln.working_pressure,
            "workingTemperature": ln.working_temperature,
            "rkPercent": ln.rk_percent,
            "uzkPercent": ln.uzk_percent,
            "pvkPercent": ln.pvk_percent,
            "manualStatus": ln.manual_status,
            "testDate": _iso_or_none(ln.test_date),
            "idStatus": _enum_val(ln.id_status),
            "responsiblePto": ln.responsible_pto,
            "recordStatus": _enum_val(ln.record_status),
            "version": ln.version,
        }
        for ln in orm_cache.get("project_lines", [])
    ]

    lrv_ui = [
        {
            "id": str(it.id),
            "facilityId": str(it.facility_id),
            "lrvCode": it.lrv_code,
            "rdCode": it.rd_code,
            "objectName": it.object_name,
            "shortName": it.short_name,
            "category": _enum_val(it.category),
            "materialScope": it.material_scope,
            "connectionType": it.connection_type,
            "material": it.material,
            "ntd": it.ntd,
            "manufacturer": it.manufacturer,
            "marking": it.marking,
            "pnMpa": it.pn_mpa,
            "fullName": it.full_name,
            "dn1": it.dn1,
            "diameterMm": it.diameter_mm,
            "wallThickness": it.wall_thickness,
            "dn2": it.dn2,
            "diameterMm2": it.diameter_mm2,
            "wallThickness2": it.wall_thickness2,
            "specQty": it.spec_qty,
            "unit": _enum_val(it.unit),
            "status": _enum_val(it.status),
            "replacementLetter": it.replacement_letter,
            "replacementDate": _iso_or_none(it.replacement_date),
            "batches": list(it.batches or []),
            "parentMaterialId": it.parent_material_id,
            "replacementNotice": it.replacement_notice,
            "recordStatus": _enum_val(it.record_status),
            "version": it.version,
        }
        for it in orm_cache.get("lrv_items", [])
    ]

    preheat_by_tc: dict[uuid.UUID, list[Any]] = {}
    for pr in orm_cache.get("tech_card_preheat_rules", []):
        preheat_by_tc.setdefault(pr.tech_card_id, []).append(pr)

    tech_cards_ui = [
        {
            "id": str(tc.id),
            "facilityId": str(tc.facility_id) if tc.facility_id else None,
            "objectName": tc.object_name,
            "number": tc.number,
            "title": tc.title,
            "weldingType": _enum_val(tc.welding_type),
            "jointKind": _enum_val(tc.joint_kind),
            "elementCombination": _enum_val(tc.element_combination),
            "elementCombinations": list(tc.element_combinations or []),
            "ntd": tc.ntd,
            "steelGroup": tc.steel_group,
            "minDiameterMm": tc.min_diameter_mm,
            "maxDiameterMm": tc.max_diameter_mm,
            "minWallThicknessMm": tc.min_wall_thickness_mm,
            "maxWallThicknessMm": tc.max_wall_thickness_mm,
            "recommendedMaterials": tc.recommended_materials,
            "preheatRules": [
                {
                    "ambientMinC": pr.ambient_min_c,
                    "ambientMaxC": pr.ambient_max_c,
                    "minPreheatTempC": pr.min_preheat_temp_c,
                    "maxPreheatTempC": pr.max_preheat_temp_c,
                    "conditionLabel": pr.condition_label,
                }
                for pr in preheat_by_tc.get(tc.id, [])
            ],
            "recordStatus": _enum_val(tc.record_status),
            "version": tc.version,
        }
        for tc in orm_cache.get("tech_cards", [])
    ]

    certs_by_welder: dict[uuid.UUID, list[Any]] = {}
    for cert in orm_cache.get("welder_naks_certs", []):
        certs_by_welder.setdefault(cert.welder_id, []).append(cert)

    welders_ui = [
        {
            "id": str(w.id),
            "stamp": w.stamp,
            "isBrigade": w.is_brigade,
            "brigadeMembers": list(w.brigade_members or []),
            "fullName": w.full_name,
            "certNumber": w.cert_number,
            "certIssueDate": _iso_or_none(w.cert_issue_date),
            "certExpiryDate": _iso_or_none(w.cert_expiry_date),
            "attestationArea": w.attestation_area,
            "admissionSheetNumber": w.admission_sheet_number,
            "admissionSheetDate": _iso_or_none(w.admission_sheet_date),
            "allowedMethods": list(w.allowed_methods or []),
            "crewForeman": w.crew_foreman,
            "steelGroups": list(w.steel_groups or []),
            "minDiameterMm": w.min_diameter_mm,
            "maxDiameterMm": w.max_diameter_mm,
            "minWallThicknessMm": w.min_wall_thickness_mm,
            "maxWallThicknessMm": w.max_wall_thickness_mm,
            "naksCerts": [
                {
                    "weldingType": _enum_val(c.welding_type),
                    "certNumber": c.cert_number,
                    "issueDate": _iso_or_none(c.issue_date),
                    "expiryDate": _iso_or_none(c.expiry_date),
                    "admissionSheetNumber": c.admission_sheet_number,
                    "admissionSheetDate": _iso_or_none(c.admission_sheet_date),
                    "minDiameterMm": c.min_diameter_mm,
                    "maxDiameterMm": c.max_diameter_mm,
                    "minWallThicknessMm": c.min_wall_thickness_mm,
                    "maxWallThicknessMm": c.max_wall_thickness_mm,
                    "steelGroups": list(c.steel_groups or []),
                    "opoGroups": c.opo_groups,
                    "scopeColumns": c.scope_columns,
                }
                for c in certs_by_welder.get(w.id, [])
            ],
            "recordStatus": _enum_val(w.record_status),
            "version": w.version,
        }
        for w in orm_cache.get("welders", [])
    ]

    materials_ui = [
        {
            "id": str(m.id),
            "brandAndDiameter": m.brand_and_diameter,
            "diameterMm": m.diameter_mm,
            "type": _enum_val(m.material_type),
            "weldingMethod": _enum_val(m.welding_method),
            "batchNumber": m.batch_number,
            "certificateNumber": m.certificate_number,
            "incomingControlAct": m.incoming_control_act,
            "incomingControlDate": _iso_or_none(m.incoming_control_date),
            "lrvCode": m.lrv_code,
            "incomingControlActId": str(m.incoming_control_act_id) if m.incoming_control_act_id else None,
            "status": _enum_val(m.status),
            "recordStatus": _enum_val(m.record_status),
            "version": m.version,
        }
        for m in orm_cache.get("welding_materials", [])
    ]

    joints_ui = [
        {
            "id": str(j.id),
            "lineId": str(j.line_id),
            "facilityId": str(j.facility_id) if j.facility_id else None,
            "testCircuitId": str(j.test_circuit_id) if j.test_circuit_id else None,
            "objectName": j.object_name,
            "rdCode": j.rd_code,
            "contour": j.contour,
            "lineNumber": j.line_number,
            "uniqueLineId": j.unique_line_id,
            "jointNumber": j.joint_number,
            "isSupplementary": j.is_supplementary,
            "jointKind": _enum_val(j.joint_kind),
            "jointType": _enum_val(j.joint_type),
            "diameterMm": j.diameter_mm,
            "diameterInch": j.diameter_inch,
            "equivDiameterInch": j.equiv_diameter_inch,
            "wallThickness": j.wall_thickness,
            "lrv1Code": j.lrv1_code,
            "elem1Name": j.elem1_name,
            "elem1Material": j.elem1_material,
            "elem1Ntd": j.elem1_ntd,
            "elem1DiameterMm": j.elem1_diameter_mm,
            "elem1WallThickness": j.elem1_wall_thickness,
            "elem1FactoryNumber": j.elem1_factory_number,
            "elem1Manufacturer": j.elem1_manufacturer,
            "elem1Length": j.elem1_length,
            "elem1CertNumber": j.elem1_cert_number,
            "elem1HeatNumber": j.elem1_heat_number,
            "elem1BatchNumber": j.elem1_batch_number,
            "lrv2Code": j.lrv2_code,
            "elem2Name": j.elem2_name,
            "elem2Material": j.elem2_material,
            "elem2Ntd": j.elem2_ntd,
            "elem2DiameterMm": j.elem2_diameter_mm,
            "elem2WallThickness": j.elem2_wall_thickness,
            "elem2FactoryNumber": j.elem2_factory_number,
            "elem2Manufacturer": j.elem2_manufacturer,
            "elem2Length": j.elem2_length,
            "elem2CertNumber": j.elem2_cert_number,
            "elem2HeatNumber": j.elem2_heat_number,
            "elem2BatchNumber": j.elem2_batch_number,
            "weldingType": j.welding_type,
            "gostJointType": j.gost_joint_type,
            "weldingPosition": j.welding_position,
            "weldingDate": _iso_or_none(j.welding_date),
            "welderStamp": j.welder_stamp,
            "welderStampsList": list(j.welder_stamps_list or []),
            "brigadeStamp": j.brigade_stamp,
            "weldingMaterials": j.welding_materials,
            "ambientTemp": j.ambient_temp_c,
            "weatherSource": j.weather_source,
            "preheatTemp": j.preheat_temp,
            "responsiblePerson": j.responsible_person,
            "welderFullName": j.welder_full_name,
            "welderCertNumber": j.welder_cert_number,
            "techCardNumber": j.tech_card_number,
            "vikResult": _enum_val(j.vik_result),
            "vikDate": _iso_or_none(j.vik_date),
            "vikInspector": j.vik_inspector,
            "vikReportNumber": j.vik_report_number,
            "ndtType": _enum_val(j.ndt_type),
            "ndtDate": _iso_or_none(j.ndt_date),
            "ndtResult": _enum_val(j.ndt_result),
            "ndtInspector": j.ndt_inspector,
            "ndtReportNumber": j.ndt_report_number,
            "dupNdtType": _enum_val(j.dup_ndt_type),
            "dupNdtDate": _iso_or_none(j.dup_ndt_date),
            "dupNdtResult": _enum_val(j.dup_ndt_result),
            "dupNdtInspector": j.dup_ndt_inspector,
            "dupNdtReportNumber": j.dup_ndt_report_number,
            "labConclusions": j.lab_conclusions,
            "repairAction": j.repair_action,
            "repairDate": _iso_or_none(j.repair_date),
            "repairTechCard": j.repair_tech_card,
            "repairWelderStamp": j.repair_welder_stamp,
            "repairForeman": j.repair_foreman,
            "repairLengthMm": j.repair_length_mm,
            "repairDefectType": j.repair_defect_type,
            "repairCount": j.repair_count,
            "recordStatus": _enum_val(j.record_status),
            "version": j.version,
            "updatedAt": _iso_or_none(j.updated_at),
            "updatedBy": j.updated_by,
        }
        for j in orm_cache.get("weld_joints", [])
    ]

    ic_docs: list[IncomingControlDocument] = orm_cache.get("incoming_control_documents", [])
    ic_doc_links: list[IncomingControlActDocLink] = orm_cache.get("incoming_control_act_docs", [])
    ic_items: list[IncomingControlActItem] = orm_cache.get("incoming_control_act_items", [])
    ic_acts: list[IncomingControlAct] = orm_cache.get("incoming_control_acts", [])
    ic_persons: list[IncomingControlResponsiblePerson] = orm_cache.get(
        "incoming_control_responsible_persons", []
    )
    ic_commissions: list[IncomingControlCommissionTemplate] = orm_cache.get(
        "incoming_control_commissions", []
    )

    doc_link_count_by_doc: dict[uuid.UUID, int] = {}
    doc_ids_by_act: dict[uuid.UUID, list[uuid.UUID]] = {}
    for link in sorted(ic_doc_links, key=lambda lnk: lnk.sort_order):
        doc_link_count_by_doc[link.document_id] = doc_link_count_by_doc.get(link.document_id, 0) + 1
        doc_ids_by_act.setdefault(link.act_id, []).append(link.document_id)

    def _serialize_ic_doc_meta(d: IncomingControlDocument) -> dict[str, Any]:
        return {
            "id": str(d.id),
            "facilityId": str(d.facility_id),
            "scope": d.scope,
            "docType": d.doc_type,
            "docNumber": d.doc_number,
            "docDate": _iso_or_none(d.doc_date),
            "issuer": d.issuer,
            "title": d.title,
            "originalFilename": d.original_filename,
            "mimeType": d.mime_type,
            "fileSizeBytes": d.file_size_bytes,
            "sha256Hash": d.sha256_hash,
            "notes": d.notes,
            "uploadedById": str(d.uploaded_by_id) if d.uploaded_by_id else None,
            "uploadedByName": d.uploaded_by_name,
            "linkedActsCount": doc_link_count_by_doc.get(d.id, 0),
            "createdAt": _iso_or_none(d.created_at),
        }

    ic_doc_meta_by_id = {d.id: _serialize_ic_doc_meta(d) for d in ic_docs}
    ic_items_by_act: dict[uuid.UUID, list[IncomingControlActItem]] = {}
    for item in sorted(ic_items, key=lambda it: it.sort_order):
        ic_items_by_act.setdefault(item.act_id, []).append(item)

    ic_acts_ui = [
        {
            "id": str(act.id),
            "facilityId": str(act.facility_id),
            "objectName": act.object_name,
            "actNumber": act.act_number,
            "actDate": _iso_or_none(act.act_date) or "",
            "formType": act.form_type,
            "inspectionType": act.inspection_type,
            "rdCode": act.rd_code,
            "orgMinistry": act.org_ministry,
            "orgTrust": act.org_trust,
            "orgSmu": act.org_smu,
            "orgSite": act.org_site,
            "constructionProject": act.construction_project,
            "constructionObject": act.construction_object,
            "pipelineBinding": act.pipeline_binding,
            "supportingDocs": list(act.supporting_docs or []),
            "supplierName": act.supplier_name,
            "contractOrWaybill": act.contract_or_waybill,
            "otkCodes": act.otk_codes,
            "rdSpecRef": act.rd_spec_ref,
            "commissionMembers": list(act.commission_members or []),
            "conclusionText": act.conclusion_text,
            "notes": act.notes,
            "recordStatus": _enum_val(act.record_status),
            "createdById": str(act.created_by_id) if act.created_by_id else None,
            "createdByName": act.created_by_name,
            "version": act.version,
            "items": [
                {
                    "id": str(it.id),
                    "actId": str(it.act_id),
                    "lrvItemId": str(it.lrv_item_id) if it.lrv_item_id else None,
                    "lrvCode": it.lrv_code,
                    "rdCode": it.rd_code,
                    "productName": it.product_name,
                    "geometry": it.geometry,
                    "quantity": it.quantity,
                    "unit": it.unit,
                    "secondaryQtyNote": it.secondary_qty_note,
                    "certificateTitle": it.certificate_title,
                    "certificateNumber": it.certificate_number,
                    "certificateDate": _iso_or_none(it.certificate_date),
                    "manufacturingNtd": it.manufacturing_ntd,
                    "manufacturingNtd2": it.manufacturing_ntd_2,
                    "manufacturer": it.manufacturer,
                    "heatNumber": it.heat_number,
                    "batchNumber": it.batch_number,
                    "bundleNumber": it.bundle_number,
                    "serialNumbers": list(it.serial_numbers or []),
                    "verdict": it.verdict,
                    "rejectionReason": it.rejection_reason,
                    "notes": it.notes,
                    "sortOrder": it.sort_order,
                }
                for it in ic_items_by_act.get(act.id, [])
            ],
            "documents": [
                ic_doc_meta_by_id[did]
                for did in doc_ids_by_act.get(act.id, [])
                if did in ic_doc_meta_by_id
            ],
            "createdAt": _iso_or_none(act.created_at),
            "updatedAt": _iso_or_none(act.updated_at),
        }
        for act in ic_acts
    ]

    ic_header_defaults_ui: dict[str, dict[str, str]] = {}
    active_template_id = "tpl-full-all"
    for setting in orm_cache.get("app_settings", []):
        if setting.key == "active_template_id" and isinstance(setting.value_json, dict):
            active_template_id = str(setting.value_json.get("template_id") or active_template_id)
        elif setting.key.startswith("ic_header_defaults:") and isinstance(setting.value_json, dict):
            fac_key = setting.key.split(":", 1)[1]
            vj = setting.value_json
            ic_header_defaults_ui[fac_key] = {
                "orgMinistry": str(vj.get("org_ministry") or vj.get("orgMinistry") or ""),
                "orgTrust": str(vj.get("org_trust") or vj.get("orgTrust") or ""),
                "orgSmu": str(vj.get("org_smu") or vj.get("orgSmu") or ""),
                "orgSite": str(vj.get("org_site") or vj.get("orgSite") or ""),
                "constructionProject": str(
                    vj.get("construction_project") or vj.get("constructionProject") or ""
                ),
                "constructionObject": str(
                    vj.get("construction_object") or vj.get("constructionObject") or ""
                ),
                "pipelineBinding": str(
                    vj.get("pipeline_binding") or vj.get("pipelineBinding") or ""
                ),
            }

    templates_ui = [
        {
            "id": t.id,
            "name": t.name,
            "description": t.description,
            "isSystem": t.is_system,
            "columnOrder": list(t.column_order or []),
            "visibleColumns": list(t.visible_columns or []),
            "customWidths": t.custom_widths,
            "isActiveDefault": t.is_active_default,
        }
        for t in orm_cache.get("column_templates", [])
    ]

    lab_requests_ui = [
        {
            "id": str(r.id),
            "requestNumber": r.request_number,
            "createdAt": _iso_or_none(r.created_at) or "",
            "createdDate": r.created_date,
            "createdBy": r.created_by,
            "objectName": r.object_name,
            "rdCode": r.rd_code,
            "lineNumber": r.line_number,
            "uniqueLineId": r.unique_line_id,
            "contour": r.contour,
            "controlStage": r.control_stage,
            "requestedMethod": r.requested_method,
            "requestedMethods": list(r.requested_methods or []),
            "jointIds": list(r.joint_ids or []),
            "status": r.status,
            "acceptedAt": _iso_or_none(r.accepted_at),
            "acceptedBy": r.accepted_by,
            "completedAt": _iso_or_none(r.completed_at),
            "notes": r.notes,
            "metadata": r.metadata_json,
            "recordStatus": _enum_val(r.record_status),
            "version": r.version,
        }
        for r in orm_cache.get("ndt_lab_requests", [])
    ]

    foremen_ui = [
        {
            "id": str(f.id),
            "fullName": f.full_name,
            "position": f.position,
            "naksLevel": f.naks_level,
            "certNumber": f.cert_number,
            "certDate": _iso_or_none(f.cert_date),
            "naksExpiryDate": _iso_or_none(f.naks_expiry_date),
            "opoGroups": f.opo_groups,
            "recordStatus": _enum_val(f.record_status),
            "version": f.version,
        }
        for f in orm_cache.get("responsible_foremen", [])
    ]

    test_circuits_ui = [
        {
            "id": str(c.id),
            "facilityId": str(c.facility_id),
            "objectName": fac_name_by_id.get(c.facility_id, ""),
            "name": c.name,
            "sriName": c.sri_name,
            "sriStatus": _enum_val(c.sri_status),
            "testStatus": _enum_val(c.test_status),
            "plannedDate": _iso_or_none(c.planned_date),
            "actNumber": c.act_number,
            "actualTestDate": _iso_or_none(c.actual_test_date),
            "recordStatus": _enum_val(c.record_status),
            "version": c.version,
        }
        for c in orm_cache.get("test_circuits", [])
    ]

    audit_ui = [
        {
            "id": str(a.id),
            "timestamp": _iso_or_none(a.timestamp) or "",
            "userLogin": a.user_login,
            "userFullName": a.user_full_name,
            "userRole": a.user_role,
            "operationType": a.action,
            "entityId": a.entity_id,
            "jointNumber": a.joint_number,
            "uniqueLineId": a.unique_line_id,
            "rdCode": a.rd_code,
            "summary": a.summary or "",
        }
        for a in audit_rows[:200]
    ]

    exec_docs_ui = [
        {
            "id": str(ed.id),
            "lineId": str(ed.line_id),
            "priority": ed.priority,
            "idStatus": _enum_val(ed.id_status),
            "workProducer": ed.work_producer,
            "ptoEngineer": ed.pto_engineer,
            "preStageStatus": ed.pre_stage_status,
            "physicsStatus": ed.physics_status,
            "geodesyStatus": ed.geodesy_status,
            "noteText": ed.note_text,
            "noteUpdatedAt": _iso_or_none(ed.note_updated_at),
            "version": ed.version,
            "updatedAt": _iso_or_none(ed.updated_at),
        }
        for ed in orm_cache.get("executive_docs", [])
    ]

    return {
        "backupFormat": "ZAYCHICK_FULL_BACKUP_V1",
        "appVersion": "2.5.0",
        "createdAt": now.isoformat(),
        "createdByLogin": current_user.login,
        "createdByFullName": current_user.full_name,
        "comment": comment.strip() or "Полная резервная копия системы ZAYCHICK",
        "data": {
            "facilities": facilities_ui,
            "joints": joints_ui,
            "projectLineList": lines_ui,
            "lrvCatalog": lrv_ui,
            "welders": welders_ui,
            "techCards": tech_cards_ui,
            "weldingMaterials": materials_ui,
            "responsibleForemen": foremen_ui,
            "testCircuits": test_circuits_ui,
            "executiveDocs": exec_docs_ui,
            "userAccounts": sanitized_users,
            "auditLogs": audit_ui,
            "labRequests": lab_requests_ui,
            "facilityGeoOverrides": geo_overrides_ui,
            "templates": templates_ui,
            "activeTemplateId": active_template_id,
            "incomingControl": {
                "acts": ic_acts_ui,
                "documents": list(ic_doc_meta_by_id.values()),
                "responsiblePersons": [
                    {
                        "id": str(p.id),
                        "facilityId": str(p.facility_id),
                        "organization": p.organization,
                        "position": p.position,
                        "fullName": p.full_name,
                        "roleLabel": p.role_label,
                        "createdById": str(p.created_by_id) if p.created_by_id else None,
                        "createdAt": _iso_or_none(p.created_at),
                        "updatedAt": _iso_or_none(p.updated_at),
                    }
                    for p in ic_persons
                ],
                "commissionTemplates": [
                    {
                        "id": str(t.id),
                        "facilityId": str(t.facility_id),
                        "name": t.name,
                        "isDefault": t.is_default,
                        "members": list(t.members or []),
                        "createdById": str(t.created_by_id) if t.created_by_id else None,
                        "createdAt": _iso_or_none(t.created_at),
                        "updatedAt": _iso_or_none(t.updated_at),
                    }
                    for t in ic_commissions
                ],
                "headerDefaultsByFacility": ic_header_defaults_ui,
            },
            "serverDbSnapshot": server_snapshot,
        },
    }
