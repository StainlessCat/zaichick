import React, { useMemo, useState } from 'react';
import { Award, Check, Copy, Loader2, Paperclip, Plus, Search, Trash2, Users, X } from 'lucide-react';
import { WelderDocumentType, WelderNaksCert, WelderProfile, WeldingType } from '../../types/welding';
import {
  formatDateDDMMYY,
  formatDateDDMMYYYY,
  isWelderPersistedUuid,
  parseWeldingExperienceYears,
} from '../../utils/weldingLogic';
import {
  applyWelderTemplate,
  collectWelderFieldSuggestions,
} from '../../utils/welderSuggestions';
import { WelderNaksCertCard } from './WelderNaksCertCard';
import { WelderAttestationSummaryPanel } from './WelderAttestationSummaryPanel';

export interface WelderEditModalProps {
  welderModal: {
    isOpen: boolean;
    isBrigade: boolean;
    item: WelderProfile | null;
  };
  setWelderModal: React.Dispatch<
    React.SetStateAction<{
      isOpen: boolean;
      isBrigade: boolean;
      item: WelderProfile | null;
    }>
  >;
  welderForm: WelderProfile;
  setWelderForm: React.Dispatch<React.SetStateAction<WelderProfile>>;
  personalWelders: WelderProfile[];
  customSteelGroup: string;
  setCustomSteelGroup: React.Dispatch<React.SetStateAction<string>>;
  modalError: string;
  setModalError: React.Dispatch<React.SetStateAction<string>>;
  isSaving: boolean;
  setIsSaving: React.Dispatch<React.SetStateAction<boolean>>;
  confirmModalDelete: boolean;
  setConfirmModalDelete: React.Dispatch<React.SetStateAction<boolean>>;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  onToggleBrigadeMember: (stamp: string) => void;
  onToggleAllowedMethod: (method: WeldingType) => void;
  onToggleSteelGroup: (group: string) => void;
  onAddCustomSteelGroup: () => void;
  onAddNaksCert: () => void;
  onUpdateNaksCert: (index: number, patch: Partial<WelderNaksCert>) => void;
  onRemoveNaksCert: (index: number) => void;
  onDeleteWelder?: (stamp: string) => Promise<{ ok: boolean; error?: string } | void> | void;
  onOpenDocumentsModal?: (options?: {
    docType?: WelderDocumentType;
    documentRef?: string;
    filter?: 'ALL' | WelderDocumentType;
  }) => void;
  allWeldingMethods: WeldingType[];
  standardSteelGroups: string[];
}

