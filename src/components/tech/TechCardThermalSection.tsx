import React from 'react';
import { Flame, Plus, ShieldAlert, ThermometerSnowflake, Trash2 } from 'lucide-react';
import {
  PreheatRegimeRule,
  TechCardInterruptionPolicy,
  TechCardItem,
  TechCardThermalWeatherRegime,
} from '../../types/welding';
import { formatPreheatConditionLabel } from '../../utils/weldingTechUtils';

export interface TechCardThermalSectionProps {
  mode: 'thermal' | 'interruption';
  tcForm: TechCardItem;
  setTcForm: React.Dispatch<React.SetStateAction<TechCardItem>>;
  onUpdatePreheatRule: (idx: number, patch: Partial<PreheatRegimeRule>) => void;
  onAddPreheatRule: () => void;
  onRemovePreheatRule: (idx: number) => void;
}

function parseOptionalNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isNaN(n) ? null : n;
}

export const TechCardThermalSection: React.FC<TechCardThermalSectionProps> = ({
  mode,
  tcForm,
  setTcForm,
  onUpdatePreheatRule,
  onAddPreheatRule,
  onRemovePreheatRule,
}) => {
  const tw: TechCardThermalWeatherRegime = tcForm.thermalWeatherRegime || {};
  const ip: TechCardInterruptionPolicy = tcForm.interruptionPolicy || {
    mode: 'allowed_with_conditions',
  };

  const patchThermal = (patch: Partial<TechCardThermalWeatherRegime>) => {
    setTcForm((prev) => ({
      ...prev,
      thermalWeatherRegime: {
        ...(prev.thermalWeatherRegime || {}),
        ...patch,
      },
    }));
  };

  const patchInterruption = (patch: Partial<TechCardInterruptionPolicy>) => {
    setTcForm((prev) => ({
      ...prev,
      interruptionPolicy: {
        mode: prev.interruptionPolicy?.mode || 'allowed_with_conditions',
        ...(prev.interruptionPolicy || {}),
        ...patch,
      },
    }));
  };

  const handleApplyConstantPreheatPreset = () => {
    const rule: PreheatRegimeRule = {
      ambientMinC: -50,
      ambientMaxC: 50,
      minPreheatTempC: 50,
      maxPreheatTempC: 80,
      conditionLabel: '',
    };
    rule.conditionLabel = formatPreheatConditionLabel(rule);
    setTcForm((prev) => ({
      ...prev,
      preheatRules: [rule],
    }));
  };

  if (mode === 'thermal') {
    return (
      <div className="space-y-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-bold text-[#1e3799]">
              <ThermometerSnowflake className="w-4 h-4 shrink-0" />
              <span>Коридоры предварительного подогрева по T воздуха</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleApplyConstantPreheatPreset}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-[11px] font-semibold cursor-pointer"
                title="Задать единый постоянный подогрев +50…+80 °C при любой температуре воздуха"
              >
                <Flame className="w-3 h-3 text-amber-600" />
                <span>Постоянный подогрев</span>
              </button>
              <button
                type="button"
                onClick={onAddPreheatRule}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-sky-300 bg-sky-50 text-[#1e3799] hover:bg-sky-100 text-[11px] font-semibold cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Добавить режим</span>
              </button>
            </div>
          </div>

          {tcForm.preheatRules.length === 0 ? (
            <div className="p-3 rounded-lg bg-slate-50 border border-dashed border-slate-300 text-center text-[11px] text-slate-500">
              Режимы подогрева не заданы. Добавьте температурный диапазон или выберите «Постоянный подогрев».
            </div>
          ) : (
            tcForm.preheatRules.map((rule, idx) => (
              <div
                key={idx}
                className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5"
              >
                <div className="grid grid-cols-2 sm:grid-cols-[1fr_1fr_1fr_1fr_auto] gap-2 items-end">
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">
                      T возд. от, °C
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={rule.ambientMinC}
                      onChange={(e) =>
                        onUpdatePreheatRule(idx, {
                          ambientMinC: Number(e.target.value),
                        })
                      }
                      className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">
                      T возд. до, °C
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={rule.ambientMaxC}
                      onChange={(e) =>
                        onUpdatePreheatRule(idx, {
                          ambientMaxC: Number(e.target.value),
                        })
                      }
                      className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">
                      Подогрев мин., °C
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={600}
                      value={rule.minPreheatTempC}
                      onChange={(e) =>
                        onUpdatePreheatRule(idx, {
                          minPreheatTempC: Number(e.target.value),
                        })
                      }
                      className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono tabular-nums font-bold text-[#1e3799]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">
                      Подогрев макс., °C
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={600}
                      value={rule.maxPreheatTempC ?? ''}
                      placeholder="—"
                      onChange={(e) =>
                        onUpdatePreheatRule(idx, {
                          maxPreheatTempC: parseOptionalNumber(e.target.value),
                        })
                      }
                      className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono tabular-nums"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemovePreheatRule(idx)}
                    className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                    title="Удалить строку режима подогрева"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                  {formatPreheatConditionLabel(rule)}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="pt-3 border-t border-slate-200 space-y-3">
          <div className="font-bold text-slate-800">
            Межслойная температура и погодные ограничения
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Межслойная мин., °C
              </label>
              <input
                type="number"
                value={tw.interpassMinTempC ?? ''}
                placeholder="50"
                onChange={(e) =>
                  patchThermal({ interpassMinTempC: parseOptionalNumber(e.target.value) })
                }
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Межслойная макс., °C
              </label>
              <input
                type="number"
                value={tw.interpassMaxTempC ?? ''}
                placeholder="250"
                onChange={(e) =>
                  patchThermal({ interpassMaxTempC: parseOptionalNumber(e.target.value) })
                }
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Порог ветра, м/с
              </label>
              <input
                type="number"
                step="0.5"
                min={0}
                value={tw.windShelterThresholdMs ?? ''}
                placeholder="10"
                onChange={(e) =>
                  patchThermal({
                    windShelterThresholdMs: parseOptionalNumber(e.target.value),
                  })
                }
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Зимний порог T, °C
              </label>
              <input
                type="number"
                value={tw.extremeColdThresholdC ?? ''}
                placeholder="-30"
                onChange={(e) =>
                  patchThermal({
                    extremeColdThresholdC: parseOptionalNumber(e.target.value),
                  })
                }
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono tabular-nums"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={Boolean(tw.shelterOnPrecipitation)}
              onChange={(e) =>
                patchThermal({ shelterOnPrecipitation: e.target.checked })
              }
              className="rounded border-slate-300 text-[#1e3799]"
            />
            <span className="font-medium">
              Обязательное защитное укрытие при любых атмосферных осадках
            </span>
          </label>

          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Особые требования ниже зимнего порога температуры
            </label>
            <textarea
              rows={2}
              value={tw.extremeColdNotes || ''}
              onChange={(e) => patchThermal({ extremeColdNotes: e.target.value })}
              placeholder="Напр.: утеплённая палатка с обогревом, обязательный подогрев перед облицовочным слоем, запрет сквозняков"
              className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs resize-none"
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        <div className="flex items-center gap-1.5 font-bold text-[#1e3799]">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>Политика перерыва процесса сварки стыка</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => patchInterruption({ mode: 'continuous_only' })}
            className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
              ip.mode === 'continuous_only'
                ? 'border-amber-500 bg-amber-50/70'
                : 'border-slate-200 bg-white hover:bg-slate-50'
            }`}
          >
            <div className="text-xs font-bold text-slate-900">
              Запрет перерыва сварки
            </div>
            <div className="text-[11px] text-slate-600 mt-0.5">
              Сварка стыка выполняется непрерывно до полного заполнения разделки
            </div>
          </button>

          <button
            type="button"
            onClick={() => patchInterruption({ mode: 'allowed_with_conditions' })}
            className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
              ip.mode !== 'continuous_only'
                ? 'border-[#1e3799] bg-sky-50/60'
                : 'border-slate-200 bg-white hover:bg-slate-50'
            }`}
          >
            <div className="text-xs font-bold text-slate-900">
              Допустим с условиями
            </div>
            <div className="text-[11px] text-slate-600 mt-0.5">
              Перерыв разрешён при выполнении минимального заполнения и термозащиты
            </div>
          </button>
        </div>

        {ip.mode !== 'continuous_only' && (
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Мин. заполнение разделки перед перерывом
                </label>
                <input
                  type="text"
                  value={ip.minFillFraction || ''}
                  onChange={(e) =>
                    patchInterruption({ minFillFraction: e.target.value })
                  }
                  placeholder="Напр.: 2/3 или корень + 2 слоя"
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Макс. длительность перерыва, ч
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  value={ip.maxPauseHours ?? ''}
                  placeholder="24"
                  onChange={(e) =>
                    patchInterruption({
                      maxPauseHours: parseOptionalNumber(e.target.value),
                    })
                  }
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={Boolean(ip.requireInsulationDuringPause)}
                  onChange={(e) =>
                    patchInterruption({
                      requireInsulationDuringPause: e.target.checked,
                    })
                  }
                  className="rounded border-slate-300 text-[#1e3799]"
                />
                <span>Укрытие термопоясом во время перерыва</span>
              </label>

              <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={Boolean(ip.requireReheatBeforeResume)}
                  onChange={(e) =>
                    patchInterruption({
                      requireReheatBeforeResume: e.target.checked,
                    })
                  }
                  className="rounded border-slate-300 text-[#1e3799]"
                />
                <span>Повторный подогрев перед возобновлением</span>
              </label>
            </div>
          </div>
        )}

        <div>
          <label className="block font-medium text-slate-700 mb-1">
            Примечание по непрерывности сварки
          </label>
          <textarea
            rows={2}
            value={ip.notes || ''}
            onChange={(e) => patchInterruption({ notes: e.target.value })}
            placeholder="Напр.: для Т+СДТ перерыв сварки запрещён в связи с риском холодных трещин"
            className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs resize-none"
          />
        </div>
      </div>

      <div className="pt-3 border-t border-slate-200 space-y-3">
        <div className="font-bold text-slate-800">
          Охлаждение сварного соединения после сварки
        </div>

        <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={Boolean(tw.insulationBeltRequired)}
            onChange={(e) =>
              patchThermal({ insulationBeltRequired: e.target.checked })
            }
            className="rounded border-slate-300 text-[#1e3799]"
          />
          <span className="font-medium">
            Обязательное укрытие стыка теплоизолирующим поясом после сварки
          </span>
        </label>

        {tw.insulationBeltRequired && (
          <div className="max-w-xs">
            <label className="block font-medium text-slate-700 mb-1">
              Снимать пояс при охлаждении до T возд. +, °C
            </label>
            <input
              type="number"
              min={0}
              max={150}
              value={tw.insulationCoolToAmbientDeltaC ?? ''}
              placeholder="20"
              onChange={(e) =>
                patchThermal({
                  insulationCoolToAmbientDeltaC: parseOptionalNumber(e.target.value),
                })
              }
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono tabular-nums"
            />
          </div>
        )}
      </div>
    </div>
  );
};
