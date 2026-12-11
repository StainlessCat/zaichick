import type {
  AuditLogEntry,
  CircuitAssignmentResult,
  CircuitTestStatus,
  ColumnTemplate,
  FacilityObject,
  FacilityOrganizationsMap,
  InspectorProfile,
  LRVItem,
  NdtLabRequest,
  ProjectLineItem,
  RecordStatus,
  ResponsibleForeman,
  SriStatus,
  TechCardDocumentMeta,
  TechCardDocumentType,
  TechCardItem,
  TestCircuit,
  TestCircuitDetail,
  WelderDocumentMeta,
  WelderDocumentType,
  WelderProfile,
  WeldingMaterialCertificate,
  WeldJoint,
} from '../types/welding';
import { apiDownloadBlob, apiRequest } from './client';
import {
  mapAuditLogDto,
  mapCircuitAssignmentResultDto,
  mapFacilityDto,
  mapFacilityOrganizationsToApi,
  mapInspectorDto,
  mapJointDto,
  mapJointPatchToUpdatePayload,
  mapJointToCreatePayload,
  mapLabRequestDto,
  mapLabRequestToCreatePayload,
  mapLabRequestToUpdatePayload,
  mapLineDto,
  mapLineToCreatePayload,
  mapLineToUpdatePayload,
  mapLrvDto,
  mapLrvToCreatePayload,
  mapLrvToUpdatePayload,
  mapMaterialDto,
  mapMaterialToPayload,
  mapResponsibleForemanDto,
  mapResponsibleForemanToPayload,
  mapTechCardDocumentDto,
  mapTechCardDto,
  mapTechCardToPayload,
  mapTemplateDto,
  mapTestCircuitDetailDto,
  mapTestCircuitDto,
  mapTestCircuitToCreatePayload,
  mapTestCircuitToUpdatePayload,
  mapWelderDocumentDto,
  mapWelderDto,
  mapWelderToPayload,
} from './mappers';
import { authApi } from './authApi';
import { exportsApi } from './exportsApi';
import { weatherApi } from './weatherApi';

export type { SessionInfoResponse } from './authApi';

interface PaginatedEnvelope<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

async function fetchAllPaginated<T>(
  path: string,
  mapper: (raw: Record<string, unknown>) => T,
  pageSize = 500
): Promise<T[]> {
  const results: T[] = [];
  let offset = 0;
  while (true) {
    const sep = path.includes('?') ? '&' : '?';
    const page = await apiRequest<PaginatedEnvelope<Record<string, unknown>>>(
      `${path}${sep}limit=${pageSize}&offset=${offset}`
    );
    const items = Array.isArray(page.items) ? page.items : [];
    for (const raw of items) {
      results.push(mapper(raw));
    }
    offset += items.length;
    if (items.length === 0 || offset >= page.total) {
      break;
    }
  }
  return results;
}

