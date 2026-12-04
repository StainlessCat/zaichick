import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Layers, PackageCheck } from 'lucide-react';
import type { TechCardItem, WeldingMaterialCertificate } from '../../types/welding';
import {
  appendMaterialToRecommendedList,
  buildSummaryFromLayerMaterials,
  formatWeldingMaterialLabel,
  hasTechCardLayerMaterials,
} from '../../utils/weldingTechUtils';

export interface TechCardLayerMaterialsSectionProps {
  tcForm: TechCardItem;
  setTcForm: React.Dispatch<React.SetStateAction<TechCardItem>>;
  sortedMaterialsForPicker: WeldingMaterialCertificate[];
  onAppendMaterialFromDirectory: (brandAndDiameter: string) => void;
}

type LayerFieldKey = 'rootPassMaterials' | 'fillPassMaterials' | 'capPassMaterials';

const LAYER_FIELDS: Array<{
  key: LayerFieldKey;
  label: string;
  placeholder: string;
}> = [
  {
    key: 'rootPassMaterials',
    label: 'Корень шва',
    placeholder: 'Напр.: Св-08Г2С Ø2.0 или LB-52U Ø2.6',
  },
  {
    key: 'fillPassMaterials',
    label: 'Заполнение',
    placeholder: 'Напр.: УОНИ-13/55 Ø3.0 или ОК 53.70 Ø3.2',
  },
  {
    key: 'capPassMaterials',
    label: 'Облицовка',
    placeholder: 'Напр.: ОК 53.70 Ø4.0 или LB-52U Ø3.2',
  },
];

export const TechCardLayerMaterialsSection: React.FC<TechCardLayerMaterialsSectionProps> = ({
  tcForm,
  setTcForm,
  sortedMaterialsForPicker,
  onAppendMaterialFromDirectory,
}) => {
  const hasLayers = hasTechCardLayerMaterials(tcForm);
  const [layersExpanded, setLayersExpanded] = useState<boolean>(hasLayers);

  const isExpanded = layersExpanded || hasLayers;

  const handleAppendToLayer = (field: LayerFieldKey, brandAndDiameter: string) => {
    if (!brandAndDiameter) return;
    setTcForm((prev) => ({
      ...prev,
      [field]: appendMaterialToRecommendedList(prev[field] || '', brandAndDiameter),
    }));
  };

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

        <input
          type="text"
          value={tcForm.recommendedMaterials}
          onChange={(e) =>
            setTcForm((prev) => ({
              ...prev,
              recommendedMaterials: e.target.value,
            }))
          }
          placeholder="Напр.: Св-08Г2С Ø2.0 / УОНИ-13/55 Ø3.0"
          className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
        />

        {sortedMaterialsForPicker.length > 0 && (
          <div className="flex items-center gap-2">
            <PackageCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <select
              value=""
              onChange={(e) => onAppendMaterialFromDirectory(e.target.value)}
              className="flex-1 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-[11px] text-slate-700"
            >
              <option value="">Добавить из справочника сварочных материалов...</option>
              {sortedMaterialsForPicker.map((m) => (
                <option key={m.id} value={m.brandAndDiameter}>
                  {formatWeldingMaterialLabel(m)} · {m.weldingMethod}
                  {m.status === 'На испытании' ? ' · На испытании' : ''}
                </option>
              ))}
            </select>
          </div>
        )}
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
            {LAYER_FIELDS.map(({ key, label, placeholder }) => (
              <div key={key} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <label className="sm:col-span-3 text-[11px] font-semibold text-slate-700">
                  {label}
                </label>
                <div className="sm:col-span-9 flex flex-col sm:flex-row gap-1.5">
                  <input
                    type="text"
                    value={tcForm[key] || ''}
                    onChange={(e) =>
                      setTcForm((prev) => ({
                        ...prev,
                        [key]: e.target.value,
                      }))
                    }
                    placeholder={placeholder}
                    className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-md font-mono text-xs"
                  />
                  {sortedMaterialsForPicker.length > 0 && (
                    <select
                      value=""
                      aria-label={`Выбрать материал для слоя: ${label}`}
                      onChange={(e) => handleAppendToLayer(key, e.target.value)}
                      className="sm:w-44 px-2 py-1.5 bg-white border border-slate-200 rounded-md text-[11px] text-slate-700"
                    >
                      <option value="">Из справочника...</option>
                      {sortedMaterialsForPicker.map((m) => (
                        <option key={m.id} value={m.brandAndDiameter}>
                          {formatWeldingMaterialLabel(m)}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
