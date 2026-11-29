import type {
  ControlResult,
  JointKind,
  JointType,
  LabConclusionsMap,
  NdtMethod,
  OptimisticLockConflictPayload,
  WeldingType,
  WeldJoint,
} from '../../types/welding';
import { FIELD_LABELS_MAP } from '../../utils/weldingLogic';
import type { OptimisticConflictDto } from '../client';
import {
  asIsoDateOrNull,
  asNullableFloat,
  asNullableStr,
  asRecordStatus,
} from './commonMappers';

export function normalizeCorporateJointNumber(
  jointNumber: unknown,
  uniqueLineId: string,
  isSupp?: unknown
): { jointNumber: string; isSupplementary: boolean } {
  const raw = String(jointNumber ?? '').trim();
  let supp = Boolean(isSupp);

  // Точное соответствие для базовых линий УКПГ-1С при получении устаревших данных
  const uid = String(uniqueLineId || '');
  if (uid.includes('01-ГП') || uid.includes('01-GP')) {
    if (raw === '1') return { jointNumber: '010', isSupplementary: false };
    if (raw === '2') return { jointNumber: '011', isSupplementary: true };
    if (raw === '3') return { jointNumber: '020', isSupplementary: false };
  }
  if (uid.includes('02-ШФЛУ') || uid.includes('02-SFLU')) {
    if (raw === '1') return { jointNumber: '010', isSupplementary: false };
    if (raw === '2') return { jointNumber: '020', isSupplementary: false };
  }
  if (uid.includes('03-МТ') || uid.includes('03-MT')) {
    if (raw === '1') return { jointNumber: '010', isSupplementary: false };
  }

  // Общий фоллбэк: единичные натуральные числа 1..9 переводятся в ряд 010..090
  if (/^[1-9]$/.test(raw)) {
    return {
      jointNumber: String(Number(raw) * 10).padStart(3, '0'),
      isSupplementary: supp,
    };
  }

  return { jointNumber: raw, isSupplementary: supp };
}