export const WelderEditModal: React.FC<WelderEditModalProps> = ({
  welderModal,
  setWelderModal,
  welderForm,
  setWelderForm,
  personalWelders,
  customSteelGroup,
  setCustomSteelGroup,
  modalError,
  setModalError,
  isSaving,
  setIsSaving,
  confirmModalDelete,
  setConfirmModalDelete,
  onClose: closeWelderModal,
  onSubmit: handleWelderSubmit,
  onToggleBrigadeMember: toggleBrigadeMemberInForm,
  onToggleAllowedMethod: toggleAllowedMethod,
  onToggleSteelGroup: toggleSteelGroup,
  onAddCustomSteelGroup: handleAddCustomSteelGroup,
  onAddNaksCert: handleAddNaksCert,
  onUpdateNaksCert: updateNaksCert,
  onRemoveNaksCert: removeNaksCert,
  onDeleteWelder,
  onOpenDocumentsModal,
  allWeldingMethods: ALL_WELDING_METHODS,
  standardSteelGroups: STANDARD_STEEL_GROUPS,
}) => {
  const [brigadeMemberSearch, setBrigadeMemberSearch] = useState('');
  const [templateSourceStamp, setTemplateSourceStamp] = useState('');

  const fieldSuggestions = useMemo(
    () => collectWelderFieldSuggestions(personalWelders),
    [personalWelders]
  );

  const templateCandidates = useMemo(
    () =>
      personalWelders
        .filter((pw) => pw.stamp !== welderModal.item?.stamp)
        .sort((a, b) => a.stamp.localeCompare(b.stamp, 'ru')),
    [personalWelders, welderModal.item?.stamp]
  );

  const handleApplyTemplate = () => {
    if (!templateSourceStamp) return;
    const source = personalWelders.find((pw) => pw.stamp === templateSourceStamp);
    if (!source) return;
    setWelderForm((prev) => applyWelderTemplate(prev, source));
  };

  const brigadeMembers = welderForm.brigadeMembers || [];
  const filteredPersonalWelders = useMemo(() => {
    const q = brigadeMemberSearch.trim().toLowerCase();
    if (!q) return personalWelders;
    return personalWelders.filter(
      (pw) =>
        pw.stamp.toLowerCase().includes(q) ||
        pw.fullName.toLowerCase().includes(q) ||
        (pw.certNumber || '').toLowerCase().includes(q)
    );
  }, [personalWelders, brigadeMemberSearch]);

  const selectedBrigadeProfiles = useMemo(() => {
    const map = new Map(personalWelders.map((pw) => [pw.stamp, pw]));
    return brigadeMembers.map((stamp) => ({
      stamp,
      profile: map.get(stamp) || null,
    }));
  }, [brigadeMembers, personalWelders]);

  if (!welderModal.isOpen) return null;

  return (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center p-4 zaychick-drawer-wrap"
    role="dialog"
    aria-modal="true"
    aria-label="Данные сварщика или бригадного клейма"
  >
    <div
      className="fixed inset-0 bg-slate-900/45 zaychick-drawer-backdrop"
      onClick={closeWelderModal}
    />
    <div className="relative z-10 w-full max-w-5xl bg-white rounded-xl shadow-lg border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col zaychick-drawer-panel">
      <div className="flex items-center justify-between px-6 py-4 bg-[#1e3799] text-white shrink-0">
        <div className="flex items-center gap-2.5">
          <Award className="w-5 h-5 text-sky-300" />
          <h2 className="text-sm font-bold">
            {welderModal.isBrigade
              ? welderModal.item
                ? `Редактирование бригадного клейма ${welderModal.item.stamp}`
                : 'Новое бригадное клеймо'
              : welderModal.item
                ? `Карточка сварщика ${welderModal.item.stamp}`
                : 'Новый аттестованный сварщик НАКС'}
          </h2>
        </div>
        <button
          type="button"
          onClick={closeWelderModal}
          disabled={isSaving}
          className="p-1 rounded text-sky-100 hover:text-white cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <form
        onSubmit={handleWelderSubmit}
        className="p-6 space-y-4 text-xs overflow-y-auto flex-1"
      >
        {modalError && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-300 text-red-800 text-xs font-semibold">
            {modalError}
          </div>
        )}

        {!welderModal.isBrigade && templateCandidates.length > 0 && (
          <div className="p-2.5 rounded-lg bg-sky-50/70 border border-sky-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#1e3799]">
              <Copy className="w-3.5 h-3.5 shrink-0" />
              <span>Подставить типовые допуски из сварщика:</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 flex-1 justify-end min-w-[240px]">
              <select
                value={templateSourceStamp}
                onChange={(e) => setTemplateSourceStamp(e.target.value)}
                aria-label="Сварщик-образец для подстановки допусков"
                className="flex-1 max-w-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-[11px]"
              >
                <option value="">Выберите сварщика...</option>
                {templateCandidates.map((pw) => (
                  <option key={pw.stamp} value={pw.stamp}>
                    {pw.stamp} — {pw.fullName}
                    {pw.allowedMethods?.length ? ` · ${pw.allowedMethods.join(', ')}` : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!templateSourceStamp}
                onClick={handleApplyTemplate}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#1e3799] text-white text-[11px] font-semibold hover:bg-[#15276e] disabled:opacity-45 cursor-pointer"
              >
                <span>Подставить</span>
              </button>
            </div>
          </div>
        )}

        {welderModal.isBrigade && (
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-300 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-[#1e3799] flex items-center gap-1.5">
                <Users className="w-4 h-4 shrink-0" />
                <span>Формирование состава бригады</span>
              </div>
              <span className="text-[11px] text-slate-500">
                ФИО, удостоверения и способы сварки объединяются автоматически
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              {/* Левая колонка: поиск и выбор из справочника сварщиков */}
              <div className="md:col-span-7 bg-white border border-slate-300 rounded-md overflow-hidden flex flex-col">
                <div className="p-2 border-b border-slate-200 bg-slate-50 flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={brigadeMemberSearch}
                      onChange={(e) => setBrigadeMemberSearch(e.target.value)}
                      placeholder="Поиск по клейму, ФИО или НАКС..."
                      aria-label="Поиск сварщиков для добавления в бригаду"
                      className="w-full h-7 pl-8 pr-6 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-[#1e3799]"
                    />
                    {brigadeMemberSearch && (
                      <button
                        type="button"
                        onClick={() => setBrigadeMemberSearch('')}
                        aria-label="Очистить поиск сварщиков"
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                    {filteredPersonalWelders.length} из {personalWelders.length}
                  </span>
                </div>

                <div className="max-h-52 overflow-y-auto divide-y divide-slate-100">
                  {filteredPersonalWelders.length === 0 ? (
                    <div className="px-3 py-6 text-center text-[11px] text-slate-500">
                      Сварщики по запросу не найдены
                    </div>
                  ) : (
                    filteredPersonalWelders.map((pw) => {
                      const checked = brigadeMembers.includes(pw.stamp);
                      return (
                        <label
                          key={pw.stamp}
                          className={`flex items-center gap-2.5 px-2.5 py-1.5 text-xs cursor-pointer transition-colors select-none ${
                            checked ? 'bg-slate-100' : 'hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleBrigadeMemberInForm(pw.stamp)}
                            className="rounded border-slate-300 text-[#1e3799] focus:ring-[#1e3799] cursor-pointer shrink-0"
                          />
                          <span className="font-mono font-bold text-[#1e3799] w-16 shrink-0 truncate">
                            {pw.stamp}
                          </span>
                          <span className="font-medium text-slate-800 flex-1 truncate">
                            {pw.fullName}
                          </span>
                          {pw.certExpiryDate && (
                            <span className="text-[11px] text-slate-500 tabular-nums shrink-0 hidden sm:inline">
                              до {formatDateDDMMYY(pw.certExpiryDate)}
                            </span>
                          )}
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Правая колонка: текущий состав бригады */}
              <div className="md:col-span-5 bg-white border border-slate-300 rounded-md overflow-hidden flex flex-col">
                <div className="px-2.5 py-2 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                    Состав бригады
                  </span>
                  <span className="text-[11px] font-bold text-[#1e3799] tabular-nums">
                    {selectedBrigadeProfiles.length} чел.
                  </span>
                </div>
                <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 flex-1">
                  {selectedBrigadeProfiles.length === 0 ? (
                    <div className="px-3 py-6 text-center text-[11px] text-slate-500">
                      Отметьте сварщиков в списке слева
                    </div>
                  ) : (
                    selectedBrigadeProfiles.map(({ stamp, profile }) => (
                      <div
                        key={stamp}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs"
                      >
                        <div className="min-w-0 flex items-center gap-2">
                          <span className="font-mono font-bold text-[#1e3799] shrink-0">
                            {stamp}
                          </span>
                          <span className="text-slate-700 truncate">
                            {profile ? profile.fullName : 'Профиль не найден'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleBrigadeMemberInForm(stamp)}
                          title={`Убрать ${stamp} из бригады`}
                          aria-label={`Убрать ${stamp} из бригады`}
                          className="p-0.5 rounded text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              {welderModal.isBrigade ? 'Бригадное клеймо *' : 'Личное клеймо сварщика *'}
            </label>
            <input
              type="text"
              required
              value={welderForm.stamp}
              onChange={(e) =>
                setWelderForm((prev) => ({ ...prev, stamp: e.target.value }))
              }
              placeholder={welderModal.isBrigade ? 'БР-01' : 'А142'}
              className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono font-bold text-[#1e3799]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium text-slate-700 mb-1">
              {welderModal.isBrigade ? 'Состав бригады *' : 'ФИО сварщика *'}
            </label>
            <input
              type="text"
              required
              value={welderForm.fullName}
              onChange={(e) =>
                setWelderForm((prev) => ({ ...prev, fullName: e.target.value }))
              }
              placeholder={
                welderModal.isBrigade
                  ? 'Иванов И.И., Петров П.П.'
                  : 'Иванов Иван Иванович'
              }
              className="w-full px-3 py-2 border border-slate-300 rounded-md"
            />
          </div>
        </div>

        {!welderModal.isBrigade && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="flex justify-between font-medium text-slate-700 mb-1">
                <span>Дата рождения</span>
                <span className="font-mono text-[#1e3799]">
                  {formatDateDDMMYYYY(welderForm.birthDate)}
                </span>
              </label>
              <input
                type="date"
                value={welderForm.birthDate || ''}
                onChange={(e) =>
                  setWelderForm((prev) => ({
                    ...prev,
                    birthDate: e.target.value,
                  }))
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Разряд сварщика
              </label>
              <input
                type="text"
                list="welder-qualification-grades"
                value={welderForm.qualificationGrade || ''}
                onChange={(e) =>
                  setWelderForm((prev) => ({
                    ...prev,
                    qualificationGrade: e.target.value,
                  }))
                }
                placeholder="Напр.: 5 разряд"
                className="w-full px-3 py-2 border border-slate-300 rounded-md"
              />
              <datalist id="welder-qualification-grades">
                {fieldSuggestions.qualificationGrades.map((grade) => (
                  <option key={grade} value={grade} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Стаж работы по сварке, лет
              </label>
              <input
                type="number"
                min={0}
                max={70}
                step="0.5"
                value={(() => {
                  const raw = (welderForm.weldingExperience || '').trim();
                  if (!raw) return '';
                  if (/^\d+(?:[.,]\d*)?$/.test(raw)) return raw.replace(',', '.');
                  const parsed = parseWeldingExperienceYears(raw);
                  return parsed !== undefined ? String(parsed) : '';
                })()}
                onChange={(e) => {
                  const raw = e.target.value.replace(',', '.').trim();
                  if (raw === '' || /^\d+(?:\.\d*)?$/.test(raw)) {
                    setWelderForm((prev) => ({
                      ...prev,
                      weldingExperience: raw,
                    }));
                  }
                }}
                placeholder="Напр.: 5"
                className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Приказ о присвоении клейма №
              </label>
              <input
                type="text"
                value={welderForm.stampOrderNumber || ''}
                onChange={(e) =>
                  setWelderForm((prev) => ({
                    ...prev,
                    stampOrderNumber: e.target.value,
                  }))
                }
                placeholder="Напр.: ПЗ/ОД/87"
                className="w-full px-3 py-2 border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="flex justify-between font-medium text-slate-700 mb-1">
                <span>Дата приказа о клейме</span>
                <span className="font-mono text-[#1e3799]">
                  {formatDateDDMMYYYY(welderForm.stampOrderDate)}
                </span>
              </label>
              <input
                type="date"
                value={welderForm.stampOrderDate || ''}
                onChange={(e) =>
                  setWelderForm((prev) => ({
                    ...prev,
                    stampOrderDate: e.target.value,
                  }))
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                № журнала КСС
              </label>
              <input
                type="text"
                value={welderForm.kssJournalNumber || ''}
                onChange={(e) =>
                  setWelderForm((prev) => ({
                    ...prev,
                    kssJournalNumber: e.target.value,
                  }))
                }
                placeholder="Напр.: Журнал КСС №1"
                className="w-full px-3 py-2 border border-slate-300 rounded-md"
              />
            </div>
          </div>
        )}

        {/* Удостоверения НАКС сварщика (первичный источник параметров аттестации) */}
        {!welderModal.isBrigade && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#1e3799]">
                Удостоверения НАКС сварщика
              </span>
            </div>

            {(welderForm.naksCerts || []).length === 0 ? (
              <div className="px-3 py-2 rounded-lg bg-slate-50 border border-dashed border-slate-300 text-[11px] text-slate-500">
                Добавьте удостоверения НАКС для автоматического заполнения параметров аттестации, проверки ОПО и ПАО «Газпром», групп сталей, толщин и диаметров.
              </div>
            ) : (
              <div className="space-y-2.5">
                {(welderForm.naksCerts || []).map((cert, idx) => (
                  <WelderNaksCertCard
                    key={idx}
                    index={idx}
                    cert={cert}
                    allWeldingMethods={ALL_WELDING_METHODS}
                    attestationCenterSuggestions={fieldSuggestions.attestationCenters}
                    onChange={(patch) => updateNaksCert(idx, patch)}
                    onRemove={() => removeNaksCert(idx)}
                  />
                ))}
              </div>
            )}

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={handleAddNaksCert}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-sky-300 bg-sky-50 text-[#1e3799] hover:bg-sky-100 text-[11px] font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Добавить удостоверение</span>
              </button>
            </div>
          </div>
        )}

        {/* Сводка параметров аттестации НАКС: для личных сварщиков заполняется строго из удостоверений */}
        <WelderAttestationSummaryPanel
          isBrigade={welderModal.isBrigade}
          welderForm={welderForm}
          setWelderForm={setWelderForm}
          fieldSuggestions={fieldSuggestions}
          customSteelGroup={customSteelGroup}
          setCustomSteelGroup={setCustomSteelGroup}
          onToggleAllowedMethod={toggleAllowedMethod}
          onToggleSteelGroup={toggleSteelGroup}
          onAddCustomSteelGroup={handleAddCustomSteelGroup}
          onAddNaksCert={handleAddNaksCert}
          allWeldingMethods={ALL_WELDING_METHODS}
          standardSteelGroups={STANDARD_STEEL_GROUPS}
        />

        {!welderModal.isBrigade && (
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <Paperclip className="w-4 h-4 text-[#1e3799] shrink-0" />
              <div>
                <div className="text-xs font-bold text-slate-900">
                  Сканы удостоверений НАКС и допускных листов
                </div>
                <div className="text-[11px] text-slate-500">
                  {welderModal.item && isWelderPersistedUuid(welderModal.item.id)
                    ? `Прикреплено файлов: ${(welderModal.item.documents || []).length}`
                    : 'Сохраните карточку сварщика, чтобы прикреплять сканы PDF и фото'}
                </div>
              </div>
            </div>
            {welderModal.item &&
              isWelderPersistedUuid(welderModal.item.id) &&
              onOpenDocumentsModal && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenDocumentsModal({
                        docType: 'NAKS_CERT',
                        documentRef:
                          welderForm.naksCerts?.[0]?.certNumber || welderForm.certNumber || '',
                        filter: 'NAKS_CERT',
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-sky-300 bg-sky-50 text-[#1e3799] hover:bg-sky-100 text-[11px] font-semibold cursor-pointer"
                  >
                    <Paperclip className="w-3.5 h-3.5" />
                    <span>Сканы НАКС</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenDocumentsModal({
                        docType: 'ADMISSION_SHEET',
                        documentRef:
                          welderForm.admissionSheets?.[0]?.number ||
                          welderForm.admissionSheetNumber ||
                          '',
                        filter: 'ADMISSION_SHEET',
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 text-[11px] font-semibold cursor-pointer"
                  >
                    <Paperclip className="w-3.5 h-3.5" />
                    <span>Сканы допускных листов</span>
                  </button>
                </div>
              )}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-200">
          <div>
            {welderModal.item &&
              onDeleteWelder &&
              (confirmModalDelete ? (
                <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 px-2.5 py-1.5 rounded-lg">
                  <span className="text-[11px] font-semibold text-red-800">
                    Удалить запись?
                  </span>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={async () => {
                      if (!welderModal.item) return;
                      setModalError('');
                      setIsSaving(true);
                      try {
                        const res = await onDeleteWelder(welderModal.item.stamp);
                        if (res && res.ok === false) {
                          setModalError(
                            res.error || 'Не удалось удалить запись сварщика.'
                          );
                          setConfirmModalDelete(false);
                          return;
                        }
                        setWelderModal({
                          isOpen: false,
                          isBrigade: false,
                          item: null,
                        });
                        setConfirmModalDelete(false);
                      } finally {
                        setIsSaving(false);
                      }
                    }}
                    className="px-2.5 py-1 rounded bg-red-600 text-white text-[11px] font-bold hover:bg-red-700 cursor-pointer"
                  >
                    Подтвердить
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmModalDelete(false)}
                    className="px-2 py-1 rounded border border-slate-300 bg-white text-slate-700 text-[11px] font-semibold cursor-pointer"
                  >
                    Отмена
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => setConfirmModalDelete(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-300 bg-red-50 text-red-700 hover:bg-red-100 font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>
                    {welderModal.isBrigade ? 'Удалить бригаду' : 'Удалить сварщика'}
                  </span>
                </button>
              ))}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSaving}
              onClick={closeWelderModal}
              className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold cursor-pointer"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#1e3799] text-white font-semibold hover:bg-[#15276e] disabled:opacity-60 cursor-pointer"
            >
              {isSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Check className="w-4 h-4" />
              )}
              <span>{isSaving ? 'Сохранение...' : 'Сохранить'}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  </div>
  );
};
