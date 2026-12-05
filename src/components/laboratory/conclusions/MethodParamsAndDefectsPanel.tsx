import React from 'react';
import type {
  LabDefectEntry,
  LabEquipmentItem,
  LabEquipmentSnapshot,
} from '../../../types/laboratory';
import type { LabConclusionMethodKey } from '../../../types/welding';
import { DefectsResultsTable } from './DefectsResultsTable';

interface MethodParamsAndDefectsPanelProps {
  method: LabConclusionMethodKey;
  diameterMm: number;
  equipmentSnapshot: LabEquipmentSnapshot;
  onChangeSnapshot: (patch: Partial<LabEquipmentSnapshot>) => void;
  methodParams: Record<string, string | number | boolean>;
  onChangeMethodParam: (key: string, value: string | number | boolean) => void;
  defects: LabDefectEntry[];
  onChangeDefects: (next: LabDefectEntry[]) => void;
  methodEquipment: LabEquipmentItem[];
  canEdit: boolean;
  requireDefectHighlight?: boolean;
}

export const MethodParamsAndDefectsPanel: React.FC<MethodParamsAndDefectsPanelProps> = ({
  method,
  diameterMm,
  equipmentSnapshot,
  onChangeSnapshot,
  methodParams,
  onChangeMethodParam,
  defects,
  onChangeDefects,
  methodEquipment,
  canEdit,
  requireDefectHighlight = false,
}) => {
  const handlePickEquipment = (eqId: string) => {
    const eq = methodEquipment.find((e) => e.id === eqId);
    if (!eq) return;
    if (eq.category === 'ОБРАЗЕЦ_НО') {
      onChangeSnapshot({
        calibrationBlock: `${eq.name}${eq.serialOrBatch ? ` № ${eq.serialOrBatch}` : ''}`,
      });
    } else if (eq.category === 'ПЭП') {
      onChangeSnapshot({
        probeSpec: `${eq.name}${eq.serialOrBatch ? ` № ${eq.serialOrBatch}` : ''}`,
      });
    } else if (eq.category === 'ИИИ_АППАРАТ') {
      onChangeSnapshot({
        radiationSource: `${eq.name}${eq.serialOrBatch ? ` № ${eq.serialOrBatch}` : ''}`,
        deviceName: eq.name,
        deviceSerial: eq.serialOrBatch,
        deviceValidUntil: eq.validUntil || undefined,
      });
    } else if (eq.category === 'РАСХОДНИКИ_РНК') {
      onChangeSnapshot({
        filmType: `${eq.name}${eq.serialOrBatch ? ` парт. ${eq.serialOrBatch}` : ''}`,
      });
    } else if (eq.category === 'РАСХОДНИКИ_ПВК') {
      onChangeSnapshot({
        penetrantKit: `${eq.name}${eq.serialOrBatch ? ` парт. ${eq.serialOrBatch}` : ''}`,
      });
    } else if (eq.category === 'ОБОРУДОВАНИЕ_МПК') {
      onChangeSnapshot({
        magnetizerSpec: `${eq.name}${eq.serialOrBatch ? ` № ${eq.serialOrBatch}` : ''}`,
      });
    } else {
      onChangeSnapshot({
        deviceName: eq.name,
        deviceSerial: eq.serialOrBatch,
        deviceValidUntil: eq.validUntil || undefined,
      });
    }
  };

  return (
    <div className="space-y-3">
      {/* Блок аппаратуры, эталонов и технологических параметров */}
      <section className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-bold text-slate-800">
            Средства контроля и технологические параметры · {method}
          </h4>

          {canEdit && methodEquipment.length > 0 && (
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) handlePickEquipment(e.target.value);
              }}
              className="px-2.5 py-1 rounded-lg border border-blue-200 bg-blue-50 text-[11px] font-semibold text-[#1e3799]"
            >
              <option value="">Подставить из Ресурсов ЛНК...</option>
              {methodEquipment.map((eq) => (
                <option key={eq.id} value={eq.id}>
                  {eq.name} {eq.serialOrBatch ? `№ ${eq.serialOrBatch}` : ''}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          {method === 'ВИК' && (
            <>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Комплект ВИК</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.vikKit || equipmentSnapshot.deviceName || ''}
                  onChange={(e) =>
                    onChangeSnapshot({ vikKit: e.target.value, deviceName: e.target.value })
                  }
                  placeholder="Набор ВИК №П0006-25; ОШЛ №2344; WG-2"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Люксметр / Освещённость, лк</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.luxLevel || ''}
                  onChange={(e) => onChangeSnapshot({ luxLevel: e.target.value })}
                  placeholder="№ 33 16421 · ≥ 500 лк"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Смещение кромок, мм</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={String(methodParams.edgeDisplacementMm ?? '')}
                  onChange={(e) => onChangeMethodParam('edgeDisplacementMm', e.target.value)}
                  placeholder="до 1.5 мм"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                />
              </div>
            </>
          )}

          {method === 'РК' && (
            <>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  Источник ИИИ и параметры
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.radiationSource || equipmentSnapshot.deviceName || ''}
                  onChange={(e) =>
                    onChangeSnapshot({
                      radiationSource: e.target.value,
                      deviceName: e.target.value,
                    })
                  }
                  placeholder="ТРАНСКАН 250; РПД-250 СВП; 80-250 кВ; 5,0 мм"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  Тип детектора / плёнка
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.filmType || ''}
                  onChange={(e) => onChangeSnapshot({ filmType: e.target.value })}
                  placeholder="Фотодиод с TFT / AGFA D7"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  Тип защитного экрана
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.protectiveScreens || ''}
                  onChange={(e) => onChangeSnapshot({ protectiveScreens: e.target.value })}
                  placeholder="-"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  Тип усиливающего экрана
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.screens || ''}
                  onChange={(e) => onChangeSnapshot({ screens: e.target.value })}
                  placeholder="- / SMP / Pb 0.09 мм"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  Эталон / Чувствительность, мм
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={equipmentSnapshot.iqBlock || ''}
                    onChange={(e) => onChangeSnapshot({ iqBlock: e.target.value })}
                    placeholder="Эталон"
                    className="w-1/2 px-2 py-1.5 rounded-lg border border-slate-300"
                  />
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={equipmentSnapshot.sensitivityLevel || ''}
                    onChange={(e) => onChangeSnapshot({ sensitivityLevel: e.target.value })}
                    placeholder="0,5"
                    className="w-1/2 px-2 py-1.5 rounded-lg border border-slate-300 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  Радиационная толщина, мм
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={String(methodParams.radiationWallThicknessMm ?? '')}
                  onChange={(e) =>
                    onChangeMethodParam('radiationWallThicknessMm', e.target.value)
                  }
                  placeholder="48,0"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                />
              </div>
            </>
          )}

          {method === 'УЗК' && (
            <>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Дефектоскоп УЗК</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.deviceName || ''}
                  onChange={(e) => onChangeSnapshot({ deviceName: e.target.value })}
                  placeholder="УСД-60 / А1212 MASTER"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Преобразователь ПЭП</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.probeSpec || ''}
                  onChange={(e) => onChangeSnapshot({ probeSpec: e.target.value })}
                  placeholder="П121-5.0-65° / П121-2.5-50°"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Образец НО / СО</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.calibrationBlock || ''}
                  onChange={(e) => onChangeSnapshot({ calibrationBlock: e.target.value })}
                  placeholder="СО-2, СО-3Р, НО-16×2"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Эквивалентная площадь, мм²</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.sensitivityLevel || ''}
                  onChange={(e) => onChangeSnapshot({ sensitivityLevel: e.target.value })}
                  placeholder="Sэкв = 2.0 мм² · +6 дБ"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Контактная среда</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.couplingAgent || ''}
                  onChange={(e) => onChangeSnapshot({ couplingAgent: e.target.value })}
                  placeholder="Глицерин / ГИ-К2 морозост."
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Температура поверхности, °C</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.surfaceTempC || ''}
                  onChange={(e) => onChangeSnapshot({ surfaceTempC: e.target.value })}
                  placeholder="+20"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                />
              </div>
            </>
          )}

          {method === 'ПВК' && (
            <>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-600 mb-1">
                  Дефектоскопический набор материалов
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.penetrantKit || ''}
                  onChange={(e) => onChangeSnapshot({ penetrantKit: e.target.value })}
                  placeholder="R-Тест ПС-42; R-Тест ОС-41; R-Тест ПС-43; ОШС-СП №2344"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  Контрольные образцы №
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.calibrationBlock || ''}
                  onChange={(e) => onChangeSnapshot({ calibrationBlock: e.target.value })}
                  placeholder="№ 1111-22"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Температура, °C</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.surfaceTempC || equipmentSnapshot.ambientTempC || ''}
                  onChange={(e) => onChangeSnapshot({ surfaceTempC: e.target.value })}
                  placeholder="+20"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Освещённость, лк</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.luxLevel || ''}
                  onChange={(e) => onChangeSnapshot({ luxLevel: e.target.value })}
                  placeholder="500 лк"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  Чувствительность / выдержка
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.sensitivityLevel || ''}
                  onChange={(e) => onChangeSnapshot({ sensitivityLevel: e.target.value })}
                  placeholder="II класс по ГОСТ 18442"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                />
              </div>
            </>
          )}

          {method === 'МПК' && (
            <>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  Намагничивающее устройство
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.magnetizerSpec || equipmentSnapshot.deviceName || ''}
                  onChange={(e) =>
                    onChangeSnapshot({
                      magnetizerSpec: e.target.value,
                      deviceName: e.target.value,
                    })
                  }
                  placeholder="МД-6 / Y-7 ЭМ-клещи"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Магнитная суспензия</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.magneticSuspension || ''}
                  onChange={(e) => onChangeSnapshot({ magneticSuspension: e.target.value })}
                  placeholder="Диагма-1100 / Магфлюкс 14HF"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Напряжённость поля, А/см</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.sensitivityLevel || ''}
                  onChange={(e) => onChangeSnapshot({ sensitivityLevel: e.target.value })}
                  placeholder="≥ 24 А/см"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Контрольные образцы №</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.calibrationBlock || ''}
                  onChange={(e) => onChangeSnapshot({ calibrationBlock: e.target.value })}
                  placeholder="№ образца"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Температура, °C</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.surfaceTempC || equipmentSnapshot.ambientTempC || ''}
                  onChange={(e) => onChangeSnapshot({ surfaceTempC: e.target.value })}
                  placeholder="+20"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Освещённость, лк</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.luxLevel || ''}
                  onChange={(e) => onChangeSnapshot({ luxLevel: e.target.value })}
                  placeholder="500 лк"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                />
              </div>
            </>
          )}
        </div>
      </section>

      <DefectsResultsTable
        method={method}
        diameterMm={diameterMm}
        defaultSensitivity={equipmentSnapshot.sensitivityLevel || '0,5'}
        defects={defects}
        onChangeDefects={onChangeDefects}
        canEdit={canEdit}
        requireDefectHighlight={requireDefectHighlight}
      />
    </div>
  );
};
