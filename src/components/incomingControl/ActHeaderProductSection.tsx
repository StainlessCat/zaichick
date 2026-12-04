import React, { useMemo, useRef } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Hash,
  Info,
} from 'lucide-react';
import {
  IC_FORM_TYPE_LABELS,
  IC_INSPECTION_OPTIONS,
  type IncomingControlFormType,
  type IncomingControlInspectionMode,
} from '../../types/incomingControl';
import type { LRVItem } from '../../types/welding';
import { compareActGeometryWithLrv } from '../../utils/incomingControlGeometry';
import { resolveEffectiveLrvFields } from '../../utils/materialControlLogic';
import { isRdCodeInSvok } from '../../utils/svokValidation';

interface ActHeaderProductSectionProps {
  isEditing: boolean;
  facilityId: string;
  actNumber: string;
  onChangeActNumber: (val: string) => void;
  onSuggestNumber: () => void;
  actDate: string;
  onChangeActDate: (val: string) => void;
  inspectionMode: IncomingControlInspectionMode;
  onChangeInspectionMode: (val: IncomingControlInspectionMode) => void;
  formType: IncomingControlFormType;
  onChangeFormType: (val: IncomingControlFormType) => void;
  rdCode: string;
  onChangeRdCode: (val: string) => void;
  allowedRdCodes: string[];
  showHeaderRequisites: boolean;
  onToggleHeaderRequisites: () => void;
  orgTrust: string;
  onChangeOrgTrust: (val: string) => void;
  orgSmu: string;
  onChangeOrgSmu: (val: string) => void;
  orgSite: string;
  onChangeOrgSite: (val: string) => void;
  constructionProject: string;
  onChangeConstructionProject: (val: string) => void;
  constructionObject: string;
  onChangeConstructionObject: (val: string) => void;
  rememberAsDefaults: boolean;
  onChangeRememberAsDefaults: (val: boolean) => void;
  facilityLrvItems: LRVItem[];
  matchedLrv: LRVItem | null;
  lrvCode: string;
  onLrvCodeChange: (val: string) => void;
  productName: string;
  onChangeProductName: (val: string) => void;
  geometry: string;
  onChangeGeometry: (val: string) => void;
}

