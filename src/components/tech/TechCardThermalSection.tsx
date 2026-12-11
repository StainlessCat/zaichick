import React, { useEffect, useState } from 'react';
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

function formatNumericValue(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '';
  return String(val);
}

function parseSignedDecimalDraft(raw: string): {
  isAcceptableInput: boolean;
  numericValue: number | null;
} {
  const normalized = raw.replace(/\s+/g, '').replace(',', '.');
  if (!/^-?\d*\.?\d*$/.test(normalized)) {
    return { isAcceptableInput: false, numericValue: null };
  }
  if (
    normalized === '' ||
    normalized === '-' ||
    normalized === '.' ||
    normalized === '-.'
  ) {
    return { isAcceptableInput: true, numericValue: null };
  }
  const n = Number(normalized);
  return {
    isAcceptableInput: true,
    numericValue: Number.isFinite(n) ? n : null,
  };
}

interface TemperatureInputProps {
  value: number | null | undefined;
  onCommit: (next: number | null) => void;
  allowNull?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

const TemperatureInput: React.FC<TemperatureInputProps> = ({
  value,
  onCommit,
  allowNull = true,
  placeholder,
  ariaLabel,
  className = '',
}) => {
  const [draft, setDraft] = useState<string>(() => formatNumericValue(value));
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (isFocused) {
      const parsedDraft = parseSignedDecimalDraft(draft).numericValue;
      const normalizedValue =
        value === undefined || (value !== null && Number.isNaN(value)) ? null : value;
      if (parsedDraft === normalizedValue) return;
      // Only overwrite if user isn't mid-typing a sign/trailing decimal
      if (draft === '-' || draft === '.' || draft === '-.' || /[.,]$/.test(draft)) {
        return;
      }
    }
    setDraft(formatNumericValue(value));
  }, [value, isFocused]);

  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label={ariaLabel}
      value={draft}
      placeholder={placeholder}
      onFocus={() => setIsFocused(true)}
      onBlur={() => {
        setIsFocused(false);
        const { numericValue } = parseSignedDecimalDraft(draft);
        if (numericValue === null) {
          if (allowNull) {
            setDraft('');
            onCommit(null);
          } else {
            setDraft(formatNumericValue(value));
          }
          return;
        }
        setDraft(String(numericValue));
      }}
      onChange={(e) => {
        const raw = e.target.value;
        const { isAcceptableInput, numericValue } = parseSignedDecimalDraft(raw);
        if (!isAcceptableInput) return;
        setDraft(raw);

        const trimmed = raw.trim();
        if (trimmed === '') {
          onCommit(allowNull ? null : Number.NaN);
          return;
        }
        if (numericValue !== null) {
          onCommit(numericValue);
        }
      }}
      className={className}
    />
  );
};

