import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Copy,
  FileSpreadsheet,
  Loader2,
  Paperclip,
  Plus,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import {
  AdmissionSheetKssControl,
  WelderAdmissionSheet,
  WelderProfile,
  WeldingType,
} from '../../types/welding';
import {
  formatDateDDMMYYYY,
  getWelderDocumentsForAdmissionSheet,
  isWelderPersistedUuid,
} from '../../utils/weldingLogic';
import {
  applyAdmissionSheetTemplate,
  collectAdmissionSheetSuggestions,
} from '../../utils/welderSuggestions';
import { AdmissionSheetScopeSection } from './AdmissionSheetScopeSection';
import { AdmissionSheetKssWeldingSection } from './AdmissionSheetKssWeldingSection';
import { AdmissionSheetSignatoriesSection } from './AdmissionSheetSignatoriesSection';

export interface AdmissionSheetEditModalProps {
  isOpen: boolean;
  isEditing: boolean;
  welderStamp: string;
  onChangeWelderStamp: (stamp: string) => void;
  personalWelders: WelderProfile[];
  facilityNames: string[];
  form: WelderAdmissionSheet;
  onChangeForm: (patch: Partial<WelderAdmissionSheet>) => void;
  modalError: string;
  isSaving: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  onPrintPreview?: () => void;
  onExportExcel?: () => void;
  onOpenDocuments?: () => void;
}

const ALL_WELDING_METHODS: WeldingType[] = ['РД', 'РАД', 'РАД+РД', 'МП', 'АФ', 'АПГ'];

