import type {
  CommissionMember,
  CommissionTemplate,
  IncomingControlAct,
  IncomingControlActItem,
  IncomingControlDocScope,
  IncomingControlDocType,
  IncomingControlDocumentMeta,
  IncomingControlFormType,
  LrvLinkedIncomingControlSummary,
} from '../types/incomingControl';
import type { LrvUnit, RecordStatus } from '../types/welding';
import { apiDownloadBlob, apiRequest } from './client';
import { asIsoDateOrNull, asRecordStatus } from './mappers/commonMappers';

interface PaginatedEnvelope<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

function mapDocDto(dto: Record<string, unknown>): IncomingControlDocumentMeta {
  return {
    id: String(dto.id || ''),
    facilityId: String(dto.facility_id || ''),
    scope: (dto.scope === 'ACT_LOCAL' ? 'ACT_LOCAL' : 'LIBRARY') as IncomingControlDocScope,
    docType: String(dto.doc_type || 'FACTORY_CERT') as IncomingControlDocType,
    docNumber: dto.doc_number ? String(dto.doc_number) : undefined,
    docDate: dto.doc_date ? String(dto.doc_date) : undefined,
    issuer: dto.issuer ? String(dto.issuer) : undefined,
    title: dto.title ? String(dto.title) : undefined,
    originalFilename: String(dto.original_filename || ''),
    mimeType: String(dto.mime_type || 'application/pdf'),
    fileSizeBytes: Number(dto.file_size_bytes ?? 0),
    sha256Hash: String(dto.sha256_hash || ''),
    notes: dto.notes ? String(dto.notes) : undefined,
    uploadedById: dto.uploaded_by_id ? String(dto.uploaded_by_id) : null,
    uploadedByName: dto.uploaded_by_name ? String(dto.uploaded_by_name) : undefined,
    linkedActsCount: Number(dto.linked_acts_count ?? 0),
    createdAt: dto.created_at ? String(dto.created_at) : undefined,
  };
}

function mapActItemDto(dto: Record<string, unknown>, idx: number): IncomingControlActItem {
  return {
    id: String(dto.id || `item-${idx}`),
    actId: dto.act_id ? String(dto.act_id) : undefined,
    lrvItemId: dto.lrv_item_id ? String(dto.lrv_item_id) : null,
    lrvCode: String(dto.lrv_code || ''),
    rdCode: String(dto.rd_code || ''),
    productName: String(dto.product_name || ''),
    quantity: Number(dto.quantity ?? 0),
    unit: String(dto.unit || 'шт') as LrvUnit,
    secondaryQtyNote: dto.secondary_qty_note ? String(dto.secondary_qty_note) : undefined,
    certificateNumber: String(dto.certificate_number || ''),
    certificateDate: dto.certificate_date ? String(dto.certificate_date) : undefined,
    manufacturingNtd: String(dto.manufacturing_ntd || ''),
    manufacturer: dto.manufacturer ? String(dto.manufacturer) : undefined,
    heatNumber: dto.heat_number ? String(dto.heat_number) : undefined,
    batchNumber: dto.batch_number ? String(dto.batch_number) : undefined,
    bundleNumber: dto.bundle_number ? String(dto.bundle_number) : undefined,
    serialNumbers: Array.isArray(dto.serial_numbers)
      ? dto.serial_numbers.map(String).filter(Boolean)
      : [],
    verdict: dto.verdict === 'rejected' ? 'rejected' : 'accepted',
    rejectionReason: dto.rejection_reason ? String(dto.rejection_reason) : undefined,
    notes: dto.notes ? String(dto.notes) : undefined,
    sortOrder: Number(dto.sort_order ?? idx),
  };
}

function mapCommissionMembers(raw: unknown): CommissionMember[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
    .map((m) => ({
      roleLabel: String(m.roleLabel || ''),
      organization: String(m.organization || ''),
      position: String(m.position || ''),
      fullName: String(m.fullName || ''),
    }));
}