export function mapJointDto(dto: Record<string, unknown>): WeldJoint {
  return {
    id: String(dto.id || ''),
    lineId: dto.line_id ? String(dto.line_id) : undefined,
    facilityId: dto.facility_id ? String(dto.facility_id) : undefined,
    objectName: String(dto.object_name || ''),
    rdCode: String(dto.rd_code || ''),
    contour: String(dto.contour || ''),
    testCircuitId: dto.test_circuit_id ? String(dto.test_circuit_id) : null,
    lineNumber: String(dto.line_number || ''),
    uniqueLineId: String(dto.unique_line_id || ''),
    ...(() => {
      const norm = normalizeCorporateJointNumber(
        dto.joint_number,
        String(dto.unique_line_id || ''),
        dto.is_supplementary
      );
      return {
        jointNumber: norm.jointNumber,
        isSupplementary: norm.isSupplementary,
      };
    })(),
    jointKind: (dto.joint_kind === 'Угловое' ? 'Угловое' : 'Стыковое') as JointKind,
    jointType: (dto.joint_type === 'Цеховой' ? 'Цеховой' : 'Монтажный') as JointType,
    diameterMm: Number(dto.diameter_mm ?? 0),
    diameterInch: String(dto.diameter_inch || ''),
    equivDiameterInch:
      dto.equiv_diameter_inch != null ? Number(dto.equiv_diameter_inch) : undefined,
    wallThickness: Number(dto.wall_thickness ?? 0),
    lrv1Code: String(dto.lrv1_code || ''),
    elem1Name: String(dto.elem1_name || ''),
    elem1Material: String(dto.elem1_material || ''),
    elem1Ntd: String(dto.elem1_ntd || ''),
    elem1DiameterMm: dto.elem1_diameter_mm != null ? Number(dto.elem1_diameter_mm) : undefined,
    elem1WallThickness:
      dto.elem1_wall_thickness != null ? Number(dto.elem1_wall_thickness) : undefined,
    elem1FactoryNumber: dto.elem1_factory_number ? String(dto.elem1_factory_number) : undefined,
    elem1Manufacturer: dto.elem1_manufacturer ? String(dto.elem1_manufacturer) : undefined,
    elem1Length: dto.elem1_length ? String(dto.elem1_length) : undefined,
    elem1CertNumber: dto.elem1_cert_number ? String(dto.elem1_cert_number) : undefined,
    elem1HeatNumber: dto.elem1_heat_number ? String(dto.elem1_heat_number) : undefined,
    elem1BatchNumber: dto.elem1_batch_number ? String(dto.elem1_batch_number) : undefined,
    lrv2Code: String(dto.lrv2_code || ''),
    elem2Name: String(dto.elem2_name || ''),
    elem2Material: String(dto.elem2_material || ''),
    elem2Ntd: String(dto.elem2_ntd || ''),
    elem2DiameterMm: dto.elem2_diameter_mm != null ? Number(dto.elem2_diameter_mm) : undefined,
    elem2WallThickness:
      dto.elem2_wall_thickness != null ? Number(dto.elem2_wall_thickness) : undefined,
    elem2FactoryNumber: dto.elem2_factory_number ? String(dto.elem2_factory_number) : undefined,
    elem2Manufacturer: dto.elem2_manufacturer ? String(dto.elem2_manufacturer) : undefined,
    elem2Length: dto.elem2_length ? String(dto.elem2_length) : undefined,
    elem2CertNumber: dto.elem2_cert_number ? String(dto.elem2_cert_number) : undefined,
    elem2HeatNumber: dto.elem2_heat_number ? String(dto.elem2_heat_number) : undefined,
    elem2BatchNumber: dto.elem2_batch_number ? String(dto.elem2_batch_number) : undefined,
    weldingType: String(dto.welding_type || ''),
    gostJointType: dto.gost_joint_type ? String(dto.gost_joint_type) : undefined,
    weldingPosition: dto.welding_position ? String(dto.welding_position) : undefined,
    weldingDate: dto.welding_date ? String(dto.welding_date) : '',
    welderStamp: String(dto.welder_stamp || ''),
    welderStampsList: Array.isArray(dto.welder_stamps_list)
      ? dto.welder_stamps_list.map(String)
      : undefined,
    brigadeStamp: dto.brigade_stamp ? String(dto.brigade_stamp) : undefined,
    weldingMaterials: String(dto.welding_materials || ''),
    ambientTemp: dto.ambient_temp_c != null ? String(dto.ambient_temp_c) : '',
    weatherSource: dto.weather_source ? String(dto.weather_source) : undefined,
    preheatTemp: dto.preheat_temp ? String(dto.preheat_temp) : undefined,
    responsiblePerson: String(dto.responsible_person || ''),
    welderFullName: String(dto.welder_full_name || ''),
    welderCertNumber: String(dto.welder_cert_number || ''),
    techCardNumber: String(dto.tech_card_number || ''),
    vikResult: (String(dto.vik_result || 'Не проводился') as ControlResult),
    vikDate: dto.vik_date ? String(dto.vik_date) : '',
    vikInspector: String(dto.vik_inspector || ''),
    vikReportNumber: dto.vik_report_number ? String(dto.vik_report_number) : undefined,
    ndtType: (String(dto.ndt_type || 'Не требуется') as NdtMethod),
    ndtDate: dto.ndt_date ? String(dto.ndt_date) : '',
    ndtResult: (String(dto.ndt_result || 'Не проводился') as ControlResult),
    ndtInspector: String(dto.ndt_inspector || ''),
    ndtReportNumber: dto.ndt_report_number ? String(dto.ndt_report_number) : undefined,
    dupNdtType: (String(dto.dup_ndt_type || 'Не требуется') as NdtMethod),
    dupNdtDate: dto.dup_ndt_date ? String(dto.dup_ndt_date) : '',
    dupNdtResult: (String(dto.dup_ndt_result || 'Не проводился') as ControlResult),
    dupNdtInspector: String(dto.dup_ndt_inspector || ''),
    dupNdtReportNumber: dto.dup_ndt_report_number ? String(dto.dup_ndt_report_number) : undefined,
    rootWeldControl: dto.root_weld_control ? String(dto.root_weld_control) : undefined,
    steeloscopyInfo: dto.steeloscopy_info ? String(dto.steeloscopy_info) : undefined,
    heatTreatOperator: dto.heat_treat_operator ? String(dto.heat_treat_operator) : undefined,
    heatTreatDiagramNumber: dto.heat_treat_diagram_number
      ? String(dto.heat_treat_diagram_number)
      : undefined,
    hardnessTestInfo: dto.hardness_test_info ? String(dto.hardness_test_info) : undefined,
    ferritePhaseInfo: dto.ferrite_phase_info ? String(dto.ferrite_phase_info) : undefined,
    labConclusions:
      dto.lab_conclusions && typeof dto.lab_conclusions === 'object' && !Array.isArray(dto.lab_conclusions)
        ? (dto.lab_conclusions as LabConclusionsMap)
        : undefined,
    repairAction: dto.repair_action ? String(dto.repair_action) : undefined,
    repairDate: dto.repair_date ? String(dto.repair_date) : undefined,
    repairTechCard: dto.repair_tech_card ? String(dto.repair_tech_card) : undefined,
    repairWelderStamp: dto.repair_welder_stamp ? String(dto.repair_welder_stamp) : undefined,
    repairForeman: dto.repair_foreman ? String(dto.repair_foreman) : undefined,
    repairLengthMm: dto.repair_length_mm != null ? Number(dto.repair_length_mm) : undefined,
    repairDefectType: dto.repair_defect_type ? String(dto.repair_defect_type) : undefined,
    repairCount: dto.repair_count != null ? Number(dto.repair_count) : undefined,
    repairVikNumber: dto.repair_vik_number ? String(dto.repair_vik_number) : undefined,
    repairVikDate: dto.repair_vik_date ? String(dto.repair_vik_date) : undefined,
    repairVikResult: dto.repair_vik_result ? (String(dto.repair_vik_result) as ControlResult) : undefined,
    repairVikInspector: dto.repair_vik_inspector ? String(dto.repair_vik_inspector) : undefined,
    repairNdtType: dto.repair_ndt_type ? (String(dto.repair_ndt_type) as NdtMethod) : undefined,
    repairNdtNumber: dto.repair_ndt_number ? String(dto.repair_ndt_number) : undefined,
    repairNdtDate: dto.repair_ndt_date ? String(dto.repair_ndt_date) : undefined,
    repairNdtResult: dto.repair_ndt_result ? (String(dto.repair_ndt_result) as ControlResult) : undefined,
    repairNdtInspector: dto.repair_ndt_inspector ? String(dto.repair_ndt_inspector) : undefined,
    repairDupNdtType: dto.repair_dup_ndt_type ? (String(dto.repair_dup_ndt_type) as NdtMethod) : undefined,
    repairDupNdtNumber: dto.repair_dup_ndt_number ? String(dto.repair_dup_ndt_number) : undefined,
    repairDupNdtDate: dto.repair_dup_ndt_date ? String(dto.repair_dup_ndt_date) : undefined,
    repairDupNdtResult: dto.repair_dup_ndt_result
      ? (String(dto.repair_dup_ndt_result) as ControlResult)
      : undefined,
    repairDupNdtInspector: dto.repair_dup_ndt_inspector
      ? String(dto.repair_dup_ndt_inspector)
      : undefined,
    recordStatus: asRecordStatus(dto.record_status),
    createdById: dto.created_by_id ? String(dto.created_by_id) : null,
    version: Number(dto.version ?? 1),
    updatedAt: dto.updated_at ? String(dto.updated_at) : new Date().toISOString(),
    updatedBy: String(dto.updated_by || ''),
  };
}

