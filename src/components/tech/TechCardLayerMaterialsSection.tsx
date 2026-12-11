import React, { useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Layers } from 'lucide-react';
import type { TechCardItem } from '../../types/welding';
import {
  appendMaterialToRecommendedList,
  buildSummaryFromLayerMaterials,
  hasTechCardLayerMaterials,
} from '../../utils/weldingTechUtils';

export interface TechCardLayerMaterialsSectionProps {
  tcForm: TechCardItem;
  setTcForm: React.Dispatch<React.SetStateAction<TechCardItem>>;
  materialSuggestions: string[];
}

type LayerFieldKey = 'rootPassMaterials' | 'fillPassMaterials' | 'capPassMaterials';
type LayerDiameterKey =
  | 'rootPassElectrodeDiameterMm'
  | 'fillPassElectrodeDiameterMm'
  | 'capPassElectrodeDiameterMm';

const LAYER_FIELDS: Array<{
  key: LayerFieldKey;
  diameterKey: LayerDiameterKey;
  label: string;
  placeholder: string;
}> = [
  {
    key: 'rootPassMaterials',
    diameterKey: 'rootPassElectrodeDiameterMm',
    label: 'Корень шва',
    placeholder: 'Напр.: Св-08Г2С или LB-52U',
  },
  {
    key: 'fillPassMaterials',
    diameterKey: 'fillPassElectrodeDiameterMm',
    label: 'Заполнение',
    placeholder: 'Напр.: УОНИ-13/55 или ОК 53.70',
  },
  {
    key: 'capPassMaterials',
    diameterKey: 'capPassElectrodeDiameterMm',
    label: 'Облицовка',
    placeholder: 'Напр.: ОК 53.70 или LB-52U',
  },
];

interface MaterialAutocompleteInputProps {
  value: string;
  onChange: (next: string) => void;
  suggestions: string[];
  placeholder: string;
  className?: string;
  ariaLabel?: string;
}

function getActiveSegment(raw: string): { prefix: string; query: string; existingTokens: Set<string> } {
  const sepMatches = Array.from(raw.matchAll(/(?:\s+\/\s*|;)/g));
  const lastMatch = sepMatches.length > 0 ? sepMatches[sepMatches.length - 1] : null;
  if (!lastMatch || lastMatch.index === undefined) {
    return {
      prefix: '',
      query: raw.trim(),
      existingTokens: new Set(),
    };
  }
  const splitEnd = lastMatch.index + lastMatch[0].length;
  const head = raw.slice(0, splitEnd);
  const tail = raw.slice(splitEnd);
  const existing = new Set(
    raw
      .slice(0, lastMatch.index)
      .split(/\s+\/\s+|\s*;\s*/)
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean)
  );
  return {
    prefix: head.endsWith(' ') ? head : `${head} `,
    query: tail.trim(),
    existingTokens: existing,
  };
}