function mapActDto(dto: Record<string, unknown>): IncomingControlAct {
  const itemsRaw = Array.isArray(dto.items) ? dto.items : [];
  const docsRaw = Array.isArray(dto.documents) ? dto.documents : [];
  return {
    id: String(dto.id || ''),
    facilityId: String(dto.facility_id || ''),
    objectName: String(dto.object_name || ''),
    actNumber: String(dto.act_number || ''),
    actDate: String(dto.act_date || ''),
    formType: (dto.form_type === 'FORM_3_3' ? 'FORM_3_3' : 'FORM_2_1') as IncomingControlFormType,
    inspectionType: String(dto.inspection_type || 'Документарный и визуально-измерительный'),
    supplierName: dto.supplier_name ? String(dto.supplier_name) : undefined,
    contractOrWaybill: dto.contract_or_waybill ? String(dto.contract_or_waybill) : undefined,
    otkCodes: dto.otk_codes ? String(dto.otk_codes) : undefined,
    rdSpecRef: dto.rd_spec_ref ? String(dto.rd_spec_ref) : undefined,
    commissionMembers: mapCommissionMembers(dto.commission_members),
    conclusionText: dto.conclusion_text ? String(dto.conclusion_text) : undefined,
    notes: dto.notes ? String(dto.notes) : undefined,
    recordStatus: asRecordStatus(dto.record_status),
    createdById: dto.created_by_id ? String(dto.created_by_id) : null,
    createdByName: dto.created_by_name ? String(dto.created_by_name) : undefined,
    version: Number(dto.version ?? 1),
    items: itemsRaw.map((item, idx) => mapActItemDto(item as Record<string, unknown>, idx)),
    documents: docsRaw.map((d) => mapDocDto(d as Record<string, unknown>)),
    createdAt: dto.created_at ? String(dto.created_at) : undefined,
    updatedAt: dto.updated_at ? String(dto.updated_at) : undefined,
  };
}

function mapCommissionTemplateDto(dto: Record<string, unknown>): CommissionTemplate {
  return {
    id: String(dto.id || ''),
    facilityId: String(dto.facility_id || ''),
    name: String(dto.name || ''),
    isDefault: Boolean(dto.is_default),
    members: mapCommissionMembers(dto.members),
    createdById: dto.created_by_id ? String(dto.created_by_id) : null,
    createdAt: dto.created_at ? String(dto.created_at) : undefined,
    updatedAt: dto.updated_at ? String(dto.updated_at) : undefined,
  };
}

function mapLinkedSummaryDto(dto: Record<string, unknown>): LrvLinkedIncomingControlSummary {
  const docsRaw = Array.isArray(dto.documents) ? dto.documents : [];
  return {
    actId: String(dto.act_id || ''),
    actNumber: String(dto.act_number || ''),
    actDate: String(dto.act_date || ''),
    formType: (dto.form_type === 'FORM_3_3' ? 'FORM_3_3' : 'FORM_2_1') as IncomingControlFormType,
    recordStatus: asRecordStatus(dto.record_status),
    objectName: String(dto.object_name || ''),
    documents: docsRaw.map((d) => mapDocDto(d as Record<string, unknown>)),
  };
}

function serializeActItemPayload(item: IncomingControlActItem, idx: number): Record<string, unknown> {
  return {
    lrv_item_id: item.lrvItemId || null,
    lrv_code: item.lrvCode.trim(),
    rd_code: item.rdCode.trim(),
    product_name: item.productName.trim(),
    quantity: Number(item.quantity),
    unit: item.unit,
    secondary_qty_note: item.secondaryQtyNote?.trim() || null,
    certificate_number: item.certificateNumber.trim(),
    certificate_date: asIsoDateOrNull(item.certificateDate),
    manufacturing_ntd: item.manufacturingNtd.trim(),
    manufacturer: item.manufacturer?.trim() || null,
    heat_number: item.heatNumber?.trim() || null,
    batch_number: item.batchNumber?.trim() || null,
    bundle_number: item.bundleNumber?.trim() || null,
    serial_numbers: (item.serialNumbers || []).map((s) => s.trim()).filter(Boolean),
    verdict: item.verdict,
    rejection_reason: item.rejectionReason?.trim() || null,
    notes: item.notes?.trim() || null,
    sort_order: idx,
  };
}

