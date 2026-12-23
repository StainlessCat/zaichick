import type {
  ColumnTemplate,
  ElementCombination,
  InspectorProfile,
  JointKind,
  LRVItem,
  LrvElementCategory,
  LrvMaterialScope,
  LrvUnit,
  NaksAttestationScopeColumn,
  NaksOpoGroupScope,
  ProjectLineItem,
  ResponsibleForeman,
  TechCardItem,
  WelderAdmissionSheet,
  WelderDocumentMeta,
  WelderDocumentType,
  WelderNaksCert,
  WelderProfile,
  WeldingMaterialCertificate,
  WeldingType,
  WeldJointFieldKey,
} from '../../types/welding';
import { calculateMaterialControlBalance } from '../../utils/materialControlLogic';
import type { MaterialBatchAct, MaterialReplacementNotice } from '../../types/materialControl';
import {
  asIsoDateOrNull,
  asNullableFloat,
  asNullableStr,
  asRecordStatus,
} from './commonMappers';

export function mapLineDto(dto: Record<string, unknown>): ProjectLineItem {
  const rawIdStatus = String(dto.id_status || '').toUpperCase();
  return {
    id: String(dto.id || ''),
    facilityId: dto.facility_id ? String(dto.facility_id) : undefined,
    objectName: String(dto.object_name || ''),
    rdCode: String(dto.rd_code || ''),
    lineNumber: String(dto.line_number || ''),
    uniqueLineId: String(dto.unique_line_id || ''),
    lineName: String(dto.line_name || ''),
    product: String(dto.product || ''),
    testContour: String(dto.test_contour || ''),
    weldingNtd: String(dto.welding_ntd || ''),
    controlNtd: String(dto.control_ntd || ''),
    qualityLevel: String(dto.quality_level || ''),
    pipelineCategory: String(dto.pipeline_category || ''),
    workingPressure: String(dto.working_pressure || ''),
    workingTemperature: String(dto.working_temperature || ''),
    rkPercent: Number(dto.rk_percent ?? 0),
    uzkPercent: Number(dto.uzk_percent ?? 0),
    pvkPercent: Number(dto.pvk_percent ?? 0),
    manualStatus: dto.manual_status ? String(dto.manual_status) : undefined,
    testDate: dto.test_date ? String(dto.test_date) : '',
    idStatus: rawIdStatus === 'SIGNED' ? 'SIGNED' : 'IN_WORK',
    responsiblePto: dto.responsible_pto ? String(dto.responsible_pto) : '',
    recordStatus: asRecordStatus(dto.record_status),
    createdById: dto.created_by_id ? String(dto.created_by_id) : null,
    version: Number(dto.version ?? 1),
  };
}

export function mapLineToCreatePayload(
  line: ProjectLineItem,
  facilityId: string
): Record<string, unknown> {
  return {
    legacy_id: line.id || null,
    facility_id: facilityId,
    object_name: line.objectName,
    rd_code: line.rdCode,
    line_number: line.lineNumber,
    unique_line_id: line.uniqueLineId || null,
    line_name: line.lineName || '',
    product: line.product || '',
    test_contour: line.testContour || '',
    welding_ntd: line.weldingNtd || '',
    control_ntd: line.controlNtd || '',
    quality_level: line.qualityLevel || '',
    pipeline_category: line.pipelineCategory || '',
    working_pressure: line.workingPressure || '',
    working_temperature: line.workingTemperature || '',
    rk_percent: Number(line.rkPercent || 0),
    uzk_percent: Number(line.uzkPercent || 0),
    pvk_percent: Number(line.pvkPercent || 0),
    manual_status: asNullableStr(line.manualStatus),
    test_date: asIsoDateOrNull(line.testDate),
    id_status: line.idStatus === 'SIGNED' ? 'SIGNED' : 'IN_WORK',
    responsible_pto: asNullableStr(line.responsiblePto),
  };
}

export function mapLineToUpdatePayload(line: ProjectLineItem): Record<string, unknown> {
  return {
    version: line.version ?? 1,
    object_name: line.objectName,
    rd_code: line.rdCode,
    line_number: line.lineNumber,
    unique_line_id: line.uniqueLineId,
    line_name: line.lineName,
    product: line.product,
    test_contour: line.testContour,
    welding_ntd: line.weldingNtd,
    control_ntd: line.controlNtd,
    quality_level: line.qualityLevel,
    pipeline_category: line.pipelineCategory,
    working_pressure: line.workingPressure,
    working_temperature: line.workingTemperature,
    rk_percent: Number(line.rkPercent || 0),
    uzk_percent: Number(line.uzkPercent || 0),
    pvk_percent: Number(line.pvkPercent || 0),
    manual_status: asNullableStr(line.manualStatus),
    test_date: asIsoDateOrNull(line.testDate),
    id_status: line.idStatus === 'SIGNED' ? 'SIGNED' : 'IN_WORK',
    responsible_pto: asNullableStr(line.responsiblePto),
  };
}

const VALID_LRV_UNITS = new Set<LrvUnit>([
  'шт',
  'м',
  'кг',
  'т',
  'м³',
  'м²',
  'л',
  'упак',
  'компл',
]);

function normalizeLrvUnit(raw: unknown): LrvUnit {
  const s = String(raw || 'шт').trim() as LrvUnit;
  return VALID_LRV_UNITS.has(s) ? s : 'шт';
}

function normalizeMaterialScope(raw: unknown): LrvMaterialScope | undefined {
  const s = String(raw || '').trim();
  if (s === 'piping' || s === 'welding_consumable' || s === 'general') return s;
  return undefined;
}

function normalizeBatchActs(raw: unknown, materialId: string): MaterialBatchAct[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
    .map((entry, idx) => {
      const verdictRaw = String(entry.verdict || 'accepted');
      const verdict: MaterialBatchAct['verdict'] =
        verdictRaw === 'rejected' || verdictRaw === 'replaced' || verdictRaw === 'pending'
          ? verdictRaw
          : 'accepted';
      return {
        id: String(entry.id || `batch-${materialId}-${idx + 1}`),
        materialId: String(entry.materialId || materialId),
        actNumber: String(entry.actNumber || ''),
        actDate: String(entry.actDate || ''),
        certificateNumber: String(entry.certificateNumber || ''),
        certificateDate: entry.certificateDate ? String(entry.certificateDate) : undefined,
        manufacturingNtd: entry.manufacturingNtd ? String(entry.manufacturingNtd) : undefined,
        heatNumber: entry.heatNumber ? String(entry.heatNumber) : undefined,
        batchNumber: entry.batchNumber ? String(entry.batchNumber) : undefined,
        bundleNumber: entry.bundleNumber ? String(entry.bundleNumber) : undefined,
        serialNumbers: Array.isArray(entry.serialNumbers)
          ? entry.serialNumbers.map(String).filter(Boolean)
          : undefined,
        quantity: Number(entry.quantity ?? 0),
        unit: normalizeLrvUnit(entry.unit),
        verdict,
        inspectorName: entry.inspectorName ? String(entry.inspectorName) : undefined,
        rejectionReason: entry.rejectionReason ? String(entry.rejectionReason) : undefined,
        replacementLetter: entry.replacementLetter ? String(entry.replacementLetter) : undefined,
        replacementDate: entry.replacementDate ? String(entry.replacementDate) : undefined,
        replacedByBatchId: entry.replacedByBatchId ? String(entry.replacedByBatchId) : undefined,
        notes: entry.notes ? String(entry.notes) : undefined,
        incomingControlActId: entry.incomingControlActId
          ? String(entry.incomingControlActId)
          : undefined,
        actFormType: entry.actFormType ? String(entry.actFormType) : undefined,
        documentIds: Array.isArray(entry.documentIds)
          ? entry.documentIds.map(String).filter(Boolean)
          : undefined,
      };
    });
}

function normalizeReplacementNotice(raw: unknown): MaterialReplacementNotice | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  if (!r.letterNumber) return undefined;
  return {
    letterNumber: String(r.letterNumber || ''),
    letterDate: String(r.letterDate || ''),
    approvedBy: String(r.approvedBy || ''),
    originalMaterialId: String(r.originalMaterialId || ''),
    originalMaterialCode: String(r.originalMaterialCode || ''),
    replacedQuantity: Number(r.replacedQuantity ?? 0),
    reason: String(r.reason || ''),
  };
}

