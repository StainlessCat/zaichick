import React from 'react';
import { WelderAdmissionSheet, WeldingType } from '../../types/welding';
import type { AdmissionSheetFieldSuggestions } from '../../utils/welderSuggestions';

function parseNumOrUndefined(val: string): number | undefined {
  const trimmed = val.trim().replace(',', '.');
  if (!trimmed) return undefined;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : undefined;
}

interface AdmissionSheetKssWeldingSectionProps {
  form: WelderAdmissionSheet;
  allWeldingMethods: WeldingType[];
  suggestions: AdmissionSheetFieldSuggestions;
  onChangeForm: (patch: Partial<WelderAdmissionSheet>) => void;
}

export const AdmissionSheetKssWeldingSection: React.FC<AdmissionSheetKssWeldingSectionProps> = ({
  form,
  allWeldingMethods: ALL_WELDING_METHODS,
  suggestions,
  onChangeForm,
}) => {
  return (
          <div className="p-3.5 rounded-lg bg-white border border-slate-200 space-y-3">
            <h4 className="text-xs font-bold text-[#1e3799]">
              2. Данные о сварке контрольного сварного соединения
            </h4>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-600 mb-0.5">
                  Способ сварки *
                </label>
                <select
                  value={form.weldingType || ''}
                  onChange={(e) =>
                    onChangeForm({ weldingType: e.target.value as WeldingType })
                  }
                  className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded font-mono text-xs"
                >
                  <option value="">— Выберите —</option>
                  {ALL_WELDING_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-0.5">
                  Клейма КСС
                </label>
                <input
                  type="text"
                  value={form.kssStamps || ''}
                  onChange={(e) => onChangeForm({ kssStamps: e.target.value })}
                  placeholder="ДС-13; ДС-14"
                  className="w-full px-2 py-1.5 border border-slate-300 rounded font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-0.5">
                  Группа и марка стали
                </label>
                <input
                  type="text"
                  list={suggestions.kssMaterialGrades.length > 0 ? 'as-kss-material-list' : undefined}
                  value={form.kssMaterialGrade || ''}
                  onChange={(e) =>
                    onChangeForm({ kssMaterialGrade: e.target.value })
                  }
                  placeholder="2 (М03), К60"
                  className="w-full px-2 py-1.5 border border-slate-300 rounded font-mono text-xs"
                />
                {suggestions.kssMaterialGrades.length > 0 && (
                  <datalist id="as-kss-material-list">
                    {suggestions.kssMaterialGrades.map((v) => (
                      <option key={v} value={v} />
                    ))}
                  </datalist>
                )}
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-0.5">
                  Диаметр КСС, мм
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={form.kssDiameterMm ?? ''}
                  onChange={(e) =>
                    onChangeForm({ kssDiameterMm: parseNumOrUndefined(e.target.value) })
                  }
                  placeholder="1020"
                  className="w-full px-2 py-1.5 border border-slate-300 rounded font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-0.5">
                  Толщина КСС, мм
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={form.kssWallThicknessMm ?? ''}
                  onChange={(e) =>
                    onChangeForm({
                      kssWallThicknessMm: parseNumOrUndefined(e.target.value),
                    })
                  }
                  placeholder="21"
                  className="w-full px-2 py-1.5 border border-slate-300 rounded font-mono text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-600 mb-0.5">
                  Вид деталей
                </label>
                <input
                  type="text"
                  list={suggestions.kssDetailTypes.length > 0 ? 'as-kss-detail-list' : undefined}
                  value={form.kssDetailType || ''}
                  onChange={(e) => onChangeForm({ kssDetailType: e.target.value })}
                  placeholder="Т"
                  className="w-full px-2 py-1.5 border border-slate-300 rounded font-mono text-xs"
                />
                {suggestions.kssDetailTypes.length > 0 && (
                  <datalist id="as-kss-detail-list">
                    {suggestions.kssDetailTypes.map((v) => (
                      <option key={v} value={v} />
                    ))}
                  </datalist>
                )}
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-0.5">
                  Тип шва
                </label>
                <input
                  type="text"
                  list={suggestions.kssSeamTypes.length > 0 ? 'as-kss-seam-list' : undefined}
                  value={form.kssSeamType || ''}
                  onChange={(e) => onChangeForm({ kssSeamType: e.target.value })}
                  placeholder="СШ"
                  className="w-full px-2 py-1.5 border border-slate-300 rounded font-mono text-xs"
                />
                {suggestions.kssSeamTypes.length > 0 && (
                  <datalist id="as-kss-seam-list">
                    {suggestions.kssSeamTypes.map((v) => (
                      <option key={v} value={v} />
                    ))}
                  </datalist>
                )}
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-0.5">
                  Слои шва
                </label>
                <input
                  type="text"
                  list={suggestions.kssWeldLayers.length > 0 ? 'as-kss-layers-list' : undefined}
                  value={form.kssWeldLayers || ''}
                  onChange={(e) => onChangeForm({ kssWeldLayers: e.target.value })}
                  placeholder="К, Зп, О"
                  className="w-full px-2 py-1.5 border border-slate-300 rounded font-mono text-xs"
                />
                {suggestions.kssWeldLayers.length > 0 && (
                  <datalist id="as-kss-layers-list">
                    {suggestions.kssWeldLayers.map((v) => (
                      <option key={v} value={v} />
                    ))}
                  </datalist>
                )}
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-0.5">
                  Тип и вид соединения
                </label>
                <input
                  type="text"
                  list={suggestions.kssJointTypes.length > 0 ? 'as-kss-joint-list' : undefined}
                  value={form.kssJointType || ''}
                  onChange={(e) => onChangeForm({ kssJointType: e.target.value })}
                  placeholder="С; ос(бп)"
                  className="w-full px-2 py-1.5 border border-slate-300 rounded font-mono text-xs"
                />
                {suggestions.kssJointTypes.length > 0 && (
                  <datalist id="as-kss-joint-list">
                    {suggestions.kssJointTypes.map((v) => (
                      <option key={v} value={v} />
                    ))}
                  </datalist>
                )}
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-0.5">
                  Положение сварки
                </label>
                <input
                  type="text"
                  list={suggestions.kssPositions.length > 0 ? 'as-kss-pos-list' : undefined}
                  value={form.kssPosition || ''}
                  onChange={(e) => onChangeForm({ kssPosition: e.target.value })}
                  placeholder="В1"
                  className="w-full px-2 py-1.5 border border-slate-300 rounded font-mono text-xs"
                />
                {suggestions.kssPositions.length > 0 && (
                  <datalist id="as-kss-pos-list">
                    {suggestions.kssPositions.map((v) => (
                      <option key={v} value={v} />
                    ))}
                  </datalist>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-600 mb-0.5">
                  Покрытие и марка электродов
                </label>
                <input
                  type="text"
                  list={suggestions.kssElectrodes.length > 0 ? 'as-kss-electrodes-list' : undefined}
                  value={form.kssElectrodes || ''}
                  onChange={(e) => onChangeForm({ kssElectrodes: e.target.value })}
                  placeholder="(Б) Ligans SG 52 TP, Nittetsu L-60LT"
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs"
                />
                {suggestions.kssElectrodes.length > 0 && (
                  <datalist id="as-kss-electrodes-list">
                    {suggestions.kssElectrodes.map((v) => (
                      <option key={v} value={v} />
                    ))}
                  </datalist>
                )}
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-0.5">
                  Сварочное оборудование
                </label>
                <input
                  type="text"
                  list={suggestions.kssEquipment.length > 0 ? 'as-kss-equip-list' : undefined}
                  value={form.kssEquipment || ''}
                  onChange={(e) => onChangeForm({ kssEquipment: e.target.value })}
                  placeholder="СТИЛАРК EVOTIG 350 P DC"
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs"
                />
                {suggestions.kssEquipment.length > 0 && (
                  <datalist id="as-kss-equip-list">
                    {suggestions.kssEquipment.map((v) => (
                      <option key={v} value={v} />
                    ))}
                  </datalist>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-slate-600 mb-0.5">
                  Шифр НД по сварке и технологических карт
                </label>
                <input
                  type="text"
                  list={suggestions.ntdAndTechCards.length > 0 ? 'as-ntd-list' : undefined}
                  value={form.ntdAndTechCards || ''}
                  onChange={(e) =>
                    onChangeForm({ ntdAndTechCards: e.target.value })
                  }
                  placeholder="СТО Газпром 15-1.1-002-2023 изм. 1; ЛГСС-РД-9373 и др."
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs"
                />
                {suggestions.ntdAndTechCards.length > 0 && (
                  <datalist id="as-ntd-list">
                    {suggestions.ntdAndTechCards.map((v) => (
                      <option key={v} value={v} />
                    ))}
                  </datalist>
                )}
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-0.5">
                  Проволока / защитный газ
                </label>
                <input
                  type="text"
                  list={suggestions.kssFillerWires.length > 0 ? 'as-filler-list' : undefined}
                  value={form.kssFillerWire || ''}
                  onChange={(e) => onChangeForm({ kssFillerWire: e.target.value })}
                  placeholder="—"
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs"
                />
                {suggestions.kssFillerWires.length > 0 && (
                  <datalist id="as-filler-list">
                    {suggestions.kssFillerWires.map((v) => (
                      <option key={v} value={v} />
                    ))}
                  </datalist>
                )}
              </div>
            </div>
          </div>

  );
};
