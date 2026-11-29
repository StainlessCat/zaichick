import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Copy,
  History,
  Lock,
  RotateCcw,
  Search,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import {
  LrvElementCategory,
  LRVItem,
  WeldJoint,
} from '../../types/welding';
import {
  calculateEquivalentDiaInch,
  checkWallThicknessTransition,
  LrvSizeOption,
  mmToInchDiameter,
  resolveLrvConnectionType,
} from '../../utils/weldingLogic';
import { PassportElementSelectorCard as ElementCard } from './PassportElementSelectorCard';

export interface PassportElementsTabProps {
  form: WeldJoint;
  setForm: React.Dispatch<React.SetStateAction<WeldJoint>>;
  allJoints: WeldJoint[];
  copyableLineJoints: WeldJoint[];
  defaultDonorJointId: string;
  rbac: {
    canEditPrepAndWeldingFields: boolean;
  };
  filterLrvBySameDiameter: boolean;
  setFilterLrvBySameDiameter: (v: boolean) => void;
  allowCrossRdLrv: boolean;
  setAllowCrossRdLrv: (v: boolean) => void;
  availableLrvItems: LRVItem[];
  baseLrvOptionsForElem2: LRVItem[];
  elem1Diam: number;
  elem2Diam: number;
  diameterValidation: { isMatch: boolean; message: string };
  elem1TypeFilter: LrvElementCategory;
  setElem1TypeFilter: (v: LrvElementCategory) => void;
  elem1SizeFilter: string;
  setElem1SizeFilter: (v: string) => void;
  elem1AvailableSizes: LrvSizeOption[];
  elem1SearchQuery: string;
  setElem1SearchQuery: (v: string) => void;
  elem1AutoSelectedCode?: string | null;
  elem2TypeFilter: LrvElementCategory;
  setElem2TypeFilter: (v: LrvElementCategory) => void;
  elem2SizeFilter: string;
  setElem2SizeFilter: (v: string) => void;
  elem2AvailableSizes: LrvSizeOption[];
  elem2SearchQuery: string;
  setElem2SearchQuery: (v: string) => void;
  elem2AutoSelectedCode?: string | null;
  filteredLrvOptionsElem1: LRVItem[];
  filteredLrvOptionsElem2: LRVItem[];
  selectedLrv1Item?: LRVItem;
  selectedLrv2Item?: LRVItem;
  handleSelectLrv1: (code: string) => void;
  handleSelectLrv2: (code: string) => void;
  handleClearElem1: () => void;
  handleClearElem2: () => void;
  handleCopyElementsFromJoint: (donorJointId: string) => WeldJoint | null;
  handleCopyElem1ToElem2: () => void;
  handleSwapElements: () => void;
  formatLrvOptionLabel: (item: LRVItem) => string;
  onOpenLrvImport?: () => void;
}