export function mapLrvDto(dto: Record<string, unknown>): LRVItem {
  const id = String(dto.id || '');
  const specQty = Number(dto.spec_qty ?? 0);
  const batches = normalizeBatchActs(dto.batches, id);
  const balance = calculateMaterialControlBalance(specQty, batches);

  return {
    id,
    facilityId: dto.facility_id ? String(dto.facility_id) : undefined,
    lrvCode: String(dto.lrv_code || ''),
    rdCode: String(dto.rd_code || ''),
    objectName: String(dto.object_name || ''),
    shortName: String(dto.short_name || ''),
    category: dto.category ? (String(dto.category) as LrvElementCategory) : undefined,
    materialScope: normalizeMaterialScope(dto.material_scope),
    connectionType: dto.connection_type ? String(dto.connection_type) : undefined,
    material: String(dto.material || ''),
    ntd: String(dto.ntd || ''),
    manufacturer: dto.manufacturer ? String(dto.manufacturer) : undefined,
    marking: dto.marking ? String(dto.marking) : undefined,
    pnMpa: dto.pn_mpa ? String(dto.pn_mpa) : undefined,
    fullName: dto.full_name ? String(dto.full_name) : undefined,
    dn1: dto.dn1 != null ? Number(dto.dn1) : undefined,
    diameterMm: Number(dto.diameter_mm ?? 0),
    wallThickness: Number(dto.wall_thickness ?? 0),
    dn2: dto.dn2 != null ? Number(dto.dn2) : undefined,
    diameterMm2: dto.diameter_mm2 != null ? Number(dto.diameter_mm2) : undefined,
    wallThickness2: dto.wall_thickness2 != null ? Number(dto.wall_thickness2) : undefined,
    specQty,
    totalSpecQty: specQty,
    unit: normalizeLrvUnit(dto.unit),
    status: (dto.status === 'superseded' || dto.status === 'archived' ? dto.status : 'active'),
    replacementLetter: dto.replacement_letter ? String(dto.replacement_letter) : undefined,
    replacementDate: dto.replacement_date ? String(dto.replacement_date) : undefined,
    batches,
    parentMaterialId: dto.parent_material_id ? String(dto.parent_material_id) : undefined,
    replacementNotice: normalizeReplacementNotice(dto.replacement_notice),
    controlStatus: balance.controlStatus,
    acceptedQty: balance.acceptedQty,
    rejectedQty: balance.rejectedQty,
    replacedQty: balance.replacedQty,
    pendingQty: balance.pendingQty,
    recordStatus: asRecordStatus(dto.record_status),
    createdById: dto.created_by_id ? String(dto.created_by_id) : null,
    version: Number(dto.version ?? 1),
  };
}

export function mapLrvToCreatePayload(item: LRVItem, facilityId: string): Record<string, unknown> {
  return {
    legacy_id: item.id || null,
    facility_id: facilityId,
    lrv_code: item.lrvCode,
    rd_code: item.rdCode,
    object_name: item.objectName,
    short_name: item.shortName,
    category: item.category || null,
    material_scope: item.materialScope || null,
    connection_type: asNullableStr(item.connectionType),
    material: item.material || '',
    ntd: item.ntd || '',
    manufacturer: asNullableStr(item.manufacturer),
    marking: asNullableStr(item.marking),
    pn_mpa: asNullableStr(item.pnMpa),
    full_name: asNullableStr(item.fullName),
    dn1: item.dn1 ?? null,
    diameter_mm: Number(item.diameterMm || 0),
    wall_thickness: Number(item.wallThickness || 0),
    dn2: item.dn2 ?? null,
    diameter_mm2: item.diameterMm2 ?? null,
    wall_thickness2: item.wallThickness2 ?? null,
    spec_qty: Number(item.specQty || 0),
    unit: item.unit || 'шт',
    status: item.status || 'active',
    replacement_letter: asNullableStr(item.replacementLetter),
    replacement_date: asIsoDateOrNull(item.replacementDate),
    batches: Array.isArray(item.batches) ? item.batches : [],
    parent_material_id: asNullableStr(item.parentMaterialId),
    replacement_notice: item.replacementNotice ?? null,
  };
}

export function mapLrvToUpdatePayload(item: LRVItem): Record<string, unknown> {
  return {
    version: item.version ?? 1,
    lrv_code: item.lrvCode,
    rd_code: item.rdCode,
    object_name: item.objectName,
    short_name: item.shortName,
    category: item.category || null,
    material_scope: item.materialScope || null,
    connection_type: asNullableStr(item.connectionType),
    material: item.material,
    ntd: item.ntd,
    manufacturer: asNullableStr(item.manufacturer),
    marking: asNullableStr(item.marking),
    pn_mpa: asNullableStr(item.pnMpa),
    full_name: asNullableStr(item.fullName),
    dn1: item.dn1 ?? null,
    diameter_mm: Number(item.diameterMm || 0),
    wall_thickness: Number(item.wallThickness || 0),
    dn2: item.dn2 ?? null,
    diameter_mm2: item.diameterMm2 ?? null,
    wall_thickness2: item.wallThickness2 ?? null,
    spec_qty: Number(item.specQty || 0),
    unit: item.unit,
    status: item.status || 'active',
    replacement_letter: asNullableStr(item.replacementLetter),
    replacement_date: asIsoDateOrNull(item.replacementDate),
    batches: Array.isArray(item.batches) ? item.batches : [],
    parent_material_id: asNullableStr(item.parentMaterialId),
    replacement_notice: item.replacementNotice ?? null,
  };
}

function mapAdmissionSheetDto(raw: unknown, idx: number): WelderAdmissionSheet {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const ctrlRaw = Array.isArray(s.control_results)
    ? s.control_results
    : Array.isArray(s.controlResults)
      ? s.controlResults
      : [];
  const strArr = (a: unknown, b: unknown): string[] | undefined => {
    const arr = Array.isArray(a) ? a : Array.isArray(b) ? b : null;
    return arr ? arr.map(String).filter(Boolean) : undefined;
  };
  const numOpt = (a: unknown, b: unknown): number | undefined => {
    const v = a != null ? a : b;
    if (v == null || v === '') return undefined;
    const n = Number(v);
    return Number.isFinite(n) ? n : undefined;
  };
  const strOpt = (a: unknown, b: unknown): string | undefined => {
    const v = a != null ? a : b;
    return v ? String(v) : undefined;
  };

  return {
    id: String(s.id || `dl-${idx + 1}`),
    number: String(s.number || ''),
    date: strOpt(s.date, undefined),
    objectName: strOpt(s.object_name, s.objectName),
    naksCertNumber: strOpt(s.naks_cert_number, s.naksCertNumber),
    weldingType: String(s.welding_type || s.weldingType || 'РД') as WeldingType,
    ntdAndTechCards: strOpt(s.ntd_and_tech_cards, s.ntdAndTechCards),
    kssStamps: strOpt(s.kss_stamps, s.kssStamps),
    kssMaterialGrade: strOpt(s.kss_material_grade, s.kssMaterialGrade),
    kssDetailType: strOpt(s.kss_detail_type, s.kssDetailType),
    kssSeamType: strOpt(s.kss_seam_type, s.kssSeamType),
    kssWeldLayers: strOpt(s.kss_weld_layers, s.kssWeldLayers),
    kssDiameterMm: numOpt(s.kss_diameter_mm, s.kssDiameterMm),
    kssWallThicknessMm: numOpt(s.kss_wall_thickness_mm, s.kssWallThicknessMm),
    kssJointType: strOpt(s.kss_joint_type, s.kssJointType),
    kssPosition: strOpt(s.kss_position, s.kssPosition),
    kssEquipment: strOpt(s.kss_equipment, s.kssEquipment),
    kssElectrodes: strOpt(s.kss_electrodes, s.kssElectrodes),
    kssFillerWire: strOpt(s.kss_filler_wire, s.kssFillerWire),
    kssShieldingGas: strOpt(s.kss_shielding_gas, s.kssShieldingGas),
    kssNotes: strOpt(s.kss_notes, s.kssNotes),
    controlNtd: strOpt(s.control_ntd, s.controlNtd),
    controlResults: ctrlRaw.map((entry) => {
      const r = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
      return {
        kssStamp: String(r.kss_stamp || r.kssStamp || ''),
        vikResult: strOpt(r.vik_result, r.vikResult),
        rkResult: strOpt(r.rk_result, r.rkResult),
        uzkResult: strOpt(r.uzk_result, r.uzkResult),
      };
    }),
    scopeWeldingType: (s.scope_welding_type || s.scopeWeldingType)
      ? (String(s.scope_welding_type || s.scopeWeldingType) as WeldingType)
      : undefined,
    scopeElementCombinations: strArr(s.scope_element_combinations, s.scopeElementCombinations),
    scopeSeamTypes: strArr(s.scope_seam_types, s.scopeSeamTypes),
    scopeWeldLayers: strArr(s.scope_weld_layers, s.scopeWeldLayers),
    scopeSteelGroups: strArr(s.scope_steel_groups, s.scopeSteelGroups),
    scopeMaterialsText: strOpt(s.scope_materials_text, s.scopeMaterialsText),
    scopeElectrodeCoatings: strArr(s.scope_electrode_coatings, s.scopeElectrodeCoatings),
    scopeMinWallThicknessMm: numOpt(s.scope_min_wall_thickness_mm, s.scopeMinWallThicknessMm),
    scopeMaxWallThicknessMm: numOpt(s.scope_max_wall_thickness_mm, s.scopeMaxWallThicknessMm),
    scopeMinDiameterMm: numOpt(s.scope_min_diameter_mm, s.scopeMinDiameterMm),
    scopeMaxDiameterMm: numOpt(s.scope_max_diameter_mm, s.scopeMaxDiameterMm),
    scopePositions: strArr(s.scope_positions, s.scopePositions),
    scopeJointRootTypes: strArr(s.scope_joint_root_types, s.scopeJointRootTypes),
    scopeEquipmentText: strOpt(s.scope_equipment_text, s.scopeEquipmentText),
    maxWallThicknessRatio: numOpt(s.max_wall_thickness_ratio, s.maxWallThicknessRatio),
    requireInnerRootBackweldDn1000:
      s.require_inner_root_backweld_dn1000 != null
        ? Boolean(s.require_inner_root_backweld_dn1000)
        : s.requireInnerRootBackweldDn1000 != null
          ? Boolean(s.requireInnerRootBackweldDn1000)
          : true,
    approverTitle: strOpt(s.approver_title, s.approverTitle),
    approverName: strOpt(s.approver_name, s.approverName),
    contractorRepTitle: strOpt(s.contractor_rep_title, s.contractorRepTitle),
    contractorRepName: strOpt(s.contractor_rep_name, s.contractorRepName),
    pilRepTitle: strOpt(s.pil_rep_title, s.pilRepTitle),
    pilRepName: strOpt(s.pil_rep_name, s.pilRepName),
    customerSkRepTitle: strOpt(s.customer_sk_rep_title, s.customerSkRepTitle),
    customerSkRepName: strOpt(s.customer_sk_rep_name, s.customerSkRepName),
  };
}