function buildJointBodyCommon(joint: Partial<WeldJoint>): Record<string, unknown> {
  const map: Record<string, unknown> = {};
  const setIf = (snake: string, val: unknown) => {
    if (val !== undefined) map[snake] = val;
  };
  setIf('facility_id', joint.facilityId);
  setIf('object_name', joint.objectName);
  setIf('rd_code', joint.rdCode);
  setIf('contour', joint.contour);
  if (joint.testCircuitId !== undefined) {
    map['test_circuit_id'] = joint.testCircuitId || null;
  }
  setIf('line_number', joint.lineNumber);
  setIf('unique_line_id', joint.uniqueLineId);
  setIf('joint_number', joint.jointNumber);
  setIf('is_supplementary', joint.isSupplementary);
  setIf('joint_kind', joint.jointKind);
  setIf('joint_type', joint.jointType);
  setIf('diameter_mm', joint.diameterMm);
  setIf('diameter_inch', joint.diameterInch);
  setIf('equiv_diameter_inch', joint.equivDiameterInch);
  setIf('wall_thickness', joint.wallThickness);
  setIf('lrv1_code', joint.lrv1Code);
  setIf('elem1_name', joint.elem1Name);
  setIf('elem1_material', joint.elem1Material);
  setIf('elem1_ntd', joint.elem1Ntd);
  setIf('elem1_diameter_mm', joint.elem1DiameterMm);
  setIf('elem1_wall_thickness', joint.elem1WallThickness);
  setIf('elem1_factory_number', joint.elem1FactoryNumber !== undefined ? asNullableStr(joint.elem1FactoryNumber) : undefined);
  setIf('elem1_manufacturer', joint.elem1Manufacturer !== undefined ? asNullableStr(joint.elem1Manufacturer) : undefined);
  setIf('elem1_length', joint.elem1Length !== undefined ? asNullableStr(joint.elem1Length) : undefined);
  setIf('elem1_cert_number', joint.elem1CertNumber !== undefined ? asNullableStr(joint.elem1CertNumber) : undefined);
  setIf('elem1_heat_number', joint.elem1HeatNumber !== undefined ? asNullableStr(joint.elem1HeatNumber) : undefined);
  setIf('elem1_batch_number', joint.elem1BatchNumber !== undefined ? asNullableStr(joint.elem1BatchNumber) : undefined);
  setIf('lrv2_code', joint.lrv2Code);
  setIf('elem2_name', joint.elem2Name);
  setIf('elem2_material', joint.elem2Material);
  setIf('elem2_ntd', joint.elem2Ntd);
  setIf('elem2_diameter_mm', joint.elem2DiameterMm);
  setIf('elem2_wall_thickness', joint.elem2WallThickness);
  setIf('elem2_factory_number', joint.elem2FactoryNumber !== undefined ? asNullableStr(joint.elem2FactoryNumber) : undefined);
  setIf('elem2_manufacturer', joint.elem2Manufacturer !== undefined ? asNullableStr(joint.elem2Manufacturer) : undefined);
  setIf('elem2_length', joint.elem2Length !== undefined ? asNullableStr(joint.elem2Length) : undefined);
  setIf('elem2_cert_number', joint.elem2CertNumber !== undefined ? asNullableStr(joint.elem2CertNumber) : undefined);
  setIf('elem2_heat_number', joint.elem2HeatNumber !== undefined ? asNullableStr(joint.elem2HeatNumber) : undefined);
  setIf('elem2_batch_number', joint.elem2BatchNumber !== undefined ? asNullableStr(joint.elem2BatchNumber) : undefined);
  setIf('welding_type', joint.weldingType);
  setIf('gost_joint_type', joint.gostJointType !== undefined ? asNullableStr(joint.gostJointType) : undefined);
  setIf('welding_position', joint.weldingPosition !== undefined ? asNullableStr(joint.weldingPosition) : undefined);
  if (joint.weldingDate !== undefined) setIf('welding_date', asIsoDateOrNull(joint.weldingDate));
  setIf('welder_stamp', joint.welderStamp);
  setIf('welder_stamps_list', joint.welderStampsList);
  setIf('brigade_stamp', joint.brigadeStamp !== undefined ? asNullableStr(joint.brigadeStamp) : undefined);
  setIf('welding_materials', joint.weldingMaterials);
  if (joint.ambientTemp !== undefined) setIf('ambient_temp_c', asNullableFloat(joint.ambientTemp));
  setIf('weather_source', joint.weatherSource !== undefined ? asNullableStr(joint.weatherSource) : undefined);
  setIf('preheat_temp', joint.preheatTemp !== undefined ? asNullableStr(joint.preheatTemp) : undefined);
  setIf('responsible_person', joint.responsiblePerson);
  setIf('welder_full_name', joint.welderFullName);
  setIf('welder_cert_number', joint.welderCertNumber);
  setIf('tech_card_number', joint.techCardNumber);
  setIf('vik_result', joint.vikResult);
  if (joint.vikDate !== undefined) setIf('vik_date', asIsoDateOrNull(joint.vikDate));
  setIf('vik_inspector', joint.vikInspector);
  setIf('vik_report_number', joint.vikReportNumber !== undefined ? asNullableStr(joint.vikReportNumber) : undefined);
  setIf('ndt_type', joint.ndtType);
  if (joint.ndtDate !== undefined) setIf('ndt_date', asIsoDateOrNull(joint.ndtDate));
  setIf('ndt_result', joint.ndtResult);
  setIf('ndt_inspector', joint.ndtInspector);
  setIf('ndt_report_number', joint.ndtReportNumber !== undefined ? asNullableStr(joint.ndtReportNumber) : undefined);
  setIf('dup_ndt_type', joint.dupNdtType);
  if (joint.dupNdtDate !== undefined) setIf('dup_ndt_date', asIsoDateOrNull(joint.dupNdtDate));
  setIf('dup_ndt_result', joint.dupNdtResult);
  setIf('dup_ndt_inspector', joint.dupNdtInspector);
  setIf('dup_ndt_report_number', joint.dupNdtReportNumber !== undefined ? asNullableStr(joint.dupNdtReportNumber) : undefined);
  setIf('root_weld_control', joint.rootWeldControl !== undefined ? asNullableStr(joint.rootWeldControl) : undefined);
  setIf('steeloscopy_info', joint.steeloscopyInfo !== undefined ? asNullableStr(joint.steeloscopyInfo) : undefined);
  setIf('heat_treat_operator', joint.heatTreatOperator !== undefined ? asNullableStr(joint.heatTreatOperator) : undefined);
  setIf('heat_treat_diagram_number', joint.heatTreatDiagramNumber !== undefined ? asNullableStr(joint.heatTreatDiagramNumber) : undefined);
  setIf('hardness_test_info', joint.hardnessTestInfo !== undefined ? asNullableStr(joint.hardnessTestInfo) : undefined);
  setIf('ferrite_phase_info', joint.ferritePhaseInfo !== undefined ? asNullableStr(joint.ferritePhaseInfo) : undefined);
  setIf('lab_conclusions', joint.labConclusions !== undefined ? joint.labConclusions : undefined);
  setIf('repair_action', joint.repairAction !== undefined ? asNullableStr(joint.repairAction) : undefined);
  if (joint.repairDate !== undefined) setIf('repair_date', asIsoDateOrNull(joint.repairDate));
  setIf('repair_tech_card', joint.repairTechCard !== undefined ? asNullableStr(joint.repairTechCard) : undefined);
  setIf('repair_welder_stamp', joint.repairWelderStamp !== undefined ? asNullableStr(joint.repairWelderStamp) : undefined);
  setIf('repair_foreman', joint.repairForeman !== undefined ? asNullableStr(joint.repairForeman) : undefined);
  setIf('repair_length_mm', joint.repairLengthMm);
  setIf('repair_defect_type', joint.repairDefectType !== undefined ? asNullableStr(joint.repairDefectType) : undefined);
  setIf('repair_count', joint.repairCount);
  setIf('repair_vik_number', joint.repairVikNumber !== undefined ? asNullableStr(joint.repairVikNumber) : undefined);
  if (joint.repairVikDate !== undefined) setIf('repair_vik_date', asIsoDateOrNull(joint.repairVikDate));
  setIf('repair_vik_result', joint.repairVikResult || null);
  setIf('repair_vik_inspector', joint.repairVikInspector !== undefined ? asNullableStr(joint.repairVikInspector) : undefined);
  setIf('repair_ndt_type', joint.repairNdtType || null);
  setIf('repair_ndt_number', joint.repairNdtNumber !== undefined ? asNullableStr(joint.repairNdtNumber) : undefined);
  if (joint.repairNdtDate !== undefined) setIf('repair_ndt_date', asIsoDateOrNull(joint.repairNdtDate));
  setIf('repair_ndt_result', joint.repairNdtResult || null);
  setIf('repair_ndt_inspector', joint.repairNdtInspector !== undefined ? asNullableStr(joint.repairNdtInspector) : undefined);
  setIf('repair_dup_ndt_type', joint.repairDupNdtType || null);
  setIf('repair_dup_ndt_number', joint.repairDupNdtNumber !== undefined ? asNullableStr(joint.repairDupNdtNumber) : undefined);
  if (joint.repairDupNdtDate !== undefined) setIf('repair_dup_ndt_date', asIsoDateOrNull(joint.repairDupNdtDate));
  setIf('repair_dup_ndt_result', joint.repairDupNdtResult || null);
  setIf('repair_dup_ndt_inspector', joint.repairDupNdtInspector !== undefined ? asNullableStr(joint.repairDupNdtInspector) : undefined);
  return map;
}

