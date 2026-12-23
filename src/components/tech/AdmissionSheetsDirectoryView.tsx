import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  ClipboardCheck,
  Edit3,
  FileSpreadsheet,
  Lock,
  Paperclip,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  WelderAdmissionSheet,
  WelderDocumentMeta,
  WelderProfile,
  WeldingType,
} from '../../types/welding';
import {
  createEmptyAdmissionSheet,
  formatAdmissionSheetScopeSummary,
  formatDateDDMMYY,
  getWelderDocumentsForAdmissionSheet,
  syncLegacyAdmissionSheetFields,
} from '../../utils/weldingLogic';
import { matchesAdmissionSheetObjectScope } from '../../utils/weldingTechUtils';
import {
  downloadAdmissionSheetXlsx,
  exportAdmissionSheetsRegistryToXlsx,
} from '../../utils/excel/admissionSheetExcel';
import { Button, Input } from '../ui';
import { AdmissionSheetEditModal } from './AdmissionSheetEditModal';
import { AdmissionSheetPrintModal } from './AdmissionSheetPrintModal';
import { WelderDocumentsModal } from './WelderDocumentsModal';
import { WeldersImportExportModal } from './WeldersImportExportModal';

export interface AdmissionSheetsDirectoryViewProps {
  welders: WelderProfile[];
  facilityNames: string[];
  defaultObjectName?: string;
  onSaveWelder: (
    welder: WelderProfile
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onWelderDocumentsChanged?: (welderId: string, docs: WelderDocumentMeta[]) => void;
  canEdit?: boolean;
}

interface FlattenedAdmissionRow {
  welder: WelderProfile;
  sheet: WelderAdmissionSheet;
}

const METHOD_FILTERS: Array<'ALL' | WeldingType> = [
  'ALL',
  'РД',
  'РАД',
  'РАД+РД',
  'МП',
  'АФ',
  'АПГ',
];

export const AdmissionSheetsDirectoryView: React.FC<
  AdmissionSheetsDirectoryViewProps
> = ({
  welders,
  facilityNames,
  defaultObjectName = '',
  onSaveWelder,
  onWelderDocumentsChanged,
  canEdit = true,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [methodFilter, setMethodFilter] = useState<'ALL' | WeldingType>('ALL');
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingOriginalId, setEditingOriginalId] = useState<string | null>(null);
  const [selectedWelderStamp, setSelectedWelderStamp] = useState('');
  const [form, setForm] = useState<WelderAdmissionSheet>(() =>
    createEmptyAdmissionSheet(undefined, defaultObjectName)
  );
  const [modalError, setModalError] = useState('');
  const [printTarget, setPrintTarget] = useState<FlattenedAdmissionRow | null>(
    null
  );
  const [documentsTarget, setDocumentsTarget] = useState<{
    welderId: string;
    documentRef: string;
  } | null>(null);
  const [importExportOpen, setImportExportOpen] = useState(false);

  const activeDocumentsWelder = useMemo(() => {
    if (!documentsTarget) return null;
    return (
      welders.find(
        (w) => w.id === documentsTarget.welderId || w.stamp === documentsTarget.welderId
      ) || null
    );
  }, [documentsTarget, welders]);

  const personalWelders = useMemo(
    () =>
      welders
        .filter((w) => !w.isBrigade)
        .sort((a, b) => a.stamp.localeCompare(b.stamp, 'ru')),
    [welders]
  );

  const allRows = useMemo<FlattenedAdmissionRow[]>(() => {
    const rows: FlattenedAdmissionRow[] = [];
    for (const w of welders) {
      for (const sheet of w.admissionSheets || []) {
        if (!matchesAdmissionSheetObjectScope(sheet.objectName, defaultObjectName)) {
          continue;
        }
        rows.push({ welder: w, sheet });
      }
    }
    return rows.sort((a, b) =>
      (b.sheet.date || '').localeCompare(a.sheet.date || '')
    );
  }, [welders, defaultObjectName]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allRows.filter(({ welder, sheet }) => {
      if (
        methodFilter !== 'ALL' &&
        sheet.weldingType !== methodFilter &&
        sheet.scopeWeldingType !== methodFilter
      ) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        sheet.number,
        sheet.objectName,
        sheet.naksCertNumber,
        sheet.kssStamps,
        sheet.kssMaterialGrade,
        sheet.kssEquipment,
        sheet.kssElectrodes,
        sheet.ntdAndTechCards,
        welder.stamp,
        welder.fullName,
        formatAdmissionSheetScopeSummary(sheet),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [allRows, methodFilter, searchQuery]);

  const openCreateModal = () => {
    setSelectedWelderStamp('');
    setForm(createEmptyAdmissionSheet(undefined, defaultObjectName));
    setEditingOriginalId(null);
    setModalError('');
    setModalOpen(true);
  };

  const openEditModal = (welder: WelderProfile, sheet: WelderAdmissionSheet) => {
    setSelectedWelderStamp(welder.stamp);
    setForm({
      ...sheet,
      controlResults: (sheet.controlResults || []).map((r) => ({ ...r })),
      scopeElementCombinations: sheet.scopeElementCombinations
        ? [...sheet.scopeElementCombinations]
        : [],
      scopeSeamTypes: sheet.scopeSeamTypes ? [...sheet.scopeSeamTypes] : [],
      scopeWeldLayers: sheet.scopeWeldLayers ? [...sheet.scopeWeldLayers] : [],
      scopeSteelGroups: sheet.scopeSteelGroups ? [...sheet.scopeSteelGroups] : [],
      scopeElectrodeCoatings: sheet.scopeElectrodeCoatings
        ? [...sheet.scopeElectrodeCoatings]
        : [],
      scopePositions: sheet.scopePositions ? [...sheet.scopePositions] : [],
      scopeJointRootTypes: sheet.scopeJointRootTypes
        ? [...sheet.scopeJointRootTypes]
        : [],
    });
    setEditingOriginalId(sheet.id);
    setModalError('');
    setModalOpen(true);
  };

  const handleChangeWelderStamp = (stamp: string) => {
    setSelectedWelderStamp(stamp);
    if (!editingOriginalId) {
      const target = personalWelders.find((w) => w.stamp === stamp);
      if (target) {
        const preferredCert =
          (target.naksCerts || []).find((c) => c.isGazpromAttested) ||
          (target.naksCerts || [])[0];
        setForm((prev) => ({
          ...prev,
          naksCertNumber: preferredCert?.certNumber || target.certNumber || '',
          weldingType:
            preferredCert?.weldingType ||
            target.allowedMethods?.[0] ||
            prev.weldingType,
        }));
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setModalError('');

    const targetWelder = welders.find((w) => w.stamp === selectedWelderStamp);
    if (!targetWelder) {
      setModalError('Выберите сварщика из справочника.');
      return;
    }
    if (!form.number.trim()) {
      setModalError('Укажите номер допускного листа.');
      return;
    }
    if (!form.weldingType) {
      setModalError('Выберите способ сварки контрольного сварного соединения.');
      return;
    }
    if (
      form.scopeMinDiameterMm !== undefined &&
      form.scopeMaxDiameterMm !== undefined &&
      form.scopeMinDiameterMm > form.scopeMaxDiameterMm
    ) {
      setModalError('Минимальный диаметр области распространения превышает максимальный.');
      return;
    }
    if (
      form.scopeMinWallThicknessMm !== undefined &&
      form.scopeMaxWallThicknessMm !== undefined &&
      form.scopeMinWallThicknessMm > form.scopeMaxWallThicknessMm
    ) {
      setModalError('Минимальная толщина области распространения превышает максимальную.');
      return;
    }

    const cleanedSheet: WelderAdmissionSheet = {
      ...form,
      number: form.number.trim(),
      scopeWeldingType: form.scopeWeldingType || undefined,
      objectName: form.objectName?.trim() || undefined,
      naksCertNumber: form.naksCertNumber?.trim() || undefined,
      ntdAndTechCards: form.ntdAndTechCards?.trim() || undefined,
      kssStamps: form.kssStamps?.trim() || undefined,
      kssMaterialGrade: form.kssMaterialGrade?.trim() || undefined,
      kssDetailType: form.kssDetailType?.trim() || undefined,
      kssSeamType: form.kssSeamType?.trim() || undefined,
      kssWeldLayers: form.kssWeldLayers?.trim() || undefined,
      kssJointType: form.kssJointType?.trim() || undefined,
      kssPosition: form.kssPosition?.trim() || undefined,
      kssEquipment: form.kssEquipment?.trim() || undefined,
      kssElectrodes: form.kssElectrodes?.trim() || undefined,
      kssFillerWire: form.kssFillerWire?.trim() || undefined,
      kssShieldingGas: form.kssShieldingGas?.trim() || undefined,
      kssNotes: form.kssNotes?.trim() || undefined,
      controlNtd: form.controlNtd?.trim() || undefined,
      controlResults: (form.controlResults || [])
        .filter((r) => Boolean(r.kssStamp && r.kssStamp.trim()))
        .map((r) => ({
          kssStamp: r.kssStamp.trim(),
          vikResult: r.vikResult?.trim() || undefined,
          rkResult: r.rkResult?.trim() || undefined,
          uzkResult: r.uzkResult?.trim() || undefined,
        })),
      scopeMaterialsText: form.scopeMaterialsText?.trim() || undefined,
      scopeEquipmentText: form.scopeEquipmentText?.trim() || undefined,
      approverTitle: form.approverTitle?.trim() || undefined,
      approverName: form.approverName?.trim() || undefined,
      contractorRepTitle: form.contractorRepTitle?.trim() || undefined,
      contractorRepName: form.contractorRepName?.trim() || undefined,
      pilRepTitle: form.pilRepTitle?.trim() || undefined,
      pilRepName: form.pilRepName?.trim() || undefined,
      customerSkRepTitle: form.customerSkRepTitle?.trim() || undefined,
      customerSkRepName: form.customerSkRepName?.trim() || undefined,
    };

    const existing = targetWelder.admissionSheets || [];
    const nextSheets = editingOriginalId
      ? existing.map((s) => (s.id === editingOriginalId ? cleanedSheet : s))
      : [...existing, cleanedSheet];

    const updatedWelder = syncLegacyAdmissionSheetFields({
      ...targetWelder,
      admissionSheets: nextSheets,
    });

    setIsSaving(true);
    try {
      const res = await onSaveWelder(updatedWelder);
      if (res && res.ok === false) {
        setModalError(res.error || 'Не удалось сохранить допускной лист.');
        return;
      }
      setModalOpen(false);
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'Не удалось сохранить допускной лист.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteSheet = async (welder: WelderProfile, sheetId: string) => {
    if (isSaving) return;
    const nextSheets = (welder.admissionSheets || []).filter(
      (s) => s.id !== sheetId
    );
    const updatedWelder = syncLegacyAdmissionSheetFields({
      ...welder,
      admissionSheets: nextSheets,
    });
    setIsSaving(true);
    try {
      await onSaveWelder(updatedWelder);
      setConfirmDeleteKey(null);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-[#1e3799]" />
            <h3 className="text-xs font-bold text-slate-900">
              Реестр допускных листов по результатам КСС
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(welders.length > 0 || canEdit) && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => setImportExportOpen(true)}
              >
                <ArrowUpDown className="w-3.5 h-3.5 text-[#1e3799]" />
                <span>Импорт и экспорт</span>
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              onClick={() => exportAdmissionSheetsRegistryToXlsx(filteredRows)}
              disabled={filteredRows.length === 0}
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              <span>Выгрузить в Excel</span>
            </Button>
            {canEdit && (
              <Button
                type="button"
                variant="primary"
                onClick={openCreateModal}
                disabled={personalWelders.length === 0}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Добавить допускной лист</span>
              </Button>
            )}
          </div>
        </div>

        <div className="px-4 py-2 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-56 sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="№ ДЛ, клеймо, ФИО, объект, КСС..."
                className="pl-8 w-full"
              />
            </div>

            <div className="inline-flex flex-wrap items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
              {METHOD_FILTERS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMethodFilter(m)}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                    methodFilter === m
                      ? 'bg-[#1e3799] text-white shadow-2xs'
                      : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  {m === 'ALL' ? 'Все способы' : m}
                </button>
              ))}
            </div>

            {(searchQuery.trim() || methodFilter !== 'ALL') && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setSearchQuery('');
                  setMethodFilter('ALL');
                }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Сбросить</span>
              </Button>
            )}
          </div>

          <div className="text-[11px] text-slate-500 font-medium whitespace-nowrap">
            Показано:{' '}
            <span className="font-mono font-bold text-[#1e3799]">
              {filteredRows.length}
            </span>{' '}
            из <span className="font-mono">{allRows.length}</span>
          </div>
        </div>

        <div className="overflow-x-auto overflow-y-auto min-h-[300px] max-h-[calc(100vh-300px)]">
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 z-10 shadow-xs">
              <tr className="bg-[#1e3799] text-white text-xs">
                <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                  № ДЛ и дата
                </th>
                <th className="py-2.5 px-3 font-semibold">Сварщик и НАКС</th>
                <th className="py-2.5 px-3 font-semibold">Объект</th>
                <th className="py-2.5 px-3 font-semibold">Параметры КСС</th>
                <th className="py-2.5 px-3 font-semibold">
                  Область распространения
                </th>
                <th className="py-2.5 px-3 font-semibold">Контроль КСС</th>
                <th className="py-2.5 px-3 font-semibold text-center whitespace-nowrap">
                  Действие
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 text-center text-slate-500 text-xs"
                  >
                    {allRows.length === 0
                      ? 'Допускные листы КСС ещё не добавлены'
                      : 'По заданным фильтрам допускных листов не найдено'}
                  </td>
                </tr>
              ) : (
                filteredRows.map(({ welder, sheet }) => {
                  const rowKey = `${welder.stamp}:${sheet.id}`;
                  const scopeSummary = formatAdmissionSheetScopeSummary(sheet);
                  return (
                    <tr key={rowKey} className="hover:bg-sky-50/40 align-top">
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-mono font-bold text-[#1e3799]">
                          № {sheet.number}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {sheet.date ? `от ${formatDateDDMMYY(sheet.date)}` : '—'}
                        </div>
                      </td>

                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-[#1e3799]">
                            {welder.stamp}
                          </span>
                          <span className="font-semibold text-slate-900">
                            {welder.fullName}
                          </span>
                        </div>
                        {sheet.naksCertNumber && (
                          <div className="mt-0.5 text-[11px] font-mono text-slate-500">
                            НАКС: {sheet.naksCertNumber}
                          </div>
                        )}
                      </td>

                      <td className="py-2.5 px-3 text-slate-700 max-w-[220px]">
                        <div className="line-clamp-2">
                          {sheet.objectName || '—'}
                        </div>
                      </td>

                      <td className="py-2.5 px-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="px-1.5 py-0.25 rounded bg-sky-50 text-[#1e3799] border border-sky-200 font-mono font-bold text-[11px]">
                            {sheet.weldingType}
                          </span>
                          {sheet.kssDiameterMm != null && (
                            <span className="font-mono font-semibold text-slate-800">
                              Ø{sheet.kssDiameterMm}
                              {sheet.kssWallThicknessMm != null
                                ? `×${sheet.kssWallThicknessMm}`
                                : ''}
                            </span>
                          )}
                          {sheet.kssMaterialGrade && (
                            <span className="text-slate-600 font-mono text-[11px]">
                              {sheet.kssMaterialGrade}
                            </span>
                          )}
                        </div>
                        {(sheet.kssStamps || sheet.kssPosition) && (
                          <div className="mt-0.5 text-[11px] text-slate-500 font-mono">
                            {[
                              sheet.kssStamps ? `КСС: ${sheet.kssStamps}` : '',
                              sheet.kssPosition ? `Пол.: ${sheet.kssPosition}` : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}
                      </td>

                      <td className="py-2.5 px-3 max-w-[280px]">
                        <div className="text-[11px] text-slate-800 font-medium">
                          {scopeSummary || '—'}
                        </div>
                        {sheet.scopeElementCombinations &&
                          sheet.scopeElementCombinations.length > 0 && (
                            <div className="mt-1 flex flex-wrap gap-1">
                              {sheet.scopeElementCombinations.map((comb) => (
                                <span
                                  key={comb}
                                  className="px-1 py-0.25 rounded bg-slate-100 text-slate-700 border border-slate-200 font-mono text-[11px]"
                                >
                                  {comb}
                                </span>
                              ))}
                            </div>
                          )}
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {sheet.controlResults && sheet.controlResults.length > 0 ? (
                          <div className="space-y-0.5">
                            {sheet.controlResults.map((r, i) => (
                              <div
                                key={`${r.kssStamp}-${i}`}
                                className="text-[11px] font-mono text-emerald-700"
                              >
                                {r.kssStamp}: ВИК / РК / УЗК
                              </div>
                            ))}
                          </div>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        {confirmDeleteKey === rowKey ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() => handleDeleteSheet(welder, sheet.id)}
                              className="px-2 py-0.5 rounded bg-red-600 text-white text-[11px] font-bold hover:bg-red-700 cursor-pointer"
                            >
                              Удалить
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(null)}
                              className="px-1.5 py-0.5 rounded border border-slate-300 text-slate-600 text-[11px] cursor-pointer"
                            >
                              Отмена
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            {(() => {
                              const sheetScans = getWelderDocumentsForAdmissionSheet(
                                welder,
                                sheet
                              );
                              return (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDocumentsTarget({
                                      welderId: welder.id || welder.stamp,
                                      documentRef: sheet.number,
                                    })
                                  }
                                  className={`relative p-1.5 rounded cursor-pointer ${
                                    sheetScans.length > 0
                                      ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                                      : 'text-slate-500 hover:text-[#1e3799] hover:bg-sky-50'
                                  }`}
                                  title={
                                    sheetScans.length > 0
                                      ? `Сканы допускного листа № ${sheet.number}: ${sheetScans.length}`
                                      : `Прикрепить или просмотреть скан допускного листа № ${sheet.number}`
                                  }
                                >
                                  <Paperclip className="w-4 h-4" />
                                  {sheetScans.length > 0 && (
                                    <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-emerald-600 text-white text-[11px] font-mono font-bold leading-[14px] text-center">
                                      {sheetScans.length}
                                    </span>
                                  )}
                                </button>
                              );
                            })()}
                            <button
                              type="button"
                              onClick={() => downloadAdmissionSheetXlsx(welder, sheet)}
                              className="p-1.5 rounded text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                              title="Выгрузить допускной лист в Excel"
                            >
                              <FileSpreadsheet className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPrintTarget({ welder, sheet })}
                              className="p-1.5 rounded text-slate-500 hover:text-[#1e3799] hover:bg-sky-50 cursor-pointer"
                              title="Печать допускного листа"
                            >
                              <Printer className="w-4 h-4" />
                            </button>
                            {!canEdit ? (
                              <Lock className="w-3.5 h-3.5 text-slate-400 inline ml-0.5" />
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(welder, sheet)}
                                  className="p-1.5 rounded text-slate-500 hover:text-[#1e3799] hover:bg-sky-50 cursor-pointer"
                                  title="Редактировать допускной лист"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteKey(rowKey)}
                                  className="p-1.5 rounded text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                  title="Удалить допускной лист"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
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
      </div>

      <AdmissionSheetEditModal
        isOpen={modalOpen}
        isEditing={Boolean(editingOriginalId)}
        welderStamp={selectedWelderStamp}
        onChangeWelderStamp={handleChangeWelderStamp}
        personalWelders={personalWelders}
        facilityNames={facilityNames}
        form={form}
        onChangeForm={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
        modalError={modalError}
        isSaving={isSaving}
        onClose={() => {
          if (!isSaving) setModalOpen(false);
        }}
        onSubmit={handleSubmit}
        onPrintPreview={() => {
          const targetWelder = personalWelders.find(
            (w) => w.stamp === selectedWelderStamp
          );
          if (targetWelder) {
            setPrintTarget({ welder: targetWelder, sheet: form });
          }
        }}
        onExportExcel={() => {
          const targetWelder = personalWelders.find(
            (w) => w.stamp === selectedWelderStamp
          );
          if (targetWelder) {
            downloadAdmissionSheetXlsx(targetWelder, form);
          }
        }}
        onOpenDocuments={() => {
          const targetWelder = personalWelders.find(
            (w) => w.stamp === selectedWelderStamp
          );
          if (targetWelder) {
            setDocumentsTarget({
              welderId: targetWelder.id || targetWelder.stamp,
              documentRef: form.number || '',
            });
          }
        }}
      />

      <AdmissionSheetPrintModal
        isOpen={Boolean(printTarget)}
        welder={printTarget?.welder ?? null}
        sheet={printTarget?.sheet ?? null}
        onClose={() => setPrintTarget(null)}
      />

      <WelderDocumentsModal
        isOpen={Boolean(activeDocumentsWelder)}
        welder={activeDocumentsWelder}
        initialDocType="ADMISSION_SHEET"
        initialDocumentRef={documentsTarget?.documentRef || ''}
        initialFilter="ADMISSION_SHEET"
        canEdit={canEdit}
        onDocumentsChanged={onWelderDocumentsChanged}
        onClose={() => setDocumentsTarget(null)}
      />

      <WeldersImportExportModal
        isOpen={importExportOpen}
        welders={welders}
        canEdit={canEdit}
        contextMode="admission_sheets"
        onSaveWelder={onSaveWelder}
        onClose={() => setImportExportOpen(false)}
      />
    </div>
  );
};