function mapAdmissionSheetToPayload(s: WelderAdmissionSheet): Record<string, unknown> {
  return {
    id: s.id,
    number: s.number,
    date: asIsoDateOrNull(s.date),
    object_name: asNullableStr(s.objectName),
    naks_cert_number: asNullableStr(s.naksCertNumber),
    welding_type: s.weldingType || 'РД',
    ntd_and_tech_cards: asNullableStr(s.ntdAndTechCards),
    kss_stamps: asNullableStr(s.kssStamps),
    kss_material_grade: asNullableStr(s.kssMaterialGrade),
    kss_detail_type: asNullableStr(s.kssDetailType),
    kss_seam_type: asNullableStr(s.kssSeamType),
    kss_weld_layers: asNullableStr(s.kssWeldLayers),
    kss_diameter_mm: s.kssDiameterMm ?? null,
    kss_wall_thickness_mm: s.kssWallThicknessMm ?? null,
    kss_joint_type: asNullableStr(s.kssJointType),
    kss_position: asNullableStr(s.kssPosition),
    kss_equipment: asNullableStr(s.kssEquipment),
    kss_electrodes: asNullableStr(s.kssElectrodes),
    kss_filler_wire: asNullableStr(s.kssFillerWire),
    kss_shielding_gas: asNullableStr(s.kssShieldingGas),
    kss_notes: asNullableStr(s.kssNotes),
    control_ntd: asNullableStr(s.controlNtd),
    control_results: (s.controlResults || [])
      .filter((r) => Boolean(r.kssStamp && r.kssStamp.trim()))
      .map((r) => ({
        kss_stamp: r.kssStamp.trim(),
        vik_result: asNullableStr(r.vikResult),
        rk_result: asNullableStr(r.rkResult),
        uzk_result: asNullableStr(r.uzkResult),
      })),
    scope_welding_type: s.scopeWeldingType || s.weldingType || 'РД',
    scope_element_combinations:
      s.scopeElementCombinations && s.scopeElementCombinations.length > 0
        ? s.scopeElementCombinations
        : null,
    scope_seam_types:
      s.scopeSeamTypes && s.scopeSeamTypes.length > 0 ? s.scopeSeamTypes : null,
    scope_weld_layers:
      s.scopeWeldLayers && s.scopeWeldLayers.length > 0 ? s.scopeWeldLayers : null,
    scope_steel_groups:
      s.scopeSteelGroups && s.scopeSteelGroups.length > 0 ? s.scopeSteelGroups : null,
    scope_materials_text: asNullableStr(s.scopeMaterialsText),
    scope_electrode_coatings:
      s.scopeElectrodeCoatings && s.scopeElectrodeCoatings.length > 0
        ? s.scopeElectrodeCoatings
        : null,
    scope_min_wall_thickness_mm: s.scopeMinWallThicknessMm ?? null,
    scope_max_wall_thickness_mm: s.scopeMaxWallThicknessMm ?? null,
    scope_min_diameter_mm: s.scopeMinDiameterMm ?? null,
    scope_max_diameter_mm: s.scopeMaxDiameterMm ?? null,
    scope_positions:
      s.scopePositions && s.scopePositions.length > 0 ? s.scopePositions : null,
    scope_joint_root_types:
      s.scopeJointRootTypes && s.scopeJointRootTypes.length > 0
        ? s.scopeJointRootTypes
        : null,
    scope_equipment_text: asNullableStr(s.scopeEquipmentText),
    max_wall_thickness_ratio: s.maxWallThicknessRatio ?? 2.0,
    require_inner_root_backweld_dn1000: s.requireInnerRootBackweldDn1000 ?? true,
    approver_title: asNullableStr(s.approverTitle),
    approver_name: asNullableStr(s.approverName),
    contractor_rep_title: asNullableStr(s.contractorRepTitle),
    contractor_rep_name: asNullableStr(s.contractorRepName),
    pil_rep_title: asNullableStr(s.pilRepTitle),
    pil_rep_name: asNullableStr(s.pilRepName),
    customer_sk_rep_title: asNullableStr(s.customerSkRepTitle),
    customer_sk_rep_name: asNullableStr(s.customerSkRepName),
  };
}

export function mapWelderDocumentDto(
  dto: Record<string, unknown>
): WelderDocumentMeta {
  const rawType = String(dto.doc_type || dto.docType || 'OTHER').toUpperCase();
  const docType: WelderDocumentType =
    rawType === 'NAKS_CERT' || rawType === 'ADMISSION_SHEET' ? rawType : 'OTHER';
  return {
    id: String(dto.id || ''),
    welderId: String(dto.welder_id || dto.welderId || ''),
    docType,
    documentRef: dto.document_ref
      ? String(dto.document_ref)
      : dto.documentRef
        ? String(dto.documentRef)
        : undefined,
    title: dto.title ? String(dto.title) : undefined,
    originalFilename: String(dto.original_filename || dto.originalFilename || 'scan'),
    mimeType: String(dto.mime_type || dto.mimeType || 'application/octet-stream'),
    fileSizeBytes: Number(dto.file_size_bytes ?? dto.fileSizeBytes ?? 0),
    sha256Hash: String(dto.sha256_hash || dto.sha256Hash || ''),
    notes: dto.notes ? String(dto.notes) : undefined,
    uploadedById: dto.uploaded_by_id ? String(dto.uploaded_by_id) : null,
    uploadedByName: dto.uploaded_by_name
      ? String(dto.uploaded_by_name)
      : dto.uploadedByName
        ? String(dto.uploadedByName)
        : undefined,
    createdAt: dto.created_at
      ? String(dto.created_at)
      : dto.createdAt
        ? String(dto.createdAt)
        : undefined,
  };
}

