import React from 'react';
import {
  Edit3,
  ExternalLink,
  Lock,
  Paperclip,
  RotateCcw,
  Trash2,
  Users,
} from 'lucide-react';
import { WelderDocumentType, WelderProfile } from '../../types/welding';
import {
  checkWorkConfirmationStatus,
  formatAdmissionSheetScopeSummary,
  formatDateDDMMYY,
  formatDateDDMMYYYY,
  formatOpoGroups,
  getWelderDocumentsForAdmissionSheet,
  getWelderDocumentsForNaksCert,
  NaksCertStatusInfo,
  sanitizeSafeHttpUrl,
} from '../../utils/weldingLogic';
import { TableColumnFilterHeader } from '../TableColumnFilterPopover';
import { ColumnResizeHandle } from '../../utils/useResizableColumns';

export interface WeldersTableProps {
  weldersTotalCount: number;
  preFilteredWelders: WelderProfile[];
  filteredWelders: WelderProfile[];
  personalWelders: WelderProfile[];
  usageCounts?: Map<string, number>;
  welderGetters: Record<string, (w: WelderProfile) => string>;
  welderFilters: Record<string, string[]>;
  onApplyWelderFilter: (colKey: string, vals: string[] | undefined) => void;
  welderSort: { key: string; direction: 'asc' | 'desc' } | null;
  onSetWelderSort: (sort: { key: string; direction: 'asc' | 'desc' }) => void;
  getWelderColWidth: (key: string) => number;
  onWelderResizeStart: (e: React.PointerEvent, colKey: string, currentWidth: number) => void;
  onWelderAutoFit: (colKey: string, defaultWidth: number) => void;
  hasCustomWelderWidths: boolean;
  onResetWelderWidths: () => void;
  canEdit: boolean;
  currentUserRoleLabel: string;
  confirmDeleteWelderStamp: string | null;
  setConfirmDeleteWelderStamp: React.Dispatch<React.SetStateAction<string | null>>;
  isSaving: boolean;
  onDeleteWelder?: (stamp: string) => Promise<{ ok: boolean; error?: string } | void> | void;
  onOpenWelderModal: (item: WelderProfile, isBrigade: boolean) => void;
  onOpenDocumentsModal: (
    welder: WelderProfile,
    options?: {
      docType?: WelderDocumentType;
      documentRef?: string;
      filter?: 'ALL' | WelderDocumentType;
    }
  ) => void;
  onResetAllFilters: () => void;
  getEffectiveWelderCertStatus: (w: WelderProfile) => NaksCertStatusInfo;
  onSetIsSaving: React.Dispatch<React.SetStateAction<boolean>>;
}