export const ActHeaderProductSection: React.FC<ActHeaderProductSectionProps> = ({
  isEditing,
  facilityId,
  actNumber,
  onChangeActNumber,
  onSuggestNumber,
  actDate,
  onChangeActDate,
  inspectionMode,
  onChangeInspectionMode,
  formType,
  onChangeFormType,
  rdCode,
  onChangeRdCode,
  allowedRdCodes,
  showHeaderRequisites,
  onToggleHeaderRequisites,
  orgTrust,
  onChangeOrgTrust,
  orgSmu,
  onChangeOrgSmu,
  orgSite,
  onChangeOrgSite,
  constructionProject,
  onChangeConstructionProject,
  constructionObject,
  onChangeConstructionObject,
  rememberAsDefaults,
  onChangeRememberAsDefaults,
  facilityLrvItems,
  matchedLrv,
  lrvCode,
  onLrvCodeChange,
  productName,
  onChangeProductName,
  geometry,
  onChangeGeometry,
}) => {
  const geometryInputRef = useRef<HTMLInputElement | null>(null);

  const rdInSvok = useMemo(
    () => !rdCode.trim() || isRdCodeInSvok(rdCode, allowedRdCodes),
    [allowedRdCodes, rdCode]
  );

  const geometryCheck = useMemo(
    () => compareActGeometryWithLrv(geometry, matchedLrv ?? undefined),
    [geometry, matchedLrv]
  );

  const effectiveLrv = useMemo(
    () => (matchedLrv ? resolveEffectiveLrvFields(matchedLrv) : null),
    [matchedLrv]
  );

  const handleInsertDiameterSymbol = () => {
    const input = geometryInputRef.current;
    if (!input) {
      onChangeGeometry(`Ø${geometry}`);
      return;
    }
    const start = input.selectionStart ?? geometry.length;
    const end = input.selectionEnd ?? geometry.length;
    const next = `${geometry.slice(0, start)}Ø${geometry.slice(end)}`;
    onChangeGeometry(next);
    window.requestAnimationFrame(() => {
      input.focus();
      const pos = start + 1;
      input.setSelectionRange(pos, pos);
    });
  };

  return (
    <>
      {/* Строка 1: Номер и дата строго на одной строке + Осмотр + Форма */}
      <section className="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="sm:col-span-3">
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Номер акта ВК *
          </label>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={actNumber}
              onChange={(e) => onChangeActNumber(e.target.value)}
              placeholder="Например: 12"
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-medium text-slate-900 tabular-nums focus:border-[#1e3799] focus:outline-none"
            />
            {!isEditing && facilityId && (
              <button
                type="button"
                onClick={onSuggestNumber}
                className="px-2 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer"
                title="Подставить следующий номер"
              >
                <Hash className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div className="sm:col-span-3">
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Дата акта *
          </label>
          <input
            type="date"
            value={actDate}
            onChange={(e) => onChangeActDate(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-800 tabular-nums focus:border-[#1e3799] focus:outline-none"
          />
        </div>

        <div className="sm:col-span-3">
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Осмотр *
          </label>
          <select
            value={inspectionMode}
            onChange={(e) =>
              onChangeInspectionMode(e.target.value as IncomingControlInspectionMode)
            }
            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-800 bg-white focus:border-[#1e3799] focus:outline-none"
          >
            {IC_INSPECTION_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-3">
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Форма бланка
          </label>
          <select
            value={formType}
            onChange={(e) => onChangeFormType(e.target.value as IncomingControlFormType)}
            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-800 bg-white focus:border-[#1e3799] focus:outline-none"
          >
            {(Object.keys(IC_FORM_TYPE_LABELS) as IncomingControlFormType[]).map((k) => (
              <option key={k} value={k}>
                {IC_FORM_TYPE_LABELS[k]}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Строка 2: Шифр РД строго из СВОК + раскрываемые реквизиты шапки */}
      <section className="space-y-2.5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-6">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Шифр РД
            </label>
            <select
              value={rdCode}
              onChange={(e) => onChangeRdCode(e.target.value)}
              className={`w-full rounded-lg border px-2.5 py-1.5 text-sm bg-white focus:border-[#1e3799] focus:outline-none ${
                !rdInSvok
                  ? 'border-amber-400 bg-amber-50/70 text-amber-950'
                  : 'border-slate-200 text-slate-800'
              }`}
            >
              <option value="">
                {allowedRdCodes.length === 0
                  ? 'СВОК объекта не заполнен'
                  : 'Выберите шифр РД из СВОК…'}
              </option>
              {rdCode && !isRdCodeInSvok(rdCode, allowedRdCodes) && (
                <option value={rdCode}>
                  {rdCode} — отсутствует в СВОК
                </option>
              )}
              {allowedRdCodes.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
            {!rdInSvok && (
              <p className="mt-1 text-[11px] text-amber-700">
                Указанный ранее шифр РД не входит в перечень СВОК объекта. Выберите актуальный комплект.
              </p>
            )}
          </div>

          <div className="md:col-span-6 flex justify-end">
            <button
              type="button"
              onClick={onToggleHeaderRequisites}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              {showHeaderRequisites ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
              <span>Реквизиты шапки бланка</span>
              {(orgTrust || orgSmu || constructionProject) && (
                <span className="text-emerald-700">· заполнены</span>
              )}
            </button>
          </div>
        </div>

        {showHeaderRequisites && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                  Объединение, трест
                </label>
                <input
                  type="text"
                  value={orgTrust}
                  onChange={(e) => onChangeOrgTrust(e.target.value)}
                  placeholder="Наименование объединения или треста"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                  СМУ, СУ, ПМК, КТП
                </label>
                <input
                  type="text"
                  value={orgSmu}
                  onChange={(e) => onChangeOrgSmu(e.target.value)}
                  placeholder="Наименование строительно-монтажного управления"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                  Участок
                </label>
                <input
                  type="text"
                  value={orgSite}
                  onChange={(e) => onChangeOrgSite(e.target.value)}
                  placeholder="Участок производства работ"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                  Строительство
                </label>
                <input
                  type="text"
                  value={constructionProject}
                  onChange={(e) => onChangeConstructionProject(e.target.value)}
                  placeholder="Наименование стройки / проекта"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                  Объект
                </label>
                <input
                  type="text"
                  value={constructionObject}
                  onChange={(e) => onChangeConstructionObject(e.target.value)}
                  placeholder="Наименование объекта строительства"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                />
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={rememberAsDefaults}
                onChange={(e) => onChangeRememberAsDefaults(e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              <span>Сохранить эти реквизиты как предзаполненные по умолчанию для объекта</span>
            </label>
          </div>
        )}
      </section>

      {/* Единый блок материала/изделия без заголовка и без добавления позиций */}
      <section className="border-t border-slate-200 pt-4 space-y-2.5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Код ЛРВ *
            </label>
            <input
              type="text"
              list="ic-lrv-codes-list"
              value={lrvCode}
              onChange={(e) => onLrvCodeChange(e.target.value)}
              placeholder="Выберите код ЛРВ"
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-mono text-slate-900 focus:border-[#1e3799] focus:outline-none"
            />
            <datalist id="ic-lrv-codes-list">
              {facilityLrvItems.map((l) => {
                const eff = resolveEffectiveLrvFields(l).effective;
                return (
                  <option key={l.id} value={l.lrvCode}>
                    {eff.fullName || eff.shortName} · {l.rdCode}
                  </option>
                );
              })}
            </datalist>
          </div>

          <div className="md:col-span-5">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Наименование *
            </label>
            <input
              type="text"
              value={productName}
              onChange={(e) => onChangeProductName(e.target.value)}
              placeholder="Наименование материала или изделия"
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-900 focus:border-[#1e3799] focus:outline-none"
            />
          </div>

          <div className="md:col-span-4">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Геометрия
            </label>
            <div className="flex gap-1.5">
              <input
                ref={geometryInputRef}
                type="text"
                value={geometry}
                onChange={(e) => onChangeGeometry(e.target.value)}
                placeholder="Например: Ø219×18"
                className={`w-full rounded-lg border px-2.5 py-1.5 text-sm focus:border-[#1e3799] focus:outline-none ${
                  geometryCheck.status === 'mismatch'
                    ? 'border-amber-400 bg-amber-50/70 text-amber-950'
                    : geometryCheck.status === 'match'
                      ? 'border-emerald-300 bg-emerald-50/30 text-slate-800'
                      : 'border-slate-200 text-slate-800'
                }`}
              />
              <button
                type="button"
                onClick={handleInsertDiameterSymbol}
                title="Вставить символ диаметра"
                className="px-2.5 rounded-lg border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-700 hover:bg-slate-100 hover:border-slate-300 transition-colors shrink-0 cursor-pointer"
              >
                Ø
              </button>
            </div>
          </div>
        </div>

        {/* Сводка сверки геометрии с базой материалов + индикация непроектной замены */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {geometryCheck.status === 'match' && (
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>{geometryCheck.message}</span>
            </div>
          )}
          {geometryCheck.status === 'mismatch' && (
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-900">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>{geometryCheck.message}</span>
            </div>
          )}
          {(geometryCheck.status === 'empty' || geometryCheck.status === 'unparsed') &&
            matchedLrv && (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-600">
                <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>{geometryCheck.message}</span>
              </div>
            )}

          {effectiveLrv?.isSubstituted && (
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-1 text-[11px] text-amber-900">
              <span>
                Непроектная замена · проект: {effectiveLrv.projectBaseline.shortName}
                {effectiveLrv.projectBaseline.diameterMm > 0
                  ? ` Ø${effectiveLrv.projectBaseline.diameterMm}×${effectiveLrv.projectBaseline.wallThickness}`
                  : ''}
              </span>
            </div>
          )}
        </div>
      </section>
    </>
  );
};