export const incomingControlApi = {
  async suggestNextNumber(facilityId: string): Promise<{ suggestedNumber: string; lastNumber?: string }> {
    const raw = await apiRequest<Record<string, unknown>>(
      `/api/incoming-control/next-number?facility_id=${encodeURIComponent(facilityId)}`
    );
    return {
      suggestedNumber: String(raw.suggested_number || '1'),
      lastNumber: raw.last_number ? String(raw.last_number) : undefined,
    };
  },

  async listActs(params?: {
    facilityId?: string;
    formType?: IncomingControlFormType;
    recordStatus?: RecordStatus;
    dateFrom?: string;
    dateTo?: string;
    search?: string;
  }): Promise<IncomingControlAct[]> {
    const qs = new URLSearchParams();
    qs.set('limit', '1000');
    if (params?.facilityId) qs.set('facility_id', params.facilityId);
    if (params?.formType) qs.set('form_type', params.formType);
    if (params?.recordStatus) qs.set('record_status', params.recordStatus);
    if (params?.dateFrom) qs.set('date_from', params.dateFrom);
    if (params?.dateTo) qs.set('date_to', params.dateTo);
    if (params?.search) qs.set('search', params.search);
    const page = await apiRequest<PaginatedEnvelope<Record<string, unknown>>>(
      `/api/incoming-control/acts?${qs.toString()}`
    );
    return (page.items || []).map(mapActDto);
  },

  async createAct(
    act: Omit<IncomingControlAct, 'id' | 'version' | 'recordStatus' | 'documents'> & {
      documentIds?: string[];
      conductImmediately?: boolean;
    }
  ): Promise<IncomingControlAct> {
    const payload = {
      facility_id: act.facilityId,
      object_name: act.objectName,
      act_number: act.actNumber.trim(),
      act_date: act.actDate,
      form_type: act.formType,
      inspection_type: act.inspectionType,
      supplier_name: act.supplierName?.trim() || null,
      contract_or_waybill: act.contractOrWaybill?.trim() || null,
      otk_codes: act.otkCodes?.trim() || null,
      rd_spec_ref: act.rdSpecRef?.trim() || null,
      commission_members: act.commissionMembers,
      conclusion_text: act.conclusionText?.trim() || null,
      notes: act.notes?.trim() || null,
      items: act.items.map(serializeActItemPayload),
      document_ids: act.documentIds || [],
      conduct_immediately: Boolean(act.conductImmediately),
    };
    const dto = await apiRequest<Record<string, unknown>>('/api/incoming-control/acts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return mapActDto(dto);
  },

  async updateAct(
    actId: string,
    act: Partial<IncomingControlAct> & { version: number; documentIds?: string[] }
  ): Promise<IncomingControlAct> {
    const payload: Record<string, unknown> = {
      version: act.version,
    };
    if (act.facilityId !== undefined) payload.facility_id = act.facilityId;
    if (act.objectName !== undefined) payload.object_name = act.objectName;
    if (act.actNumber !== undefined) payload.act_number = act.actNumber.trim();
    if (act.actDate !== undefined) payload.act_date = act.actDate;
    if (act.formType !== undefined) payload.form_type = act.formType;
    if (act.inspectionType !== undefined) payload.inspection_type = act.inspectionType;
    if (act.supplierName !== undefined) payload.supplier_name = act.supplierName?.trim() || null;
    if (act.contractOrWaybill !== undefined)
      payload.contract_or_waybill = act.contractOrWaybill?.trim() || null;
    if (act.otkCodes !== undefined) payload.otk_codes = act.otkCodes?.trim() || null;
    if (act.rdSpecRef !== undefined) payload.rd_spec_ref = act.rdSpecRef?.trim() || null;
    if (act.commissionMembers !== undefined) payload.commission_members = act.commissionMembers;
    if (act.conclusionText !== undefined)
      payload.conclusion_text = act.conclusionText?.trim() || null;
    if (act.notes !== undefined) payload.notes = act.notes?.trim() || null;
    if (act.items !== undefined) payload.items = act.items.map(serializeActItemPayload);
    if (act.documentIds !== undefined) payload.document_ids = act.documentIds;

    const dto = await apiRequest<Record<string, unknown>>(`/api/incoming-control/acts/${actId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return mapActDto(dto);
  },

  async changeActStatus(
    actId: string,
    recordStatus: RecordStatus,
    version: number,
    reason?: string
  ): Promise<IncomingControlAct> {
    const dto = await apiRequest<Record<string, unknown>>(
      `/api/incoming-control/acts/${actId}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          record_status: recordStatus,
          version,
          reason: reason || null,
        }),
      }
    );
    return mapActDto(dto);
  },

  async deleteAct(actId: string): Promise<void> {
    await apiRequest(`/api/incoming-control/acts/${actId}`, { method: 'DELETE' });
  },

  // Read-only cross-module lookup for PTO / OGS / PIL / SK / VIEWER
  async listByLrvItem(lrvItemId: string): Promise<LrvLinkedIncomingControlSummary[]> {
    const raw = await apiRequest<Record<string, unknown>[]>(
      `/api/incoming-control/by-lrv/${encodeURIComponent(lrvItemId)}`
    );
    return Array.isArray(raw) ? raw.map(mapLinkedSummaryDto) : [];
  },

  async listByLrvCode(
    lrvCode: string,
    rdCode?: string
  ): Promise<LrvLinkedIncomingControlSummary[]> {
    const qs = new URLSearchParams({ lrv_code: lrvCode });
    if (rdCode) qs.set('rd_code', rdCode);
    const raw = await apiRequest<Record<string, unknown>[]>(
      `/api/incoming-control/by-lrv-code?${qs.toString()}`
    );
    return Array.isArray(raw) ? raw.map(mapLinkedSummaryDto) : [];
  },

  // Document Library & Attachments
  async listDocuments(params?: {
    facilityId?: string;
    scope?: IncomingControlDocScope;
    docType?: IncomingControlDocType;
    search?: string;
  }): Promise<IncomingControlDocumentMeta[]> {
    const qs = new URLSearchParams();
    if (params?.facilityId) qs.set('facility_id', params.facilityId);
    if (params?.scope) qs.set('scope', params.scope);
    if (params?.docType) qs.set('doc_type', params.docType);
    if (params?.search) qs.set('search', params.search);
    const raw = await apiRequest<Record<string, unknown>[]>(
      `/api/incoming-control/documents${qs.toString() ? `?${qs.toString()}` : ''}`
    );
    return Array.isArray(raw) ? raw.map(mapDocDto) : [];
  },

  async uploadDocument(params: {
    file: File;
    facilityId: string;
    scope: IncomingControlDocScope;
    docType: IncomingControlDocType;
    docNumber?: string;
    docDate?: string;
    issuer?: string;
    title?: string;
    notes?: string;
    actId?: string;
  }): Promise<IncomingControlDocumentMeta> {
    const fd = new FormData();
    fd.append('file', params.file);
    fd.append('facility_id', params.facilityId);
    fd.append('scope', params.scope);
    fd.append('doc_type', params.docType);
    if (params.docNumber) fd.append('doc_number', params.docNumber);
    if (params.docDate) fd.append('doc_date', params.docDate);
    if (params.issuer) fd.append('issuer', params.issuer);
    if (params.title) fd.append('title', params.title);
    if (params.notes) fd.append('notes', params.notes);
    if (params.actId) fd.append('act_id', params.actId);

    const dto = await apiRequest<Record<string, unknown>>('/api/incoming-control/documents', {
      method: 'POST',
      body: fd,
    });
    return mapDocDto(dto);
  },

  async fetchDocumentBlob(docId: string, download = false): Promise<{ blob: Blob; filename: string; headers: Headers }> {
    return apiDownloadBlob(
      `/api/incoming-control/documents/${encodeURIComponent(docId)}/content${
        download ? '?download=true' : ''
      }`,
      'document.pdf'
    );
  },

  async deleteDocument(docId: string): Promise<void> {
    await apiRequest(`/api/incoming-control/documents/${encodeURIComponent(docId)}`, {
      method: 'DELETE',
    });
  },

  // Commission Templates
  async listCommissions(facilityId?: string): Promise<CommissionTemplate[]> {
    const qs = facilityId ? `?facility_id=${encodeURIComponent(facilityId)}` : '';
    const raw = await apiRequest<Record<string, unknown>[]>(
      `/api/incoming-control/commissions${qs}`
    );
    return Array.isArray(raw) ? raw.map(mapCommissionTemplateDto) : [];
  },

  async createCommission(payload: {
    facilityId: string;
    name: string;
    isDefault: boolean;
    members: CommissionMember[];
  }): Promise<CommissionTemplate> {
    const dto = await apiRequest<Record<string, unknown>>('/api/incoming-control/commissions', {
      method: 'POST',
      body: JSON.stringify({
        facility_id: payload.facilityId,
        name: payload.name,
        is_default: payload.isDefault,
        members: payload.members,
      }),
    });
    return mapCommissionTemplateDto(dto);
  },

  async updateCommission(
    id: string,
    payload: {
      name?: string;
      isDefault?: boolean;
      members?: CommissionMember[];
    }
  ): Promise<CommissionTemplate> {
    const dto = await apiRequest<Record<string, unknown>>(
      `/api/incoming-control/commissions/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          ...(payload.name !== undefined ? { name: payload.name } : {}),
          ...(payload.isDefault !== undefined ? { is_default: payload.isDefault } : {}),
          ...(payload.members !== undefined ? { members: payload.members } : {}),
        }),
      }
    );
    return mapCommissionTemplateDto(dto);
  },

  async deleteCommission(id: string): Promise<void> {
    await apiRequest(`/api/incoming-control/commissions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
};