export function mapWelderDto(dto: Record<string, unknown>): WelderProfile {
  const certsRaw = Array.isArray(dto.naks_certs) ? dto.naks_certs : [];
  const naksCerts: WelderNaksCert[] = certsRaw.map((c) => {
    const rec = c as Record<string, unknown>;
    const rawOpo = Array.isArray(rec.opo_groups) ? rec.opo_groups : undefined;
    const rawScopes = Array.isArray(rec.material_scopes) ? rec.material_scopes : undefined;
    return {
      weldingType: String(rec.welding_type || 'РД') as WeldingType,
      certNumber: String(rec.cert_number || ''),
      issueDate: rec.issue_date ? String(rec.issue_date) : undefined,
      expiryDate: rec.expiry_date ? String(rec.expiry_date) : undefined,
      admissionSheetNumber: rec.admission_sheet_number
        ? String(rec.admission_sheet_number)
        : undefined,
      admissionSheetDate: rec.admission_sheet_date
        ? String(rec.admission_sheet_date)
        : undefined,
      minDiameterMm: rec.min_diameter_mm != null ? Number(rec.min_diameter_mm) : undefined,
      maxDiameterMm: rec.max_diameter_mm != null ? Number(rec.max_diameter_mm) : undefined,
      minWallThicknessMm:
        rec.min_wall_thickness_mm != null ? Number(rec.min_wall_thickness_mm) : undefined,
      maxWallThicknessMm:
        rec.max_wall_thickness_mm != null ? Number(rec.max_wall_thickness_mm) : undefined,
      steelGroups: Array.isArray(rec.steel_groups) ? rec.steel_groups.map(String) : undefined,
      isGazpromAttested: Boolean(rec.is_gazprom_attested),
      opoGroups: rawOpo
        ? rawOpo.map((g) => {
            const gr = g as Record<string, unknown>;
            return {
              group: String(gr.group || ''),
              points: Array.isArray(gr.points) ? gr.points.map(String) : [],
            };
          })
        : undefined,
      materialScopes: rawScopes
        ? rawScopes.map((ms) => {
            const mr = ms as Record<string, unknown>;
            return {
              steelGroup: String(mr.steel_group || mr.steelGroup || ''),
              minWallThicknessMm:
                mr.min_wall_thickness_mm != null
                  ? Number(mr.min_wall_thickness_mm)
                  : mr.minWallThicknessMm != null
                    ? Number(mr.minWallThicknessMm)
                    : undefined,
              maxWallThicknessMm:
                mr.max_wall_thickness_mm != null
                  ? Number(mr.max_wall_thickness_mm)
                  : mr.maxWallThicknessMm != null
                    ? Number(mr.maxWallThicknessMm)
                    : undefined,
              minDiameterMm:
                mr.min_diameter_mm != null
                  ? Number(mr.min_diameter_mm)
                  : mr.minDiameterMm != null
                    ? Number(mr.minDiameterMm)
                    : undefined,
              maxDiameterMm:
                mr.max_diameter_mm != null
                  ? Number(mr.max_diameter_mm)
                  : mr.maxDiameterMm != null
                    ? Number(mr.maxDiameterMm)
                    : undefined,
            };
          })
        : undefined,
      lastWorkConfirmationDate: rec.last_work_confirmation_date
        ? String(rec.last_work_confirmation_date)
        : undefined,
      seamTypes: Array.isArray(rec.seam_types) ? rec.seam_types.map(String) : undefined,
      detailTypes: Array.isArray(rec.detail_types) ? rec.detail_types.map(String) : undefined,
      jointRootTypes: Array.isArray(rec.joint_root_types)
        ? rec.joint_root_types.map(String)
        : undefined,
      weldingPositions: Array.isArray(rec.welding_positions)
        ? rec.welding_positions.map(String)
        : undefined,
      electrodeCoatingTypes: Array.isArray(rec.electrode_coating_types)
        ? rec.electrode_coating_types.map(String)
        : undefined,
      weldingMaterialsText: rec.welding_materials_text
        ? String(rec.welding_materials_text)
        : undefined,
      rodAxisPositions: Array.isArray(rec.rod_axis_positions)
        ? rec.rod_axis_positions.map(String)
        : undefined,
      rebarJointTypes: Array.isArray(rec.rebar_joint_types)
        ? rec.rebar_joint_types.map(String)
        : undefined,
      scopeColumns: Array.isArray(rec.scope_columns)
        ? rec.scope_columns.map((sc): NaksAttestationScopeColumn => {
            const col = (sc && typeof sc === 'object' ? sc : {}) as Record<string, unknown>;
            const arr = (a: unknown, b: unknown): string[] | undefined => {
              const raw = Array.isArray(a) ? a : Array.isArray(b) ? b : null;
              return raw ? raw.map(String).filter(Boolean) : undefined;
            };
            const num = (a: unknown, b: unknown): number | undefined => {
              const v = a != null ? a : b;
              return v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : undefined;
            };
            return {
              label: col.label ? String(col.label) : undefined,
              weldingType: (col.welding_type || col.weldingType)
                ? (String(col.welding_type || col.weldingType) as WeldingType)
                : undefined,
              detailTypes: arr(col.detail_types, col.detailTypes),
              seamTypes: arr(col.seam_types, col.seamTypes),
              steelGroups: arr(col.steel_groups, col.steelGroups),
              electrodeCoatingTypes: arr(col.electrode_coating_types, col.electrodeCoatingTypes),
              weldingMaterialsText:
                col.welding_materials_text || col.weldingMaterialsText
                  ? String(col.welding_materials_text || col.weldingMaterialsText)
                  : undefined,
              minWallThicknessMm: num(col.min_wall_thickness_mm, col.minWallThicknessMm),
              maxWallThicknessMm: num(col.max_wall_thickness_mm, col.maxWallThicknessMm),
              minDiameterMm: num(col.min_diameter_mm, col.minDiameterMm),
              maxDiameterMm: num(col.max_diameter_mm, col.maxDiameterMm),
              isRebarDiameter: Boolean(col.is_rebar_diameter ?? col.isRebarDiameter),
              weldingPositions: arr(col.welding_positions, col.weldingPositions),
              weldingPositionsByDetail: (() => {
                const rawMap =
                  col.welding_positions_by_detail ?? col.weldingPositionsByDetail;
                if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) {
                  return undefined;
                }
                const entries = Object.entries(rawMap as Record<string, unknown>)
                  .map(([k, v]) => [
                    String(k).trim(),
                    Array.isArray(v) ? v.map(String).filter(Boolean) : [],
                  ] as const)
                  .filter(([k, v]) => Boolean(k) && v.length > 0);
                return entries.length > 0 ? Object.fromEntries(entries) : undefined;
              })(),
              jointRootTypes: arr(col.joint_root_types, col.jointRootTypes),
              rodAxisPositions: arr(col.rod_axis_positions, col.rodAxisPositions),
              rebarJointTypes: arr(col.rebar_joint_types, col.rebarJointTypes),
            };
          })
        : undefined,
      protocolNumber: rec.protocol_number ? String(rec.protocol_number) : undefined,
      protocolDate: rec.protocol_date ? String(rec.protocol_date) : undefined,
      protocolKind: rec.protocol_kind ? String(rec.protocol_kind) : undefined,
      attestationPlace: rec.attestation_place ? String(rec.attestation_place) : undefined,
      specialPrepCert: rec.special_prep_cert ? String(rec.special_prep_cert) : undefined,
      attestationCenter: rec.attestation_center ? String(rec.attestation_center) : undefined,
      attestationComplianceNumber: rec.attestation_compliance_number
        ? String(rec.attestation_compliance_number)
        : undefined,
      attestationComplianceExpiryDate: rec.attestation_compliance_expiry_date
        ? String(rec.attestation_compliance_expiry_date)
        : undefined,
      naksCheckUrl: rec.naks_check_url ? String(rec.naks_check_url) : undefined,
    };
  });
  return {
    id: String(dto.id || ''),
    version: Number(dto.version ?? 1),
    stamp: String(dto.stamp || ''),
    isBrigade: Boolean(dto.is_brigade),
    brigadeMembers: Array.isArray(dto.brigade_members)
      ? dto.brigade_members.map(String)
      : undefined,
    fullName: String(dto.full_name || ''),
    birthDate: dto.birth_date ? String(dto.birth_date) : undefined,
    qualificationGrade: dto.qualification_grade ? String(dto.qualification_grade) : undefined,
    weldingExperience: dto.welding_experience ? String(dto.welding_experience) : undefined,
    certNumber: String(dto.cert_number || ''),
    certIssueDate: dto.cert_issue_date ? String(dto.cert_issue_date) : undefined,
    certExpiryDate: dto.cert_expiry_date ? String(dto.cert_expiry_date) : undefined,
    lastWorkConfirmationDate: dto.last_work_confirmation_date
      ? String(dto.last_work_confirmation_date)
      : undefined,
    attestationArea: dto.attestation_area ? String(dto.attestation_area) : undefined,
    admissionSheetNumber: dto.admission_sheet_number
      ? String(dto.admission_sheet_number)
      : undefined,
    admissionSheetDate: dto.admission_sheet_date
      ? String(dto.admission_sheet_date)
      : undefined,
    admissionSheets: Array.isArray(dto.admission_sheets)
      ? dto.admission_sheets.map((s, idx) => mapAdmissionSheetDto(s, idx))
      : undefined,
    documents: Array.isArray(dto.documents)
      ? dto.documents
          .filter((d): d is Record<string, unknown> => Boolean(d && typeof d === 'object'))
          .map(mapWelderDocumentDto)
      : [],
    allowedMethods: Array.isArray(dto.allowed_methods)
      ? (dto.allowed_methods.map(String) as WeldingType[])
      : [],
    naksCerts,
    crewForeman: String(dto.crew_foreman || ''),
    steelGroups: Array.isArray(dto.steel_groups) ? dto.steel_groups.map(String) : undefined,
    minDiameterMm: dto.min_diameter_mm != null ? Number(dto.min_diameter_mm) : undefined,
    maxDiameterMm: dto.max_diameter_mm != null ? Number(dto.max_diameter_mm) : undefined,
    minWallThicknessMm:
      dto.min_wall_thickness_mm != null ? Number(dto.min_wall_thickness_mm) : undefined,
    maxWallThicknessMm:
      dto.max_wall_thickness_mm != null ? Number(dto.max_wall_thickness_mm) : undefined,
    recordStatus: asRecordStatus(dto.record_status),
    createdById: dto.created_by_id ? String(dto.created_by_id) : null,
  };
}

