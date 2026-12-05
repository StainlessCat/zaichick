import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type {
  LabDefectEntry,
  LabEquipmentItem,
  LabEquipmentSnapshot,
} from '../../../types/laboratory';
import type { LabConclusionMethodKey } from '../../../types/welding';

interface MethodParamsAndDefectsPanelProps {
  method: LabConclusionMethodKey;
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

  const handleAddDefectRow = () => {
    const nextRow: LabDefectEntry = {
      id: `def-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sectionCode: method === 'РК' ? `${defects.length + 1}` : '',
      clockPos: '12 ч',
      defectCode: '',
      defectName: '',
      dimensionsMm: '',
      coordinatesMm: '',
      amplitudeOrDepth: '',
      verdict: 'Ремонт',
      notes: '',
    };
    onChangeDefects([...defects, nextRow]);
  };

  const handleUpdateDefect = (id: string, patch: Partial<LabDefectEntry>) => {
    onChangeDefects(defects.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  };

  const handleRemoveDefect = (id: string) => {
    onChangeDefects(defects.filter((d) => d.id !== id));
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
                  placeholder="УШС-3, лупа 4х, штангенциркуль"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Освещённость, лк</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.luxLevel || ''}
                  onChange={(e) => onChangeSnapshot({ luxLevel: e.target.value })}
                  placeholder="≥ 500 лк"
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
                <label className="block font-semibold text-slate-600 mb-1">Аппарат / источник ИИИ</label>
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
                  placeholder="Арина-7 / РПД-200 / Ir-192"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Радиографическая плёнка</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.filmType || ''}
                  onChange={(e) => onChangeSnapshot({ filmType: e.target.value })}
                  placeholder="AGFA Structurix D7 / F8"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Экраны / кассеты</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.screens || ''}
                  onChange={(e) => onChangeSnapshot({ screens: e.target.value })}
                  placeholder="SMP / Pb 0.09 мм"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Эталон чувствительности</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.iqBlock || ''}
                  onChange={(e) => onChangeSnapshot({ iqBlock: e.target.value })}
                  placeholder="Канавочный № 1 / Fe-6"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Чувствительность, мм</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.sensitivityLevel || ''}
                  onChange={(e) => onChangeSnapshot({ sensitivityLevel: e.target.value })}
                  placeholder="0.2 мм"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Режим просвечивания</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.exposureParams || ''}
                  onChange={(e) => onChangeSnapshot({ exposureParams: e.target.value })}
                  placeholder="Через 2 стенки · F=450 мм · 45 с"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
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
                  placeholder="от -15 до +25 °C"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                />
              </div>
            </>
          )}

          {method === 'ПВК' && (
            <>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Набор дефектоскопических материалов</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.penetrantKit || ''}
                  onChange={(e) => onChangeSnapshot({ penetrantKit: e.target.value })}
                  placeholder="Sherwin DP-55 / Helling"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Класс чувствительности</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={equipmentSnapshot.sensitivityLevel || ''}
                  onChange={(e) => onChangeSnapshot({ sensitivityLevel: e.target.value })}
                  placeholder="I / II класс по ГОСТ 18442"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Время пропитки / проявления</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={String(methodParams.dwellTimeMin ?? '')}
                  onChange={(e) => onChangeMethodParam('dwellTimeMin', e.target.value)}
                  placeholder="15 мин / 10 мин"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                />
              </div>
            </>
          )}

          {method === 'МПК' && (
            <>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Намагничивающее устройство</label>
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
                  placeholder="≥ 24 А/см · уровень А"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                />
              </div>
            </>
          )}
        </div>
      </section>

      {/* Поучастковая расшифровка и реестр выявленных дефектов */}
      <section
        className={`rounded-xl border p-3.5 space-y-2.5 bg-white ${
          requireDefectHighlight ? 'border-rose-300 ring-1 ring-rose-200' : 'border-slate-200'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-bold text-slate-800">
              {method === 'РК'
                ? 'Результаты расшифровки снимков и выявленные дефекты'
                : 'Выявленные дефекты и индикации по результатам контроля'}
            </h4>
            <p className="text-[11px] text-slate-500">
              Обязательно заполняется при итоговой оценке «Ремонт» или «Вырезать».
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={handleAddDefectRow}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-[11px] font-semibold text-[#1e3799] hover:bg-blue-100 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Добавить запись</span>
            </button>
          )}
        </div>

        {defects.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 px-3 py-3 text-center text-xs text-slate-500">
            Дефекты не внесены. При оценке «Годен» таблица может оставаться пустой.
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-600">
                  {method === 'РК' && <th className="py-1.5 px-2">Снимок</th>}
                  <th className="py-1.5 px-2">Положение</th>
                  <th className="py-1.5 px-2">Шифр дефекта</th>
                  <th className="py-1.5 px-2">Описание</th>
                  <th className="py-1.5 px-2">Размеры, мм</th>
                  {method === 'УЗК' && <th className="py-1.5 px-2">Глубина / дБ</th>}
                  <th className="py-1.5 px-2">Оценка</th>
                  <th className="py-1.5 px-2 w-8"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {defects.map((row) => (
                  <tr key={row.id} className="bg-white">
                    {method === 'РК' && (
                      <td className="p-1.5">
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={row.sectionCode || ''}
                          onChange={(e) =>
                            handleUpdateDefect(row.id, { sectionCode: e.target.value })
                          }
                          placeholder="0-3"
                          className="w-16 px-2 py-1 rounded border border-slate-300 font-mono"
                        />
                      </td>
                    )}
                    <td className="p-1.5">
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={row.clockPos}
                        onChange={(e) => handleUpdateDefect(row.id, { clockPos: e.target.value })}
                        placeholder="4 ч 30 мин"
                        className="w-24 px-2 py-1 rounded border border-slate-300 font-mono"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={row.defectCode}
                        onChange={(e) =>
                          handleUpdateDefect(row.id, { defectCode: e.target.value })
                        }
                        placeholder="А, Ш, Нв"
                        className="w-24 px-2 py-1 rounded border border-slate-300 font-mono"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={row.defectName}
                        onChange={(e) =>
                          handleUpdateDefect(row.id, { defectName: e.target.value })
                        }
                        placeholder="Шлаковое включение / непровар"
                        className="w-full min-w-[140px] px-2 py-1 rounded border border-slate-300"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={row.dimensionsMm}
                        onChange={(e) =>
                          handleUpdateDefect(row.id, { dimensionsMm: e.target.value })
                        }
                        placeholder="Ø1.5; L=8"
                        className="w-24 px-2 py-1 rounded border border-slate-300 font-mono"
                      />
                    </td>
                    {method === 'УЗК' && (
                      <td className="p-1.5">
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={row.amplitudeOrDepth || ''}
                          onChange={(e) =>
                            handleUpdateDefect(row.id, { amplitudeOrDepth: e.target.value })
                          }
                          placeholder="H=6 мм · +2 дБ"
                          className="w-28 px-2 py-1 rounded border border-slate-300 font-mono"
                        />
                      </td>
                    )}
                    <td className="p-1.5">
                      <select
                        disabled={!canEdit}
                        value={row.verdict}
                        onChange={(e) =>
                          handleUpdateDefect(row.id, {
                            verdict: e.target.value as LabDefectEntry['verdict'],
                          })
                        }
                        className="px-2 py-1 rounded border border-slate-300 bg-white font-semibold"
                      >
                        <option value="Годен">Годен</option>
                        <option value="Ремонт">Ремонт</option>
                        <option value="Вырезать">Вырезать</option>
                      </select>
                    </td>
                    <td className="p-1.5 text-right">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => handleRemoveDefect(row.id)}
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
