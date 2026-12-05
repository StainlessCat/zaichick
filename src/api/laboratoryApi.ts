import type {
  LabConclusionDocLink,
  LabDocLinkRole,
  LabDocumentMeta,
  LabDocumentScope,
  LabDocumentType,
  LabDetailedConclusion,
  LabEquipmentCategory,
  LabEquipmentItem,
  LabEquipmentSnapshot,
  LabOtkCard,
  LabPersonnelMember,
  LabProfile,
  LabSketchData,
} from '../types/laboratory';
import type { ControlResult, LabConclusionMethodKey } from '../types/welding';
import { apiDownloadBlob, apiRequest } from './client';
import { asRecordStatus } from './mappers/commonMappers';

function mapProfileDto(dto: Record<string, unknown>): LabProfile {
  return {
    id: String(dto.id || ''),
    facilityId: String(dto.facility_id || ''),
    labName: String(dto.lab_name || ''),
    attestationNumber: String(dto.attestation_number || ''),
    attestationValidUntil: dto.attestation_valid_until ? String(dto.attestation_valid_until) : null,
    labHead: String(dto.lab_head || ''),
    customerName: String(dto.customer_name || ''),
    contractorName: String(dto.contractor_name || ''),
    defaultNtd: String(dto.default_ntd || 'СТО Газпром 15-1.3-004-2023'),
    notes: dto.notes ? String(dto.notes) : null,
    version: Number(dto.version ?? 1),
    createdAt: dto.created_at ? String(dto.created_at) : undefined,
    updatedAt: dto.updated_at ? String(dto.updated_at) : undefined,
  };
}

function mapPersonnelDto(dto: Record<string, unknown>): LabPersonnelMember {
  return {
    id: String(dto.id || ''),
    facilityId: String(dto.facility_id || ''),
    fullName: String(dto.full_name || ''),
    certLevel: String(dto.cert_level || 'II'),
    certNumber: String(dto.cert_number || ''),
    certExpiry: dto.cert_expiry ? String(dto.cert_expiry) : null,
    experienceYears: Number(dto.experience_years ?? 3),
    allowedMethods: Array.isArray(dto.allowed_methods)
      ? (dto.allowed_methods.map(String) as LabConclusionMethodKey[])
      : [],
    canConduct: Boolean(dto.can_conduct ?? true),
    canIssueConclusion: Boolean(dto.can_issue_conclusion ?? true),
    isActive: Boolean(dto.is_active ?? true),
    notes: dto.notes ? String(dto.notes) : null,
    createdAt: dto.created_at ? String(dto.created_at) : undefined,
    updatedAt: dto.updated_at ? String(dto.updated_at) : undefined,
  };
}

function mapEquipmentDto(dto: Record<string, unknown>): LabEquipmentItem {
  return {
    id: String(dto.id || ''),
    facilityId: String(dto.facility_id || ''),
    category: String(dto.category || 'ВИК_КОМПЛЕКТ') as LabEquipmentCategory,
    method: String(dto.method || 'ВИК') as LabConclusionMethodKey,
    name: String(dto.name || ''),
    serialOrBatch: String(dto.serial_or_batch || ''),
    params:
      dto.params_json && typeof dto.params_json === 'object'
        ? (dto.params_json as Record<string, string | number | boolean>)
        : {},
    calibrationDate: dto.calibration_date ? String(dto.calibration_date) : null,
    validUntil: dto.valid_until ? String(dto.valid_until) : null,
    tempRange: dto.temp_range ? String(dto.temp_range) : null,
    isActive: Boolean(dto.is_active ?? true),
    notes: dto.notes ? String(dto.notes) : null,
    createdAt: dto.created_at ? String(dto.created_at) : undefined,
    updatedAt: dto.updated_at ? String(dto.updated_at) : undefined,
  };
}