export function mapWelderToPayload(
  w: WelderProfile,
  includeVersion = false
): Record<string, unknown> {
  return {
    ...(includeVersion ? { version: w.version ?? 1 } : { legacy_id: w.id || null }),
    stamp: w.stamp,
    is_brigade: Boolean(w.isBrigade),
    brigade_members: w.brigadeMembers || null,
    full_name: w.fullName,
    birth_date: asIsoDateOrNull(w.birthDate),
    qualification_grade: asNullableStr(w.qualificationGrade),
    welding_experience: asNullableStr(w.weldingExperience),
    cert_number: w.certNumber || '',
    cert_issue_date: asIsoDateOrNull(w.certIssueDate),
    cert_expiry_date: asIsoDateOrNull(w.certExpiryDate),
    last_work_confirmation_date: asIsoDateOrNull(w.lastWorkConfirmationDate),
    attestation_area: asNullableStr(w.attestationArea),
    admission_sheet_number: asNullableStr(w.admissionSheetNumber),
    admission_sheet_date: asIsoDateOrNull(w.admissionSheetDate),
    admission_sheets:
      w.admissionSheets && w.admissionSheets.length > 0
        ? w.admissionSheets.map(mapAdmissionSheetToPayload)
        : null,
    allowed_methods: w.allowedMethods || [],
    crew_foreman: w.crewForeman || '',
    steel_groups: w.steelGroups || null,
    min_diameter_mm: w.minDiameterMm ?? null,
    max_diameter_mm: w.maxDiameterMm ?? null,
    min_wall_thickness_mm: w.minWallThicknessMm ?? null,
    max_wall_thickness_mm: w.maxWallThicknessMm ?? null,
    naks_certs: (w.naksCerts || []).map((c) => ({
      welding_type: c.weldingType,
      cert_number: c.certNumber,
      issue_date: asIsoDateOrNull(c.issueDate),
      expiry_date: asIsoDateOrNull(c.expiryDate),
      admission_sheet_number: asNullableStr(c.admissionSheetNumber),
      admission_sheet_date: asIsoDateOrNull(c.admissionSheetDate),
      min_diameter_mm: c.minDiameterMm ?? null,
      max_diameter_mm: c.maxDiameterMm ?? null,
      min_wall_thickness_mm: c.minWallThicknessMm ?? null,
      max_wall_thickness_mm: c.maxWallThicknessMm ?? null,
      steel_groups: c.steelGroups || null,
      is_gazprom_attested: Boolean(c.isGazpromAttested),
      opo_groups:
        c.opoGroups && c.opoGroups.length > 0
          ? c.opoGroups.map((g) => ({
              group: g.group,
              points: g.points || [],
            }))
          : null,
      material_scopes:
        c.materialScopes && c.materialScopes.length > 0
          ? c.materialScopes.map((ms) => ({
              steel_group: ms.steelGroup,
              min_wall_thickness_mm: ms.minWallThicknessMm ?? null,
              max_wall_thickness_mm: ms.maxWallThicknessMm ?? null,
              min_diameter_mm: ms.minDiameterMm ?? null,
              max_diameter_mm: ms.maxDiameterMm ?? null,
            }))
          : null,
      last_work_confirmation_date: asIsoDateOrNull(c.lastWorkConfirmationDate),
      seam_types: c.seamTypes && c.seamTypes.length > 0 ? c.seamTypes : null,
      detail_types: c.detailTypes && c.detailTypes.length > 0 ? c.detailTypes : null,
      joint_root_types: c.jointRootTypes && c.jointRootTypes.length > 0 ? c.jointRootTypes : null,
      welding_positions:
        c.weldingPositions && c.weldingPositions.length > 0 ? c.weldingPositions : null,
      electrode_coating_types:
        c.electrodeCoatingTypes && c.electrodeCoatingTypes.length > 0
          ? c.electrodeCoatingTypes
          : null,
      welding_materials_text: asNullableStr(c.weldingMaterialsText),
      rod_axis_positions:
        c.rodAxisPositions && c.rodAxisPositions.length > 0 ? c.rodAxisPositions : null,
      rebar_joint_types:
        c.rebarJointTypes && c.rebarJointTypes.length > 0 ? c.rebarJointTypes : null,
      scope_columns:
        c.scopeColumns && c.scopeColumns.length > 0
          ? c.scopeColumns.map((col) => ({
              label: asNullableStr(col.label),
              welding_type: col.weldingType || null,
              detail_types: col.detailTypes && col.detailTypes.length > 0 ? col.detailTypes : null,
              seam_types: col.seamTypes && col.seamTypes.length > 0 ? col.seamTypes : null,
              steel_groups: col.steelGroups && col.steelGroups.length > 0 ? col.steelGroups : null,
              electrode_coating_types:
                col.electrodeCoatingTypes && col.electrodeCoatingTypes.length > 0
                  ? col.electrodeCoatingTypes
                  : null,
              welding_materials_text: asNullableStr(col.weldingMaterialsText),
              min_wall_thickness_mm: col.minWallThicknessMm ?? null,
              max_wall_thickness_mm: col.maxWallThicknessMm ?? null,
              min_diameter_mm: col.minDiameterMm ?? null,
              max_diameter_mm: col.maxDiameterMm ?? null,
              is_rebar_diameter: Boolean(col.isRebarDiameter),
              welding_positions:
                col.weldingPositions && col.weldingPositions.length > 0
                  ? col.weldingPositions
                  : null,
              welding_positions_by_detail:
                col.weldingPositionsByDetail &&
                Object.keys(col.weldingPositionsByDetail).length > 0
                  ? col.weldingPositionsByDetail
                  : null,
              joint_root_types:
                col.jointRootTypes && col.jointRootTypes.length > 0 ? col.jointRootTypes : null,
              rod_axis_positions:
                col.rodAxisPositions && col.rodAxisPositions.length > 0
                  ? col.rodAxisPositions
                  : null,
              rebar_joint_types:
                col.rebarJointTypes && col.rebarJointTypes.length > 0 ? col.rebarJointTypes : null,
            }))
          : null,
      protocol_number: asNullableStr(c.protocolNumber),
      protocol_date: asIsoDateOrNull(c.protocolDate),
      protocol_kind: asNullableStr(c.protocolKind),
      attestation_place: asNullableStr(c.attestationPlace),
      special_prep_cert: asNullableStr(c.specialPrepCert),
      attestation_center: asNullableStr(c.attestationCenter),
      attestation_compliance_number: asNullableStr(c.attestationComplianceNumber),
      attestation_compliance_expiry_date: asIsoDateOrNull(c.attestationComplianceExpiryDate),
      naks_check_url: asNullableStr(c.naksCheckUrl),
    })),
  };
}

export function mapTechCardDocumentDto(dto: Record<string, unknown>): import('../../types/welding').TechCardDocumentMeta {
  const rawType = String(dto.doc_type || 'TECH_CARD_SCAN').toUpperCase();
  const docType = (
    rawType === 'APPROVAL_SHEET' || rawType === 'APPENDIX' || rawType === 'OTHER'
      ? rawType
      : 'TECH_CARD_SCAN'
  ) as import('../../types/welding').TechCardDocumentType;
  return {
    id: String(dto.id || ''),
    techCardId: String(dto.tech_card_id || ''),
    docType,
    title: dto.title ? String(dto.title) : undefined,
    originalFilename: String(dto.original_filename || 'document.pdf'),
    mimeType: String(dto.mime_type || 'application/pdf'),
    fileSizeBytes: Number(dto.file_size_bytes ?? 0),
    sha256Hash: String(dto.sha256_hash || ''),
    notes: dto.notes ? String(dto.notes) : undefined,
    uploadedById: dto.uploaded_by_id ? String(dto.uploaded_by_id) : null,
    uploadedByName: dto.uploaded_by_name ? String(dto.uploaded_by_name) : undefined,
    createdAt: dto.created_at ? String(dto.created_at) : undefined,
  };
}

