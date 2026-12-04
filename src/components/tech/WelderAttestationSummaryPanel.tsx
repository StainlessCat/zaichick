import React from 'react';
import { Plus, Sparkles } from 'lucide-react';
import { WelderProfile, WeldingType } from '../../types/welding';
import {
  buildAttestationAreaSummary,
  checkNaksCertStatus,
  formatDateDDMMYY,
  formatNumericBoundRange,
  getCertScopeColumns,
  isRebarScopeColumn,
} from '../../utils/weldingLogic';
import { WelderFieldSuggestions } from '../../utils/welderSuggestions';

export interface WelderAttestationSummaryPanelProps {
  isBrigade: boolean;
  welderForm: WelderProfile;
  setWelderForm: React.Dispatch<React.SetStateAction<WelderProfile>>;
  fieldSuggestions: WelderFieldSuggestions;
  customSteelGroup: string;
  setCustomSteelGroup: React.Dispatch<React.SetStateAction<string>>;
  onToggleAllowedMethod: (method: WeldingType) => void;
  onToggleSteelGroup: (group: string) => void;
  onAddCustomSteelGroup: () => void;
  onAddNaksCert: () => void;
  allWeldingMethods: WeldingType[];
  standardSteelGroups: string[];
}

export const WelderAttestationSummaryPanel: React.FC<
  WelderAttestationSummaryPanelProps