export const TechCardThermalSection: React.FC<TechCardThermalSectionProps> = ({
  mode,
  tcForm,
  setTcForm,
  onUpdatePreheatRule,
  onAddPreheatRule,
  onRemovePreheatRule,
}) => {
  const tw: TechCardThermalWeatherRegime = tcForm.thermalWeatherRegime || {};
  const ip: TechCardInterruptionPolicy | undefined = tcForm.interruptionPolicy;
  const interruptionMode = ip?.mode;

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
            tcForm.preheatRules.map((rule, idx) => {
              const hasAmbientMin =
                rule.ambientMinC !== null &&
                rule.ambientMinC !== undefined &&
                !Number.isNaN(rule.ambientMinC);
              const hasAmbientMax =
                rule.ambientMaxC !== null &&
                rule.ambientMaxC !== undefined &&
                !Number.isNaN(rule.ambientMaxC);
              const ambientRangeInvalid =
                hasAmbientMin &&
                hasAmbientMax &&
                (rule.ambientMinC as number) > rule.ambientMaxC;
              const openLowerPlaceholder = hasAmbientMax
                ? `Ниже ${rule.ambientMaxC}`
                : 'Без ниж. границы';

              return (
                <div
                  key={idx}
                  className={`p-2.5 rounded-lg border space-y-1.5 ${
                    ambientRangeInvalid
                      ? 'bg-red-50/50 border-red-300'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="grid grid-cols-2 sm:grid-cols-[1fr_1fr_1fr_1fr_auto] gap-2 items-end">
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <label className="block text-[10px] text-slate-500">
                          T возд. от, °C
                        </label>
                        {hasAmbientMin && (
                          <button
                            type="button"
                            onClick={() => onUpdatePreheatRule(idx, { ambientMinC: null })}
                            className="text-[10px] font-semibold text-[#1e3799] hover:underline cursor-pointer"
                            title="Оставить нижнюю границу открытой («ниже верхнего значения»)"
                          >
                            Ниже макс.
                          </button>
                        )}
                      </div>
                      <TemperatureInput
                        value={rule.ambientMinC}
                        allowNull={true}
                        ariaLabel={`T возд. от, °C (строка ${idx + 1})`}
                        placeholder={openLowerPlaceholder}
                        onCommit={(val) =>
                          onUpdatePreheatRule(idx, {
                            ambientMinC: val,
                          })
                        }
                        className={`w-full px-2 py-1 bg-white border rounded font-mono tabular-nums ${
                          ambientRangeInvalid ? 'border-red-400 text-red-800' : 'border-slate-300'
                        }`}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">
                        T возд. до, °C
                      </label>
                      <TemperatureInput
                        value={rule.ambientMaxC}
                        allowNull={false}
                        ariaLabel={`T возд. до, °C (строка ${idx + 1})`}
                        placeholder="-30"
                        onCommit={(val) =>
                          onUpdatePreheatRule(idx, {
                            ambientMaxC: val === null ? Number.NaN : val,
                          })
                        }
                        className={`w-full px-2 py-1 bg-white border rounded font-mono tabular-nums ${
                          ambientRangeInvalid ? 'border-red-400 text-red-800' : 'border-slate-300'
                        }`}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">
                        Подогрев мин., °C
                      </label>
                      <TemperatureInput
                        value={rule.minPreheatTempC}
                        allowNull={false}
                        ariaLabel={`Подогрев мин., °C (строка ${idx + 1})`}
                        placeholder="150"
                        onCommit={(val) =>
                          onUpdatePreheatRule(idx, {
                            minPreheatTempC: val === null ? Number.NaN : val,
                          })
                        }
                        className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono tabular-nums font-bold text-[#1e3799]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">
                        Подогрев макс., °C
                      </label>
                      <TemperatureInput
                        value={rule.maxPreheatTempC}
                        allowNull={true}
                        ariaLabel={`Подогрев макс., °C (строка ${idx + 1})`}
                        placeholder="—"
                        onCommit={(val) =>
                          onUpdatePreheatRule(idx, {
                            maxPreheatTempC: val,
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
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                      {formatPreheatConditionLabel(rule)}
                    </div>
                    {ambientRangeInvalid && (
                      <div className="text-[10px] font-semibold text-red-700">
                        Нижний предел ({rule.ambientMinC} °C) превышает верхний ({rule.ambientMaxC} °C)
                      </div>
                    )}
                  </div>
                </div>
              );
            })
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
              <TemperatureInput
                value={tw.interpassMinTempC}
                allowNull={true}
                placeholder="50"
                onCommit={(val) => patchThermal({ interpassMinTempC: val })}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Межслойная макс., °C
              </label>
              <TemperatureInput
                value={tw.interpassMaxTempC}
                allowNull={true}
                placeholder="250"
                onCommit={(val) => patchThermal({ interpassMaxTempC: val })}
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
              <TemperatureInput
                value={tw.extremeColdThresholdC}
                allowNull={true}
                placeholder="-30"
                onCommit={(val) => patchThermal({ extremeColdThresholdC: val })}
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
              interruptionMode === 'continuous_only'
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
              interruptionMode === 'allowed_with_conditions'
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

        {interruptionMode === 'allowed_with_conditions' && (
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Мин. заполнение разделки перед перерывом
                </label>
                <input
                  type="text"
                  value={ip?.minFillFraction || ''}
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
                  value={ip?.maxPauseHours ?? ''}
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
                  checked={Boolean(ip?.requireInsulationDuringPause)}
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
                  checked={Boolean(ip?.requireReheatBeforeResume)}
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
            value={ip?.notes || ''}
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
            <TemperatureInput
              value={tw.insulationCoolToAmbientDeltaC}
              allowNull={true}
              placeholder="20"
              onCommit={(val) =>
                patchThermal({ insulationCoolToAmbientDeltaC: val })
              }
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono tabular-nums"
            />
          </div>
        )}
      </div>
    </div>
  );
};