export function mapTechCardDto(dto: Record<string, unknown>): TechCardItem {
  const rulesRaw = Array.isArray(dto.preheat_rules) ? dto.preheat_rules : [];
  const docsRaw = Array.isArray(dto.documents) ? dto.documents : [];
  const primaryComb = String(dto.element_combination || 'Труба+Труба') as ElementCombination;
  const rawCombs = Array.isArray(dto.element_combinations)
    ? (dto.element_combinations as unknown[]).map((x) => String(x) as ElementCombination).filter(Boolean)
    : [];
  const elementCombinations: ElementCombination[] =
    rawCombs.length > 0 ? Array.from(new Set(rawCombs)) : [primaryComb];

  const thermalRaw =
    dto.thermal_weather_regime && typeof dto.thermal_weather_regime === 'object'
      ? (dto.thermal_weather_regime as Record<string, unknown>)
      : null;
  const interruptionRaw =
    dto.interruption_policy && typeof dto.interruption_policy === 'object'
      ? (dto.interruption_policy as Record<string, unknown>)
      : null;
  const opoRaw = Array.isArray(dto.required_opo_groups) ? dto.required_opo_groups : null;
  const signatoriesRaw = Array.isArray(dto.approval_signatories) ? dto.approval_signatories : null;

  const rawApproval = String(dto.approval_status || 'Утверждена');
  const approvalStatus = (
    rawApproval === 'Черновик' ||
    rawApproval === 'На согласовании' ||
    rawApproval === 'Архив'
      ? rawApproval
      : 'Утверждена'
  ) as import('../../types/welding').TechCardApprovalStatus;

  return {
    id: String(dto.id || ''),
    version: Number(dto.version ?? 1),
    facilityId: dto.facility_id ? String(dto.facility_id) : null,
    objectName: dto.object_name ? String(dto.object_name) : undefined,
    number: String(dto.number || ''),
    title: String(dto.title || ''),
    weldingType: String(dto.welding_type || 'РАД+РД') as WeldingType,
    jointKind: (dto.joint_kind === 'Угловое' ? 'Угловое' : 'Стыковое') as JointKind,
    elementCombination: primaryComb,
    elementCombinations,
    ntd: String(dto.ntd || ''),
    steelGroup: String(dto.steel_group || ''),
    steelStrengthClass: dto.steel_strength_class ? String(dto.steel_strength_class) : undefined,
    maxCarbonEquivalent:
      dto.max_carbon_equivalent !== null && dto.max_carbon_equivalent !== undefined
        ? Number(dto.max_carbon_equivalent)
        : null,
    minDiameterMm: Number(dto.min_diameter_mm ?? 0),
    maxDiameterMm: Number(dto.max_diameter_mm ?? 9999),
    minWallThicknessMm: Number(dto.min_wall_thickness_mm ?? 0),
    maxWallThicknessMm: Number(dto.max_wall_thickness_mm ?? 999),
    maxJoinedWallThicknessMm:
      dto.max_joined_wall_thickness_mm !== null && dto.max_joined_wall_thickness_mm !== undefined
        ? Number(dto.max_joined_wall_thickness_mm)
        : null,
    elem1MinDiameterMm:
      dto.elem1_min_diameter_mm !== null && dto.elem1_min_diameter_mm !== undefined
        ? Number(dto.elem1_min_diameter_mm)
        : null,
    elem1MaxDiameterMm:
      dto.elem1_max_diameter_mm !== null && dto.elem1_max_diameter_mm !== undefined
        ? Number(dto.elem1_max_diameter_mm)
        : null,
    elem1MinWallThicknessMm:
      dto.elem1_min_wall_thickness_mm !== null && dto.elem1_min_wall_thickness_mm !== undefined
        ? Number(dto.elem1_min_wall_thickness_mm)
        : null,
    elem1MaxWallThicknessMm:
      dto.elem1_max_wall_thickness_mm !== null && dto.elem1_max_wall_thickness_mm !== undefined
        ? Number(dto.elem1_max_wall_thickness_mm)
        : null,
    elem2MinDiameterMm:
      dto.elem2_min_diameter_mm !== null && dto.elem2_min_diameter_mm !== undefined
        ? Number(dto.elem2_min_diameter_mm)
        : null,
    elem2MaxDiameterMm:
      dto.elem2_max_diameter_mm !== null && dto.elem2_max_diameter_mm !== undefined
        ? Number(dto.elem2_max_diameter_mm)
        : null,
    elem2MinWallThicknessMm:
      dto.elem2_min_wall_thickness_mm !== null && dto.elem2_min_wall_thickness_mm !== undefined
        ? Number(dto.elem2_min_wall_thickness_mm)
        : null,
    elem2MaxWallThicknessMm:
      dto.elem2_max_wall_thickness_mm !== null && dto.elem2_max_wall_thickness_mm !== undefined
        ? Number(dto.elem2_max_wall_thickness_mm)
        : null,
    recommendedMaterials: String(dto.recommended_materials || ''),
    rootPassMaterials: dto.root_pass_materials ? String(dto.root_pass_materials) : undefined,
    rootPassElectrodeDiameterMm:
      dto.root_pass_electrode_diameter_mm !== null &&
      dto.root_pass_electrode_diameter_mm !== undefined
        ? Number(dto.root_pass_electrode_diameter_mm)
        : null,
    fillPassMaterials: dto.fill_pass_materials ? String(dto.fill_pass_materials) : undefined,
    fillPassElectrodeDiameterMm:
      dto.fill_pass_electrode_diameter_mm !== null &&
      dto.fill_pass_electrode_diameter_mm !== undefined
        ? Number(dto.fill_pass_electrode_diameter_mm)
        : null,
    capPassMaterials: dto.cap_pass_materials ? String(dto.cap_pass_materials) : undefined,
    capPassElectrodeDiameterMm:
      dto.cap_pass_electrode_diameter_mm !== null &&
      dto.cap_pass_electrode_diameter_mm !== undefined
        ? Number(dto.cap_pass_electrode_diameter_mm)
        : null,
    minElectrodeDiameterMm:
      dto.min_electrode_diameter_mm !== null && dto.min_electrode_diameter_mm !== undefined
        ? Number(dto.min_electrode_diameter_mm)
        : null,
    maxElectrodeDiameterMm:
      dto.max_electrode_diameter_mm !== null && dto.max_electrode_diameter_mm !== undefined
        ? Number(dto.max_electrode_diameter_mm)
        : null,
    minWeldersCount:
      dto.min_welders_count !== null && dto.min_welders_count !== undefined
        ? Number(dto.min_welders_count)
        : null,
    requiredOpoGroups: opoRaw
      ? opoRaw.map((g) => {
          const rec = g as Record<string, unknown>;
          return {
            group: String(rec.group || ''),
            points: Array.isArray(rec.points) ? rec.points.map(String) : [],
          };
        })
      : undefined,
    requiredSupervisorLevel: dto.required_supervisor_level
      ? String(dto.required_supervisor_level)
      : undefined,
    preheatRules: rulesRaw.map((r) => {
      const rec = r as Record<string, unknown>;
      return {
        ambientMinC:
          rec.ambient_min_c !== null && rec.ambient_min_c !== undefined
            ? Number(rec.ambient_min_c)
            : null,
        ambientMaxC: Number(rec.ambient_max_c ?? 50),
        minPreheatTempC: Number(rec.min_preheat_temp_c ?? 0),
        maxPreheatTempC:
          rec.max_preheat_temp_c !== null && rec.max_preheat_temp_c !== undefined
            ? Number(rec.max_preheat_temp_c)
            : null,
        conditionLabel: String(rec.condition_label || ''),
      };
    }),
    thermalWeatherRegime: thermalRaw
      ? {
          interpassMinTempC:
            thermalRaw.interpass_min_temp_c !== null &&
            thermalRaw.interpass_min_temp_c !== undefined
              ? Number(thermalRaw.interpass_min_temp_c)
              : null,
          interpassMaxTempC:
            thermalRaw.interpass_max_temp_c !== null &&
            thermalRaw.interpass_max_temp_c !== undefined
              ? Number(thermalRaw.interpass_max_temp_c)
              : null,
          windShelterThresholdMs:
            thermalRaw.wind_shelter_threshold_ms !== null &&
            thermalRaw.wind_shelter_threshold_ms !== undefined
              ? Number(thermalRaw.wind_shelter_threshold_ms)
              : null,
          shelterOnPrecipitation:
            thermalRaw.shelter_on_precipitation !== undefined
              ? Boolean(thermalRaw.shelter_on_precipitation)
              : true,
          extremeColdThresholdC:
            thermalRaw.extreme_cold_threshold_c !== null &&
            thermalRaw.extreme_cold_threshold_c !== undefined
              ? Number(thermalRaw.extreme_cold_threshold_c)
              : null,
          extremeColdNotes: thermalRaw.extreme_cold_notes
            ? String(thermalRaw.extreme_cold_notes)
            : undefined,
          insulationBeltRequired: Boolean(thermalRaw.insulation_belt_required),
          insulationCoolToAmbientDeltaC:
            thermalRaw.insulation_cool_to_ambient_delta_c !== null &&
            thermalRaw.insulation_cool_to_ambient_delta_c !== undefined
              ? Number(thermalRaw.insulation_cool_to_ambient_delta_c)
              : null,
        }
      : undefined,
    interruptionPolicy: interruptionRaw
      ? {
          mode:
            interruptionRaw.mode === 'continuous_only'
              ? 'continuous_only'
              : 'allowed_with_conditions',
          minFillFraction: interruptionRaw.min_fill_fraction
            ? String(interruptionRaw.min_fill_fraction)
            : undefined,
          maxPauseHours:
            interruptionRaw.max_pause_hours !== null &&
            interruptionRaw.max_pause_hours !== undefined
              ? Number(interruptionRaw.max_pause_hours)
              : null,
          requireReheatBeforeResume:
            interruptionRaw.require_reheat_before_resume !== undefined
              ? Boolean(interruptionRaw.require_reheat_before_resume)
              : true,
          requireInsulationDuringPause:
            interruptionRaw.require_insulation_during_pause !== undefined
              ? Boolean(interruptionRaw.require_insulation_during_pause)
              : true,
          notes: interruptionRaw.notes ? String(interruptionRaw.notes) : undefined,
        }
      : undefined,
    documentCode: dto.document_code ? String(dto.document_code) : undefined,
    revision: dto.revision ? String(dto.revision) : undefined,
    isSpecialProcess: Boolean(dto.is_special_process),
    approvalStatus,
    approvedDate: dto.approved_date ? String(dto.approved_date) : undefined,
    approvalSignatories: signatoriesRaw
      ? signatoriesRaw.map((s) => {
          const rec = s as Record<string, unknown>;
          return {
            role: String(rec.role || ''),
            position: rec.position ? String(rec.position) : undefined,
            organization: String(rec.organization || ''),
            fullName: String(rec.full_name || ''),
            signedDate: rec.signed_date ? String(rec.signed_date) : undefined,
          };
        })
      : undefined,
    documents: docsRaw.map((d) => mapTechCardDocumentDto(d as Record<string, unknown>)),
    recordStatus: asRecordStatus(dto.record_status),
    createdById: dto.created_by_id ? String(dto.created_by_id) : null,
  };
}

