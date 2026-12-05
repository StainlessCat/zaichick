import type {
  CircuitAssignmentConflictItem,
  CircuitAssignmentResult,
  CircuitJointBrief,
  CircuitLineSummary,
  CircuitTestStatus,
  NdtLabControlStage,
  NdtLabRequest,
  NdtLabRequestStatus,
  NdtMethod,
  SriStatus,
  TestCircuit,
  TestCircuitDetail,
} from '../../types/welding';
import {
  asIsoDateOrNull,
  asNullableFloat,
  asNullableStr,
  asRecordStatus,
} from './commonMappers';
import { asIsoDate, normalizeCorporateJointNumber, UUID_RE } from './jointMappers';

export function mapLabRequestDto(dto: Record<string, unknown>): NdtLabRequest {
  return {
    id: String(dto.id || ''),
    requestNumber: String(dto.request_number || ''),
    createdAt: String(dto.created_at || ''),
    createdDate: String(dto.created_date || ''),
    createdBy: String(dto.created_by || ''),
    objectName: String(dto.object_name || ''),
    rdCode: String(dto.rd_code || ''),
    lineNumber: String(dto.line_number || ''),
    uniqueLineId: String(dto.unique_line_id || ''),
    contour: String(dto.contour || ''),
    controlStage: (dto.control_stage || 'Первичный ВИК и НК') as NdtLabControlStage,
    requestedMethod: (dto.requested_method || 'РК') as NdtMethod,
    requestedMethods: Array.isArray(dto.requested_methods) ? (dto.requested_methods as string[]) : undefined,
    jointIds: Array.isArray(dto.joint_ids) ? (dto.joint_ids as string[]) : [],
    status: (dto.status || 'Подана ПТО') as NdtLabRequestStatus,
    acceptedAt: dto.accepted_at ? String(dto.accepted_at) : undefined,
    acceptedBy: dto.accepted_by ? String(dto.accepted_by) : undefined,
    completedAt: dto.completed_at ? String(dto.completed_at) : undefined,
    notes: dto.notes ? String(dto.notes) : undefined,
    metadata:
      dto.metadata_json && typeof dto.metadata_json === 'object'
        ? (dto.metadata_json as NdtLabRequest['metadata'])
        : undefined,
    recordStatus: asRecordStatus(dto.record_status),
    createdById: dto.created_by_id ? String(dto.created_by_id) : null,
    version: typeof dto.version === 'number' ? dto.version : 1,
  };
}

export function mapLabRequestToCreatePayload(
  req: NdtLabRequest
): Record<string, unknown> {
  const validId = req.id && UUID_RE.test(req.id) ? req.id : undefined;
  const createdAtIso = asIsoDate(req.createdAt);
  return {
    id: validId,
    request_number: req.requestNumber,
    created_at: createdAtIso || undefined,
    created_date: req.createdDate,
    created_by: req.createdBy,
    object_name: req.objectName,
    rd_code: req.rdCode,
    line_number: req.lineNumber || '',
    unique_line_id: req.uniqueLineId,
    contour: req.contour || '',
    control_stage: req.controlStage,
    requested_method: req.requestedMethod,
    requested_methods: req.requestedMethods && req.requestedMethods.length > 0 ? req.requestedMethods : undefined,
    joint_ids: req.jointIds || [],
    status: req.status || 'Подана ПТО',
    accepted_at: asIsoDate(req.acceptedAt),
    accepted_by: req.acceptedBy || null,
    completed_at: asIsoDate(req.completedAt),
    notes: req.notes || null,
    metadata_json: req.metadata || {},
  };
}

export function mapLabRequestToUpdatePayload(
  patch: Partial<NdtLabRequest>
): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  if (patch.requestNumber !== undefined) payload.request_number = patch.requestNumber;
  if (patch.createdDate !== undefined) payload.created_date = patch.createdDate;
  if (patch.createdBy !== undefined) payload.created_by = patch.createdBy;
  if (patch.objectName !== undefined) payload.object_name = patch.objectName;
  if (patch.rdCode !== undefined) payload.rd_code = patch.rdCode;
  if (patch.lineNumber !== undefined) payload.line_number = patch.lineNumber;
  if (patch.uniqueLineId !== undefined) payload.unique_line_id = patch.uniqueLineId;
  if (patch.contour !== undefined) payload.contour = patch.contour;
  if (patch.controlStage !== undefined) payload.control_stage = patch.controlStage;
  if (patch.requestedMethod !== undefined) payload.requested_method = patch.requestedMethod;
  if (patch.requestedMethods !== undefined) payload.requested_methods = patch.requestedMethods;
  if (patch.jointIds !== undefined) payload.joint_ids = patch.jointIds;
  if (patch.status !== undefined) payload.status = patch.status;
  if (patch.acceptedAt !== undefined) payload.accepted_at = asIsoDate(patch.acceptedAt);
  if (patch.acceptedBy !== undefined) payload.accepted_by = patch.acceptedBy;
  if (patch.completedAt !== undefined) payload.completed_at = asIsoDate(patch.completedAt);
  if (patch.notes !== undefined) payload.notes = patch.notes;
  if (patch.metadata !== undefined) payload.metadata_json = patch.metadata || {};
  return payload;
}