export function mapJointToCreatePayload(joint: WeldJoint, lineId: string): Record<string, unknown> {
  return {
    legacy_id: joint.id || null,
    line_id: lineId,
    ...buildJointBodyCommon(joint),
    joint_kind: joint.jointKind || 'Стыковое',
    joint_type: joint.jointType || 'Монтажный',
    vik_result: joint.vikResult || 'Не проводился',
    ndt_type: joint.ndtType || 'Не требуется',
    ndt_result: joint.ndtResult || 'Не проводился',
    dup_ndt_type: joint.dupNdtType || 'Не требуется',
    dup_ndt_result: joint.dupNdtResult || 'Не проводился',
    repair_count: joint.repairCount ?? 0,
  };
}

export function mapJointPatchToUpdatePayload(
  patch: Partial<WeldJoint>,
  version: number
): Record<string, unknown> {
  return {
    version,
    ...buildJointBodyCommon(patch),
  };
}

export function computeJointDiffPatch(
  prev: WeldJoint,
  next: WeldJoint
): Partial<WeldJoint> {
  const diff: Record<string, unknown> = {};
  const keys = Object.keys(next) as (keyof WeldJoint)[];
  for (const k of keys) {
    if (k === 'id' || k === 'version' || k === 'updatedAt' || k === 'updatedBy' || k === 'lineId') {
      continue;
    }
    const oldV = prev[k];
    const newV = next[k];
    if (JSON.stringify(oldV ?? null) !== JSON.stringify(newV ?? null)) {
      diff[k] = newV;
    }
  }
  return diff as Partial<WeldJoint>;
}