export function mapTechCardToPayload(
  tc: TechCardItem,
  includeVersion = false
): Record<string, unknown> {
  const combs =
    Array.isArray(tc.elementCombinations) && tc.elementCombinations.length > 0
      ? Array.from(new Set(tc.elementCombinations))
      : [tc.elementCombination || 'Труба+Труба'];
  const primaryComb = combs[0] || tc.elementCombination || 'Труба+Труба';
  const tw = tc.thermalWeatherRegime;
  const ip = tc.interruptionPolicy;

  return {
    ...(includeVersion ? { version: tc.version ?? 1 } : { legacy_id: tc.id || null }),
    facility_id:
      tc.facilityId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tc.facilityId)
        ? tc.facilityId
        : null,
    object_name: asNullableStr(tc.objectName),
    number: tc.number,
    title: tc.title,
    welding_type: tc.weldingType,
    joint_kind: tc.jointKind,
    element_combination: primaryComb,
    element_combinations: combs,
    ntd: tc.ntd,
    steel_group: tc.steelGroup || '',
    steel_strength_class: asNullableStr(tc.steelStrengthClass),
    max_carbon_equivalent:
      tc.maxCarbonEquivalent !== null &&
      tc.maxCarbonEquivalent !== undefined &&
      !Number.isNaN(Number(tc.maxCarbonEquivalent))
        ? Number(tc.maxCarbonEquivalent)
        : null,
    min_diameter_mm: Number(tc.minDiameterMm ?? 0),
    max_diameter_mm: Number(tc.maxDiameterMm ?? 9999),
    min_wall_thickness_mm: Number(tc.minWallThicknessMm ?? 0),
    max_wall_thickness_mm: Number(tc.maxWallThicknessMm ?? 999),
    max_joined_wall_thickness_mm:
      tc.maxJoinedWallThicknessMm !== null &&
      tc.maxJoinedWallThicknessMm !== undefined &&
      !Number.isNaN(Number(tc.maxJoinedWallThicknessMm))
        ? Number(tc.maxJoinedWallThicknessMm)
        : null,
    elem1_min_diameter_mm: asNullableFloat(tc.elem1MinDiameterMm),
    elem1_max_diameter_mm: asNullableFloat(tc.elem1MaxDiameterMm),
    elem1_min_wall_thickness_mm: asNullableFloat(tc.elem1MinWallThicknessMm),
    elem1_max_wall_thickness_mm: asNullableFloat(tc.elem1MaxWallThicknessMm),
    elem2_min_diameter_mm: asNullableFloat(tc.elem2MinDiameterMm),
    elem2_max_diameter_mm: asNullableFloat(tc.elem2MaxDiameterMm),
    elem2_min_wall_thickness_mm: asNullableFloat(tc.elem2MinWallThicknessMm),
    elem2_max_wall_thickness_mm: asNullableFloat(tc.elem2MaxWallThicknessMm),
    recommended_materials: tc.recommendedMaterials || '',
    root_pass_materials: asNullableStr(tc.rootPassMaterials),
    root_pass_electrode_diameter_mm: asNullableFloat(tc.rootPassElectrodeDiameterMm),
    fill_pass_materials: asNullableStr(tc.fillPassMaterials),
    fill_pass_electrode_diameter_mm: asNullableFloat(tc.fillPassElectrodeDiameterMm),
    cap_pass_materials: asNullableStr(tc.capPassMaterials),
    cap_pass_electrode_diameter_mm: asNullableFloat(tc.capPassElectrodeDiameterMm),
    min_electrode_diameter_mm: asNullableFloat(tc.minElectrodeDiameterMm),
    max_electrode_diameter_mm: asNullableFloat(tc.maxElectrodeDiameterMm),
    min_welders_count:
      tc.minWeldersCount !== null &&
      tc.minWeldersCount !== undefined &&
      !Number.isNaN(Number(tc.minWeldersCount)) &&
      Number(tc.minWeldersCount) >= 1
        ? Math.round(Number(tc.minWeldersCount))
        : null,
    required_opo_groups:
      Array.isArray(tc.requiredOpoGroups) && tc.requiredOpoGroups.length > 0
        ? tc.requiredOpoGroups
            .filter((g) => g.group && g.group.trim())
            .map((g) => ({
              group: g.group.trim(),
              points: Array.isArray(g.points)
                ? g.points.map((p) => p.trim()).filter(Boolean)
                : [],
            }))
        : null,
    required_supervisor_level: asNullableStr(tc.requiredSupervisorLevel),
    thermal_weather_regime: tw
      ? {
          interpass_min_temp_c:
            tw.interpassMinTempC !== null && tw.interpassMinTempC !== undefined
              ? Number(tw.interpassMinTempC)
              : null,
          interpass_max_temp_c:
            tw.interpassMaxTempC !== null && tw.interpassMaxTempC !== undefined
              ? Number(tw.interpassMaxTempC)
              : null,
          wind_shelter_threshold_ms:
            tw.windShelterThresholdMs !== null && tw.windShelterThresholdMs !== undefined
              ? Number(tw.windShelterThresholdMs)
              : null,
          shelter_on_precipitation: tw.shelterOnPrecipitation ?? true,
          extreme_cold_threshold_c:
            tw.extremeColdThresholdC !== null && tw.extremeColdThresholdC !== undefined
              ? Number(tw.extremeColdThresholdC)
              : null,
          extreme_cold_notes: asNullableStr(tw.extremeColdNotes),
          insulation_belt_required: Boolean(tw.insulationBeltRequired),
          insulation_cool_to_ambient_delta_c:
            tw.insulationCoolToAmbientDeltaC !== null &&
            tw.insulationCoolToAmbientDeltaC !== undefined
              ? Number(tw.insulationCoolToAmbientDeltaC)
              : null,
        }
      : null,
    interruption_policy: ip
      ? {
          mode: ip.mode === 'continuous_only' ? 'continuous_only' : 'allowed_with_conditions',
          min_fill_fraction: asNullableStr(ip.minFillFraction),
          max_pause_hours:
            ip.maxPauseHours !== null && ip.maxPauseHours !== undefined
              ? Number(ip.maxPauseHours)
              : null,
          require_reheat_before_resume: ip.requireReheatBeforeResume ?? true,
          require_insulation_during_pause: ip.requireInsulationDuringPause ?? true,
          notes: asNullableStr(ip.notes),
        }
      : null,
    document_code: asNullableStr(tc.documentCode),
    revision: asNullableStr(tc.revision),
    is_special_process: Boolean(tc.isSpecialProcess),
    approval_status: tc.approvalStatus || 'Утверждена',
    approved_date: asIsoDateOrNull(tc.approvedDate),
    approval_signatories:
      Array.isArray(tc.approvalSignatories) && tc.approvalSignatories.length > 0
        ? tc.approvalSignatories
            .filter((s) => s.role && s.role.trim())
            .map((s) => ({
              role: s.role.trim(),
              position: asNullableStr(s.position),
              organization: (s.organization || '').trim(),
              full_name: (s.fullName || '').trim(),
              signed_date: asNullableStr(s.signedDate),
            }))
        : null,
    preheat_rules: (tc.preheatRules || []).map((r) => ({
      ambient_min_c:
        r.ambientMinC !== null &&
        r.ambientMinC !== undefined &&
        !Number.isNaN(Number(r.ambientMinC))
          ? Number(r.ambientMinC)
          : null,
      ambient_max_c: Number(r.ambientMaxC),
      min_preheat_temp_c: Number(r.minPreheatTempC),
      max_preheat_temp_c:
        r.maxPreheatTempC !== null &&
        r.maxPreheatTempC !== undefined &&
        !Number.isNaN(Number(r.maxPreheatTempC))
          ? Number(r.maxPreheatTempC)
          : null,
      condition_label: r.conditionLabel || 'По умолчанию',
    })),
  };
}

