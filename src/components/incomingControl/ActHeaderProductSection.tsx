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
import { isRdCodeInSvok, type SvokRdEntry } from '../../utils/svokValidation';
import { SearchableRdSelect } from '../ui';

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
  svokEntries?: SvokRdEntry[];
  showHeaderRequisites: boolean;
  onToggleHeaderRequisites: () => void;
  orgMinistry: string;
  onChangeOrgMinistry: (val: string) => void;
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
  pipelineBinding: string;
  onChangePipelineBinding: (val: string) => void;
  supplierName: string;
  onChangeSupplierName: (val: string) => void;
  contractOrWaybill: string;
  onChangeContractOrWaybill: (val: string) => void;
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

const LABEL_ROW_CLS = 'flex items-center justify-between gap-2 h-4 mb-1 min-w-0';
const LABEL_TEXT_CLS = 'text-xs font-semibold text-slate-700 truncate select-none';
const INPUT_CLS =
  'w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1e3799] focus:ring-2 focus:ring-[#1e3799]/20 focus:outline-none';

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
  svokEntries,
  showHeaderRequisites,
  onToggleHeaderRequisites,
  orgMinistry,
  onChangeOrgMinistry,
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
  pipelineBinding,
  onChangePipelineBinding,
  supplierName,
  onChangeSupplierName,
  contractOrWaybill,
  onChangeContractOrWaybill,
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

  const rdOptions = useMemo(() => {
    if (svokEntries && svokEntries.length > 0) {
      return svokEntries.map((entry) => ({
        value: entry.code,
        sublabel: entry.title || undefined,
        badge: entry.actualRevision || undefined,
      }));
    }
    return allowedRdCodes.map((code) => ({ value: code }));
  }, [allowedRdCodes, svokEntries]);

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
      {/* Блок 1: Номер и дата акта в одной строке, осмотр, форма бланка, шифр РД и реквизиты */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3.5 shadow-2xs">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-3">
            <div className={LABEL_ROW_CLS}>
              <label className={LABEL_TEXT_CLS}>Номер акта ВК *</label>
            </div>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={actNumber}
                onChange={(e) => onChangeActNumber(e.target.value)}
                placeholder="Например: 12"
                className={`${INPUT_CLS} font-mono font-semibold tabular-nums`}
              />
              {!isEditing && facilityId && (
                <button
                  type="button"
                  onClick={onSuggestNumber}
                  className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-300 bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-[#1e3799] transition-colors shrink-0 cursor-pointer"
                  title="Подставить следующий номер"
                >
                  <Hash className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div className="sm:col-span-3">
            <div className={LABEL_ROW_CLS}>
              <label className={LABEL_TEXT_CLS}>Дата акта *</label>
            </div>
            <input
              type="date"
              value={actDate}
              onChange={(e) => onChangeActDate(e.target.value)}
              className={`${INPUT_CLS} tabular-nums`}
            />
          </div>

          <div className="sm:col-span-3">
            <div className={LABEL_ROW_CLS}>
              <label className={LABEL_TEXT_CLS}>Осмотр *</label>
            </div>
            <select
              value={inspectionMode}
              onChange={(e) =>
                onChangeInspectionMode(e.target.value as IncomingControlInspectionMode)
              }
              className={`${INPUT_CLS} cursor-pointer`}
            >
              {IC_INSPECTION_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <div className={LABEL_ROW_CLS}>
              <label className={LABEL_TEXT_CLS}>Форма бланка</label>
            </div>
            <select
              value={formType}
              onChange={(e) => onChangeFormType(e.target.value as IncomingControlFormType)}
              className={`${INPUT_CLS} cursor-pointer`}
            >
              {(Object.keys(IC_FORM_TYPE_LABELS) as IncomingControlFormType[]).map((k) => (
                <option key={k} value={k}>
                  {IC_FORM_TYPE_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
          <div className="md:col-span-8">
            <div className={LABEL_ROW_CLS}>
              <label className={LABEL_TEXT_CLS}>Шифр РД</label>
              <span className="text-[11px] font-medium text-slate-400 shrink-0">
                Из СВОК
              </span>
            </div>
            <SearchableRdSelect
              size="md"
              value={rdCode}
              onChange={onChangeRdCode}
              options={rdOptions}
              placeholder={
                allowedRdCodes.length === 0
                  ? 'СВОК объекта не заполнен'
                  : 'Выберите шифр РД из СВОК…'
              }
              invalid={!rdInSvok}
              invalidValueLabel={rdCode ? `${rdCode} — отсутствует в СВОК` : undefined}
              disabled={allowedRdCodes.length === 0 && !rdCode}
              ariaLabel="Шифр РД"
            />
            {!rdInSvok && (
              <p className="mt-1 text-[11px] text-amber-700 font-medium">
                Указанный ранее шифр РД не входит в перечень СВОК объекта. Выберите актуальный комплект.
              </p>
            )}
          </div>

          <div className="md:col-span-4">
            <div className={`hidden md:flex ${LABEL_ROW_CLS}`}>
              <span className={LABEL_TEXT_CLS}>Организация и стройка</span>
            </div>
            <button
              type="button"
              onClick={onToggleHeaderRequisites}
              className="w-full h-9 inline-flex items-center justify-between gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                {showHeaderRequisites ? (
                  <ChevronDown className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                )}
                <span className="truncate">Реквизиты шапки бланка</span>
              </span>
              {(orgMinistry || orgTrust || orgSmu || constructionProject || pipelineBinding) && (
                <span className="text-[11px] font-semibold text-emerald-700 shrink-0">
                  Заполнены
                </span>
              )}
            </button>
          </div>
        </div>

        {formType !== 'FORM_3_3' && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-6">
              <div className={LABEL_ROW_CLS}>
                <label className={LABEL_TEXT_CLS}>Поставщик</label>
                <span className="text-[11px] text-slate-400 shrink-0">Опционально</span>
              </div>
              <input
                type="text"
                value={supplierName}
                onChange={(e) => onChangeSupplierName(e.target.value)}
                placeholder="Наименование поставщика МТР"
                className={INPUT_CLS}
              />
            </div>
            <div className="md:col-span-6">
              <div className={LABEL_ROW_CLS}>
                <label className={LABEL_TEXT_CLS}>ТТН / накладная</label>
                <span className="text-[11px] text-slate-400 shrink-0">Опционально</span>
              </div>
              <input
                type="text"
                value={contractOrWaybill}
                onChange={(e) => onChangeContractOrWaybill(e.target.value)}
                placeholder="№ и дата ТТН или товарной накладной"
                className={INPUT_CLS}
              />
            </div>
          </div>
        )}

        {showHeaderRequisites && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-3">
                <div className={LABEL_ROW_CLS}>
                  <label className={LABEL_TEXT_CLS}>Министерство</label>
                </div>
                <input
                  type="text"
                  value={orgMinistry}
                  onChange={(e) => onChangeOrgMinistry(e.target.value)}
                  placeholder="Ведомство или министерство"
                  className={INPUT_CLS}
                />
              </div>
              <div className="md:col-span-3">
                <div className={LABEL_ROW_CLS}>
                  <label className={LABEL_TEXT_CLS}>Объединение, трест</label>
                </div>
                <input
                  type="text"
                  value={orgTrust}
                  onChange={(e) => onChangeOrgTrust(e.target.value)}
                  placeholder="Наименование треста"
                  className={INPUT_CLS}
                />
              </div>
              <div className="md:col-span-3">
                <div className={LABEL_ROW_CLS}>
                  <label className={LABEL_TEXT_CLS}>СМУ, СУ, ПМК, КТП</label>
                </div>
                <input
                  type="text"
                  value={orgSmu}
                  onChange={(e) => onChangeOrgSmu(e.target.value)}
                  placeholder="Наименование управления"
                  className={INPUT_CLS}
                />
              </div>
              <div className="md:col-span-3">
                <div className={LABEL_ROW_CLS}>
                  <label className={LABEL_TEXT_CLS}>Участок</label>
                </div>
                <input
                  type="text"
                  value={orgSite}
                  onChange={(e) => onChangeOrgSite(e.target.value)}
                  placeholder="Участок производства работ"
                  className={INPUT_CLS}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-4">
                <div className={LABEL_ROW_CLS}>
                  <label className={LABEL_TEXT_CLS}>Строительство</label>
                </div>
                <input
                  type="text"
                  value={constructionProject}
                  onChange={(e) => onChangeConstructionProject(e.target.value)}
                  placeholder="Наименование стройки или проекта"
                  className={INPUT_CLS}
                />
              </div>
              <div className="md:col-span-4">
                <div className={LABEL_ROW_CLS}>
                  <label className={LABEL_TEXT_CLS}>Объект</label>
                </div>
                <input
                  type="text"
                  value={constructionObject}
                  onChange={(e) => onChangeConstructionObject(e.target.value)}
                  placeholder="Наименование объекта строительства"
                  className={INPUT_CLS}
                />
              </div>
              <div className="md:col-span-4">
                <div className={LABEL_ROW_CLS}>
                  <label className={LABEL_TEXT_CLS}>Привязка, км / ПК</label>
                </div>
                <input
                  type="text"
                  value={pipelineBinding}
                  onChange={(e) => onChangePipelineBinding(e.target.value)}
                  placeholder="Например: км 124+500 — км 128+000"
                  className={INPUT_CLS}
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={rememberAsDefaults}
                onChange={(e) => onChangeRememberAsDefaults(e.target.checked)}
                className="rounded border-slate-300 text-[#1e3799]"
              />
              <span>Сохранить эти реквизиты по умолчанию для объекта</span>
            </label>
          </div>
        )}
      </section>

      {/* Единый блок материала / изделия без заголовка и без добавления позиций */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-3">
            <div className={LABEL_ROW_CLS}>
              <label className={LABEL_TEXT_CLS}>Код ЛРВ *</label>
            </div>
            <input
              type="text"
              list="ic-lrv-codes-list"
              value={lrvCode}
              onChange={(e) => onLrvCodeChange(e.target.value)}
              placeholder="Выберите код ЛРВ"
              className={`${INPUT_CLS} font-mono font-semibold text-[#1e3799]`}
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
            <div className={LABEL_ROW_CLS}>
              <label className={LABEL_TEXT_CLS}>Наименование *</label>
            </div>
            <input
              type="text"
              value={productName}
              onChange={(e) => onChangeProductName(e.target.value)}
              placeholder="Наименование материала или изделия"
              className={INPUT_CLS}
            />
          </div>

          <div className="md:col-span-4">
            <div className={LABEL_ROW_CLS}>
              <label className={LABEL_TEXT_CLS}>Геометрия</label>
            </div>
            <div className="flex gap-1.5">
              <input
                ref={geometryInputRef}
                type="text"
                value={geometry}
                onChange={(e) => onChangeGeometry(e.target.value)}
                placeholder="Например: Ø219×18"
                className={`w-full h-9 px-3 rounded-lg border text-xs font-mono focus:border-[#1e3799] focus:ring-2 focus:ring-[#1e3799]/20 focus:outline-none ${
                  geometryCheck.status === 'mismatch'
                    ? 'border-amber-400 bg-amber-50/70 text-amber-950'
                    : geometryCheck.status === 'match'
                      ? 'border-emerald-300 bg-emerald-50/30 text-slate-900'
                      : 'border-slate-300 bg-white text-slate-900'
                }`}
              />
              <button
                type="button"
                onClick={handleInsertDiameterSymbol}
                title="Вставить символ диаметра"
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-300 bg-slate-50 text-sm font-semibold text-slate-700 hover:bg-slate-100 hover:border-slate-400 transition-colors shrink-0 cursor-pointer"
              >
                Ø
              </button>
            </div>
          </div>
        </div>

        {(geometryCheck.status === 'match' ||
          geometryCheck.status === 'mismatch' ||
          ((geometryCheck.status === 'empty' || geometryCheck.status === 'unparsed') &&
            matchedLrv) ||
          effectiveLrv?.isSubstituted) && (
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
        )}
      </section>
    </>
  );
};