function asSriStatus(val: unknown): SriStatus {
  const raw = String(val || 'IN_DEVELOPMENT').trim().toUpperCase();
  if (raw === 'DEVELOPED' || raw === 'APPROVED') return raw;
  return 'IN_DEVELOPMENT';
}

function asCircuitTestStatus(val: unknown): CircuitTestStatus {
  const raw = String(val || 'NOT_TESTED').trim().toUpperCase();
  if (raw === 'TESTED') return 'TESTED';
  return 'NOT_TESTED';
}

export function mapCircuitLineSummaryDto(dto: Record<string, unknown>): CircuitLineSummary {
  return {
    lineId: String(dto.line_id || ''),
    lineNumber: String(dto.line_number || ''),
    uniqueLineId: String(dto.unique_line_id || ''),
    rdCode: String(dto.rd_code || ''),
    assignedJointsCount: Number(dto.assigned_joints_count ?? 0),
    lineTotalJointsCount: Number(dto.line_total_joints_count ?? 0),
    isFullLine: Boolean(dto.is_full_line),
  };
}

export function mapCircuitJointBriefDto(dto: Record<string, unknown>): CircuitJointBrief {
  return {
    id: String(dto.id || ''),
    lineId: String(dto.line_id || ''),
    jointNumber: normalizeCorporateJointNumber(dto.joint_number, String(dto.unique_line_id || ''), false).jointNumber,
    uniqueLineId: String(dto.unique_line_id || ''),
    lineNumber: String(dto.line_number || ''),
    rdCode: String(dto.rd_code || ''),
    diameterMm: Number(dto.diameter_mm ?? 0),
    diameterInch: String(dto.diameter_inch || ''),
    wallThickness: Number(dto.wall_thickness ?? 0),
    dInch: Number(dto.nominal_d_inch ?? dto.d_inch ?? 0),
    edi: Number(dto.equiv_diameter_inch ?? dto.edi ?? 0),
    weldingDate: dto.welding_date ? String(dto.welding_date) : null,
    isWelded: Boolean(dto.is_welded),
    vikResult: String(dto.vik_result || 'Не проводился'),
    ndtResult: String(dto.ndt_result || 'Не проводился'),
    hasUnresolvedDefect: Boolean(dto.is_defective ?? dto.has_unresolved_defect),
    recordStatus: asRecordStatus(dto.record_status),
    version: Number(dto.version ?? 1),
  };
}

export function mapTestCircuitDto(dto: Record<string, unknown>): TestCircuit {
  const linesRaw = Array.isArray(dto.lines_summary) ? dto.lines_summary : [];
  return {
    id: String(dto.id || ''),
    facilityId: String(dto.facility_id || ''),
    objectName: dto.facility_name ? String(dto.facility_name) : dto.object_name ? String(dto.object_name) : '',
    name: String(dto.name || ''),
    sriName: dto.sri_name ? String(dto.sri_name) : null,
    sriStatus: asSriStatus(dto.sri_status),
    testStatus: asCircuitTestStatus(dto.test_status),
    plannedDate: dto.planned_date ? String(dto.planned_date) : null,
    actualTestDate: dto.actual_test_date ? String(dto.actual_test_date) : null,
    actNumber: dto.act_number ? String(dto.act_number) : null,
    recordStatus: asRecordStatus(dto.record_status),
    version: Number(dto.version ?? 1),
    createdById: dto.created_by_id ? String(dto.created_by_id) : null,
    updatedById: dto.updated_by_id ? String(dto.updated_by_id) : null,
    createdAt: dto.created_at ? String(dto.created_at) : null,
    updatedAt: dto.updated_at ? String(dto.updated_at) : null,
    totalJoints: Number(dto.total_joints ?? 0),
    weldedJoints: Number(dto.welded_joints ?? 0),
    weldingJointsPercent: Number(dto.welding_joints_percent ?? 0),
    totalDInch: Number(dto.total_d_inch ?? 0),
    weldedDInch: Number(dto.welded_d_inch ?? 0),
    weldingDInchPercent: Number(dto.welding_d_inch_percent ?? 0),
    totalEdi: Number(dto.total_edi ?? 0),
    weldedEdi: Number(dto.welded_edi ?? 0),
    weldingEdiPercent: Number(dto.welding_edi_percent ?? 0),
    defectiveJointsCount: Number(dto.defective_joints_count ?? 0),
    linesSummary: linesRaw.map((item) => mapCircuitLineSummaryDto(item as Record<string, unknown>)),
  };
}