export function mapMaterialDto(dto: Record<string, unknown>): WeldingMaterialCertificate {
  return {
    id: String(dto.id || ''),
    version: Number(dto.version ?? 1),
    facilityId: dto.facility_id ? String(dto.facility_id) : null,
    objectName: dto.object_name ? String(dto.object_name) : undefined,
    brandAndDiameter: String(dto.brand_and_diameter || ''),
    diameterMm:
      dto.diameter_mm !== null && dto.diameter_mm !== undefined
        ? Number(dto.diameter_mm)
        : null,
    electrodeLengthMm:
      dto.electrode_length_mm !== null && dto.electrode_length_mm !== undefined
        ? Number(dto.electrode_length_mm)
        : null,
    materialType: String(
      dto.material_type || 'Электроды покрытые'
    ) as WeldingMaterialCertificate['materialType'],
    weldingMethod: String(dto.welding_method || 'РД') as WeldingType,
    batchNumber: String(dto.batch_number || ''),
    certificateNumber: String(dto.certificate_number || ''),
    incomingControlAct: String(dto.incoming_control_act || ''),
    incomingControlDate: dto.incoming_control_date ? String(dto.incoming_control_date) : '',
    lrvCode: dto.lrv_code ? String(dto.lrv_code) : undefined,
    incomingControlActId: dto.incoming_control_act_id
      ? String(dto.incoming_control_act_id)
      : undefined,
    electrodeCoatingType: dto.electrode_coating_type
      ? String(dto.electrode_coating_type)
      : undefined,
    isGazpromApproved: Boolean(dto.is_gazprom_approved),
    gazpromRegistryNumber: dto.gazprom_registry_number
      ? String(dto.gazprom_registry_number)
      : undefined,
    status:
      dto.status === 'На испытании'
        ? 'На испытании'
        : 'Допущен в производство',
    recordStatus: asRecordStatus(dto.record_status),
    createdById: dto.created_by_id ? String(dto.created_by_id) : null,
  };
}

export function mapMaterialToPayload(
  mat: WeldingMaterialCertificate,
  includeVersion = false
): Record<string, unknown> {
  return {
    ...(includeVersion ? { version: mat.version ?? 1 } : { legacy_id: mat.id || null }),
    facility_id:
      mat.facilityId &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(mat.facilityId)
        ? mat.facilityId
        : null,
    object_name: asNullableStr(mat.objectName),
    brand_and_diameter: mat.brandAndDiameter,
    diameter_mm: asNullableFloat(mat.diameterMm),
    electrode_length_mm: asNullableFloat(mat.electrodeLengthMm),
    material_type: mat.materialType,
    welding_method: mat.weldingMethod,
    batch_number: mat.batchNumber || '',
    certificate_number: mat.certificateNumber || '',
    incoming_control_act: mat.incomingControlAct || '',
    incoming_control_date: asIsoDateOrNull(mat.incomingControlDate),
    lrv_code: asNullableStr(mat.lrvCode),
    incoming_control_act_id: mat.incomingControlActId || null,
    electrode_coating_type: asNullableStr(mat.electrodeCoatingType),
    is_gazprom_approved: Boolean(mat.isGazpromApproved),
    gazprom_registry_number: asNullableStr(mat.gazpromRegistryNumber),
    status: mat.status,
  };
}

export function mapInspectorDto(dto: Record<string, unknown>): InspectorProfile {
  return {
    fullName: String(dto.full_name || ''),
    certLevel: String(dto.cert_level || ''),
    labName: String(dto.lab_name || ''),
  };
}

export function mapResponsibleForemanDto(dto: Record<string, unknown>): ResponsibleForeman {
  const rawOpo = Array.isArray(dto.opo_groups) ? dto.opo_groups : [];
  const opoGroups: NaksOpoGroupScope[] = rawOpo
    .filter((g): g is Record<string, unknown> => Boolean(g && typeof g === 'object'))
    .map((g) => ({
      group: String(g.group || '').trim(),
      points: Array.isArray(g.points)
        ? g.points.map((p) => String(p).trim()).filter(Boolean)
        : [],
    }))
    .filter((g) => Boolean(g.group));

  return {
    id: String(dto.id || ''),
    version: Number(dto.version ?? 1),
    fullName: String(dto.full_name || ''),
    position: String(dto.position || ''),
    naksLevel: String(dto.naks_level || ''),
    certNumber: String(dto.cert_number || ''),
    certDate: dto.cert_date ? String(dto.cert_date) : '',
    naksExpiryDate: dto.naks_expiry_date ? String(dto.naks_expiry_date) : '',
    opoGroups,
    recordStatus: asRecordStatus(dto.record_status),
    createdById: dto.created_by_id ? String(dto.created_by_id) : null,
  };
}

export function mapResponsibleForemanToPayload(
  f: ResponsibleForeman,
  includeVersion = false
): Record<string, unknown> {
  const opoGroups = (f.opoGroups || [])
    .filter((g) => Boolean(g.group && g.group.trim()))
    .map((g) => ({
      group: g.group.trim().toUpperCase(),
      points: (g.points || []).map((p) => p.trim()).filter(Boolean),
    }));

  return {
    ...(includeVersion ? { version: f.version ?? 1 } : {}),
    full_name: f.fullName.trim(),
    position: (f.position || '').trim(),
    naks_level: (f.naksLevel || '').trim(),
    cert_number: (f.certNumber || '').trim(),
    cert_date: asIsoDateOrNull(f.certDate),
    naks_expiry_date: asIsoDateOrNull(f.naksExpiryDate),
    opo_groups: opoGroups.length > 0 ? opoGroups : null,
  };
}

export function mapTemplateDto(dto: Record<string, unknown>): ColumnTemplate {
  return {
    id: String(dto.id || ''),
    name: String(dto.name || ''),
    description: String(dto.description || ''),
    isSystem: Boolean(dto.is_system),
    columnOrder: Array.isArray(dto.column_order)
      ? (dto.column_order.map(String) as WeldJointFieldKey[])
      : [],
    visibleColumns: Array.isArray(dto.visible_columns)
      ? (dto.visible_columns.map(String) as WeldJointFieldKey[])
      : [],
    customWidths:
      dto.custom_widths && typeof dto.custom_widths === 'object'
        ? (dto.custom_widths as ColumnTemplate['customWidths'])
        : undefined,
  };
}

/**
 * Нормализация номеров стыков к корпоративному стандарту ZAYCHICK:
 * - Основные стыки: 010, 020, 030 ... 650, 660 ... 1020 (шаг 10, с ведущим нулём < 100)
 * - Дополнительные стыки: 011, 012 ... внутри декады
 * - Защита от устаревших номеров вида 1, 2, 3...
 */