const MaterialAutocompleteInput: React.FC<MaterialAutocompleteInputProps> = ({
  value,
  onChange,
  suggestions,
  placeholder,
  className = '',
  ariaLabel,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const filteredSuggestions = useMemo(() => {
    if (suggestions.length === 0) return [];
    const { query, existingTokens } = getActiveSegment(value);
    const q = query.toLowerCase();
    return suggestions
      .filter((item) => {
        const lower = item.toLowerCase();
        if (existingTokens.has(lower)) return false;
        if (lower === value.trim().toLowerCase()) return false;
        return !q || lower.includes(q);
      })
      .slice(0, 12);
  }, [suggestions, value]);

  const handleSelectSuggestion = (item: string) => {
    const { prefix } = getActiveSegment(value);
    const nextValue = prefix
      ? `${prefix}${item}`
      : appendMaterialToRecommendedList('', item);
    onChange(nextValue);
    setIsOpen(false);
    inputRef.current?.focus();
  };

  return (
    <div className="relative flex-1">
      <input
        ref={inputRef}
        type="text"
        value={value}
        aria-label={ariaLabel}
        onFocus={() => setIsOpen(true)}
        onBlur={() => setIsOpen(false)}
        onChange={(e) => {
          onChange(e.target.value);
          setIsOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setIsOpen(false);
          }
        }}
        placeholder={placeholder}
        autoComplete="off"
        className={className}
      />
      {isOpen && filteredSuggestions.length > 0 && (
        <ul
          role="listbox"
          className="absolute left-0 right-0 z-30 mt-1 max-h-44 overflow-y-auto rounded-md border border-slate-300 bg-white py-1 shadow-lg text-xs"
        >
          {filteredSuggestions.map((item) => (
            <li key={item}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelectSuggestion(item);
                }}
                className="w-full px-3 py-1.5 text-left font-mono text-slate-800 hover:bg-sky-50 hover:text-[#1e3799] cursor-pointer truncate"
              >
                {item}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

function parseDecimalInput(raw: string): number | null {
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export const TechCardLayerMaterialsSection: React.FC<TechCardLayerMaterialsSectionProps> = ({
  tcForm,
  setTcForm,
  materialSuggestions,
}) => {
  const hasLayers = hasTechCardLayerMaterials(tcForm);
  const [layersExpanded, setLayersExpanded] = useState<boolean>(hasLayers);

  const isExpanded = layersExpanded || hasLayers;

  const minElectrode = tcForm.minElectrodeDiameterMm;
  const maxElectrode = tcForm.maxElectrodeDiameterMm;
  const electrodeRangeInvalid =
    minElectrode !== null &&
    minElectrode !== undefined &&
    maxElectrode !== null &&
    maxElectrode !== undefined &&
    minElectrode > maxElectrode;

  const handleSyncSummaryFromLayers = () => {
    const summary = buildSummaryFromLayerMaterials(tcForm);
    if (!summary) return;
    setTcForm((prev) => ({
      ...prev,
      recommendedMaterials: summary,
    }));
  };

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="block font-medium text-slate-700">
            Применяемые сварочные материалы
          </label>
          <button
            type="button"
            onClick={() => setLayersExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1e3799] hover:text-[#15276e] cursor-pointer"
          >
            {isExpanded ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5" />
            )}
            <Layers className="w-3.5 h-3.5" />
            <span>
              {isExpanded
                ? 'Раздельно по слоям шва'
                : 'Задать отдельно на корень, заполнение и облицовку'}
            </span>
          </button>
        </div>

        <MaterialAutocompleteInput
          value={tcForm.recommendedMaterials}
          onChange={(next) =>
            setTcForm((prev) => ({
              ...prev,
              recommendedMaterials: next,
            }))
          }
          suggestions={materialSuggestions}
          placeholder="Напр.: Св-08Г2С Ø2.0 / УОНИ-13/55 Ø3.0"
          ariaLabel="Применяемые сварочные материалы"
          className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
        />

        <p className="text-[11px] text-slate-500">
          Ручной ввод с автоподстановкой ранее использованных марок. Несколько материалов можно разделять знаком «/».
        </p>
      </div>

      {/* Допустимый диапазон толщин/диаметров электродов */}
      <div className="p-3 rounded-lg bg-slate-50/80 border border-slate-200 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-slate-800">
            Допустимый диаметр электродов, мм
          </span>
          {electrodeRangeInvalid && (
            <span className="text-[11px] font-semibold text-red-700">
              Минимальный диаметр превышает максимальный
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3 max-w-sm">
          <div>
            <label
              htmlFor="tc-electrode-min"
              className="block text-[11px] text-slate-600 mb-1"
            >
              От, мм
            </label>
            <input
              id="tc-electrode-min"
              type="number"
              step="0.1"
              min={0.5}
              max={50}
              value={minElectrode ?? ''}
              placeholder="2.0"
              onChange={(e) =>
                setTcForm((prev) => ({
                  ...prev,
                  minElectrodeDiameterMm: parseDecimalInput(e.target.value),
                }))
              }
              className={`w-full px-2.5 py-1.5 bg-white border rounded-md font-mono tabular-nums ${
                electrodeRangeInvalid ? 'border-red-400 text-red-800' : 'border-slate-300'
              }`}
            />
          </div>
          <div>
            <label
              htmlFor="tc-electrode-max"
              className="block text-[11px] text-slate-600 mb-1"
            >
              До, мм
            </label>
            <input
              id="tc-electrode-max"
              type="number"
              step="0.1"
              min={0.5}
              max={50}
              value={maxElectrode ?? ''}
              placeholder="4.0"
              onChange={(e) =>
                setTcForm((prev) => ({
                  ...prev,
                  maxElectrodeDiameterMm: parseDecimalInput(e.target.value),
                }))
              }
              className={`w-full px-2.5 py-1.5 bg-white border rounded-md font-mono tabular-nums ${
                electrodeRangeInvalid ? 'border-red-400 text-red-800' : 'border-slate-300'
              }`}
            />
          </div>
        </div>
      </div>

      {isExpanded && (
        <div className="p-3 rounded-lg bg-slate-50/90 border border-slate-200 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-slate-200/80">
            <span className="text-[11px] font-semibold text-slate-800">
              Сварочные материалы по слоям шва
            </span>
            {hasLayers && (
              <button
                type="button"
                onClick={handleSyncSummaryFromLayers}
                className="text-[11px] font-semibold text-[#1e3799] hover:underline cursor-pointer"
              >
                Собрать в сводную строку
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2.5">
            {LAYER_FIELDS.map(({ key, diameterKey, label, placeholder }) => (
              <div key={key} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <label className="sm:col-span-2 text-[11px] font-semibold text-slate-700">
                  {label}
                </label>
                <div className="sm:col-span-7 flex">
                  <MaterialAutocompleteInput
                    value={tcForm[key] || ''}
                    onChange={(next) =>
                      setTcForm((prev) => ({
                        ...prev,
                        [key]: next,
                      }))
                    }
                    suggestions={materialSuggestions}
                    placeholder={placeholder}
                    ariaLabel={label}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md font-mono text-xs"
                  />
                </div>
                <div className="sm:col-span-3 flex items-center gap-1.5">
                  <input
                    type="number"
                    step="0.1"
                    min={0.5}
                    max={50}
                    value={tcForm[diameterKey] ?? ''}
                    placeholder="Ø, мм"
                    aria-label={`Диаметр электрода: ${label}`}
                    onChange={(e) =>
                      setTcForm((prev) => ({
                        ...prev,
                        [diameterKey]: parseDecimalInput(e.target.value),
                      }))
                    }
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md font-mono tabular-nums text-xs"
                  />
                  <span className="text-[11px] text-slate-500 font-mono shrink-0">
                    мм
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