export const zaychickApi = {
  ...authApi,
  ...exportsApi,
  ...weatherApi,

  // ---------------------------------------------------------------------------
  // Facilities
  // ---------------------------------------------------------------------------
  async listFacilities(): Promise<FacilityObject[]> {
    return fetchAllPaginated('/api/facilities', mapFacilityDto, 200);
  },

  async createFacility(payload: {
    name: string;
    shortName?: string;
    fullName?: string;
    projectName?: string;
    objectFullName?: string;
    subObjectName?: string;
    organizations?: Partial<FacilityOrganizationsMap>;
    region?: string;
    address?: string;
    latitude?: number;
    longitude?: number;
    weatherStation?: string;
    weatherStationId?: string;
    weatherStationDistanceKm?: number;
    weatherStationSource?: string;
  }): Promise<FacilityObject> {
    const dto = await apiRequest<Record<string, unknown>>('/api/facilities', {
      method: 'POST',
      body: JSON.stringify({
        name: payload.name,
        short_name: payload.shortName || payload.name,
        ...(payload.fullName !== undefined ? { full_name: payload.fullName } : {}),
        ...(payload.projectName !== undefined ? { project_name: payload.projectName } : {}),
        ...(payload.objectFullName !== undefined ? { object_full_name: payload.objectFullName } : {}),
        ...(payload.subObjectName !== undefined ? { sub_object_name: payload.subObjectName } : {}),
        ...(payload.organizations !== undefined
          ? { organizations: mapFacilityOrganizationsToApi(payload.organizations) }
          : {}),
        region: payload.region || '',
        ...(payload.address !== undefined ? { address: payload.address } : {}),
        latitude: payload.latitude ?? null,
        longitude: payload.longitude ?? null,
        weather_station: payload.weatherStation ?? null,
        weather_station_id: payload.weatherStationId ?? null,
        weather_station_distance_km: payload.weatherStationDistanceKm ?? null,
        weather_station_source: payload.weatherStationSource ?? null,
      }),
    });
    return mapFacilityDto(dto);
  },

  async updateFacility(
    facilityId: string,
    payload: {
      version: number;
      name?: string;
      shortName?: string;
      fullName?: string;
      projectName?: string;
      objectFullName?: string;
      subObjectName?: string;
      organizations?: Partial<FacilityOrganizationsMap>;
      region?: string;
      address?: string;
      latitude?: number;
      longitude?: number;
      weatherStation?: string;
      weatherStationId?: string;
      weatherStationDistanceKm?: number;
      weatherStationSource?: string;
      rdCodes?: Array<{
        code: string;
        title: string;
        actualRevision?: string;
        subObjectName?: string;
        contours: string[];
      }>;
    }
  ): Promise<FacilityObject> {
    const body: Record<string, unknown> = {
      version: payload.version,
    };
    if (payload.name !== undefined) body.name = payload.name;
    if (payload.shortName !== undefined) body.short_name = payload.shortName;
    if (payload.fullName !== undefined) body.full_name = payload.fullName;
    if (payload.projectName !== undefined) body.project_name = payload.projectName;
    if (payload.objectFullName !== undefined) body.object_full_name = payload.objectFullName;
    if (payload.subObjectName !== undefined) body.sub_object_name = payload.subObjectName;
    if (payload.organizations !== undefined) {
      body.organizations = mapFacilityOrganizationsToApi(payload.organizations);
    }
    if (payload.region !== undefined) body.region = payload.region;
    if (payload.address !== undefined) body.address = payload.address;
    if (payload.latitude !== undefined) body.latitude = payload.latitude;
    if (payload.longitude !== undefined) body.longitude = payload.longitude;
    if (payload.weatherStation !== undefined) body.weather_station = payload.weatherStation;
    if (payload.weatherStationId !== undefined) body.weather_station_id = payload.weatherStationId;
    if (payload.weatherStationDistanceKm !== undefined) {
      body.weather_station_distance_km = payload.weatherStationDistanceKm;
    }
    if (payload.weatherStationSource !== undefined) {
      body.weather_station_source = payload.weatherStationSource;
    }
    if (payload.rdCodes !== undefined) {
      body.rd_codes = payload.rdCodes.map((r) => ({
        code: r.code,
        title: r.title,
        actual_revision: r.actualRevision || '',
        sub_object_name: r.subObjectName || '',
        contours: r.contours || [],
      }));
    }

    const dto = await apiRequest<Record<string, unknown>>(`/api/facilities/${facilityId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    return mapFacilityDto(dto);
  },

  async updateFacilitySvok(
    facilityId: string,
    payload: {
      version: number;
      items: Array<{
        code: string;
        previousCode?: string;
        title: string;
        actualRevision: string;
        subObjectName?: string;
      }>;
    }
  ): Promise<FacilityObject> {
    const dto = await apiRequest<Record<string, unknown>>(
      `/api/facilities/${facilityId}/svok`,
      {
        method: 'PUT',
        body: JSON.stringify({
          version: payload.version,
          items: payload.items.map((item) => ({
            code: item.code.trim(),
            previous_code: item.previousCode ? item.previousCode.trim() : null,
            title: item.title.trim(),
            actual_revision: item.actualRevision.trim(),
            sub_object_name: (item.subObjectName || '').trim(),
          })),
        }),
      }
    );
    return mapFacilityDto(dto);
  },

  async deleteFacility(facilityId: string): Promise<void> {
    await apiRequest(`/api/facilities/${facilityId}`, { method: 'DELETE' });
  },

  // ---------------------------------------------------------------------------
  // Project Lines
  // ---------------------------------------------------------------------------
  async listLines(): Promise<ProjectLineItem[]> {
    return fetchAllPaginated('/api/lines', mapLineDto, 500);
  },

  async createLine(line: ProjectLineItem, facilityId: string): Promise<ProjectLineItem> {
    const dto = await apiRequest<Record<string, unknown>>('/api/lines', {
      method: 'POST',
      body: JSON.stringify(mapLineToCreatePayload(line, facilityId)),
    });
    return mapLineDto(dto);
  },

  async updateLine(line: ProjectLineItem): Promise<ProjectLineItem> {
    const dto = await apiRequest<Record<string, unknown>>(`/api/lines/${line.id}`, {
      method: 'PATCH',
      body: JSON.stringify(mapLineToUpdatePayload(line)),
    });
    return mapLineDto(dto);
  },

  async deleteLine(lineId: string): Promise<void> {
    await apiRequest(`/api/lines/${lineId}`, { method: 'DELETE' });
  },

  async batchImportLines(
    items: Array<{ line: ProjectLineItem; facilityId: string }>,
    duplicateMode: 'skip' | 'update' | 'error' = 'skip'
  ): Promise<{
    created: ProjectLineItem[];
    updated: ProjectLineItem[];
    skipped: string[];
    errors: string[];
  }> {
    const res = await apiRequest<{
      created?: Record<string, unknown>[];
      updated?: Record<string, unknown>[];
      skipped?: string[];
      errors?: string[];
    }>('/api/lines/batch', {
      method: 'POST',
      body: JSON.stringify({
        items: items.map((entry) =>
          mapLineToCreatePayload(entry.line, entry.facilityId)
        ),
        duplicate_mode: duplicateMode,
      }),
    });
    return {
      created: (res.created || []).map(mapLineDto),
      updated: (res.updated || []).map(mapLineDto),
      skipped: res.skipped || [],
      errors: res.errors || [],
    };
  },

  async batchUpdateLines(
    lines: ProjectLineItem[],
    cascadeJoints = true
  ): Promise<{ items: ProjectLineItem[]; updatedJointsCount: number }> {
    const res = await apiRequest<{
      items?: Record<string, unknown>[];
      updated_joints_count?: number;
    }>('/api/lines/batch', {
      method: 'PATCH',
      body: JSON.stringify({
        items: lines.map((line) => ({
          id: line.id,
          ...mapLineToUpdatePayload(line),
        })),
        cascade_joints: cascadeJoints,
      }),
    });
    return {
      items: (res.items || []).map(mapLineDto),
      updatedJointsCount: Number(res.updated_joints_count ?? 0),
    };
  },

  async batchDeleteLines(lineIds: string[]): Promise<string[]> {
    const res = await apiRequest<{ deleted_ids?: string[] }>(
      '/api/lines/batch-delete',
      {
        method: 'POST',
        body: JSON.stringify({ ids: lineIds }),
      }
    );
    return res.deleted_ids || [];
  },

  async changeLineStatus(
    lineId: string,
    recordStatus: RecordStatus,
    version: number,
    reason?: string
  ): Promise<ProjectLineItem> {
    const dto = await apiRequest<Record<string, unknown>>(`/api/lines/${lineId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({
        record_status: recordStatus,
        version,
        reason: reason || null,
      }),
    });
    return mapLineDto(dto);
  },

  // ---------------------------------------------------------------------------
  // Weld Joints (Granular REST + OCC + Server Validation)
  // ---------------------------------------------------------------------------
  async listJointsPage(params?: {
    objectName?: string;
    rdCode?: string;
    search?: string;
    dateFrom?: string;
    dateTo?: string;
    onlyActiveRepairs?: boolean;
    limit?: number;
    offset?: number;
  }): Promise<{ items: WeldJoint[]; total: number; limit: number; offset: number }> {
    const q = new URLSearchParams();
    q.set('limit', String(params?.limit ?? 200));
    q.set('offset', String(params?.offset ?? 0));
    if (params?.objectName && params.objectName !== 'ALL') {
      q.set('object_name', params.objectName);
    }
    if (params?.rdCode && params.rdCode !== 'ALL') {
      q.set('rd_code', params.rdCode);
    }
    if (params?.search && params.search.trim()) {
      q.set('search', params.search.trim());
    }
    if (params?.dateFrom) {
      q.set('date_from', params.dateFrom);
    }
    if (params?.dateTo) {
      q.set('date_to', params.dateTo);
    }
    if (params?.onlyActiveRepairs) {
      q.set('only_active_repairs', 'true');
    }
    const res = await apiRequest<{
      items: Record<string, unknown>[];
      total: number;
      limit: number;
      offset: number;
    }>(`/api/joints?${q.toString()}`);
    return {
      items: (res.items || []).map(mapJointDto),
      total: res.total ?? 0,
      limit: res.limit ?? (params?.limit ?? 200),
      offset: res.offset ?? (params?.offset ?? 0),
    };
  },

  async listJoints(): Promise<WeldJoint[]> {
    return fetchAllPaginated('/api/joints', mapJointDto, 500);
  },

  async getJoint(jointId: string): Promise<WeldJoint> {
    const dto = await apiRequest<Record<string, unknown>>(`/api/joints/${jointId}`);
    return mapJointDto(dto);
  },

  async createJoint(joint: WeldJoint, lineId: string): Promise<WeldJoint> {
    const dto = await apiRequest<Record<string, unknown>>('/api/joints', {
      method: 'POST',
      body: JSON.stringify(mapJointToCreatePayload(joint, lineId)),
    });
    return mapJointDto(dto);
  },

  async updateJoint(
    jointId: string,
    patch: Partial<WeldJoint>,
    version: number
  ): Promise<WeldJoint> {
    const dto = await apiRequest<Record<string, unknown>>(`/api/joints/${jointId}`, {
      method: 'PATCH',
      body: JSON.stringify(mapJointPatchToUpdatePayload(patch, version)),
    });
    return mapJointDto(dto);
  },

  async bulkUpdateJoints(
    items: { id: string; patch: Partial<WeldJoint>; version: number }[]
  ): Promise<WeldJoint[]> {
    const dtos = await apiRequest<Record<string, unknown>[]>('/api/joints/bulk-update', {
      method: 'POST',
      body: JSON.stringify({
        items: items.map((it) => ({
          id: it.id,
          ...mapJointPatchToUpdatePayload(it.patch, it.version),
        })),
      }),
    });
    return dtos.map(mapJointDto);
  },

  async deleteJoint(jointId: string): Promise<void> {
    await apiRequest(`/api/joints/${jointId}`, { method: 'DELETE' });
  },

  async changeJointStatus(
    jointId: string,
    recordStatus: RecordStatus,
    version: number,
    reason?: string
  ): Promise<WeldJoint> {
    const dto = await apiRequest<Record<string, unknown>>(`/api/joints/${jointId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({
        record_status: recordStatus,
        version,
        reason: reason || null,
      }),
    });
    return mapJointDto(dto);
  },

  // ---------------------------------------------------------------------------
  // LRV Catalog
  // ---------------------------------------------------------------------------
  async listLrv(): Promise<LRVItem[]> {
    return fetchAllPaginated('/api/lrv', mapLrvDto, 500);
  },

  async createLrv(item: LRVItem, facilityId: string): Promise<LRVItem> {
    const dto = await apiRequest<Record<string, unknown>>('/api/lrv', {
      method: 'POST',
      body: JSON.stringify(mapLrvToCreatePayload(item, facilityId)),
    });
    return mapLrvDto(dto);
  },

  async updateLrv(item: LRVItem): Promise<LRVItem> {
    const dto = await apiRequest<Record<string, unknown>>(`/api/lrv/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify(mapLrvToUpdatePayload(item)),
    });
    return mapLrvDto(dto);
  },

  async updateLrvBatches(
    itemId: string,
    version: number,
    batches: NonNullable<LRVItem['batches']>
  ): Promise<LRVItem> {
    const dto = await apiRequest<Record<string, unknown>>(`/api/lrv/${itemId}/batches`, {
      method: 'PATCH',
      body: JSON.stringify({
        version,
        batches,
      }),
    });
    return mapLrvDto(dto);
  },

  async supersedeLrv(
    itemId: string,
    version: number,
    replacementLetter: string,
    replacementDate?: string
  ): Promise<LRVItem> {
    const dto = await apiRequest<Record<string, unknown>>(`/api/lrv/${itemId}/supersede`, {
      method: 'POST',
      body: JSON.stringify({
        version,
        replacement_letter: replacementLetter,
        replacement_date: replacementDate || null,
      }),
    });
    return mapLrvDto(dto);
  },

  async deleteLrv(itemId: string): Promise<void> {
    await apiRequest(`/api/lrv/${itemId}`, { method: 'DELETE' });
  },

  async changeLrvStatus(
    itemId: string,
    recordStatus: RecordStatus,
    version: number,
    reason?: string
  ): Promise<LRVItem> {
    const dto = await apiRequest<Record<string, unknown>>(`/api/lrv/${itemId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({
        record_status: recordStatus,
        version,
        reason: reason || null,
      }),
    });
    return mapLrvDto(dto);
  },

  // ---------------------------------------------------------------------------
  // Welding Tech (NAKS Welders, WPS TechCards, Materials, Inspectors)
  // ---------------------------------------------------------------------------
  async listWelders(): Promise<WelderProfile[]> {
    return fetchAllPaginated('/api/naks/welders', mapWelderDto, 500);
  },

  async createWelder(w: WelderProfile): Promise<WelderProfile> {
    const dto = await apiRequest<Record<string, unknown>>('/api/naks/welders', {
      method: 'POST',
      body: JSON.stringify(mapWelderToPayload(w, false)),
    });
    return mapWelderDto(dto);
  },

  async updateWelder(w: WelderProfile): Promise<WelderProfile> {
    const dto = await apiRequest<Record<string, unknown>>(`/api/naks/welders/${w.id}`, {
      method: 'PATCH',
      body: JSON.stringify(mapWelderToPayload(w, true)),
    });
    return mapWelderDto(dto);
  },

  async deleteWelder(welderId: string): Promise<void> {
    await apiRequest(`/api/naks/welders/${welderId}`, { method: 'DELETE' });
  },

  async listWelderDocuments(
    welderId: string,
    filters?: { docType?: WelderDocumentType; documentRef?: string }
  ): Promise<WelderDocumentMeta[]> {
    const params = new URLSearchParams();
    if (filters?.docType) params.set('doc_type', filters.docType);
    if (filters?.documentRef) params.set('document_ref', filters.documentRef);
    const qs = params.toString();
    const rows = await apiRequest<Record<string, unknown>[]>(
      `/api/naks/welders/${encodeURIComponent(welderId)}/documents${qs ? `?${qs}` : ''}`
    );
    return Array.isArray(rows) ? rows.map(mapWelderDocumentDto) : [];
  },

  async uploadWelderDocument(
    welderId: string,
    payload: {
      file: File;
      docType: WelderDocumentType;
      documentRef?: string;
      title?: string;
      notes?: string;
    }
  ): Promise<WelderDocumentMeta> {
    const form = new FormData();
    form.append('file', payload.file);
    form.append('doc_type', payload.docType);
    if (payload.documentRef?.trim()) {
      form.append('document_ref', payload.documentRef.trim());
    }
    if (payload.title?.trim()) {
      form.append('title', payload.title.trim());
    }
    if (payload.notes?.trim()) {
      form.append('notes', payload.notes.trim());
    }
    const dto = await apiRequest<Record<string, unknown>>(
      `/api/naks/welders/${encodeURIComponent(welderId)}/documents`,
      {
        method: 'POST',
        body: form,
      }
    );
    return mapWelderDocumentDto(dto);
  },

  async fetchWelderDocumentBlob(
    docId: string,
    fallbackFilename: string,
    download = false
  ): Promise<{ blob: Blob; filename: string; headers: Headers }> {
    const qs = download ? '?download=true' : '';
    return apiDownloadBlob(
      `/api/naks/documents/${encodeURIComponent(docId)}/content${qs}`,
      fallbackFilename
    );
  },

  async deleteWelderDocument(docId: string): Promise<void> {
    await apiRequest(`/api/naks/documents/${encodeURIComponent(docId)}`, {
      method: 'DELETE',
    });
  },

  async listTechCards(): Promise<TechCardItem[]> {
    return fetchAllPaginated('/api/wps', mapTechCardDto, 500);
  },

  async createTechCard(tc: TechCardItem): Promise<TechCardItem> {
    const dto = await apiRequest<Record<string, unknown>>('/api/wps', {
      method: 'POST',
      body: JSON.stringify(mapTechCardToPayload(tc, false)),
    });
    return mapTechCardDto(dto);
  },

  async updateTechCard(tc: TechCardItem): Promise<TechCardItem> {
    const dto = await apiRequest<Record<string, unknown>>(`/api/wps/${tc.id}`, {
      method: 'PATCH',
      body: JSON.stringify(mapTechCardToPayload(tc, true)),
    });
    return mapTechCardDto(dto);
  },

  async deleteTechCard(techCardId: string): Promise<void> {
    await apiRequest(`/api/wps/${techCardId}`, { method: 'DELETE' });
  },

  async changeTechCardStatus(
    techCardId: string,
    recordStatus: RecordStatus,
    version: number,
    reason?: string
  ): Promise<TechCardItem> {
    const dto = await apiRequest<Record<string, unknown>>(`/api/wps/${techCardId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({
        record_status: recordStatus,
        version,
        reason: reason || null,
      }),
    });
    return mapTechCardDto(dto);
  },

  async listTechCardDocuments(
    techCardId: string,
    params?: { docType?: TechCardDocumentType }
  ): Promise<TechCardDocumentMeta[]> {
    const query = new URLSearchParams();
    if (params?.docType) query.set('doc_type', params.docType);
    const qs = query.toString() ? `?${query.toString()}` : '';
    const rows = await apiRequest<Record<string, unknown>[]>(
      `/api/wps/${encodeURIComponent(techCardId)}/documents${qs}`
    );
    return rows.map(mapTechCardDocumentDto);
  },

  async uploadTechCardDocument(
    techCardId: string,
    payload: {
      file: File;
      docType: TechCardDocumentType;
      title?: string;
      notes?: string;
    }
  ): Promise<TechCardDocumentMeta> {
    const formData = new FormData();
    formData.append('file', payload.file);
    formData.append('doc_type', payload.docType);
    if (payload.title && payload.title.trim()) {
      formData.append('title', payload.title.trim());
    }
    if (payload.notes && payload.notes.trim()) {
      formData.append('notes', payload.notes.trim());
    }
    const dto = await apiRequest<Record<string, unknown>>(
      `/api/wps/${encodeURIComponent(techCardId)}/documents`,
      {
        method: 'POST',
        body: formData,
      }
    );
    return mapTechCardDocumentDto(dto);
  },

  async fetchTechCardDocumentBlob(
    docId: string,
    fallbackFilename: string,
    download = false
  ): Promise<{ blob: Blob; filename: string; headers: Headers }> {
    const qs = download ? '?download=true' : '';
    return apiDownloadBlob(
      `/api/wps/documents/${encodeURIComponent(docId)}/content${qs}`,
      fallbackFilename
    );
  },

  async deleteTechCardDocument(docId: string): Promise<void> {
    await apiRequest(`/api/wps/documents/${encodeURIComponent(docId)}`, {
      method: 'DELETE',
    });
  },

  async listMaterials(): Promise<WeldingMaterialCertificate[]> {
    return fetchAllPaginated('/api/naks/materials', mapMaterialDto, 500);
  },

  async createMaterial(m: WeldingMaterialCertificate): Promise<WeldingMaterialCertificate> {
    const dto = await apiRequest<Record<string, unknown>>('/api/naks/materials', {
      method: 'POST',
      body: JSON.stringify(mapMaterialToPayload(m, false)),
    });
    return mapMaterialDto(dto);
  },

  async updateMaterial(m: WeldingMaterialCertificate): Promise<WeldingMaterialCertificate> {
    const dto = await apiRequest<Record<string, unknown>>(`/api/naks/materials/${m.id}`, {
      method: 'PATCH',
      body: JSON.stringify(mapMaterialToPayload(m, true)),
    });
    return mapMaterialDto(dto);
  },

  async deleteMaterial(materialId: string): Promise<void> {
    await apiRequest(`/api/naks/materials/${materialId}`, { method: 'DELETE' });
  },

  async listInspectors(): Promise<InspectorProfile[]> {
    const rows = await apiRequest<Record<string, unknown>[]>('/api/naks/inspectors');
    return rows.map(mapInspectorDto);
  },

  async listResponsibleForemen(): Promise<ResponsibleForeman[]> {
    return fetchAllPaginated('/api/responsible-foremen', mapResponsibleForemanDto, 500);
  },

  async createResponsibleForeman(f: ResponsibleForeman): Promise<ResponsibleForeman> {
    const dto = await apiRequest<Record<string, unknown>>('/api/responsible-foremen', {
      method: 'POST',
      body: JSON.stringify(mapResponsibleForemanToPayload(f, false)),
    });
    return mapResponsibleForemanDto(dto);
  },

  async updateResponsibleForeman(f: ResponsibleForeman): Promise<ResponsibleForeman> {
    const dto = await apiRequest<Record<string, unknown>>(`/api/responsible-foremen/${f.id}`, {
      method: 'PATCH',
      body: JSON.stringify(mapResponsibleForemanToPayload(f, true)),
    });
    return mapResponsibleForemanDto(dto);
  },

  async deleteResponsibleForeman(foremanId: string): Promise<void> {
    await apiRequest(`/api/responsible-foremen/${foremanId}`, { method: 'DELETE' });
  },

  // ---------------------------------------------------------------------------
  // Column Templates & Audit Logs
  // ---------------------------------------------------------------------------
  async listTemplates(): Promise<ColumnTemplate[]> {
    const rows = await apiRequest<Record<string, unknown>[]>('/api/templates');
    return rows.map(mapTemplateDto);
  },

  async createTemplate(tpl: ColumnTemplate): Promise<ColumnTemplate> {
    const dto = await apiRequest<Record<string, unknown>>('/api/templates', {
      method: 'POST',
      body: JSON.stringify({
        id: tpl.id,
        name: tpl.name,
        description: tpl.description,
        is_system: Boolean(tpl.isSystem),
        column_order: tpl.columnOrder,
        visible_columns: tpl.visibleColumns,
        custom_widths: tpl.customWidths || null,
      }),
    });
    return mapTemplateDto(dto);
  },

  async deleteTemplate(templateId: string): Promise<void> {
    await apiRequest(`/api/templates/${templateId}`, { method: 'DELETE' });
  },

  async listAuditLogsPage(
    page = 1,
    pageSize = 50,
    filters?: { search?: string }
  ): Promise<{ items: AuditLogEntry[]; total: number; page: number; pageSize: number }> {
    const params = new URLSearchParams({
      page: String(page),
      page_size: String(pageSize),
    });
    if (filters?.search && filters.search.trim()) {
      params.set('search', filters.search.trim());
    }
    const res = await apiRequest<{
      items: Record<string, unknown>[];
      total: number;
      page: number;
      page_size: number;
    }>(`/api/audit-logs?${params.toString()}`);
    return {
      items: (res.items || []).map(mapAuditLogDto),
      total: res.total ?? 0,
      page: res.page ?? page,
      pageSize: res.page_size ?? pageSize,
    };
  },

  async listAuditLogs(page = 1, pageSize = 150): Promise<AuditLogEntry[]> {
    const res = await zaychickApi.listAuditLogsPage(page, pageSize);
    return res.items;
  },

  // ---------------------------------------------------------------------------
  // NDT Laboratory Requests (REST + OCC + SSE)
  // ---------------------------------------------------------------------------
  async listLabRequests(filters?: {
    status?: string;
    objectName?: string;
    rdCode?: string;
    uniqueLineId?: string;
  }): Promise<NdtLabRequest[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.objectName) params.set('object_name', filters.objectName);
    if (filters?.rdCode) params.set('rd_code', filters.rdCode);
    if (filters?.uniqueLineId) params.set('unique_line_id', filters.uniqueLineId);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return fetchAllPaginated(`/api/lab-requests${qs}`, mapLabRequestDto, 500);
  },

  async getLabRequest(requestId: string): Promise<NdtLabRequest> {
    const dto = await apiRequest<Record<string, unknown>>(`/api/lab-requests/${requestId}`);
    return mapLabRequestDto(dto);
  },

  async createLabRequest(req: NdtLabRequest): Promise<NdtLabRequest> {
    const dto = await apiRequest<Record<string, unknown>>('/api/lab-requests', {
      method: 'POST',
      body: JSON.stringify(mapLabRequestToCreatePayload(req)),
    });
    return mapLabRequestDto(dto);
  },

  async updateLabRequest(
    requestId: string,
    patch: Partial<NdtLabRequest>,
    expectedVersion?: number
  ): Promise<NdtLabRequest> {
    const qs = expectedVersion !== undefined ? `?version=${expectedVersion}` : '';
    const dto = await apiRequest<Record<string, unknown>>(`/api/lab-requests/${requestId}${qs}`, {
      method: 'PATCH',
      body: JSON.stringify(mapLabRequestToUpdatePayload(patch)),
    });
    return mapLabRequestDto(dto);
  },

  async deleteLabRequest(requestId: string): Promise<void> {
    await apiRequest(`/api/lab-requests/${requestId}`, { method: 'DELETE' });
  },

  async changeLabRequestStatus(
    requestId: string,
    recordStatus: RecordStatus,
    version: number,
    reason?: string
  ): Promise<NdtLabRequest> {
    const dto = await apiRequest<Record<string, unknown>>(`/api/lab-requests/${requestId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({
        record_status: recordStatus,
        version,
        reason: reason || null,
      }),
    });
    return mapLabRequestDto(dto);
  },

  // ---------------------------------------------------------------------------
  // Test Circuits (Испытательные контуры: CRUD + привязка линий/стыков + СРИ)
  // ---------------------------------------------------------------------------
  async listTestCircuits(filters?: {
    facilityId?: string;
    objectName?: string;
    testStatus?: CircuitTestStatus;
    sriStatus?: SriStatus;
    search?: string;
  }): Promise<TestCircuit[]> {
    const params = new URLSearchParams();
    if (filters?.facilityId) params.set('facility_id', filters.facilityId);
    if (filters?.objectName && filters.objectName !== 'ALL') {
      params.set('object_name', filters.objectName);
    }
    if (filters?.testStatus) params.set('test_status', filters.testStatus);
    if (filters?.sriStatus) params.set('sri_status', filters.sriStatus);
    if (filters?.search) params.set('search', filters.search);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const rows = await apiRequest<Record<string, unknown>[]>(`/api/test-circuits${qs}`);
    return (Array.isArray(rows) ? rows : []).map(mapTestCircuitDto);
  },

  async getTestCircuit(circuitId: string): Promise<TestCircuitDetail> {
    const dto = await apiRequest<Record<string, unknown>>(`/api/test-circuits/${circuitId}`);
    return mapTestCircuitDetailDto(dto);
  },

  async createTestCircuit(payload: {
    facilityId?: string | null;
    objectName?: string | null;
    name: string;
    sriName?: string | null;
    sriStatus?: SriStatus;
    plannedDate?: string | null;
    actNumber?: string | null;
    actualTestDate?: string | null;
  }): Promise<TestCircuit> {
    const dto = await apiRequest<Record<string, unknown>>('/api/test-circuits', {
      method: 'POST',
      body: JSON.stringify(mapTestCircuitToCreatePayload(payload)),
    });
    return mapTestCircuitDto(dto);
  },

  async updateTestCircuit(
    circuitId: string,
    payload: {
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
    }
  ): Promise<TestCircuitDetail> {
    const dto = await apiRequest<Record<string, unknown>>(`/api/test-circuits/${circuitId}`, {
      method: 'PATCH',
      body: JSON.stringify(mapTestCircuitToUpdatePayload(payload)),
    });
    return mapTestCircuitDetailDto(dto);
  },

  async changeTestCircuitStatus(
    circuitId: string,
    recordStatus: RecordStatus,
    version: number,
    reason?: string
  ): Promise<TestCircuitDetail> {
    const dto = await apiRequest<Record<string, unknown>>(
      `/api/test-circuits/${circuitId}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          record_status: recordStatus,
          version,
          reason: reason || null,
        }),
      }
    );
    return mapTestCircuitDetailDto(dto);
  },

  async deleteTestCircuit(circuitId: string, version?: number): Promise<void> {
    const qs = version !== undefined ? `?version=${version}` : '';
    await apiRequest(`/api/test-circuits/${circuitId}${qs}`, { method: 'DELETE' });
  },

  async assignLinesToCircuit(
    circuitId: string,
    lineIds: string[],
    overwriteExisting = false
  ): Promise<CircuitAssignmentResult> {
    const dto = await apiRequest<Record<string, unknown>>(
      `/api/test-circuits/${circuitId}/assign-lines`,
      {
        method: 'POST',
        body: JSON.stringify({
          line_ids: lineIds,
          overwrite_existing: overwriteExisting,
        }),
      }
    );
    return mapCircuitAssignmentResultDto(dto);
  },

  async assignJointsToCircuit(
    circuitId: string,
    jointIds: string[],
    overwriteExisting = false
  ): Promise<CircuitAssignmentResult> {
    const dto = await apiRequest<Record<string, unknown>>(
      `/api/test-circuits/${circuitId}/assign-joints`,
      {
        method: 'POST',
        body: JSON.stringify({
          joint_ids: jointIds,
          overwrite_existing: overwriteExisting,
        }),
      }
    );
    return mapCircuitAssignmentResultDto(dto);
  },

  async unassignJointsFromCircuit(
    circuitId: string,
    jointIds: string[]
  ): Promise<CircuitAssignmentResult> {
    const dto = await apiRequest<Record<string, unknown>>(
      `/api/test-circuits/${circuitId}/unassign-joints`,
      {
        method: 'POST',
        body: JSON.stringify({
          joint_ids: jointIds,
        }),
      }
    );
    return mapCircuitAssignmentResultDto(dto);
  },
};