function mapOtkCardDto(dto: Record<string, unknown>): LabOtkCard {
  return {
    id: String(dto.id || ''),
    facilityId: String(dto.facility_id || ''),
    otkCode: String(dto.otk_code || ''),
    title: String(dto.title || ''),
    method: String(dto.method || 'РК') as LabConclusionMethodKey,
    qualityLevel: String(dto.quality_level || 'А'),
    minDiameterMm: dto.min_diameter_mm != null ? Number(dto.min_diameter_mm) : null,
    maxDiameterMm: dto.max_diameter_mm != null ? Number(dto.max_diameter_mm) : null,
    minWallMm: dto.min_wall_mm != null ? Number(dto.min_wall_mm) : null,
    maxWallMm: dto.max_wall_mm != null ? Number(dto.max_wall_mm) : null,
    steelGroups: dto.steel_groups ? String(dto.steel_groups) : null,
    weldingType: dto.welding_type ? String(dto.welding_type) : null,
    edgePrep: dto.edge_prep ? String(dto.edge_prep) : null,
    sensitivitySpec: dto.sensitivity_spec ? String(dto.sensitivity_spec) : null,
    defaultEquipmentIds: Array.isArray(dto.default_equipment_ids)
      ? dto.default_equipment_ids.map(String)
      : [],
    notes: dto.notes ? String(dto.notes) : null,
    createdAt: dto.created_at ? String(dto.created_at) : undefined,
    updatedAt: dto.updated_at ? String(dto.updated_at) : undefined,
  };
}

export function mapLabDocumentDto(dto: Record<string, unknown>): LabDocumentMeta {
  return {
    id: String(dto.id || ''),
    facilityId: String(dto.facility_id || ''),
    scope: (dto.scope === 'CONCLUSION_LOCAL' ? 'CONCLUSION_LOCAL' : 'LIBRARY') as LabDocumentScope,
    docType: String(dto.doc_type || 'CONCLUSION_SCAN') as LabDocumentType,
    docNumber: dto.doc_number ? String(dto.doc_number) : null,
    docDate: dto.doc_date ? String(dto.doc_date) : null,
    method: dto.method ? (String(dto.method) as LabConclusionMethodKey) : null,
    jointMarking: dto.joint_marking ? String(dto.joint_marking) : null,
    rdCode: dto.rd_code ? String(dto.rd_code) : null,
    issuer: dto.issuer ? String(dto.issuer) : null,
    title: dto.title ? String(dto.title) : null,
    originalFilename: String(dto.original_filename || ''),
    mimeType: String(dto.mime_type || 'application/pdf'),
    fileSizeBytes: Number(dto.file_size_bytes ?? 0),
    sha256Hash: String(dto.sha256_hash || ''),
    notes: dto.notes ? String(dto.notes) : null,
    uploadedById: dto.uploaded_by_id ? String(dto.uploaded_by_id) : null,
    uploadedByName: dto.uploaded_by_name ? String(dto.uploaded_by_name) : null,
    linkedConclusionsCount: Number(dto.linked_conclusions_count ?? 0),
    createdAt: dto.created_at ? String(dto.created_at) : null,
  };
}