export const WeldersTable: React.FC<WeldersTableProps> = ({
  weldersTotalCount,
  preFilteredWelders,
  filteredWelders,
  personalWelders,
  usageCounts,
  welderGetters,
  welderFilters,
  onApplyWelderFilter: handleApplyWelderFilter,
  welderSort,
  onSetWelderSort: setWelderSort,
  getWelderColWidth,
  onWelderResizeStart: handleWelderResizeStart,
  onWelderAutoFit: handleWelderAutoFit,
  hasCustomWelderWidths,
  onResetWelderWidths: handleResetWelderWidths,
  canEdit,
  currentUserRoleLabel,
  confirmDeleteWelderStamp,
  setConfirmDeleteWelderStamp,
  isSaving,
  onDeleteWelder,
  onOpenWelderModal: openWelderModal,
  onOpenDocumentsModal,
  onResetAllFilters: resetAllWelderFilters,
  getEffectiveWelderCertStatus,
  onSetIsSaving: setIsSaving,
}) => {
  return (
    <>
<div className="overflow-x-auto overflow-y-auto min-h-[340px] max-h-[calc(100vh-290px)] table-scroll-container">
  <table className="w-full border-collapse text-left">
    <thead className="sticky top-0 z-20 shadow-xs">
      <tr className="bg-[#1e3799] text-white text-xs">
        <TableColumnFilterHeader
          columnKey="stamp"
          label="Клеймо"
          rows={preFilteredWelders}
          getValue={welderGetters.stamp}
          activeFilters={welderFilters}
          onApplyFilter={handleApplyWelderFilter}
          sortConfig={welderSort}
          onSort={(k, dir) => setWelderSort({ key: k, direction: dir })}
          width={getWelderColWidth('stamp')}
          minWidth={75}
          onResizeStart={handleWelderResizeStart}
          onAutoFit={() => handleWelderAutoFit('stamp', 95)}
        />
        <TableColumnFilterHeader
          columnKey="type"
          label="Тип"
          rows={preFilteredWelders}
          getValue={welderGetters.type}
          activeFilters={welderFilters}
          onApplyFilter={handleApplyWelderFilter}
          sortConfig={welderSort}
          onSort={(k, dir) => setWelderSort({ key: k, direction: dir })}
          width={getWelderColWidth('type')}
          minWidth={90}
          onResizeStart={handleWelderResizeStart}
          onAutoFit={() => handleWelderAutoFit('type', 120)}
        />
        <TableColumnFilterHeader
          columnKey="fullName"
          label="ФИО сварщика / Состав бригады"
          rows={preFilteredWelders}
          getValue={welderGetters.fullName}
          activeFilters={welderFilters}
          onApplyFilter={handleApplyWelderFilter}
          sortConfig={welderSort}
          onSort={(k, dir) => setWelderSort({ key: k, direction: dir })}
          width={getWelderColWidth('fullName')}
          minWidth={140}
          onResizeStart={handleWelderResizeStart}
          onAutoFit={() => handleWelderAutoFit('fullName', 225)}
        />
        <TableColumnFilterHeader
          columnKey="certNumber"
          label="№ удостоверения НАКС"
          rows={preFilteredWelders}
          getValue={welderGetters.certNumber}
          activeFilters={welderFilters}
          onApplyFilter={handleApplyWelderFilter}
          sortConfig={welderSort}
          onSort={(k, dir) => setWelderSort({ key: k, direction: dir })}
          width={getWelderColWidth('certNumber')}
          minWidth={130}
          onResizeStart={handleWelderResizeStart}
          onAutoFit={() => handleWelderAutoFit('certNumber', 190)}
        />
        <TableColumnFilterHeader
          columnKey="dates"
          label="Дата выдачи / Срок"
          rows={preFilteredWelders}
          getValue={welderGetters.dates}
          activeFilters={welderFilters}
          onApplyFilter={handleApplyWelderFilter}
          sortConfig={welderSort}
          onSort={(k, dir) => setWelderSort({ key: k, direction: dir })}
          width={getWelderColWidth('dates')}
          minWidth={130}
          onResizeStart={handleWelderResizeStart}
          onAutoFit={() => handleWelderAutoFit('dates', 175)}
        />
        <TableColumnFilterHeader
          columnKey="attestationArea"
          label="Область аттестации"
          rows={preFilteredWelders}
          getValue={welderGetters.attestationArea}
          activeFilters={welderFilters}
          onApplyFilter={handleApplyWelderFilter}
          sortConfig={welderSort}
          onSort={(k, dir) => setWelderSort({ key: k, direction: dir })}
          width={getWelderColWidth('attestationArea')}
          minWidth={130}
          onResizeStart={handleWelderResizeStart}
          onAutoFit={() => handleWelderAutoFit('attestationArea', 215)}
        />
        <TableColumnFilterHeader
          columnKey="admissionSheet"
          label="Допускной лист"
          rows={preFilteredWelders}
          getValue={welderGetters.admissionSheet}
          activeFilters={welderFilters}
          onApplyFilter={handleApplyWelderFilter}
          sortConfig={welderSort}
          onSort={(k, dir) => setWelderSort({ key: k, direction: dir })}
          width={getWelderColWidth('admissionSheet')}
          minWidth={120}
          onResizeStart={handleWelderResizeStart}
          onAutoFit={() => handleWelderAutoFit('admissionSheet', 170)}
        />
        <TableColumnFilterHeader
          columnKey="crewForeman"
          label="Мастер / Прораб"
          rows={preFilteredWelders}
          getValue={welderGetters.crewForeman}
          activeFilters={welderFilters}
          onApplyFilter={handleApplyWelderFilter}
          sortConfig={welderSort}
          onSort={(k, dir) => setWelderSort({ key: k, direction: dir })}
          width={getWelderColWidth('crewForeman')}
          minWidth={110}
          onResizeStart={handleWelderResizeStart}
          onAutoFit={() => handleWelderAutoFit('crewForeman', 165)}
        />
        {usageCounts && (
          <th
            style={{
              width: getWelderColWidth('usage'),
              minWidth: getWelderColWidth('usage'),
            }}
            className="relative py-2.5 px-3 font-semibold text-center whitespace-nowrap"
          >
            Стыков
            <ColumnResizeHandle
              onResizeStart={handleWelderResizeStart}
              onAutoFit={() => handleWelderAutoFit('usage', 80)}
              colKey="usage"
              currentWidth={getWelderColWidth('usage')}
              minWidth={65}
            />
          </th>
        )}
        <th
          style={{
            width: getWelderColWidth('action'),
            minWidth: getWelderColWidth('action'),
          }}
          className="relative py-2.5 px-3 font-semibold text-center whitespace-nowrap"
        >
          Действие
          <ColumnResizeHandle
            onResizeStart={handleWelderResizeStart}
            onAutoFit={() => handleWelderAutoFit('action', 95)}
            colKey="action"
            currentWidth={getWelderColWidth('action')}
            minWidth={70}
          />
        </th>
      </tr>
    </thead>
    <tbody className="divide-y divide-slate-200 text-xs">
      {filteredWelders.length === 0 ? (
        <tr>
          <td
            colSpan={usageCounts ? 10 : 9}
            className="py-10 text-center text-slate-500 text-xs"
          >
            {weldersTotalCount === 0
              ? 'Справочник сварщиков пуст'
              : 'По заданным фильтрам сварщиков не найдено'}
          </td>
        </tr>
      ) : (
        filteredWelders.map((w) => {
          const certStatus = getEffectiveWelderCertStatus(w);
          const usedCount = usageCounts?.get(w.stamp) ?? 0;
          const hasMultiCerts = Boolean(w.naksCerts && w.naksCerts.length > 0);
          return (
            <tr key={w.id || w.stamp} className="hover:bg-sky-50/40">
              <td
                style={{
                  width: getWelderColWidth('stamp'),
                  minWidth: getWelderColWidth('stamp'),
                }}
                className="py-2.5 px-3 font-mono font-bold text-[#1e3799]"
              >
                {w.stamp}
              </td>
              <td
                style={{
                  width: getWelderColWidth('type'),
                  minWidth: getWelderColWidth('type'),
                }}
                className="py-2.5 px-3"
              >
                {w.isBrigade ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-300 font-semibold text-[11px]">
                    Бригада · {(w.brigadeMembers || []).join(', ') || 'без состава'}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-50 text-[#1e3799] border border-sky-200 font-medium text-[11px]">
                    Личное клеймо
                  </span>
                )}
              </td>
              <td
                style={{
                  width: getWelderColWidth('fullName'),
                  minWidth: getWelderColWidth('fullName'),
                }}
                className="py-2.5 px-3 font-semibold text-slate-900"
              >
                <div>{w.fullName}</div>
                {!w.isBrigade &&
                  (w.qualificationGrade || w.weldingExperience || w.birthDate) && (
                    <div className="mt-0.5 text-[10px] font-normal text-slate-500">
                      {[
                        w.qualificationGrade || '',
                        w.weldingExperience ? `стаж ${w.weldingExperience}` : '',
                        w.birthDate ? formatDateDDMMYYYY(w.birthDate) : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  )}
              </td>
              <td
                style={{
                  width: getWelderColWidth('certNumber'),
                  minWidth: getWelderColWidth('certNumber'),
                }}
                className="py-2.5 px-3 font-mono text-slate-800"
              >
                {hasMultiCerts ? (
                  <div className="space-y-1">
                    {w.naksCerts!.map((c, idx) => {
                      const opoStr = formatOpoGroups(c.opoGroups);
                      const safeCheckUrl = sanitizeSafeHttpUrl(c.naksCheckUrl);
                      const metaLine = [
                        c.protocolNumber
                          ? `Прот. ${c.protocolNumber}${c.protocolDate ? ` от ${formatDateDDMMYY(c.protocolDate)}` : ''}`
                          : '',
                        c.attestationCenter || '',
                      ]
                        .filter(Boolean)
                        .join(' · ');
                      return (
                        <div
                          key={`${c.weldingType}-${c.certNumber}-${idx}`}
                          className="space-y-0.5"
                        >
                          <div className="flex flex-wrap items-center gap-1 text-[11px]">
                            <span className="px-1.5 py-0.25 rounded bg-slate-100 border border-slate-200 text-[#1e3799] font-bold text-[10px] shrink-0">
                              {c.weldingType}
                            </span>
                            {c.isGazpromAttested && (
                              <span className="px-1 py-0.25 rounded bg-sky-100 text-[#1e3799] border border-sky-300 font-sans font-bold text-[9px] shrink-0">
                                Газпром
                              </span>
                            )}
                            <span className="truncate">{c.certNumber}</span>
                            {(() => {
                              const certScans = getWelderDocumentsForNaksCert(w, c.certNumber);
                              if (certScans.length === 0) return null;
                              return (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenDocumentsModal(w, {
                                      docType: 'NAKS_CERT',
                                      documentRef: c.certNumber,
                                      filter: 'NAKS_CERT',
                                    })
                                  }
                                  title={`Открыть сканы удостоверения ${c.certNumber}`}
                                  className="inline-flex items-center gap-0.5 px-1 py-0.25 rounded bg-emerald-50 text-emerald-700 border border-emerald-300 font-sans font-semibold text-[9px] hover:bg-emerald-100 cursor-pointer shrink-0"
                                >
                                  <Paperclip className="w-2.5 h-2.5" />
                                  <span>{certScans.length}</span>
                                </button>
                              );
                            })()}
                            {safeCheckUrl && (
                              <a
                                href={safeCheckUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Проверить удостоверение в реестре НАКС"
                                aria-label={`Проверить ${c.certNumber} в реестре НАКС`}
                                className="inline-flex items-center p-0.5 rounded text-[#1e3799] hover:bg-sky-100 shrink-0"
                              >
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                          {opoStr && (
                            <div className="text-[10px] font-sans text-slate-500 pl-0.5 truncate">
                              {opoStr}
                            </div>
                          )}
                          {metaLine && (
                            <div
                              className="text-[10px] font-sans text-slate-400 pl-0.5 truncate"
                              title={metaLine}
                            >
                              {metaLine}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <span>{w.certNumber || '—'}</span>
                )}
              </td>
              <td
                style={{
                  width: getWelderColWidth('dates'),
                  minWidth: getWelderColWidth('dates'),
                }}
                className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap"
              >
                <div>
                  <span>{formatDateDDMMYY(w.certIssueDate) || '—'} — </span>
                  <span className="font-semibold text-slate-900">
                    {formatDateDDMMYY(w.certExpiryDate) || '—'}
                  </span>
                </div>
                {certStatus.badgeVariant === 'expired' && (
                  <span className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                    {certStatus.message}
                  </span>
                )}
                {certStatus.badgeVariant === 'expiring' && (
                  <span className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                    {certStatus.message}
                  </span>
                )}
                {certStatus.badgeVariant === 'valid' && (
                  <span className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    {certStatus.message}
                  </span>
                )}
                {(() => {
                  const confStatuses =
                    hasMultiCerts
                      ? w.naksCerts!
                          .filter((c) => Boolean(c.lastWorkConfirmationDate))
                          .map((c) =>
                            checkWorkConfirmationStatus(
                              c.lastWorkConfirmationDate,
                              c.issueDate
                            )
                          )
                      : w.lastWorkConfirmationDate
                        ? [
                            checkWorkConfirmationStatus(
                              w.lastWorkConfirmationDate,
                              w.certIssueDate
                            ),
                          ]
                        : [];
                  const worstConf =
                    confStatuses.find((s) => s.status === 'expired') ||
                    confStatuses.find((s) => s.status === 'expiring');
                  if (!worstConf) return null;
                  return (
                    <div className="mt-1">
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-sans font-semibold border ${
                          worstConf.status === 'expired'
                            ? 'bg-rose-50 text-rose-700 border-rose-300'
                            : 'bg-amber-50 text-amber-800 border-amber-300'
                        }`}
                      >
                        {worstConf.status === 'expired'
                          ? `Стаж 6 мес. просрочен до ${formatDateDDMMYY(worstConf.dueDateIso)}`
                          : `Стаж 6 мес. до ${formatDateDDMMYY(worstConf.dueDateIso)}`}
                      </span>
                    </div>
                  );
                })()}
              </td>
              <td
                style={{
                  width: getWelderColWidth('attestationArea'),
                  minWidth: getWelderColWidth('attestationArea'),
                }}
                className="py-2.5 px-3 text-slate-700 max-w-xs"
              >
                <div>{w.attestationArea || w.allowedMethods.join(', ')}</div>
                {(w.allowedMethods?.length > 0 || (w.steelGroups && w.steelGroups.length > 0)) && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {w.allowedMethods.map((m) => (
                      <span
                        key={m}
                        className="px-1 py-0.25 rounded bg-sky-50 text-[#1e3799] border border-sky-200/80 font-mono text-[10px] font-semibold"
                      >
                        {m}
                      </span>
                    ))}
                    {(w.steelGroups || []).map((sg) => (
                      <span
                        key={sg}
                        className="px-1 py-0.25 rounded bg-slate-100 text-slate-700 border border-slate-200 font-mono text-[10px]"
                      >
                        {sg}
                      </span>
                    ))}
                  </div>
                )}
              </td>
              <td
                style={{
                  width: getWelderColWidth('admissionSheet'),
                  minWidth: getWelderColWidth('admissionSheet'),
                }}
                className="py-2.5 px-3 font-mono text-slate-800"
              >
                {w.admissionSheets && w.admissionSheets.length > 0 ? (
                  <div className="space-y-1">
                    {w.admissionSheets.map((s) => {
                      const summary = formatAdmissionSheetScopeSummary(s);
                      const sheetScans = getWelderDocumentsForAdmissionSheet(w, s);
                      return (
                        <div key={s.id} className="leading-tight">
                          <div className="flex items-center gap-1 whitespace-nowrap text-[11px] font-semibold text-slate-900">
                            <span>
                              № {s.number}
                              {s.date ? ` от ${formatDateDDMMYY(s.date)}` : ''}
                            </span>
                            {sheetScans.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenDocumentsModal(w, {
                                    docType: 'ADMISSION_SHEET',
                                    documentRef: s.number,
                                    filter: 'ADMISSION_SHEET',
                                  })
                                }
                                title={`Открыть сканы допускного листа № ${s.number}`}
                                className="inline-flex items-center gap-0.5 px-1 py-0.25 rounded bg-emerald-50 text-emerald-700 border border-emerald-300 font-sans font-semibold text-[9px] hover:bg-emerald-100 cursor-pointer shrink-0"
                              >
                                <Paperclip className="w-2.5 h-2.5" />
                                <span>{sheetScans.length}</span>
                              </button>
                            )}
                          </div>
                          {summary && (
                            <div
                              className="text-[10px] font-sans text-slate-500 truncate max-w-[210px]"
                              title={summary}
                            >
                              {summary}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <span className="whitespace-nowrap">
                    {w.admissionSheetNumber || '—'}{' '}
                    {w.admissionSheetDate
                      ? `от ${formatDateDDMMYY(w.admissionSheetDate)}`
                      : ''}
                  </span>
                )}
              </td>
              <td
                style={{
                  width: getWelderColWidth('crewForeman'),
                  minWidth: getWelderColWidth('crewForeman'),
                }}
                className="py-2.5 px-3 text-slate-700"
              >
                {w.crewForeman || '—'}
              </td>
              {usageCounts && (
                <td
                  style={{
                    width: getWelderColWidth('usage'),
                    minWidth: getWelderColWidth('usage'),
                  }}
                  className="py-2.5 px-3 text-center font-mono"
                >
                  <span
                    className={`inline-block px-1.5 py-0.5 rounded text-[11px] font-semibold ${
                      usedCount > 0
                        ? 'bg-sky-50 text-[#1e3799] border border-sky-200'
                        : 'text-slate-400'
                    }`}
                  >
                    {usedCount}
                  </span>
                </td>
              )}
              <td
                style={{
                  width: getWelderColWidth('action'),
                  minWidth: getWelderColWidth('action'),
                }}
                className="py-2.5 px-3 text-center whitespace-nowrap"
              >
                {confirmDeleteWelderStamp === w.stamp ? (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteWelder?.(w.stamp);
                        setConfirmDeleteWelderStamp(null);
                      }}
                      className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold hover:bg-red-700 cursor-pointer"
                    >
                      Удалить
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteWelderStamp(null)}
                      className="px-1.5 py-0.5 rounded border border-slate-300 text-slate-600 text-[10px] cursor-pointer"
                    >
                      Отмена
                    </button>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1">
                    {!w.isBrigade && (
                      <button
                        type="button"
                        onClick={() => onOpenDocumentsModal(w)}
                        className={`relative p-1.5 rounded cursor-pointer ${
                          (w.documents?.length || 0) > 0
                            ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                            : 'text-slate-500 hover:text-[#1e3799] hover:bg-sky-50'
                        }`}
                        title={
                          (w.documents?.length || 0) > 0
                            ? `Сканы документов сварщика: ${w.documents?.length}`
                            : 'Сканы документов сварщика'
                        }
                      >
                        <Paperclip className="w-4 h-4" />
                        {(w.documents?.length || 0) > 0 && (
                          <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-emerald-600 text-white text-[9px] font-mono font-bold leading-[14px] text-center">
                            {w.documents!.length}
                          </span>
                        )}
                      </button>
                    )}
                    {!canEdit ? (
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 ml-0.5">
                        <Lock className="w-3.5 h-3.5" />
                      </span>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => openWelderModal(w, Boolean(w.isBrigade))}
                          className="p-1.5 rounded text-slate-500 hover:text-[#1e3799] hover:bg-sky-50 cursor-pointer"
                          title="Редактировать данные сварщика или бригады"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {onDeleteWelder && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteWelderStamp(w.stamp)}
                            className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            title={`Удалить клеймо «${w.stamp}»`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                )}
              </td>
            </tr>
          );
        })
      )}
    </tbody>
  </table>
</div>

<div className="px-4 py-2 bg-[#f8fafd] border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
  <div className="flex items-center gap-3">
    <div>
      Всего сварщиков и бригад:{' '}
      <span className="font-mono font-bold text-slate-800">
        {filteredWelders.length}
      </span>{' '}
      из <span className="font-mono">{weldersTotalCount}</span>
    </div>
    {hasCustomWelderWidths && (
      <button
        type="button"
        onClick={handleResetWelderWidths}
        title="Сбросить ширину столбцов таблицы сварщиков"
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-300 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 text-[11px] transition-colors shadow-2xs cursor-pointer"
      >
        <RotateCcw className="w-3 h-3 text-slate-400" />
        <span>Сбросить ширину столбцов</span>
      </button>
    )}
  </div>
  <div>
    Ширина столбцов регулируется перетаскиванием границы заголовка; двойной клик — автоподбор
  </div>
</div>
    </>
  );
};