const SNAKE_TO_CAMEL_FIELD: Record<string, string> = {
  test_circuit_id: 'testCircuitId',
  contour: 'contour',
  joint_number: 'jointNumber',
  joint_type: 'jointType',
  joint_kind: 'jointKind',
  diameter_mm: 'diameterMm',
  wall_thickness: 'wallThickness',
  welding_type: 'weldingType',
  gost_joint_type: 'gostJointType',
  welding_position: 'weldingPosition',
  welding_date: 'weldingDate',
  welder_stamp: 'welderStamp',
  welding_materials: 'weldingMaterials',
  ambient_temp_c: 'ambientTemp',
  preheat_temp: 'preheatTemp',
  responsible_person: 'responsiblePerson',
  tech_card_number: 'techCardNumber',
  vik_result: 'vikResult',
  vik_date: 'vikDate',
  vik_inspector: 'vikInspector',
  vik_report_number: 'vikReportNumber',
  ndt_type: 'ndtType',
  ndt_date: 'ndtDate',
  ndt_result: 'ndtResult',
  ndt_inspector: 'ndtInspector',
  ndt_report_number: 'ndtReportNumber',
  dup_ndt_type: 'dupNdtType',
  dup_ndt_date: 'dupNdtDate',
  dup_ndt_result: 'dupNdtResult',
  dup_ndt_inspector: 'dupNdtInspector',
  dup_ndt_report_number: 'dupNdtReportNumber',
  repair_action: 'repairAction',
  repair_date: 'repairDate',
  repair_tech_card: 'repairTechCard',
  repair_welder_stamp: 'repairWelderStamp',
  repair_foreman: 'repairForeman',
  repair_length_mm: 'repairLengthMm',
  repair_defect_type: 'repairDefectType',
};