export function mapTestCircuitDetailDto(dto: Record<string, unknown>): TestCircuitDetail {
  const base = mapTestCircuitDto(dto);
  const jointsRaw = Array.isArray(dto.joints) ? dto.joints : [];
  return {
    ...base,
    joints: jointsRaw.map((j) => mapCircuitJointBriefDto(j as Record<string, unknown>)),
  };
}

export function mapCircuitAssignmentResultDto(
  dto: Record<string, unknown>
): CircuitAssignmentResult {
  return {
    circuit: mapTestCircuitDetailDto((dto.circuit || {}) as Record<string, unknown>),
    affectedJointsCount: Number(dto.affected_joints_count ?? 0),
  };
}

export function mapTestCircuitToCreatePayload(payload: {
  facilityId?: string | null;
  objectName?: string | null;
  name: string;
  sriName?: string | null;
  sriStatus?: SriStatus;
  plannedDate?: string | null;
  actNumber?: string | null;
  actualTestDate?: string | null;
}): Record<string, unknown> {
  const validFacilityId =
    payload.facilityId && UUID_RE.test(payload.facilityId) ? payload.facilityId : null;
  return {
    facility_id: validFacilityId,
    object_name: validFacilityId ? null : asNullableStr(payload.objectName),
    name: payload.name.trim(),
    sri_name: asNullableStr(payload.sriName),
    sri_status: payload.sriStatus || 'IN_DEVELOPMENT',
    planned_date: asIsoDateOrNull(payload.plannedDate),
    act_number: asNullableStr(payload.actNumber),
    actual_test_date: asIsoDateOrNull(payload.actualTestDate),
  };
}

export function mapTestCircuitToUpdatePayload(payload: {
  version: number;
  name?: string;
  sriName?: string | null;
  sriStatus?: SriStatus;
  testStatus?: CircuitTestStatus;
  plannedDate?: string | null;
  actNumber?: string | null;
  actualTestDate?: string | null;
  force?: boolean;
  forceReason?: string | null;
}): Record<string, unknown> {
  const body: Record<string, unknown> = {
    version: payload.version,
    force: Boolean(payload.force),
  };
  if (payload.forceReason !== undefined) body.force_reason = asNullableStr(payload.forceReason);
  if (payload.name !== undefined) body.name = payload.name.trim();
  if (payload.sriName !== undefined) body.sri_name = asNullableStr(payload.sriName);
  if (payload.sriStatus !== undefined) body.sri_status = payload.sriStatus;
  if (payload.testStatus !== undefined) body.test_status = payload.testStatus;
  if (payload.plannedDate !== undefined) body.planned_date = asIsoDateOrNull(payload.plannedDate);
  if (payload.actNumber !== undefined) body.act_number = asNullableStr(payload.actNumber);
  if (payload.actualTestDate !== undefined) {
    body.actual_test_date = asIsoDateOrNull(payload.actualTestDate);
  }
  return body;
}

export function extractCircuitAssignmentConflicts(
  detail: unknown
): CircuitAssignmentConflictItem[] {
  if (!detail || typeof detail !== 'object') return [];
  const rec = detail as Record<string, unknown>;
  const raw = Array.isArray(rec.conflicts) ? rec.conflicts : [];
  return raw.map((item) => {
    const obj = item as Record<string, unknown>;
    return {
      jointId: String(obj.joint_id || ''),
      jointNumber: String(obj.joint_number || ''),
      uniqueLineId: String(obj.unique_line_id || ''),
      lineNumber: obj.line_number ? String(obj.line_number) : undefined,
      currentCircuitId: String(obj.current_circuit_id || ''),
      currentCircuitName: String(obj.current_circuit_name || ''),
    };
  });
}