function mapConclusionDto(dto: Record<string, unknown>): LabDetailedConclusion {
  const docsRaw = Array.isArray(dto.documents) ? dto.documents : [];
  const linksRaw = Array.isArray(dto.doc_links) ? dto.doc_links : [];
  const rawSketch =
    dto.sketch_data && typeof dto.sketch_data === 'object'
      ? (dto.sketch_data as Record<string, unknown>)
      : {};

  return {
    id: String(dto.id || ''),
    facilityId: String(dto.facility_id || ''),
    jointId: String(dto.joint_id || ''),
    requestId: dto.request_id ? String(dto.request_id) : null,
    method: String(dto.method || 'РК') as LabConclusionMethodKey,
    stage: (dto.stage === 'repair' || dto.stage === 'duplicate' ? dto.stage : 'primary') as
      | 'primary'
      | 'repair'
      | 'duplicate',
    repairSeq: Number(dto.repair_seq ?? 0),
    reportNumber: String(dto.report_number || ''),
    reportDate: String(dto.report_date || ''),
    result: String(dto.result || 'Годен') as ControlResult,
    isDno: Boolean(dto.is_dno),
    qualityLevel: String(dto.quality_level || 'А'),
    controlVolumePct: Number(dto.control_volume_pct ?? 100),
    otkCardId: dto.otk_card_id ? String(dto.otk_card_id) : null,
    otkCode: dto.otk_code ? String(dto.otk_code) : null,
    priorVikNumber: dto.prior_vik_number ? String(dto.prior_vik_number) : null,
    priorVikDate: dto.prior_vik_date ? String(dto.prior_vik_date) : null,
    conductedById: dto.conducted_by_id ? String(dto.conducted_by_id) : null,
    conductedByName: String(dto.conducted_by_name || ''),
    conductedByLevel: String(dto.conducted_by_level || ''),
    conductedByCert: String(dto.conducted_by_cert || ''),
    issuedById: dto.issued_by_id ? String(dto.issued_by_id) : null,
    issuedByName: String(dto.issued_by_name || ''),
    issuedByLevel: String(dto.issued_by_level || ''),
    issuedByCert: String(dto.issued_by_cert || ''),
    equipmentSnapshot:
      dto.equipment_snapshot && typeof dto.equipment_snapshot === 'object'
        ? (dto.equipment_snapshot as LabEquipmentSnapshot)
        : {},
    methodParams:
      dto.method_params && typeof dto.method_params === 'object'
        ? (dto.method_params as Record<string, string | number | boolean>)
        : {},
    defects: Array.isArray(dto.defects) ? (dto.defects as LabDetailedConclusion['defects']) : [],
    sketchData: {
      zeroMarkMode: rawSketch.zeroMarkMode === '3h' ? '3h' : '12h',
      flowDirection: rawSketch.flowDirection === 'left' ? 'left' : 'right',
      perimeterMm: Number(rawSketch.perimeterMm ?? 500),
      markers: Array.isArray(rawSketch.markers)
        ? (rawSketch.markers as LabSketchData['markers'])
        : [],
      photoDocIds: Array.isArray(rawSketch.photoDocIds)
        ? rawSketch.photoDocIds.map(String)
        : Array.isArray(rawSketch.photo_doc_ids)
        ? rawSketch.photo_doc_ids.map(String)
        : [],
      notes: rawSketch.notes ? String(rawSketch.notes) : undefined,
    },
    notes: dto.notes ? String(dto.notes) : null,
    recordStatus: asRecordStatus(dto.record_status),
    createdById: dto.created_by_id ? String(dto.created_by_id) : null,
    version: Number(dto.version ?? 1),
    createdAt: dto.created_at ? String(dto.created_at) : null,
    updatedAt: dto.updated_at ? String(dto.updated_at) : null,
    documents: docsRaw.map((d) => mapLabDocumentDto(d as Record<string, unknown>)),
    docLinks: linksRaw.map((l): LabConclusionDocLink => {
      const obj = l as Record<string, unknown>;
      return {
        id: String(obj.id || ''),
        documentId: String(obj.document_id || ''),
        role: String(obj.role || 'SIGNED_SCAN') as LabDocLinkRole,
        sortOrder: Number(obj.sort_order ?? 0),
        document: obj.document ? mapLabDocumentDto(obj.document as Record<string, unknown>) : null,
      };
    }),
  };
}

export interface SaveLabConclusionInput {
  facilityId: string;
  jointId: string;
  requestId?: string | null;
  method: LabConclusionMethodKey;
  stage: 'primary' | 'repair' | 'duplicate';
  repairSeq?: number;
  reportNumber: string;
  reportDate: string;
  result: ControlResult;
  isDno?: boolean;
  qualityLevel?: string;
  controlVolumePct?: number;
  otkCardId?: string | null;
  otkCode?: string | null;
  priorVikNumber?: string | null;
  priorVikDate?: string | null;
  conductedById?: string | null;
  conductedByName: string;
  conductedByLevel?: string;
  conductedByCert?: string;
  issuedById?: string | null;
  issuedByName: string;
  issuedByLevel?: string;
  issuedByCert?: string;
  equipmentSnapshot?: LabEquipmentSnapshot;
  methodParams?: Record<string, string | number | boolean>;
  defects?: LabDetailedConclusion['defects'];
  sketchData?: LabSketchData;
  notes?: string | null;
  attachedDocs?: Array<{ documentId: string; role: LabDocLinkRole }>;
  version?: number;
  bypassVikCheck?: boolean;
  bypassColdHold?: boolean;
}

