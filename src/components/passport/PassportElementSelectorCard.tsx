import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  RotateCcw,
  Scissors,
  Search,
  X,
} from 'lucide-react';
import { useAuth, useIsDbConnected } from '../../context';
import { IncomingControlDocPreviewModal } from '../incomingControl/IncomingControlDocPreviewModal';
import {
  LrvElementCategory,
  LRVItem,
  WeldJoint,
} from '../../types/welding';
import {
  detectLrvElementType,
  LrvSizeOption,
  LRV_ELEMENT_TYPE_OPTIONS,
  mmToInchDiameter,
  normalizeDecimalInput,
  parseDecimalNumber,
  resolveLrvConnectionType,
  resolveLrvItemCategory,
} from '../../utils/weldingLogic';
import {
  computeBasePipeSpoolUsage,
  getNextPipeSpoolNumber,
  parseSpoolFactoryNumber,
  resolveEffectivePipeLengthLimitM,
} from '../../utils/pipe/pipeSpool';
import {
  applyTraceabilitySuggestionToElement,
  buildElementTraceabilitySuggestions,
  computeElementTypeMismatchState,
  filterSizeOptionsLive,
  formatSizeFilterKeyLabel,
  searchLrvCodeSuggestions,
  TraceabilityField,
  TraceabilitySuggestion,
} from '../../utils/passportSmartInput';
import {
  SmartAutocompleteInput,
  SmartAutocompleteOption,
} from './SmartAutocompleteInput';
import { resolveEffectiveLrvFields } from '../../utils/materialControlLogic';
import { PassportNonProjectBadge } from './PassportNonProjectBadge';

function filterTraceabilityOptions(
  suggestions: TraceabilitySuggestion[],
  query: string
): SmartAutocompleteOption<TraceabilitySuggestion>[] {
  const cleanQuery = (query || '').trim().toLowerCase();
  const isExact =
    cleanQuery.length > 0 &&
    suggestions.some((s) => s.value.toLowerCase() === cleanQuery);

  const visible =
    !cleanQuery || isExact
      ? suggestions
      : suggestions.filter(
          (s) =>
            s.value.toLowerCase().includes(cleanQuery) ||
            s.meta.toLowerCase().includes(cleanQuery)
        );

  return visible.slice(0, 20).map((s) => ({
    key: `${s.source}:${s.value}`,
    value: s.value,
    label: s.value,
    accentLabel:
      s.source === 'avk'
        ? 'АВК'
        : s.source === 'history_same_lrv'
        ? 'ЛРВ'
        : 'История',
    meta: s.meta,
    danger: Boolean(s.isExhausted),
    data: s,
  }));
}

function formatCompactMaterialDisplay(
  selectedLrvItem?: LRVItem,
  elemName?: string
): string {
  if (selectedLrvItem) {
    const eff = resolveEffectiveLrvFields(selectedLrvItem).effective;
    const dims = selectedLrvItem.diameterMm2
      ? `Ø${eff.diameterMm}×${eff.wallThickness} / Ø${selectedLrvItem.diameterMm2}×${selectedLrvItem.wallThickness2 ?? eff.wallThickness}`
      : `Ø${eff.diameterMm}×${eff.wallThickness}`;
    const parts = [eff.shortName];
    if (eff.material) parts.push(`ст. ${eff.material}`);
    parts.push(dims);
    return parts.join(' · ');
  }
  return elemName || '';
}

export interface PassportElementSelectorCardProps {
  slot: 1 | 2;
  form: WeldJoint;
  setForm: React.Dispatch<React.SetStateAction<WeldJoint>>;
  allJoints: WeldJoint[];
  disabled: boolean;
  diam: number;
  wall: number;
  diameterIsMatch: boolean;
  typeFilter: LrvElementCategory;
  setTypeFilter: (v: LrvElementCategory) => void;
  sizeFilter: string;
  setSizeFilter: (v: string) => void;
  availableSizes: LrvSizeOption[];
  searchQuery: string;
  setSearchQuery: (v: string) => void;
  lrvPoolForCodeSearch: LRVItem[];
  filteredLrvOptions: LRVItem[];
  selectedLrvItem?: LRVItem;
  onSelectLrv: (code: string) => void;
  onClearElement: () => void;
}

