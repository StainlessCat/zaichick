import type {
  ColumnTemplate,
  ElementCombination,
  InspectorProfile,
  JointKind,
  LRVItem,
  LrvElementCategory,
  ProjectLineItem,
  TechCardItem,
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
        heatNumber: entry.heatNumber ? String(entry.heatNumber) : undefined,
        serialNumbers: Array.isArray(entry.serialNumbers)
          ? entry.serialNumbers.map(String).filter(Boolean)
          : undefined,
        quantity: Number(entry.quantity ?? 0),
        unit: entry.unit === 'м' ? 'м' : 'шт',
        verdict,
        inspectorName: entry.inspectorName ? String(entry.inspectorName) : undefined,
        rejectionReason: entry.rejectionReason ? String(entry.rejectionReason) : undefined,
        replacementLetter: entry.replacementLetter ? String(entry.replacementLetter) : undefined,
        replacementDate: entry.replacementDate ? String(entry.replacementDate) : undefined,
        replacedByBatchId: entry.replacedByBatchId ? String(entry.replacedByBatchId) : undefined,
        notes: entry.notes ? String(entry.notes) : undefined,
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
    unit: (dto.unit === 'м' ? 'м' : 'шт') as 'шт' | 'м',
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

export function mapWelderDto(dto: Record<string, unknown>): WelderProfile {
  const certsRaw = Array.isArray(dto.naks_certs) ? dto.naks_certs : [];
  const naksCerts: WelderNaksCert[] = certsRaw.map((c) => {
    const rec = c as Record<string, unknown>;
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
    certNumber: String(dto.cert_number || ''),
    certIssueDate: dto.cert_issue_date ? String(dto.cert_issue_date) : undefined,
    certExpiryDate: dto.cert_expiry_date ? String(dto.cert_expiry_date) : undefined,
    attestationArea: dto.attestation_area ? String(dto.attestation_area) : undefined,
    admissionSheetNumber: dto.admission_sheet_number
      ? String(dto.admission_sheet_number)
      : undefined,
    admissionSheetDate: dto.admission_sheet_date
      ? String(dto.admission_sheet_date)
      : undefined,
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
    cert_number: w.certNumber || '',
    cert_issue_date: asIsoDateOrNull(w.certIssueDate),
    cert_expiry_date: asIsoDateOrNull(w.certExpiryDate),
    attestation_area: asNullableStr(w.attestationArea),
    admission_sheet_number: asNullableStr(w.admissionSheetNumber),
    admission_sheet_date: asIsoDateOrNull(w.admissionSheetDate),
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
    })),
  };
}

export function mapTechCardDto(dto: Record<string, unknown>): TechCardItem {
  const rulesRaw = Array.isArray(dto.preheat_rules) ? dto.preheat_rules : [];
  return {
    id: String(dto.id || ''),
    version: Number(dto.version ?? 1),
    number: String(dto.number || ''),
    title: String(dto.title || ''),
    weldingType: String(dto.welding_type || 'РАД+РД') as WeldingType,
    jointKind: (dto.joint_kind === 'Угловое' ? 'Угловое' : 'Стыковое') as JointKind,
    elementCombination: String(dto.element_combination || 'Труба+Труба') as ElementCombination,
    ntd: String(dto.ntd || ''),
    steelGroup: String(dto.steel_group || ''),
    minDiameterMm: Number(dto.min_diameter_mm ?? 0),
    maxDiameterMm: Number(dto.max_diameter_mm ?? 9999),
    minWallThicknessMm: Number(dto.min_wall_thickness_mm ?? 0),
    maxWallThicknessMm: Number(dto.max_wall_thickness_mm ?? 999),
    recommendedMaterials: String(dto.recommended_materials || ''),
    preheatRules: rulesRaw.map((r) => {
      const rec = r as Record<string, unknown>;
      return {
        ambientMinC: Number(rec.ambient_min_c ?? -60),
        ambientMaxC: Number(rec.ambient_max_c ?? 50),
        minPreheatTempC: Number(rec.min_preheat_temp_c ?? 0),
        conditionLabel: String(rec.condition_label || ''),
      };
    }),
    recordStatus: asRecordStatus(dto.record_status),
    createdById: dto.created_by_id ? String(dto.created_by_id) : null,
  };
}

export function mapTechCardToPayload(
  tc: TechCardItem,
  includeVersion = false
): Record<string, unknown> {
  return {
    ...(includeVersion ? { version: tc.version ?? 1 } : { legacy_id: tc.id || null }),
    number: tc.number,
    title: tc.title,
    welding_type: tc.weldingType,
    joint_kind: tc.jointKind,
    element_combination: tc.elementCombination,
    ntd: tc.ntd,
    steel_group: tc.steelGroup || '',
    min_diameter_mm: Number(tc.minDiameterMm ?? 0),
    max_diameter_mm: Number(tc.maxDiameterMm ?? 9999),
    min_wall_thickness_mm: Number(tc.minWallThicknessMm ?? 0),
    max_wall_thickness_mm: Number(tc.maxWallThicknessMm ?? 999),
    recommended_materials: tc.recommendedMaterials || '',
    preheat_rules: (tc.preheatRules || []).map((r) => ({
      ambient_min_c: Number(r.ambientMinC),
      ambient_max_c: Number(r.ambientMaxC),
      min_preheat_temp_c: Number(r.minPreheatTempC),
      condition_label: r.conditionLabel || 'По умолчанию',
    })),
  };
}

export function mapMaterialDto(dto: Record<string, unknown>): WeldingMaterialCertificate {
  return {
    id: String(dto.id || ''),
    version: Number(dto.version ?? 1),
    brandAndDiameter: String(dto.brand_and_diameter || ''),
    materialType: String(
      dto.material_type || 'Электроды покрытые'
    ) as WeldingMaterialCertificate['materialType'],
    weldingMethod: String(dto.welding_method || 'РД') as WeldingType,
    batchNumber: String(dto.batch_number || ''),
    certificateNumber: String(dto.certificate_number || ''),
    incomingControlAct: String(dto.incoming_control_act || ''),
    incomingControlDate: dto.incoming_control_date ? String(dto.incoming_control_date) : '',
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
    brand_and_diameter: mat.brandAndDiameter,
    material_type: mat.materialType,
    welding_method: mat.weldingMethod,
    batch_number: mat.batchNumber || '',
    certificate_number: mat.certificateNumber || '',
    incoming_control_act: mat.incomingControlAct || '',
    incoming_control_date: asIsoDateOrNull(mat.incomingControlDate),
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