export const PassportElementsTab: React.FC<PassportElementsTabProps> = ({
  form,
  setForm,
  allJoints,
  copyableLineJoints,
  defaultDonorJointId,
  rbac,
  filterLrvBySameDiameter,
  setFilterLrvBySameDiameter,
  allowCrossRdLrv,
  setAllowCrossRdLrv,
  availableLrvItems,
  baseLrvOptionsForElem2,
  elem1Diam,
  elem2Diam,
  diameterValidation,
  elem1TypeFilter,
  setElem1TypeFilter,
  elem1SizeFilter,
  setElem1SizeFilter,
  elem1AvailableSizes,
  elem1SearchQuery,
  setElem1SearchQuery,
  elem2TypeFilter,
  setElem2TypeFilter,
  elem2SizeFilter,
  setElem2SizeFilter,
  elem2AvailableSizes,
  elem2SearchQuery,
  setElem2SearchQuery,
  filteredLrvOptionsElem1,
  filteredLrvOptionsElem2,
  selectedLrv1Item,
  selectedLrv2Item,
  handleSelectLrv1,
  handleSelectLrv2,
  handleClearElem1,
  handleClearElem2,
  handleCopyElementsFromJoint,
  handleCopyElem1ToElem2,
  handleSwapElements,
}) => {
  const [selectedDonorId, setSelectedDonorId] = useState<string>(defaultDonorJointId);
  const [copiedDonorNotice, setCopiedDonorNotice] = useState<string | null>(null);

  useEffect(() => {
    if (
      !selectedDonorId ||
      !copyableLineJoints.some((j) => j.id === selectedDonorId)
    ) {
      setSelectedDonorId(defaultDonorJointId);
    }
  }, [copyableLineJoints, defaultDonorJointId, selectedDonorId]);

  useEffect(() => {
    setCopiedDonorNotice(null);
  }, [form.id, form.uniqueLineId]);

  const elem1Wall = form.elem1WallThickness ?? form.wallThickness ?? 0;
  const elem2Wall = form.elem2WallThickness ?? form.wallThickness ?? 0;

  const formatDonorOption = (j: WeldJoint) => {
    const e1 = j.elem1Name || j.lrv1Code || '—';
    const e2 = j.elem2Name || j.lrv2Code || '—';
    const dims = j.diameterMm > 0 ? ` · Ø${j.diameterMm}×${j.wallThickness} мм` : '';
    return `Стык № ${j.jointNumber} · ${e1} + ${e2}${dims}`;
  };

  const handleApplyDonorCopy = () => {
    if (!selectedDonorId) return;
    const copied = handleCopyElementsFromJoint(selectedDonorId);
    if (copied) {
      setCopiedDonorNotice(`Скопированы оба элемента из стыка № ${copied.jointNumber}`);
    }
  };

  return (
    <fieldset
      disabled={!rbac.canEditPrepAndWeldingFields}
      className={`space-y-4 border-0 p-0 m-0 min-w-0 ${
        !rbac.canEditPrepAndWeldingFields
          ? 'opacity-75 pointer-events-none select-none'
          : ''
      }`}
    >
      <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div className="flex items-center gap-3">
            <h3 className="text-xs font-bold text-slate-900">
              Свариваемые элементы
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={filterLrvBySameDiameter}
                onChange={(e) => setFilterLrvBySameDiameter(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-slate-300 text-[#1e3799]"
              />
              <span>
                Подбирать Элемент 2 по диаметру Элемента 1
                {elem1Diam > 0 ? ` · Ø${elem1Diam} мм` : ''}
              </span>
            </label>

            {!allowCrossRdLrv ? (
              <button
                type="button"
                onClick={() => setAllowCrossRdLrv(true)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#e8f1fc] text-[#1e3799] text-[11px] font-medium border border-sky-200 cursor-pointer hover:bg-sky-100 transition-colors"
              >
                <Lock className="w-3 h-3" />
                <span>ЛРВ по РД · {availableLrvItems.length} · Снять ограничение</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAllowCrossRdLrv(false)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-50 text-amber-800 text-[11px] font-semibold border border-amber-300 cursor-pointer hover:bg-amber-100 transition-colors"
              >
                <Unlock className="w-3 h-3" />
                <span>ЛРВ из всех РД · Вернуть ограничение</span>
              </button>
            )}
          </div>
        </div>

        {/* Панель копирования элементов из выбранного стыка текущей линии */}
        {copyableLineJoints.length > 0 && rbac.canEditPrepAndWeldingFields && (
          <div className="px-3 py-2 rounded-lg bg-[#f4f8fe] border border-sky-200/90 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <History className="w-3.5 h-3.5 text-[#1e3799] shrink-0" />
              <span className="text-[11px] font-semibold text-slate-700 shrink-0">
                Источник на линии:
              </span>
              <select
                value={selectedDonorId}
                onChange={(e) => {
                  setSelectedDonorId(e.target.value);
                  setCopiedDonorNotice(null);
                }}
                aria-label="Выбор стыка-источника для копирования элементов"
                className="min-w-0 flex-1 max-w-md px-2 py-1 bg-white border border-slate-300 rounded text-[11px] font-mono tabular-nums font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#1e3799]"
              >
                {copyableLineJoints.map((j) => (
                  <option key={j.id} value={j.id}>
                    {formatDonorOption(j)}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {copiedDonorNotice && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{copiedDonorNotice}</span>
                </span>
              )}
              <button
                type="button"
                onClick={handleApplyDonorCopy}
                disabled={!selectedDonorId}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#1e3799] text-white text-[11px] font-semibold hover:bg-[#15276e] disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                <span>Заполнить из стыка</span>
              </button>
            </div>
          </div>
        )}

        {/* Индикатор проверки совпадения диаметров обоих элементов */}
        <div
          className={`px-3 py-2 rounded-lg text-xs flex items-center justify-between gap-2 ${
            elem1Diam === 0 && elem2Diam === 0
              ? 'bg-slate-50 border border-slate-200 text-slate-600'
              : diameterValidation.isMatch
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
              : 'bg-red-50 border border-red-300 text-red-900 font-bold'
          }`}
        >
          <div className="flex items-center gap-2">
            {elem1Diam === 0 && elem2Diam === 0 ? (
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
            ) : diameterValidation.isMatch ? (
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>
              {elem1Diam === 0 && elem2Diam === 0
                ? 'Выберите свариваемые элементы из базы ЛРВ или скопируйте их из другого стыка линии'
                : diameterValidation.message}
            </span>
          </div>
          <span className="font-mono tabular-nums text-xs font-bold shrink-0">
            Эл.1: {elem1Diam > 0 ? `Ø${elem1Diam}×${elem1Wall} мм` : '—'} · Эл.2:{' '}
            {elem2Diam > 0 ? `Ø${elem2Diam}×${elem2Wall} мм` : '—'}
            {elem1Diam > 0
              ? ` · Экв. ${calculateEquivalentDiaInch(elem1Diam, elem1Wall)}"`
              : ''}
          </span>
        </div>

        {/* Проверка разнотолщинности по п. 14.3 СТО Газпром 15-1.1-002-2023 */}
        {(() => {
          if (elem1Wall <= 0 || elem2Wall <= 0) return null;
          const thicknessCheck = checkWallThicknessTransition(elem1Wall, elem2Wall);
          if (!thicknessCheck.isDifferentThickness) return null;

          if (thicknessCheck.isDirectWeldingForbidden) {
            return (
              <div className="px-3 py-2.5 rounded-lg text-xs bg-red-100 border-2 border-red-400 text-red-950 flex items-start gap-2.5 shadow-xs">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="font-bold text-red-900">
                    Прямая сварка разнотолщинных элементов запрещена · СТО Газпром 15-1.1-002-2023 п. 14.3
                  </div>
                  <div className="text-[11px] text-red-800 leading-relaxed">
                    {thicknessCheck.error}
                  </div>
                </div>
              </div>
            );
          }

          if (thicknessCheck.requiresBevel) {
            return (
              <div className="px-3 py-2 rounded-lg text-xs bg-amber-50 border border-amber-300 text-amber-950 flex items-start gap-2.5 shadow-2xs">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="font-bold text-amber-900">
                    Разнотолщинное соединение: требуется разделка кромок · п. 14.3 СТО 15-1.1-002-2023
                  </div>
                  <div className="text-[11px] text-amber-800 leading-relaxed">
                    {thicknessCheck.warning}
                  </div>
                </div>
              </div>
            );
          }

          return null;
        })()}

        {/* Карточки «Элемент 1» — [Иконки Копировать и Поменять местами] — «Элемент 2» */}
        <div className="grid grid-cols-1 lg:grid-cols-11 gap-3 items-stretch">
          <ElementCard
            slot={1}
            form={form}
            setForm={setForm}
            allJoints={allJoints}
            disabled={!rbac.canEditPrepAndWeldingFields}
            diam={elem1Diam}
            wall={elem1Wall}
            diameterIsMatch={true}
            typeFilter={elem1TypeFilter}
            setTypeFilter={setElem1TypeFilter}
            sizeFilter={elem1SizeFilter}
            setSizeFilter={setElem1SizeFilter}
            availableSizes={elem1AvailableSizes}
            searchQuery={elem1SearchQuery}
            setSearchQuery={setElem1SearchQuery}
            lrvPoolForCodeSearch={availableLrvItems}
            filteredLrvOptions={filteredLrvOptionsElem1}
            selectedLrvItem={selectedLrv1Item}
            onSelectLrv={handleSelectLrv1}
            onClearElement={handleClearElem1}
          />

          {/* ЦЕНТРАЛЬНАЯ КОЛОНКА: Копировать 1->2 и Поменять местами 1<->2 */}
          <div className="lg:col-span-1 flex lg:flex-col items-center justify-center gap-2 py-1">
            <button
              type="button"
              onClick={handleCopyElem1ToElem2}
              aria-label="Скопировать данные из Элемента 1 в Элемент 2"
              title="Скопировать данные из Элемента 1 в Элемент 2"
              className="p-2.5 rounded-xl bg-[#e8f1fc] border border-[#1e3799]/30 text-[#1e3799] hover:bg-[#1e3799] hover:text-white transition-colors shadow-2xs cursor-pointer"
            >
              <Copy className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleSwapElements}
              aria-label="Поменять местами Элемент 1 и Элемент 2"
              title="Поменять местами Элемент 1 и Элемент 2"
              className="p-2.5 rounded-xl bg-[#e8f1fc] border border-[#1e3799]/30 text-[#1e3799] hover:bg-[#1e3799] hover:text-white transition-colors shadow-2xs cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>
          </div>

          <ElementCard
            slot={2}
            form={form}
            setForm={setForm}
            allJoints={allJoints}
            disabled={!rbac.canEditPrepAndWeldingFields}
            diam={elem2Diam}
            wall={elem2Wall}
            diameterIsMatch={elem2Diam === 0 || diameterValidation.isMatch}
            typeFilter={elem2TypeFilter}
            setTypeFilter={setElem2TypeFilter}
            sizeFilter={elem2SizeFilter}
            setSizeFilter={setElem2SizeFilter}
            availableSizes={elem2AvailableSizes}
            searchQuery={elem2SearchQuery}
            setSearchQuery={setElem2SearchQuery}
            lrvPoolForCodeSearch={baseLrvOptionsForElem2}
            filteredLrvOptions={filteredLrvOptionsElem2}
            selectedLrvItem={selectedLrv2Item}
            onSelectLrv={handleSelectLrv2}
            onClearElement={handleClearElem2}
          />
        </div>
      </div>
    </fieldset>
  );
};