function parseNumOrUndefined(val: string): number | undefined {
  if (!val.trim()) return undefined;
  const parsed = parseFloat(val);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export const AdmissionSheetEditModal: React.FC<AdmissionSheetEditModalProps> = ({
  isOpen,
  isEditing,
  welderStamp,
  onChangeWelderStamp,
  personalWelders,
  facilityNames,
  form,
  onChangeForm,
  modalError,
  isSaving,
  onClose,
  onSubmit,
  onPrintPreview,
  onExportExcel,
  onOpenDocuments,
}) => {
  const [showSignatories, setShowSignatories] = useState(
    Boolean(
      form.approverName ||
        form.contractorRepName ||
        form.pilRepName ||
        form.customerSkRepName
    )
  );
  const [templateSheetKey, setTemplateSheetKey] = useState('');

  const suggestions = useMemo(
    () => collectAdmissionSheetSuggestions(personalWelders, facilityNames),
    [personalWelders, facilityNames]
  );

  const templateSheetOptions = useMemo(
    () =>
      suggestions.previousSheets.filter(
        (opt) => !(isEditing && opt.sheet.id === form.id && opt.welder.stamp === welderStamp)
      ),
    [suggestions.previousSheets, isEditing, form.id, welderStamp]
  );

  const handleApplySheetTemplate = () => {
    if (!templateSheetKey) return;
    const found = templateSheetOptions.find((opt) => opt.key === templateSheetKey);
    if (!found) return;
    const merged = applyAdmissionSheetTemplate(form, found.sheet);
    onChangeForm(merged);
    if (
      found.sheet.approverName ||
      found.sheet.contractorRepName ||
      found.sheet.pilRepName ||
      found.sheet.customerSkRepName
    ) {
      setShowSignatories(true);
    }
  };

  if (!isOpen) return null;

  const selectedWelder = personalWelders.find((w) => w.stamp === welderStamp);
  const certOptions = Array.from(
    new Set(
      [
        ...(selectedWelder?.naksCerts || []).map((c) => c.certNumber),
        selectedWelder?.certNumber || '',
      ].filter(Boolean)
    )
  );

  const controlResults = form.controlResults || [];

  const handleAddKssRow = () => {
    const nextIdx = controlResults.length + 1;
    onChangeForm({
      controlResults: [
        ...controlResults,
        {
          kssStamp: `ДС-${nextIdx}`,
          vikResult: 'удовлетворительно',
          rkResult: 'удовлетворительно',
          uzkResult: 'удовлетворительно',
        },
      ],
    });
  };

  const handleUpdateKssRow = (
    idx: number,
    patch: Partial<AdmissionSheetKssControl>
  ) => {
    onChangeForm({
      controlResults: controlResults.map((row, i) =>
        i === idx ? { ...row, ...patch } : row
      ),
    });
  };

  const handleRemoveKssRow = (idx: number) => {
    onChangeForm({
      controlResults: controlResults.filter((_, i) => i !== idx),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 zaychick-drawer-wrap"
      role="dialog"
      aria-modal="true"
      aria-label="Допускной лист сварщика"
    >
      <div
        className="fixed inset-0 bg-slate-900/45 backdrop-blur-[1px] zaychick-drawer-backdrop"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-4xl bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col zaychick-drawer-panel">
        <div className="flex items-center justify-between px-6 py-4 bg-[#1e3799] text-white shrink-0">
          <div className="flex items-center gap-2.5">
            <ClipboardCheck className="w-5 h-5 text-sky-300" />
            <h2 className="text-sm font-bold">
              {isEditing
                ? `Допускной лист № ${form.number || 'б/н'}`
                : 'Новый допускной лист сварщика'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="p-1 rounded text-sky-100 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={onSubmit}
          className="p-6 space-y-4 text-xs overflow-y-auto flex-1"
        >
          {modalError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-300 text-red-800 text-xs font-semibold">
              {modalError}
            </div>
          )}

          {templateSheetOptions.length > 0 && (
            <div className="p-2.5 rounded-lg bg-sky-50/70 border border-sky-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#1e3799]">
                <Copy className="w-3.5 h-3.5 shrink-0" />
                <span>Подставить данные из ранее оформленного листа:</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 flex-1 justify-end min-w-[260px]">
                <select
                  value={templateSheetKey}
                  onChange={(e) => setTemplateSheetKey(e.target.value)}
                  aria-label="Образец допускного листа для подстановки"
                  className="flex-1 max-w-md px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-[11px]"
                >
                  <option value="">Выберите допускной лист...</option>
                  {templateSheetOptions.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!templateSheetKey}
                  onClick={handleApplySheetTemplate}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#1e3799] text-white text-[11px] font-semibold hover:bg-[#15276e] disabled:opacity-45 cursor-pointer"
                >
                  <span>Подставить</span>
                </button>
              </div>
            </div>
          )}

          {/* Шапка и Раздел 1: привязка к сварщику, НАКС и объекту */}
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
            <h4 className="text-xs font-bold text-[#1e3799]">
              1. Основные реквизиты и сведения о сварщике
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">
                  Сварщик *
                </label>
                <select
                  required
                  disabled={isEditing}
                  value={welderStamp}
                  onChange={(e) => onChangeWelderStamp(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md disabled:bg-slate-100"
                >
                  <option value="">Выберите сварщика...</option>
                  {personalWelders.map((w) => (
                    <option key={w.stamp} value={w.stamp}>
                      {w.stamp} — {w.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  № допускного листа *
                </label>
                <input
                  type="text"
                  required
                  value={form.number}
                  onChange={(e) => onChangeForm({ number: e.target.value })}
                  placeholder="А-11"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md font-mono font-bold text-[#1e3799]"
                />
              </div>

              <div>
                <label className="flex justify-between font-medium text-slate-700 mb-1">
                  <span>Дата оформления *</span>
                  <span className="font-mono text-[#1e3799]">
                    {formatDateDDMMYYYY(form.date)}
                  </span>
                </label>
                <input
                  type="date"
                  required
                  value={form.date || ''}
                  onChange={(e) => onChangeForm({ date: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">
                  Объект строительства
                </label>
                <input
                  type="text"
                  list="admission-sheet-objects"
                  value={form.objectName || ''}
                  onChange={(e) => onChangeForm({ objectName: e.target.value })}
                  placeholder="МГ «Сахалин-Хабаровск-Владивосток» КС-9 «Дальнереченская»"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md"
                />
                {suggestions.objectNames.length > 0 && (
                  <datalist id="admission-sheet-objects">
                    {suggestions.objectNames.map((name) => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>
                )}
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  № удостоверения НАКС
                </label>
                <input
                  type="text"
                  list="admission-sheet-welder-certs"
                  value={form.naksCertNumber || ''}
                  onChange={(e) => onChangeForm({ naksCertNumber: e.target.value })}
                  placeholder="ТОР-5АЦ-I-12934"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md font-mono"
                />
                {certOptions.length > 0 && (
                  <datalist id="admission-sheet-welder-certs">
                    {certOptions.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                )}
              </div>
            </div>
          </div>

          <AdmissionSheetKssWeldingSection
            form={form}
            allWeldingMethods={ALL_WELDING_METHODS}
            suggestions={suggestions}
            onChangeForm={onChangeForm}
          />

          {/* Раздел 3: Контроль качества КСС */}
          <div className="p-3.5 rounded-lg bg-white border border-slate-200 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold text-[#1e3799]">
                3. Контроль качества КСС
              </h4>
              <button
                type="button"
                onClick={handleAddKssRow}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-sky-300 bg-sky-50 text-[#1e3799] hover:bg-sky-100 text-[11px] font-semibold cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Добавить КСС</span>
              </button>
            </div>

            <div>
              <label className="block text-[10px] text-slate-600 mb-0.5">
                Нормативный документ по контролю
              </label>
              <input
                type="text"
                list={suggestions.controlNtds.length > 0 ? 'as-control-ntd-list' : undefined}
                value={form.controlNtd || ''}
                onChange={(e) => onChangeForm({ controlNtd: e.target.value })}
                placeholder="СТО Газпром 15-1.3-004-2023 изм. 1"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs"
              />
              {suggestions.controlNtds.length > 0 && (
                <datalist id="as-control-ntd-list">
                  {suggestions.controlNtds.map((v) => (
                    <option key={v} value={v} />
                  ))}
                </datalist>
              )}
            </div>

            {controlResults.length > 0 && (
              <div className="space-y-1.5">
                <div className="grid grid-cols-[95px_1fr_1fr_1fr_28px] gap-1.5 text-[10px] font-semibold text-slate-500 px-0.5">
                  <span>Клеймо КСС</span>
                  <span>ВИК</span>
                  <span>РК</span>
                  <span>УЗК</span>
                  <span />
                </div>
                {controlResults.map((row, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-[95px_1fr_1fr_1fr_28px] gap-1.5 items-center"
                  >
                    <input
                      type="text"
                      value={row.kssStamp}
                      onChange={(e) =>
                        handleUpdateKssRow(idx, { kssStamp: e.target.value })
                      }
                      placeholder="ДС-13"
                      className="w-full px-2 py-1 border border-slate-300 rounded font-mono text-[11px] font-semibold"
                    />
                    <input
                      type="text"
                      value={row.vikResult || ''}
                      onChange={(e) =>
                        handleUpdateKssRow(idx, { vikResult: e.target.value })
                      }
                      placeholder="удовлетворительно, № ДС-13 от 28.08.2026"
                      className="w-full px-2 py-1 border border-slate-300 rounded text-[11px]"
                    />
                    <input
                      type="text"
                      value={row.rkResult || ''}
                      onChange={(e) =>
                        handleUpdateKssRow(idx, { rkResult: e.target.value })
                      }
                      placeholder="удовлетворительно, № ДС-13 от 28.08.2026"
                      className="w-full px-2 py-1 border border-slate-300 rounded text-[11px]"
                    />
                    <input
                      type="text"
                      value={row.uzkResult || ''}
                      onChange={(e) =>
                        handleUpdateKssRow(idx, { uzkResult: e.target.value })
                      }
                      placeholder="удовлетворительно, № ДС-13 от 28.08.2026"
                      className="w-full px-2 py-1 border border-slate-300 rounded text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveKssRow(idx)}
                      className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                      aria-label={`Удалить КСС ${row.kssStamp}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Раздел 4: Область распространения КСС */}
          <AdmissionSheetScopeSection
            form={form}
            allWeldingMethods={ALL_WELDING_METHODS}
            onChange={onChangeForm}
            materialsSuggestions={suggestions.scopeMaterialsTexts}
            equipmentSuggestions={suggestions.scopeEquipmentTexts}
          />

          <AdmissionSheetSignatoriesSection
            form={form}
            suggestions={suggestions}
            showSignatories={showSignatories}
            onToggleShow={() => setShowSignatories((v) => !v)}
            onChangeForm={onChangeForm}
          />


          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200">
            <div className="flex flex-wrap items-center gap-2">
              {onPrintPreview && selectedWelder && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={onPrintPreview}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-sky-300 bg-sky-50 text-[#1e3799] font-semibold hover:bg-sky-100 disabled:opacity-60 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Печать бланка</span>
                </button>
              )}
              {onExportExcel && selectedWelder && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={onExportExcel}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 font-semibold hover:bg-emerald-100 disabled:opacity-60 cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Выгрузить в Excel</span>
                </button>
              )}
              {onOpenDocuments &&
                selectedWelder &&
                isWelderPersistedUuid(selectedWelder.id) && (
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={onOpenDocuments}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
                  >
                    <Paperclip className="w-4 h-4 text-[#1e3799]" />
                    <span>
                      Сканы листа
                      {(() => {
                        const cnt = getWelderDocumentsForAdmissionSheet(
                          selectedWelder,
                          form
                        ).length;
                        return cnt > 0 ? ` · ${cnt}` : '';
                      })()}
                    </span>
                  </button>
                )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isSaving}
                onClick={onClose}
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
                <span>{isSaving ? 'Сохранение...' : 'Сохранить допускной лист'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