export const laboratoryApi = {
  // --- Profile ---
  async getProfile(facilityId: string): Promise<LabProfile | null> {
    const raw = await apiRequest<Record<string, unknown> | null>(
      `/api/lab/resources/profile?facility_id=${encodeURIComponent(facilityId)}`
    );
    return raw ? mapProfileDto(raw) : null;
  },

  async saveProfile(payload: Omit<LabProfile, 'id' | 'createdAt' | 'updatedAt'>): Promise<LabProfile> {
    const dto = await apiRequest<Record<string, unknown>>('/api/lab/resources/profile', {
      method: 'PUT',
      body: JSON.stringify({
        facility_id: payload.facilityId,
        lab_name: payload.labName.trim(),
        attestation_number: payload.attestationNumber.trim(),
        attestation_valid_until: payload.attestationValidUntil || null,
        lab_head: payload.labHead.trim(),
        customer_name: payload.customerName.trim(),
        contractor_name: payload.contractorName.trim(),
        default_ntd: payload.defaultNtd.trim() || 'СТО Газпром 15-1.3-004-2023',
        notes: payload.notes || null,
        version: payload.version,
      }),
    });
    return mapProfileDto(dto);
  },

  // --- Personnel ---
  async listPersonnel(facilityId?: string): Promise<LabPersonnelMember[]> {
    const qs = facilityId ? `?facility_id=${encodeURIComponent(facilityId)}` : '';
    const raw = await apiRequest<Record<string, unknown>[]>(`/api/lab/resources/personnel${qs}`);
    return Array.isArray(raw) ? raw.map(mapPersonnelDto) : [];
  },

  async createPersonnel(
    payload: Omit<LabPersonnelMember, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<LabPersonnelMember> {
    const dto = await apiRequest<Record<string, unknown>>('/api/lab/resources/personnel', {
      method: 'POST',
      body: JSON.stringify({
        facility_id: payload.facilityId,
        full_name: payload.fullName.trim(),
        cert_level: payload.certLevel.trim(),
        cert_number: payload.certNumber.trim(),
        cert_expiry: payload.certExpiry || null,
        experience_years: payload.experienceYears,
        allowed_methods: payload.allowedMethods,
        can_conduct: payload.canConduct,
        can_issue_conclusion: payload.canIssueConclusion,
        is_active: payload.isActive,
        notes: payload.notes || null,
      }),
    });
    return mapPersonnelDto(dto);
  },

  async updatePersonnel(
    id: string,
    payload: Partial<Omit<LabPersonnelMember, 'id' | 'facilityId'>>
  ): Promise<LabPersonnelMember> {
    const dto = await apiRequest<Record<string, unknown>>(
      `/api/lab/resources/personnel/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          ...(payload.fullName !== undefined ? { full_name: payload.fullName.trim() } : {}),
          ...(payload.certLevel !== undefined ? { cert_level: payload.certLevel.trim() } : {}),
          ...(payload.certNumber !== undefined ? { cert_number: payload.certNumber.trim() } : {}),
          ...(payload.certExpiry !== undefined ? { cert_expiry: payload.certExpiry || null } : {}),
          ...(payload.experienceYears !== undefined ? { experience_years: payload.experienceYears } : {}),
          ...(payload.allowedMethods !== undefined ? { allowed_methods: payload.allowedMethods } : {}),
          ...(payload.canConduct !== undefined ? { can_conduct: payload.canConduct } : {}),
          ...(payload.canIssueConclusion !== undefined
            ? { can_issue_conclusion: payload.canIssueConclusion }
            : {}),
          ...(payload.isActive !== undefined ? { is_active: payload.isActive } : {}),
          ...(payload.notes !== undefined ? { notes: payload.notes || null } : {}),
        }),
      }
    );
    return mapPersonnelDto(dto);
  },

  async deletePersonnel(id: string): Promise<void> {
    await apiRequest(`/api/lab/resources/personnel/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  // --- Equipment & Calibration Blocks ---
  async listEquipment(facilityId?: string, method?: string): Promise<LabEquipmentItem[]> {
    const qs = new URLSearchParams();
    if (facilityId) qs.set('facility_id', facilityId);
    if (method) qs.set('method', method);
    const raw = await apiRequest<Record<string, unknown>[]>(
      `/api/lab/resources/equipment${qs.toString() ? `?${qs.toString()}` : ''}`
    );
    return Array.isArray(raw) ? raw.map(mapEquipmentDto) : [];
  },

  async createEquipment(
    payload: Omit<LabEquipmentItem, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<LabEquipmentItem> {
    const dto = await apiRequest<Record<string, unknown>>('/api/lab/resources/equipment', {
      method: 'POST',
      body: JSON.stringify({
        facility_id: payload.facilityId,
        category: payload.category,
        method: payload.method,
        name: payload.name.trim(),
        serial_or_batch: payload.serialOrBatch.trim(),
        params_json: payload.params || {},
        calibration_date: payload.calibrationDate || null,
        valid_until: payload.validUntil || null,
        temp_range: payload.tempRange || null,
        is_active: payload.isActive,
        notes: payload.notes || null,
      }),
    });
    return mapEquipmentDto(dto);
  },

  async updateEquipment(
    id: string,
    payload: Partial<Omit<LabEquipmentItem, 'id' | 'facilityId'>>
  ): Promise<LabEquipmentItem> {
    const dto = await apiRequest<Record<string, unknown>>(
      `/api/lab/resources/equipment/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          ...(payload.category !== undefined ? { category: payload.category } : {}),
          ...(payload.method !== undefined ? { method: payload.method } : {}),
          ...(payload.name !== undefined ? { name: payload.name.trim() } : {}),
          ...(payload.serialOrBatch !== undefined ? { serial_or_batch: payload.serialOrBatch.trim() } : {}),
          ...(payload.params !== undefined ? { params_json: payload.params } : {}),
          ...(payload.calibrationDate !== undefined
            ? { calibration_date: payload.calibrationDate || null }
            : {}),
          ...(payload.validUntil !== undefined ? { valid_until: payload.validUntil || null } : {}),
          ...(payload.tempRange !== undefined ? { temp_range: payload.tempRange || null } : {}),
          ...(payload.isActive !== undefined ? { is_active: payload.isActive } : {}),
          ...(payload.notes !== undefined ? { notes: payload.notes || null } : {}),
        }),
      }
    );
    return mapEquipmentDto(dto);
  },

  async deleteEquipment(id: string): Promise<void> {
    await apiRequest(`/api/lab/resources/equipment/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  // --- OTK Cards ---
  async listOtkCards(facilityId?: string, method?: string): Promise<LabOtkCard[]> {
    const qs = new URLSearchParams();
    if (facilityId) qs.set('facility_id', facilityId);
    if (method) qs.set('method', method);
    const raw = await apiRequest<Record<string, unknown>[]>(
      `/api/lab/resources/otk-cards${qs.toString() ? `?${qs.toString()}` : ''}`
    );
    return Array.isArray(raw) ? raw.map(mapOtkCardDto) : [];
  },

  async createOtkCard(
    payload: Omit<LabOtkCard, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<LabOtkCard> {
    const dto = await apiRequest<Record<string, unknown>>('/api/lab/resources/otk-cards', {
      method: 'POST',
      body: JSON.stringify({
        facility_id: payload.facilityId,
        otk_code: payload.otkCode.trim(),
        title: payload.title.trim(),
        method: payload.method,
        quality_level: payload.qualityLevel || 'А',
        min_diameter_mm: payload.minDiameterMm ?? null,
        max_diameter_mm: payload.maxDiameterMm ?? null,
        min_wall_mm: payload.minWallMm ?? null,
        max_wall_mm: payload.maxWallMm ?? null,
        steel_groups: payload.steelGroups || null,
        welding_type: payload.weldingType || null,
        edge_prep: payload.edgePrep || null,
        sensitivity_spec: payload.sensitivitySpec || null,
        default_equipment_ids: payload.defaultEquipmentIds || [],
        notes: payload.notes || null,
      }),
    });
    return mapOtkCardDto(dto);
  },

  async updateOtkCard(
    id: string,
    payload: Partial<Omit<LabOtkCard, 'id' | 'facilityId'>>
  ): Promise<LabOtkCard> {
    const dto = await apiRequest<Record<string, unknown>>(
      `/api/lab/resources/otk-cards/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          ...(payload.otkCode !== undefined ? { otk_code: payload.otkCode.trim() } : {}),
          ...(payload.title !== undefined ? { title: payload.title.trim() } : {}),
          ...(payload.method !== undefined ? { method: payload.method } : {}),
          ...(payload.qualityLevel !== undefined ? { quality_level: payload.qualityLevel } : {}),
          ...(payload.minDiameterMm !== undefined ? { min_diameter_mm: payload.minDiameterMm } : {}),
          ...(payload.maxDiameterMm !== undefined ? { max_diameter_mm: payload.maxDiameterMm } : {}),
          ...(payload.minWallMm !== undefined ? { min_wall_mm: payload.minWallMm } : {}),
          ...(payload.maxWallMm !== undefined ? { max_wall_mm: payload.maxWallMm } : {}),
          ...(payload.steelGroups !== undefined ? { steel_groups: payload.steelGroups } : {}),
          ...(payload.weldingType !== undefined ? { welding_type: payload.weldingType } : {}),
          ...(payload.edgePrep !== undefined ? { edge_prep: payload.edgePrep } : {}),
          ...(payload.sensitivitySpec !== undefined ? { sensitivity_spec: payload.sensitivitySpec } : {}),
          ...(payload.defaultEquipmentIds !== undefined
            ? { default_equipment_ids: payload.defaultEquipmentIds }
            : {}),
          ...(payload.notes !== undefined ? { notes: payload.notes } : {}),
        }),
      }
    );
    return mapOtkCardDto(dto);
  },

  async deleteOtkCard(id: string): Promise<void> {
    await apiRequest(`/api/lab/resources/otk-cards/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  // --- Detailed Conclusions (1 joint x 1 method) ---
  async listConclusions(params?: {
    facilityId?: string;
    jointId?: string;
    requestId?: string;
    method?: string;
    stage?: string;
    search?: string;
  }): Promise<LabDetailedConclusion[]> {
    const qs = new URLSearchParams();
    if (params?.facilityId) qs.set('facility_id', params.facilityId);
    if (params?.jointId) qs.set('joint_id', params.jointId);
    if (params?.requestId) qs.set('request_id', params.requestId);
    if (params?.method) qs.set('method', params.method);
    if (params?.stage) qs.set('stage', params.stage);
    if (params?.search) qs.set('search', params.search);
    const raw = await apiRequest<Record<string, unknown>[]>(
      `/api/lab/conclusions${qs.toString() ? `?${qs.toString()}` : ''}`
    );
    return Array.isArray(raw) ? raw.map(mapConclusionDto) : [];
  },

  async saveConclusion(input: SaveLabConclusionInput): Promise<LabDetailedConclusion> {
    const dto = await apiRequest<Record<string, unknown>>('/api/lab/conclusions', {
      method: 'PUT',
      body: JSON.stringify({
        facility_id: input.facilityId,
        joint_id: input.jointId,
        request_id: input.requestId || null,
        method: input.method,
        stage: input.stage,
        repair_seq: input.repairSeq ?? 0,
        report_number: input.reportNumber.trim(),
        report_date: input.reportDate,
        result: input.result,
        is_dno: Boolean(input.isDno),
        quality_level: input.qualityLevel || 'А',
        control_volume_pct: input.controlVolumePct ?? 100,
        otk_card_id: input.otkCardId || null,
        otk_code: input.otkCode || null,
        prior_vik_number: input.priorVikNumber || null,
        prior_vik_date: input.priorVikDate || null,
        conducted_by_id: input.conductedById || null,
        conducted_by_name: input.conductedByName.trim(),
        conducted_by_level: input.conductedByLevel || '',
        conducted_by_cert: input.conductedByCert || '',
        issued_by_id: input.issuedById || null,
        issued_by_name: input.issuedByName.trim(),
        issued_by_level: input.issuedByLevel || '',
        issued_by_cert: input.issuedByCert || '',
        equipment_snapshot: input.equipmentSnapshot || {},
        method_params: input.methodParams || {},
        defects: input.defects || [],
        sketch_data: input.sketchData || {},
        notes: input.notes || null,
        attached_docs: (input.attachedDocs || []).map((d) => ({
          document_id: d.documentId,
          role: d.role,
        })),
        version: input.version,
        bypass_vik_check: Boolean(input.bypassVikCheck),
        bypass_cold_hold: Boolean(input.bypassColdHold),
      }),
    });
    return mapConclusionDto(dto);
  },

  async attachDocumentToConclusion(
    conclusionId: string,
    documentId: string,
    role: LabDocLinkRole = 'SIGNED_SCAN'
  ): Promise<void> {
    await apiRequest(`/api/lab/conclusions/${encodeURIComponent(conclusionId)}/documents`, {
      method: 'POST',
      body: JSON.stringify({ document_id: documentId, role }),
    });
  },

  async detachDocumentFromConclusion(conclusionId: string, documentId: string): Promise<void> {
    await apiRequest(
      `/api/lab/conclusions/${encodeURIComponent(conclusionId)}/documents/${encodeURIComponent(
        documentId
      )}`,
      { method: 'DELETE' }
    );
  },

  async deleteConclusion(conclusionId: string): Promise<void> {
    await apiRequest(`/api/lab/conclusions/${encodeURIComponent(conclusionId)}`, {
      method: 'DELETE',
    });
  },

  // --- LNK Shared Document Library ---
  async listDocuments(params?: {
    facilityId?: string;
    scope?: LabDocumentScope;
    docType?: LabDocumentType;
    method?: string;
    docNumber?: string;
    rdCode?: string;
    search?: string;
  }): Promise<LabDocumentMeta[]> {
    const qs = new URLSearchParams();
    if (params?.facilityId) qs.set('facility_id', params.facilityId);
    if (params?.scope) qs.set('scope', params.scope);
    if (params?.docType) qs.set('doc_type', params.docType);
    if (params?.method) qs.set('method', params.method);
    if (params?.docNumber) qs.set('doc_number', params.docNumber);
    if (params?.rdCode) qs.set('rd_code', params.rdCode);
    if (params?.search) qs.set('search', params.search);
    const raw = await apiRequest<Record<string, unknown>[]>(
      `/api/lab/documents${qs.toString() ? `?${qs.toString()}` : ''}`
    );
    return Array.isArray(raw) ? raw.map(mapLabDocumentDto) : [];
  },

  async uploadDocument(params: {
    file: File;
    facilityId: string;
    scope?: LabDocumentScope;
    docType: LabDocumentType;
    docNumber?: string;
    docDate?: string;
    method?: string;
    jointMarking?: string;
    rdCode?: string;
    issuer?: string;
    title?: string;
    notes?: string;
    conclusionId?: string;
    linkRole?: LabDocLinkRole;
  }): Promise<LabDocumentMeta> {
    const fd = new FormData();
    fd.append('file', params.file);
    fd.append('facility_id', params.facilityId);
    fd.append('scope', params.scope || 'LIBRARY');
    fd.append('doc_type', params.docType);
    if (params.docNumber) fd.append('doc_number', params.docNumber);
    if (params.docDate) fd.append('doc_date', params.docDate);
    if (params.method) fd.append('method', params.method);
    if (params.jointMarking) fd.append('joint_marking', params.jointMarking);
    if (params.rdCode) fd.append('rd_code', params.rdCode);
    if (params.issuer) fd.append('issuer', params.issuer);
    if (params.title) fd.append('title', params.title);
    if (params.notes) fd.append('notes', params.notes);
    if (params.conclusionId) fd.append('conclusion_id', params.conclusionId);
    if (params.linkRole) fd.append('link_role', params.linkRole);

    const dto = await apiRequest<Record<string, unknown>>('/api/lab/documents', {
      method: 'POST',
      body: fd,
    });
    return mapLabDocumentDto(dto);
  },

  async fetchDocumentBlob(
    docId: string,
    download = false
  ): Promise<{ blob: Blob; filename: string; headers: Headers }> {
    return apiDownloadBlob(
      `/api/lab/documents/${encodeURIComponent(docId)}/content${
        download ? '?download=true' : ''
      }`,
      'document.pdf'
    );
  },

  async deleteDocument(docId: string): Promise<void> {
    await apiRequest(`/api/lab/documents/${encodeURIComponent(docId)}`, {
      method: 'DELETE',
    });
  },
};
