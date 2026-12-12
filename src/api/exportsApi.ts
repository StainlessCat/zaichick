import type {
  JournalStandard,
  ReadinessGroupCondition,
  ReadinessSummaryRow,
  ReadinessTestAllowanceStatus,
} from '../types/welding';
import {
  apiDownloadBlob,
  apiRequest,
  apiUploadSpreadsheet,
} from './client';

export const exportsApi = {
  // ---------------------------------------------------------------------------
  // Server-Side Excel Exports, Reports & Imports (openpyxl)
  // ---------------------------------------------------------------------------
  async downloadJournalXlsx(params: {
    standard: JournalStandard;
    rdCode?: string;
    uniqueLineId?: string;
    facilityId?: string;
    dateFrom?: string;
    dateTo?: string;
    strict?: boolean;
    draftLabel?: string;
    journalNumber?: string;
    customerName?: string;
    contractorName?: string;
    responsibleKeeper?: string;
  }) {
    const q = new URLSearchParams({ standard: params.standard });
    if (params.rdCode && params.rdCode !== 'ALL') q.set('rd_code', params.rdCode);
    if (params.uniqueLineId && params.uniqueLineId !== 'ALL') {
      q.set('unique_line_id', params.uniqueLineId);
    }
    if (params.facilityId) q.set('facility_id', params.facilityId);
    if (params.dateFrom) q.set('date_from', params.dateFrom);
    if (params.dateTo) q.set('date_to', params.dateTo);
    if (params.strict) q.set('strict', 'true');
    if (params.draftLabel) q.set('draft_label', params.draftLabel);
    if (params.journalNumber) q.set('journal_number', params.journalNumber);
    if (params.customerName) q.set('customer_name', params.customerName);
    if (params.contractorName) q.set('contractor_name', params.contractorName);
    if (params.responsibleKeeper) q.set('responsible_keeper', params.responsibleKeeper);
    return apiDownloadBlob(
      `/api/exports/journal.xlsx?${q.toString()}`,
      `welding_journal_${params.standard === 'ГОСТ 32569-2013' ? 'GOST_32569' : 'STO_GAZPROM'}.xlsx`
    );
  },

  async getReadinessReport(params: {
    condition: ReadinessGroupCondition;
    rdCode?: string;
    facilityId?: string;
    dateFrom?: string;
    dateTo?: string;
    signal?: AbortSignal;
  }): Promise<ReadinessSummaryRow[]> {
    const q = new URLSearchParams({ condition: params.condition });
    if (params.rdCode && params.rdCode !== 'ALL') q.set('rd_code', params.rdCode);
    if (params.facilityId) q.set('facility_id', params.facilityId);
    if (params.dateFrom) q.set('date_from', params.dateFrom);
    if (params.dateTo) q.set('date_to', params.dateTo);
    const raw = await apiRequest<Array<Record<string, unknown>>>(
      `/api/reports/readiness?${q.toString()}`,
      { signal: params.signal }
    );
    return (Array.isArray(raw) ? raw : []).map((r) => ({
      groupKey: String(r.group_key ?? ''),
      subLabel: String(r.sub_label ?? ''),
      totalJoints: Number(r.total_joints ?? 0),
      supplementaryJoints: Number(r.supplementary_joints ?? 0),
      weldedCount: Number(r.welded_count ?? 0),
      vikPassedCount: Number(r.vik_passed_count ?? 0),
      ndtPassedCount: Number(r.ndt_passed_count ?? 0),
      ndtNotRequiredCount: Number(r.ndt_not_required_count ?? 0),
      dupNdtPassedCount: Number(r.dup_ndt_passed_count ?? 0),
      repairCount: Number(r.repair_count ?? 0),
      fullyCompletedCount: Number(r.fully_completed_count ?? 0),
      weldingPct: Number(r.welding_pct ?? 0),
      readinessPct: Number(r.readiness_pct ?? 0),
      totalEquivDiameterMm: Number(r.total_equiv_diameter_mm ?? 0),
      totalNominalInches: Number(r.total_nominal_inches ?? 0),
      totalEquivInches: Number(r.total_equiv_inches ?? 0),
      weldedEquivInches: Number(r.welded_equiv_inches ?? 0),
      equivWeldingPct: Number(r.equiv_welding_pct ?? 0),
      totalLinesCount: Number(r.total_lines_count ?? 0),
      signedIdLinesCount: Number(r.signed_id_lines_count ?? 0),
      idReadinessPct: Number(r.id_readiness_pct ?? 0),
      lineIdStatus:
        r.line_id_status === 'SIGNED' || r.line_id_status === 'IN_WORK'
          ? r.line_id_status
          : null,
      testAllowanceStatus:
        typeof r.test_allowance_status === 'string'
          ? (r.test_allowance_status as ReadinessTestAllowanceStatus)
          : null,
    }));
  },

  async downloadReadinessXlsx(params: {
    condition: ReadinessGroupCondition;
    rdCode?: string;
    facilityId?: string;
    dateFrom?: string;
    dateTo?: string;
  }) {
    const q = new URLSearchParams({ condition: params.condition });
    if (params.rdCode && params.rdCode !== 'ALL') q.set('rd_code', params.rdCode);
    if (params.facilityId) q.set('facility_id', params.facilityId);
    if (params.dateFrom) q.set('date_from', params.dateFrom);
    if (params.dateTo) q.set('date_to', params.dateTo);
    return apiDownloadBlob(
      `/api/exports/readiness.xlsx?${q.toString()}`,
      'readiness_and_ndt_quotas.xlsx'
    );
  },

  async downloadJointsXlsx(params?: {
    uniqueLineId?: string;
    rdCode?: string;
    facilityId?: string;
  }) {
    const q = new URLSearchParams();
    if (params?.uniqueLineId && params.uniqueLineId !== 'ALL') {
      q.set('unique_line_id', params.uniqueLineId);
    }
    if (params?.rdCode && params.rdCode !== 'ALL') q.set('rd_code', params.rdCode);
    if (params?.facilityId) q.set('facility_id', params.facilityId);
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return apiDownloadBlob(`/api/exports/joints.xlsx${suffix}`, 'weld_joints_registry.xlsx');
  },

  async downloadLaboratoryXlsx(params?: {
    objectName?: string;
    rdCode?: string;
    searchQuery?: string;
  }) {
    const q = new URLSearchParams();
    if (params?.objectName && params.objectName !== 'ALL') {
      q.set('object_name', params.objectName);
    }
    if (params?.rdCode && params.rdCode !== 'ALL') {
      q.set('rd_code', params.rdCode);
    }
    if (params?.searchQuery && params.searchQuery.trim()) {
      q.set('search_query', params.searchQuery.trim());
    }
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return apiDownloadBlob(`/api/exports/laboratory.xlsx${suffix}`, 'ZAYCHICK_Laboratory_NK.xlsx');
  },

  async downloadJointsTemplateXlsx(rdCode?: string, lineNumber?: string) {
    const q = new URLSearchParams();
    if (rdCode) q.set('rd_code', rdCode);
    if (lineNumber) q.set('line_number', lineNumber);
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return apiDownloadBlob(
      `/api/exports/joints-template.xlsx${suffix}`,
      'ZAYCHICK_Shablon_Import_Stykov.xlsx'
    );
  },

  async downloadLineListXlsx(isTemplate = false, rdCode?: string) {
    const q = new URLSearchParams();
    if (isTemplate) q.set('template', 'true');
    if (rdCode && rdCode !== 'ALL') q.set('rd_code', rdCode);
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return apiDownloadBlob(
      `/api/exports/linelist.xlsx${suffix}`,
      isTemplate ? 'ZAYCHICK_Shablon_LineList.xlsx' : 'ZAYCHICK_Project_LineList.xlsx'
    );
  },

  async downloadLrvXlsx(isTemplate = false, rdCode?: string) {
    const q = new URLSearchParams();
    if (isTemplate) q.set('template', 'true');
    if (rdCode && rdCode !== 'ALL') q.set('rd_code', rdCode);
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return apiDownloadBlob(
      `/api/exports/lrv.xlsx${suffix}`,
      isTemplate ? 'ZAYCHICK_Shablon_LRV.xlsx' : 'ZAYCHICK_Katalog_LRV.xlsx'
    );
  },

  async parseSpreadsheet(file: File): Promise<Record<string, unknown>[]> {
    return apiUploadSpreadsheet(file);
  },

  async parseSpreadsheetWorkbook(file: File) {
    const { apiUploadSpreadsheetWorkbook } = await import('./client');
    return apiUploadSpreadsheetWorkbook(file);
  },

  async exportFullBackup(
    comment?: string
  ): Promise<import('../components/BackupAndResetModal').FullSystemBackupPayload> {
    const q = new URLSearchParams();
    if (comment && comment.trim()) {
      q.set('comment', comment.trim());
    }
    const qs = q.toString() ? `?${q.toString()}` : '';
    return apiRequest(`/api/imports/export-backup${qs}`);
  },

  async restoreFullBackup(
    payload: Record<string, unknown>
  ): Promise<{ status: string; report?: Record<string, unknown> }> {
    return apiRequest('/api/imports/restore-backup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