export function mapConflictDtoToUi(
  dto: OptimisticConflictDto,
  clientJoint: WeldJoint,
  baseJoint?: WeldJoint | null
): OptimisticLockConflictPayload {
  const serverRecord = dto.server_record
    ? mapJointDto(dto.server_record)
    : clientJoint;

  const autoMergedRecord: WeldJoint = {
    ...serverRecord,
    version: dto.actual_server_version ?? serverRecord.version,
  };

  const fieldDiffs = (dto.field_diffs || []).map((fd) => {
    const camelKey = SNAKE_TO_CAMEL_FIELD[fd.field] || fd.field;
    const label =
      (FIELD_LABELS_MAP as Record<string, string>)[camelKey] || fd.field;
    const baseVal = baseJoint
      ? String((baseJoint as unknown as Record<string, unknown>)[camelKey] ?? '—')
      : '—';
    const clientVal = String(fd.client_value ?? '—');
    const serverVal = String(fd.server_value ?? '—');
    const isDirectCollision = baseVal !== clientVal && baseVal !== serverVal && clientVal !== serverVal;

    if (!isDirectCollision && camelKey in autoMergedRecord) {
      (autoMergedRecord as unknown as Record<string, unknown>)[camelKey] = (
        clientJoint as unknown as Record<string, unknown>
      )[camelKey];
    }

    return {
      fieldKey: camelKey,
      fieldLabel: label,
      baseValue: baseVal || '—',
      clientValue: clientVal || '—',
      serverValue: serverVal || '—',
      isDirectCollision,
    };
  });

  return {
    entityType: 'joint',
    entityId: String(dto.entity_id || clientJoint.id),
    entityTitle: `Стык № ${clientJoint.jointNumber} (${clientJoint.uniqueLineId})`,
    expectedVersion: Number(dto.expected_version ?? clientJoint.version ?? 1),
    actualServerVersion: Number(dto.actual_server_version ?? serverRecord.version ?? 1),
    serverUpdatedBy: serverRecord.updatedBy || 'Другой пользователь',
    serverUpdatedAt: serverRecord.updatedAt || new Date().toISOString(),
    baseRecord: baseJoint || null,
    clientRecord: clientJoint,
    serverRecord,
    autoMergedRecord,
    fieldDiffs,
  };
}

export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function asIsoDate(val: string | null | undefined): string | null {
  if (!val || !val.trim()) return null;
  const trimmed = val.trim();
  const d = new Date(trimmed.includes('T') ? trimmed : trimmed.replace(' ', 'T'));
  if (isNaN(d.getTime())) return null;
  return d.toISOString();
}