> = ({
  isBrigade,
  welderForm,
  setWelderForm,
  fieldSuggestions,
  customSteelGroup,
  setCustomSteelGroup,
  onToggleAllowedMethod,
  onToggleSteelGroup,
  onAddCustomSteelGroup,
  onAddNaksCert,
  allWeldingMethods,
  standardSteelGroups,
}) => {
  if (!isBrigade) {
    const certs = welderForm.naksCerts || [];
    if (certs.length === 0) {
      return (
        <div className="p-3.5 rounded-lg bg-amber-50/70 border border-amber-200 flex flex-wrap items-center justify-between gap-2.5">
          <div className="space-y-0.5">
            <div className="text-[11px] font-bold text-amber-900">
              Параметры аттестации не заполнены
            </div>
            <div className="text-[11px] text-amber-800">
              Для личного сварщика способы сварки, группы сталей и диапазоны толщин/диаметров формируются только из удостоверений НАКС.
            </div>
          </div>
          <button
            type="button"
            onClick={onAddNaksCert}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-[#1e3799] text-white hover:bg-[#15276e] text-[11px] font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Добавить удостоверение НАКС</span>
          </button>
        </div>
      );
    }

    const rebarColumns = certs.flatMap((c) =>
      getCertScopeColumns(c).filter((col) => isRebarScopeColumn(col))
    );
    const rebarMinDs = rebarColumns
      .map((c) => c.minDiameterMm)
      .filter((v): v is number => v != null);
    const rebarMaxDs = rebarColumns
      .map((c) => c.maxDiameterMm)
      .filter((v): v is number => v != null);
    const rebarHasBounds = rebarMinDs.length > 0 || rebarMaxDs.length > 0;
    const rebarOpenMax = rebarColumns.some(
      (c) => c.minDiameterMm != null && c.maxDiameterMm == null
    );

    return (
      <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] font-bold text-slate-800">
            Параметры аттестации НАКС
          </div>
          <span className="px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-[#1e3799] text-[10px] font-semibold">
            Автоматически из удостоверений НАКС
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
          <div className="p-2 rounded bg-white border border-slate-200">
            <div className="text-[10px] text-slate-500">Основное удостоверение</div>
            <div className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
              {welderForm.certNumber || 'Не указано'}
            </div>
            {(welderForm.certIssueDate || welderForm.certExpiryDate) && (
              <div className="text-[10px] text-slate-500 font-mono mt-0.5 tabular-nums">
                {formatDateDDMMYY(welderForm.certIssueDate) || '—'} —{' '}
                {formatDateDDMMYY(welderForm.certExpiryDate) || '—'}
              </div>
            )}
          </div>

          <div className="p-2 rounded bg-white border border-slate-200">
            <div className="text-[10px] text-slate-500">Способы сварки и стали</div>
            <div className="font-mono font-bold text-[#1e3799] mt-0.5">
              {welderForm.allowedMethods.length > 0
                ? welderForm.allowedMethods.join(', ')
                : '—'}
            </div>
            <div className="text-[10px] text-slate-700 font-mono mt-0.5">
              {(welderForm.steelGroups || []).length > 0
                ? (welderForm.steelGroups || []).join(', ')
                : 'Группы сталей не заданы'}
            </div>
          </div>

          <div className="p-2 rounded bg-white border border-slate-200">
            <div className="text-[10px] text-slate-500">Общий диапазон Ø и S</div>
            <div className="font-mono font-semibold text-slate-800 mt-0.5 tabular-nums">
              Ø:{' '}
              {formatNumericBoundRange(
                welderForm.minDiameterMm,
                welderForm.maxDiameterMm
              )}
            </div>
            <div className="font-mono font-semibold text-slate-800 mt-0.5 tabular-nums">
              S:{' '}
              {formatNumericBoundRange(
                welderForm.minWallThicknessMm,
                welderForm.maxWallThicknessMm
              )}
            </div>
            {rebarHasBounds && (
              <div className="font-mono text-[10px] text-emerald-700 mt-0.5 tabular-nums">
                Ø стерж.:{' '}
                {formatNumericBoundRange(
                  rebarMinDs.length > 0 ? Math.min(...rebarMinDs) : undefined,
                  rebarOpenMax
                    ? undefined
                    : rebarMaxDs.length > 0
                      ? Math.max(...rebarMaxDs)
                      : undefined
                )}
              </div>
            )}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <label className="block text-[10px] font-semibold text-slate-600">
              Область аттестации
            </label>
            <button
              type="button"
              onClick={() => {
                const summary = buildAttestationAreaSummary(welderForm.naksCerts);
                if (summary) {
                  setWelderForm((prev) => ({ ...prev, attestationArea: summary }));
                }
              }}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-sky-200 bg-sky-50 text-[#1e3799] hover:bg-sky-100 text-[10px] font-semibold cursor-pointer"
            >
              <Sparkles className="w-3 h-3" />
              <span>Обновить из удостоверений</span>
            </button>
          </div>
          <input
            type="text"
            list="welder-attestation-area-suggestions"
            value={welderForm.attestationArea || ''}
            onChange={(e) =>
              setWelderForm((prev) => ({ ...prev, attestationArea: e.target.value }))
            }
            placeholder="Формируется автоматически из карточек удостоверений НАКС"
            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-xs"
          />
          {fieldSuggestions.attestationAreas.length > 0 && (
            <datalist id="welder-attestation-area-suggestions">
              {fieldSuggestions.attestationAreas.map((area) => (
                <option key={area} value={area} />
              ))}
            </datalist>
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block font-medium text-slate-700 mb-1">
            № основного удостоверения НАКС *
          </label>
          <input
            type="text"
            required={(welderForm.naksCerts || []).length === 0}
            value={welderForm.certNumber}
            onChange={(e) =>
              setWelderForm((prev) => ({ ...prev, certNumber: e.target.value }))
            }
            placeholder="Напр.: УР-1АЦ-I-04512"
            className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
          />
        </div>
        <div>
          <label className="flex justify-between font-medium text-slate-700 mb-1">
            <span>Дата выдачи</span>
            <span className="font-mono text-[#1e3799]">
              {formatDateDDMMYY(welderForm.certIssueDate)}
            </span>
          </label>
          <input
            type="date"
            value={welderForm.certIssueDate || ''}
            onChange={(e) =>
              setWelderForm((prev) => ({ ...prev, certIssueDate: e.target.value }))
            }
            className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
          />
        </div>
        <div>
          <label className="flex justify-between font-medium text-slate-700 mb-1">
            <span>Срок действия до</span>
            <span className="font-mono text-[#1e3799]">
              {formatDateDDMMYY(welderForm.certExpiryDate)}
            </span>
          </label>
          <input
            type="date"
            value={welderForm.certExpiryDate || ''}
            onChange={(e) =>
              setWelderForm((prev) => ({ ...prev, certExpiryDate: e.target.value }))
            }
            className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
          />
          {welderForm.certExpiryDate && (() => {
            const status = checkNaksCertStatus(welderForm.certExpiryDate);
            return (
              <div className="mt-1">
                {status.badgeVariant === 'expired' && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700">
                    {status.message}
                  </span>
                )}
                {status.badgeVariant === 'expiring' && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                    {status.message}
                  </span>
                )}
                {status.badgeVariant === 'valid' && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                    {status.message}
                  </span>
                )}
              </div>
            );
          })()}
        </div>
      </div>

      <div>
        <label className="block font-medium text-slate-700 mb-1">
          Область аттестации
        </label>
        <input
          type="text"
          list="welder-attestation-area-suggestions"
          value={welderForm.attestationArea || ''}
          onChange={(e) =>
            setWelderForm((prev) => ({ ...prev, attestationArea: e.target.value }))
          }
          placeholder="Напр.: РД · ПАО «Газпром» · НГДО пп. 3, 4 · М01 Ø≥28.5, S≥3"
          className="w-full px-3 py-2 border border-slate-300 rounded-md"
        />
        {fieldSuggestions.attestationAreas.length > 0 && (
          <datalist id="welder-attestation-area-suggestions">
            {fieldSuggestions.attestationAreas.map((area) => (
              <option key={area} value={area} />
            ))}
          </datalist>
        )}
      </div>

      <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
        <div className="text-[11px] font-bold text-slate-800">
          Сводные параметры допуска бригады
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <div className="text-[10px] font-semibold text-slate-600 mb-1.5">
              Допущенные способы сварки
            </div>
            <div className="flex flex-wrap gap-1.5">
              {allWeldingMethods.map((method) => {
                const active = welderForm.allowedMethods.includes(method);
                return (
                  <button
                    key={method}
                    type="button"
                    onClick={() => onToggleAllowedMethod(method)}
                    className={`px-2 py-1 rounded border font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1e3799] text-white border-[#1e3799]'
                        : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {method}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-semibold text-slate-600 mb-1.5">
              Группы свариваемых сталей
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {Array.from(
                new Set([...standardSteelGroups, ...(welderForm.steelGroups || [])])
              ).map((sg) => {
                const active = (welderForm.steelGroups || []).includes(sg);
                return (
                  <button
                    key={sg}
                    type="button"
                    onClick={() => onToggleSteelGroup(sg)}
                    className={`px-2 py-1 rounded border font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1e3799] text-white border-[#1e3799]'
                        : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {sg}
                  </button>
                );
              })}
              <div className="inline-flex items-center gap-1">
                <input
                  type="text"
                  value={customSteelGroup}
                  onChange={(e) => setCustomSteelGroup(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      onAddCustomSteelGroup();
                    }
                  }}
                  placeholder="Своя"
                  className="w-16 px-1.5 py-1 bg-white border border-slate-300 rounded font-mono text-[11px]"
                />
                <button
                  type="button"
                  onClick={onAddCustomSteelGroup}
                  className="p-1 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
                  title="Добавить группу стали"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div>
            <label className="block text-[10px] text-slate-600 mb-0.5">
              Мин. диаметр Ø, мм
            </label>
            <input
              type="number"
              step="any"
              value={welderForm.minDiameterMm ?? ''}
              onChange={(e) => {
                const val = e.target.value ? parseFloat(e.target.value) : undefined;
                setWelderForm((prev) => ({ ...prev, minDiameterMm: val }));
              }}
              placeholder="57"
              className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[10px] text-slate-600 mb-0.5">
              Макс. диаметр Ø, мм
            </label>
            <input
              type="number"
              step="any"
              value={welderForm.maxDiameterMm ?? ''}
              onChange={(e) => {
                const val = e.target.value ? parseFloat(e.target.value) : undefined;
                setWelderForm((prev) => ({ ...prev, maxDiameterMm: val }));
              }}
              placeholder="и выше"
              className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[10px] text-slate-600 mb-0.5">
              Мин. толщина S, мм
            </label>
            <input
              type="number"
              step="any"
              value={welderForm.minWallThicknessMm ?? ''}
              onChange={(e) => {
                const val = e.target.value ? parseFloat(e.target.value) : undefined;
                setWelderForm((prev) => ({ ...prev, minWallThicknessMm: val }));
              }}
              placeholder="3.0"
              className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[10px] text-slate-600 mb-0.5">
              Макс. толщина S, мм
            </label>
            <input
              type="number"
              step="any"
              value={welderForm.maxWallThicknessMm ?? ''}
              onChange={(e) => {
                const val = e.target.value ? parseFloat(e.target.value) : undefined;
                setWelderForm((prev) => ({ ...prev, maxWallThicknessMm: val }));
              }}
              placeholder="и выше"
              className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs font-mono"
            />
          </div>
        </div>
      </div>
    </>
  );
};