export const PassportElementSelectorCard: React.FC<PassportElementSelectorCardProps> = ({
  slot,
  form,
  setForm,
  allJoints,
  disabled,
  diam,
  wall,
  diameterIsMatch,
  typeFilter,
  setTypeFilter,
  sizeFilter,
  setSizeFilter,
  availableSizes,
  searchQuery,
  setSearchQuery,
  lrvPoolForCodeSearch,
  filteredLrvOptions,
  selectedLrvItem,
  onSelectLrv,
  onClearElement,
}) => {
  const { isAuthenticated } = useAuth();
  const isDbConnected = useIsDbConnected();
  const [isScansModalOpen, setIsScansModalOpen] = useState(false);

  const isFirst = slot === 1;
  const lrvCode = isFirst ? form.lrv1Code : form.lrv2Code;
  const elemName = isFirst ? form.elem1Name : form.elem2Name;
  const elemMaterial = isFirst ? form.elem1Material : form.elem2Material;
  const elemNtd = isFirst ? form.elem1Ntd : form.elem2Ntd;
  const elemManufacturer = isFirst ? form.elem1Manufacturer : form.elem2Manufacturer;
  const factoryNumber = isFirst ? form.elem1FactoryNumber || '' : form.elem2FactoryNumber || '';
  const lengthVal = isFirst ? form.elem1Length || '' : form.elem2Length || '';
  const certNumber = isFirst ? form.elem1CertNumber || '' : form.elem2CertNumber || '';
  const heatNumber = isFirst ? form.elem1HeatNumber || '' : form.elem2HeatNumber || '';
  const batchNumber = isFirst ? form.elem1BatchNumber || '' : form.elem2BatchNumber || '';

  // Проверка несоответствия данных заполненной карточки выбранному типу элемента
  const selectedCategory = useMemo(() => {
    if (selectedLrvItem) return resolveLrvItemCategory(selectedLrvItem);
    if (elemName) return detectLrvElementType(elemName);
    return null;
  }, [selectedLrvItem, elemName]);

  const hasFilledMaterial = Boolean(lrvCode || elemName || diam > 0);

  const { isSizeMismatch, isMaterialMismatch } = useMemo(
    () =>
      computeElementTypeMismatchState({
        typeFilter,
        sizeFilter,
        availableSizesForType: availableSizes,
        selectedCategory,
        hasFilledMaterial,
        diam,
        wall,
      }),
    [typeFilter, sizeFilter, availableSizes, selectedCategory, hasFilledMaterial, diam, wall]
  );

  // Локальный текст живого поиска типоразмера
  const activeSizeLabel = useMemo(
    () => formatSizeFilterKeyLabel(sizeFilter, availableSizes),
    [sizeFilter, availableSizes]
  );

  const [sizeInputText, setSizeInputText] = useState(activeSizeLabel);

  // Локальный текст объединённого поля «Поиск + Выбор изделия из базы ЛРВ»
  const activeMaterialLabel = useMemo(
    () => formatCompactMaterialDisplay(selectedLrvItem, elemName),
    [selectedLrvItem, elemName]
  );

  const [materialInputText, setMaterialInputText] = useState(activeMaterialLabel);
  const [isMaterialFocused, setIsMaterialFocused] = useState(false);
  const [bundleFilledHint, setBundleFilledHint] = useState<string | null>(null);

  useEffect(() => {
    setSizeInputText(activeSizeLabel);
  }, [activeSizeLabel]);

  useEffect(() => {
    if (!isMaterialFocused) {
      setMaterialInputText(activeMaterialLabel);
    }
  }, [activeMaterialLabel, isMaterialFocused]);

  useEffect(() => {
    setBundleFilledHint(null);
  }, [form.id, lrvCode]);

  const sizeOptions = useMemo<SmartAutocompleteOption<LrvSizeOption | null>[]>(() => {
    const query =
      sizeInputText.trim() === activeSizeLabel.trim() ? '' : sizeInputText;
    const filtered = filterSizeOptionsLive(availableSizes, query);
    const items: SmartAutocompleteOption<LrvSizeOption | null>[] = [];
    if (!query.trim()) {
      items.push({
        key: 'all',
        value: 'all',
        label: 'Все размеры',
        accentLabel: String(availableSizes.length),
        data: null,
      });
    }
    for (const sz of filtered) {
      items.push({
        key: sz.key,
        value: sz.key,
        label: sz.label,
        data: sz,
      });
    }
    return items;
  }, [availableSizes, sizeInputText, activeSizeLabel]);

  const materialOptions = useMemo<SmartAutocompleteOption<LRVItem>[]>(() => {
    return filteredLrvOptions.map((item) => {
      const resolved = resolveEffectiveLrvFields(item);
      const eff = resolved.effective;
      const dims = item.diameterMm2
        ? `Ø${eff.diameterMm}×${eff.wallThickness} / Ø${item.diameterMm2}×${item.wallThickness2 ?? eff.wallThickness}`
        : `Ø${eff.diameterMm}×${eff.wallThickness}`;
      const metaParts: string[] = [];
      if (eff.material) metaParts.push(`ст. ${eff.material}`);
      if (eff.manufacturer) metaParts.push(eff.manufacturer);
      if (eff.ntd) metaParts.push(eff.ntd);
      metaParts.push(`ЛРВ ${eff.lrvCode}`);
      if (resolved.isSubstituted) {
        metaParts.push('непроектная замена');
      }
      if (item.status === 'superseded' || item.status === 'archived') {
        metaParts.push(`аннулирована · ${item.replacementLetter || 'заменена'}`);
      }
      return {
        key: item.id,
        value: item.lrvCode,
        label: eff.shortName,
        accentLabel: dims,
        meta: metaParts.join(' · '),
        data: item,
      };
    });
  }, [filteredLrvOptions]);

  const lrvCodeOptions = useMemo<SmartAutocompleteOption<LRVItem>[]>(() => {
    const matched = searchLrvCodeSuggestions(lrvPoolForCodeSearch, lrvCode || '', 25);
    return matched.map((item) => {
      const eff = resolveEffectiveLrvFields(item).effective;
      const dims = item.diameterMm2
        ? `Ø${eff.diameterMm}×${eff.wallThickness} / Ø${item.diameterMm2}×${item.wallThickness2 ?? eff.wallThickness}`
        : `Ø${eff.diameterMm}×${eff.wallThickness}`;
      const metaParts = [eff.shortName];
      if (eff.material) metaParts.push(`ст. ${eff.material}`);
      if (eff.manufacturer) metaParts.push(eff.manufacturer);
      return {
        key: item.id,
        value: item.lrvCode,
        label: eff.lrvCode,
        accentLabel: dims,
        meta: metaParts.join(' · '),
        data: item,
      };
    });
  }, [lrvPoolForCodeSearch, lrvCode]);

  const traceability = useMemo(
    () =>
      buildElementTraceabilitySuggestions({
        selectedLrvItem,
        allJoints,
        currentJointId: form.id,
        elemName,
        elemMaterial,
        elemDiameterMm: diam,
      }),
    [selectedLrvItem, allJoints, form.id, elemName, elemMaterial, diam]
  );

  const factoryOptions = useMemo(
    () => filterTraceabilityOptions(traceability.factoryNumber, factoryNumber),
    [traceability.factoryNumber, factoryNumber]
  );
  const certOptions = useMemo(
    () => filterTraceabilityOptions(traceability.certNumber, certNumber),
    [traceability.certNumber, certNumber]
  );
  const heatOptions = useMemo(
    () => filterTraceabilityOptions(traceability.heatNumber, heatNumber),
    [traceability.heatNumber, heatNumber]
  );
  const batchOptions = useMemo(
    () => filterTraceabilityOptions(traceability.batchNumber, batchNumber),
    [traceability.batchNumber, batchNumber]
  );

  const isPipeElement = selectedCategory === 'Труба';
  const parsedPipeSpool = useMemo(
    () => parseSpoolFactoryNumber(factoryNumber),
    [factoryNumber]
  );
  const pipeLengthLimit = useMemo(
    () =>
      resolveEffectivePipeLengthLimitM({
        lrvItem: selectedLrvItem,
        baseFactoryNumber: parsedPipeSpool.baseFactoryNumber || factoryNumber,
      }),
    [selectedLrvItem, parsedPipeSpool.baseFactoryNumber, factoryNumber]
  );
  const maxAllowedPipeLengthM = pipeLengthLimit.maxLengthM;
  const pipeSpoolUsage = useMemo(() => {
    if (!isPipeElement || !parsedPipeSpool.baseFactoryNumber) return null;
    return computeBasePipeSpoolUsage(
      parsedPipeSpool.baseFactoryNumber,
      form,
      allJoints,
      undefined,
      maxAllowedPipeLengthM
    );
  }, [isPipeElement, parsedPipeSpool.baseFactoryNumber, form, allJoints, maxAllowedPipeLengthM]);

  const pipeLenNum = parseDecimalNumber(lengthVal);
  const minPipeLenM = diam > 0 ? 2 * (diam / 1000) : 0;
  const isPipeTooLong =
    isPipeElement && pipeLenNum !== undefined && pipeLenNum > maxAllowedPipeLengthM + 1e-6;
  const isPipeTooShort =
    isPipeElement &&
    pipeLenNum !== undefined &&
    pipeLenNum > 0 &&
    diam > 0 &&
    pipeLenNum < minPipeLenM - 1e-6;
  const isSpoolTotalExceeded = Boolean(
    pipeSpoolUsage && pipeSpoolUsage.totalLengthM > maxAllowedPipeLengthM + 1e-6
  );

  const handleSelectTraceability = (
    field: TraceabilityField,
    opt: SmartAutocompleteOption<TraceabilitySuggestion>
  ) => {
    if (!opt.data) return;
    const suggestion = opt.data;
    setForm((prev) =>
      applyTraceabilitySuggestionToElement(prev, slot, field, suggestion)
    );
    const hasLinkedBundle = Boolean(
      suggestion.bundle &&
        [
          suggestion.bundle.certNumber,
          suggestion.bundle.heatNumber,
          suggestion.bundle.batchNumber,
        ].filter(Boolean).length >= 2
    );
    if (hasLinkedBundle) {
      setBundleFilledHint(
        suggestion.source === 'avk'
          ? 'Подтянута связка сертификат · плавка · партия из АВК'
          : 'Подтянута связка сертификат · плавка · партия из истории'
      );
    } else {
      setBundleFilledHint(null);
    }
  };

  const hasAnyElementData = Boolean(
    lrvCode ||
      elemName ||
      elemMaterial ||
      elemNtd ||
      elemManufacturer ||
      diam > 0 ||
      wall > 0 ||
      factoryNumber ||
      lengthVal ||
      certNumber ||
      heatNumber ||
      batchNumber ||
      searchQuery ||
      typeFilter !== 'Все типы' ||
      sizeFilter !== 'all'
  );

  const mismatchTextClass = isMaterialMismatch ? 'text-red-600' : '';

  return (
    <div className="lg:col-span-5 p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 flex flex-col justify-between">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-[#1e3799] whitespace-nowrap shrink-0">
            Элемент {slot}
          </span>
          <div className="flex items-center gap-1.5">
            {(selectedLrvItem || lrvCode) && (
              <button
                type="button"
                onClick={() => setIsScansModalOpen(true)}
                title="Просмотр сканов актов ВК и сертификатов"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:text-[#1e3799] hover:border-[#1e3799]/40 hover:bg-blue-50/50 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Eye className="w-3 h-3 text-[#1e3799]" />
                <span>Сканы ВК</span>
              </button>
            )}
            {!disabled && hasAnyElementData && (
              <button
                type="button"
                onClick={() => {
                  setSizeInputText('');
                  setMaterialInputText('');
                  setBundleFilledHint(null);
                  onClearElement();
                }}
                aria-label={`Очистить все поля Элемента ${slot}`}
                title={`Очистить все поля Элемента ${slot}`}
                className="p-1 rounded border border-slate-200 bg-white text-slate-400 hover:text-rose-700 hover:border-rose-200 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Каскадный подбор: 1. Тип -> 2. Типоразмер -> 3. Поиск и выбор изделия из базы ЛРВ */}
        <div className="p-2.5 rounded-lg bg-white border border-slate-200/90 space-y-2">
          <div className="grid grid-cols-12 gap-1.5">
            <div className="col-span-6">
              <div className="flex items-center justify-between gap-1 mb-0.5">
                <label className="block text-[10px] font-bold text-slate-600">
                  1. Тип элемента
                </label>
                {!disabled && typeFilter !== 'Все типы' && (
                  <button
                    type="button"
                    onClick={() => setTypeFilter('Все типы')}
                    aria-label={`Сбросить тип элемента ${slot}`}
                    title="Сбросить тип элемента"
                    className="p-0.5 rounded text-slate-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
              <select
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value as LrvElementCategory);
                }}
                aria-label={`Тип элемента ${slot}`}
                className="w-full px-2 py-1 bg-slate-50 border border-slate-300 rounded text-[11px] font-semibold text-[#1e3799] focus:outline-none focus:ring-1 focus:ring-[#1e3799]"
              >
                {LRV_ELEMENT_TYPE_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t === 'Все типы' ? 'Все типы деталей' : t}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-span-6">
              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                2. Типоразмер
              </label>
              <SmartAutocompleteInput<LrvSizeOption | null>
                value={sizeInputText}
                onChangeText={(nextText) => {
                  setSizeInputText(nextText);
                  if (!nextText.trim() && sizeFilter !== 'all') {
                    setSizeFilter('all');
                  }
                }}
                onSelectOption={(opt) => {
                  if (!opt.data || opt.value === 'all') {
                    setSizeFilter('all');
                    setSizeInputText('');
                  } else {
                    setSizeFilter(opt.data.key);
                    setSizeInputText(opt.data.label);
                  }
                }}
                onClear={() => {
                  setSizeFilter('all');
                  setSizeInputText('');
                }}
                onBlurWithoutSelect={() => {
                  setSizeInputText(activeSizeLabel);
                }}
                options={sizeOptions}
                selectedKey={sizeFilter}
                placeholder={`Все размеры · ${availableSizes.length}`}
                ariaLabel={`Типоразмер Элемента ${slot}`}
                emptyText="Типоразмер не найден"
                clearTitle="Сбросить типоразмер"
                showChevron
                clearable
                disabled={disabled}
                inputClassName={`px-2 py-1 bg-slate-50 border rounded text-[11px] font-mono tabular-nums font-semibold ${
                  isSizeMismatch
                    ? 'border-red-400 text-red-600'
                    : 'border-slate-300 text-slate-800'
                }`}
              />
            </div>
          </div>

          {/* Объединённое поле поиска и выбора изделия из базы ЛРВ */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-0.5">
              <label className="text-[10px] font-bold text-slate-600">
                3. Изделие из базы ЛРВ
              </label>
              <span className="text-[10px] font-mono tabular-nums text-slate-500">
                найдено: {filteredLrvOptions.length}
              </span>
            </div>
            <SmartAutocompleteInput<LRVItem>
              value={materialInputText}
              onFocusChange={(focused) => {
                setIsMaterialFocused(focused);
                if (!focused) {
                  setMaterialInputText(activeMaterialLabel);
                  if (searchQuery) setSearchQuery('');
                }
              }}
              onChangeText={(nextText) => {
                setMaterialInputText(nextText);
                setSearchQuery(nextText);
              }}
              onSelectOption={(opt) => {
                const code = opt.data ? opt.data.lrvCode : opt.value;
                onSelectLrv(code);
                if (opt.data) {
                  setMaterialInputText(formatCompactMaterialDisplay(opt.data));
                }
              }}
              onClear={() => {
                setMaterialInputText('');
                setSearchQuery('');
                onSelectLrv('');
              }}
              onBlurWithoutSelect={() => {
                setMaterialInputText(activeMaterialLabel);
                if (searchQuery) setSearchQuery('');
              }}
              options={materialOptions}
              selectedKey={selectedLrvItem?.id}
              placeholder="Поиск и выбор: марка стали, завод, ГОСТ, ЛРВ..."
              ariaLabel={`Изделие Элемент ${slot} из базы ЛРВ`}
              emptyText="Подходящие материалы не найдены"
              clearTitle="Очистить выбранный материал"
              leadingIcon={<Search className="w-3 h-3 text-slate-400" />}
              showChevron
              clearable
              disabled={disabled}
              inputClassName={`py-1.5 bg-white border rounded text-xs font-semibold ${
                isMaterialMismatch
                  ? 'border-red-400 text-red-600'
                  : 'border-[#1e3799] text-[#1e3799]'
              }`}
            />
          </div>

          {/* Прямой ввод кода ЛРВ с автодополнением ближайших совпадений */}
          <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between gap-2">
            <span className="text-[10px] text-slate-500 shrink-0">
              Код ЛРВ:
            </span>
            <div className="w-40">
              <SmartAutocompleteInput<LRVItem>
                value={lrvCode || ''}
                onChangeText={(nextText) => onSelectLrv(nextText.trim())}
                onSelectOption={(opt) => {
                  if (opt.data) {
                    onSelectLrv(opt.data.lrvCode);
                  } else {
                    onSelectLrv(opt.value);
                  }
                }}
                onClear={() => onSelectLrv('')}
                options={lrvCodeOptions}
                selectedKey={selectedLrvItem?.id}
                placeholder="Введите код ЛРВ..."
                ariaLabel={`Прямой ввод кода ЛРВ Элемент ${slot}`}
                emptyText="Код ЛРВ не найден в каталоге"
                clearTitle="Очистить код ЛРВ"
                dropdownAlign="right"
                dropdownClassName="w-72"
                clearable
                disabled={disabled}
                inputClassName={`px-2 py-0.5 bg-slate-50 border rounded text-[11px] font-mono tabular-nums font-bold ${
                  isMaterialMismatch
                    ? 'border-red-400 text-red-600'
                    : 'border-slate-300 text-[#1e3799]'
                }`}
              />
            </div>
          </div>
        </div>

        {selectedLrvItem?.diameterMm2 && (
          <div className="flex items-center justify-between gap-1 px-2 py-1 rounded bg-[#e8f1fc] border border-sky-200 text-[11px]">
            <span className="text-[#1e3799] font-medium">Торец детали:</span>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => {
                  setSizeFilter(
                    `${selectedLrvItem.diameterMm}x${selectedLrvItem.wallThickness}`
                  );
                  setForm((prev) =>
                    isFirst
                      ? {
                          ...prev,
                          elem1DiameterMm: selectedLrvItem.diameterMm,
                          elem1WallThickness: selectedLrvItem.wallThickness,
                          diameterMm: selectedLrvItem.diameterMm,
                          diameterInch: mmToInchDiameter(selectedLrvItem.diameterMm),
                          wallThickness: selectedLrvItem.wallThickness,
                        }
                      : {
                          ...prev,
                          elem2DiameterMm: selectedLrvItem.diameterMm,
                          elem2WallThickness: selectedLrvItem.wallThickness,
                        }
                  );
                }}
                className={`px-2 py-0.5 rounded font-mono tabular-nums border cursor-pointer ${
                  diam === selectedLrvItem.diameterMm
                    ? 'bg-[#1e3799] text-white border-[#1e3799]'
                    : 'bg-white text-[#1e3799] border-sky-300'
                }`}
              >
                Ø1: {selectedLrvItem.diameterMm}×{selectedLrvItem.wallThickness}
              </button>
              <button
                type="button"
                onClick={() => {
                  const wt2 =
                    selectedLrvItem.wallThickness2 ?? selectedLrvItem.wallThickness;
                  setSizeFilter(`${selectedLrvItem.diameterMm2!}x${wt2}`);
                  setForm((prev) =>
                    isFirst
                      ? {
                          ...prev,
                          elem1DiameterMm: selectedLrvItem.diameterMm2!,
                          elem1WallThickness: wt2,
                          diameterMm: selectedLrvItem.diameterMm2!,
                          diameterInch: mmToInchDiameter(selectedLrvItem.diameterMm2!),
                          wallThickness: wt2,
                        }
                      : {
                          ...prev,
                          elem2DiameterMm: selectedLrvItem.diameterMm2!,
                          elem2WallThickness: wt2,
                        }
                  );
                }}
                className={`px-2 py-0.5 rounded font-mono tabular-nums border cursor-pointer ${
                  diam === selectedLrvItem.diameterMm2
                    ? 'bg-[#1e3799] text-white border-[#1e3799]'
                    : 'bg-white text-[#1e3799] border-sky-300'
                }`}
              >
                Ø2: {selectedLrvItem.diameterMm2}×
                {selectedLrvItem.wallThickness2 ?? selectedLrvItem.wallThickness}
              </button>
            </div>
          </div>
        )}

        <PassportNonProjectBadge lrvItem={selectedLrvItem} />

        {/* Справочные характеристики элемента из базы ЛРВ */}
        <div className="grid grid-cols-2 gap-2">
          <div className="col-span-2">
            <div className="flex items-center justify-between text-[11px] text-slate-500 mb-0.5">
              <span>Краткое наименование</span>
              <span
                className={`font-mono text-[10px] font-semibold ${
                  isMaterialMismatch ? 'text-red-600' : 'text-[#1e3799]'
                }`}
              >
                {selectedLrvItem
                  ? `${resolveLrvItemCategory(selectedLrvItem)}${
                      resolveLrvItemCategory(selectedLrvItem) === 'ЗРА'
                        ? ` · ${resolveLrvConnectionType(selectedLrvItem)}`
                        : ''
                    }`
                  : elemName
                  ? detectLrvElementType(elemName)
                  : '—'}
              </span>
            </div>
            <div
              aria-label={`Наименование Элемента ${slot} из базы ЛРВ`}
              className={`w-full px-2.5 py-1.5 bg-slate-100/90 border border-slate-200 rounded text-xs font-semibold select-all ${
                mismatchTextClass || 'text-slate-800'
              }`}
            >
              {elemName || '—'}
            </div>
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-0.5">
              Диаметр Ø, мм
            </label>
            <div
              aria-label={`Диаметр Элемента ${slot}`}
              className={`w-full px-2.5 py-1.5 border rounded text-xs font-mono tabular-nums font-bold ${
                isMaterialMismatch
                  ? 'bg-slate-100/90 border-slate-200 text-red-600'
                  : isFirst || diameterIsMatch
                  ? 'bg-slate-100/90 border-slate-200 text-[#1e3799]'
                  : 'bg-red-50 border-red-400 text-red-700'
              }`}
            >
              {diam > 0 ? diam : '—'}
            </div>
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-0.5">
              Толщина S, мм
            </label>
            <div
              className={`w-full px-2.5 py-1.5 bg-slate-100/90 border border-slate-200 rounded text-xs font-mono tabular-nums ${
                mismatchTextClass || 'text-slate-800'
              }`}
            >
              {wall > 0 ? wall : '—'}
            </div>
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-0.5">
              Материал
            </label>
            <div
              className={`w-full px-2.5 py-1.5 bg-slate-100/90 border border-slate-200 rounded text-xs font-mono ${
                mismatchTextClass || 'text-slate-800'
              }`}
            >
              {elemMaterial || '—'}
            </div>
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-0.5">
              НТД
            </label>
            <div
              className={`w-full px-2.5 py-1.5 bg-slate-100/90 border border-slate-200 rounded text-xs truncate ${
                mismatchTextClass || 'text-slate-800'
              }`}
            >
              {elemNtd || '—'}
            </div>
          </div>
          <div className="col-span-2">
            <label className="block text-[11px] text-slate-500 mb-0.5">
              Завод-поставщик
            </label>
            <div
              aria-label={`Завод-поставщик Элемента ${slot}`}
              className={`w-full px-2.5 py-1.5 bg-slate-100/90 border border-slate-200 rounded text-xs truncate ${
                mismatchTextClass || 'text-slate-800'
              }`}
              title={elemManufacturer || selectedLrvItem?.manufacturer || ''}
            >
              {elemManufacturer || selectedLrvItem?.manufacturer || '—'}
            </div>
          </div>
        </div>
      </div>

      {/* Индивидуальные реквизиты и прослеживаемость с автодополнением из АВК и истории */}
      <div className="pt-2 border-t border-slate-200 space-y-2">
        <div className="grid grid-cols-12 gap-2">
          <div className="col-span-7">
            <div className="h-5 flex items-center justify-between gap-1.5 flex-nowrap mb-1">
              <label className="text-[11px] font-bold text-slate-700 leading-none whitespace-nowrap">
                Заводской номер
              </label>
              {isPipeElement && !disabled && factoryNumber.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    const nextSpool = getNextPipeSpoolNumber(
                      factoryNumber,
                      allJoints,
                      form
                    );
                    if (!nextSpool) return;
                    setForm((prev) =>
                      isFirst
                        ? { ...prev, elem1FactoryNumber: nextSpool }
                        : { ...prev, elem2FactoryNumber: nextSpool }
                    );
                  }}
                  title="Присвоить номер катушки"
                  className="inline-flex items-center gap-1 h-5 px-1.5 py-0 rounded border border-sky-200 bg-sky-50 text-[10px] font-semibold leading-none text-[#1e3799] hover:bg-sky-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Scissors className="w-2.5 h-2.5" />
                  <span>Катушка</span>
                </button>
              )}
            </div>
            <SmartAutocompleteInput<TraceabilitySuggestion>
              value={factoryNumber}
              onChangeText={(nextText) =>
                setForm((prev) =>
                  isFirst
                    ? { ...prev, elem1FactoryNumber: nextText }
                    : { ...prev, elem2FactoryNumber: nextText }
                )
              }
              onSelectOption={(opt) =>
                handleSelectTraceability('factoryNumber', opt)
              }
              options={factoryOptions}
              placeholder={`Зав. № детали ${slot}`}
              ariaLabel={`Заводской номер Элемента ${slot}`}
              emptyText="Нет заводских номеров в актах ВК"
              clearTitle="Очистить заводской номер"
              dropdownClassName="w-72"
              clearable
              disabled={disabled}
              inputClassName={`px-2.5 py-1.5 bg-white border border-[#1e3799]/50 rounded text-xs font-mono tabular-nums font-semibold ${
                mismatchTextClass || 'text-slate-900'
              }`}
            />
          </div>
          <div className="col-span-5">
            <div className="h-5 flex items-center mb-1">
              <label className="text-[11px] font-bold text-slate-700 leading-none whitespace-nowrap">
                Длина, м
              </label>
            </div>
            <div className="relative flex items-center">
              <input
                type="text"
                inputMode="decimal"
                value={lengthVal}
                onChange={(e) =>
                  setForm((prev) =>
                    isFirst
                      ? { ...prev, elem1Length: normalizeDecimalInput(e.target.value) }
                      : { ...prev, elem2Length: normalizeDecimalInput(e.target.value) }
                  )
                }
                placeholder={isFirst ? 'Напр.: 11.8' : 'Напр.: 0.35'}
                aria-label={`Длина Элемента ${slot}`}
                className={`w-full pl-2.5 pr-6 py-1.5 bg-white border rounded text-xs font-mono tabular-nums font-semibold focus:outline-none focus:ring-1 focus:ring-[#1e3799] ${
                  isPipeTooLong || isPipeTooShort || isSpoolTotalExceeded
                    ? 'border-amber-500 text-amber-900'
                    : `border-[#1e3799]/50 ${mismatchTextClass || 'text-slate-900'}`
                }`}
              />
              {!disabled && lengthVal && (
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) =>
                      isFirst
                        ? { ...prev, elem1Length: '' }
                        : { ...prev, elem2Length: '' }
                    )
                  }
                  aria-label={`Очистить длину Элемента ${slot}`}
                  title="Очистить длину"
                  className="p-0.5 rounded text-slate-400 hover:text-rose-700 hover:bg-rose-50 absolute right-1 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        </div>

        {isPipeElement &&
          (isPipeTooLong ||
            isPipeTooShort ||
            isSpoolTotalExceeded ||
            (pipeSpoolUsage &&
              (parsedPipeSpool.isSpool || pipeSpoolUsage.spoolCount > 0))) && (
            <div className="space-y-1 text-[10px]">
              {isPipeTooLong && (
                <div className="flex items-center gap-1 text-amber-800 font-medium">
                  <AlertTriangle className="w-3 h-3 shrink-0 text-amber-600" />
                  <span>
                    {pipeLengthLimit.limitSource === 'normative'
                      ? 'Длина трубы превышает 12 м'
                      : `Длина трубы превышает остаток по ${
                          pipeLengthLimit.limitSource === 'lrv_spec'
                            ? 'базе материалов'
                            : 'акту ВК'
                        } (${maxAllowedPipeLengthM.toFixed(2)} м)`}
                  </span>
                </div>
              )}
              {isPipeTooShort && (
                <div className="flex items-center gap-1 text-amber-800 font-medium">
                  <AlertTriangle className="w-3 h-3 shrink-0 text-amber-600" />
                  <span>
                    Длина трубы меньше 2D ({minPipeLenM.toFixed(2)} м при Ø{diam} мм)
                  </span>
                </div>
              )}
              {pipeSpoolUsage &&
                (parsedPipeSpool.isSpool ||
                  pipeSpoolUsage.spoolCount > 0 ||
                  isSpoolTotalExceeded) && (
                  <div
                    className={`flex items-center gap-1 font-mono tabular-nums ${
                      isSpoolTotalExceeded
                        ? 'text-red-700 font-semibold'
                        : 'text-slate-600'
                    }`}
                  >
                    {isSpoolTotalExceeded && (
                      <AlertTriangle className="w-3 h-3 shrink-0 text-red-600" />
                    )}
                    <span>
                      Труба {pipeSpoolUsage.baseFactoryNumber}: сумма катушек{' '}
                      {pipeSpoolUsage.totalLengthM.toFixed(2)} /{' '}
                      {maxAllowedPipeLengthM % 1 === 0
                        ? maxAllowedPipeLengthM
                        : maxAllowedPipeLengthM.toFixed(2)}{' '}
                      м
                      {pipeLengthLimit.limitSource !== 'normative' &&
                        ` · лимит ${
                          pipeLengthLimit.limitSource === 'lrv_spec'
                            ? 'ЛРВ'
                            : 'АВК'
                        }`}
                      {!isSpoolTotalExceeded &&
                        ` · остаток ${pipeSpoolUsage.remainingLengthM.toFixed(2)} м`}
                    </span>
                  </div>
                )}
            </div>
          )}

        {/* Прослеживаемость материалов: Сертификат, плавка, партия */}
        <div className="grid grid-cols-3 gap-2 pt-1 border-t border-dashed border-slate-200">
          <div>
            <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
              № сертификата
            </label>
            <SmartAutocompleteInput<TraceabilitySuggestion>
              value={certNumber}
              onChangeText={(nextText) =>
                setForm((prev) =>
                  isFirst
                    ? { ...prev, elem1CertNumber: nextText }
                    : { ...prev, elem2CertNumber: nextText }
                )
              }
              onSelectOption={(opt) =>
                handleSelectTraceability('certNumber', opt)
              }
              options={certOptions}
              placeholder="№ серт."
              ariaLabel={`Номер сертификата качества Элемента ${slot}`}
              emptyText="Нет сертификатов в АВК и истории"
              clearTitle="Очистить номер сертификата"
              dropdownAlign="left"
              dropdownClassName="w-64 sm:w-72"
              clearable
              disabled={disabled}
              inputClassName={`px-2 py-1 bg-white border border-slate-300 rounded text-[11px] font-mono tabular-nums ${
                mismatchTextClass || 'text-slate-900'
              }`}
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
              № плавки
            </label>
            <SmartAutocompleteInput<TraceabilitySuggestion>
              value={heatNumber}
              onChangeText={(nextText) =>
                setForm((prev) =>
                  isFirst
                    ? { ...prev, elem1HeatNumber: nextText }
                    : { ...prev, elem2HeatNumber: nextText }
                )
              }
              onSelectOption={(opt) =>
                handleSelectTraceability('heatNumber', opt)
              }
              options={heatOptions}
              placeholder="№ плавки"
              ariaLabel={`Номер плавки Элемента ${slot}`}
              emptyText="Нет плавок в АВК и истории"
              clearTitle="Очистить номер плавки"
              dropdownAlign="left"
              dropdownClassName="w-64 sm:w-72"
              clearable
              disabled={disabled}
              inputClassName={`px-2 py-1 bg-white border border-slate-300 rounded text-[11px] font-mono tabular-nums ${
                mismatchTextClass || 'text-slate-900'
              }`}
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
              № партии
            </label>
            <SmartAutocompleteInput<TraceabilitySuggestion>
              value={batchNumber}
              onChangeText={(nextText) =>
                setForm((prev) =>
                  isFirst
                    ? { ...prev, elem1BatchNumber: nextText }
                    : { ...prev, elem2BatchNumber: nextText }
                )
              }
              onSelectOption={(opt) =>
                handleSelectTraceability('batchNumber', opt)
              }
              options={batchOptions}
              placeholder="№ партии"
              ariaLabel={`Номер партии Элемента ${slot}`}
              emptyText="Нет партий в АВК и истории"
              clearTitle="Очистить номер партии"
              dropdownAlign="right"
              dropdownClassName="w-64 sm:w-72"
              clearable
              disabled={disabled}
              inputClassName={`px-2 py-1 bg-white border border-slate-300 rounded text-[11px] font-mono tabular-nums ${
                mismatchTextClass || 'text-slate-900'
              }`}
            />
          </div>
        </div>

        {bundleFilledHint && (
          <div className="flex items-center gap-1 text-[10px] text-emerald-700 font-medium">
            <CheckCircle2 className="w-3 h-3 shrink-0" />
            <span>{bundleFilledHint}</span>
          </div>
        )}
      </div>

      <IncomingControlDocPreviewModal
        isOpen={isScansModalOpen}
        onClose={() => setIsScansModalOpen(false)}
        title={`Сканы ВК · Элемент ${slot}${elemName ? ` · ${elemName}` : ''}`}
        lrvItemId={selectedLrvItem?.id}
        lrvCode={selectedLrvItem?.lrvCode || lrvCode || undefined}
        rdCode={selectedLrvItem?.rdCode || form.rdCode || undefined}
        isServerConnected={Boolean(isDbConnected && isAuthenticated)}
      />
    </div>
  );
};
