import React, { useState } from 'react';
import { CalendarClock, Plus, ShieldCheck, Trash2, X } from 'lucide-react';
import {
  NaksMaterialScope,
  NaksOpoGroupScope,
  WelderNaksCert,
  WeldingType,
} from '../../types/welding';
import {
  checkNaksCertStatus,
  checkWorkConfirmationStatus,
  formatDateDDMMYY,
  NAKS_OPO_GROUPS,
  STANDARD_NAKS_STEEL_GROUPS,
} from '../../utils/weldingLogic';
import { WelderNaksTechScopeEditor } from './WelderNaksTechScopeEditor';
import { WelderNaksBlankRequisitesEditor } from './WelderNaksBlankRequisitesEditor';

export interface WelderNaksCertCardProps {
  index: number;
  cert: WelderNaksCert;
  allWeldingMethods: WeldingType[];
  onChange: (patch: Partial<WelderNaksCert>) => void;
  onRemove: () => void;
}

const QUICK_STEEL_GROUPS = ['М01', 'М03', 'М03+М01', 'М11', 'М11+М01'];

function parsePointsInput(raw: string): string[] {
  return raw
    .split(/[,;\s]+/)
    .map((p) => p.trim())
    .filter(Boolean);
}

export const WelderNaksCertCard: React.FC<WelderNaksCertCardProps> = ({
  index,
  cert,
  allWeldingMethods,
  onChange,
  onRemove,
}) => {
  const [newOpoGroup, setNewOpoGroup] = useState('НГДО');
  const [newOpoPoints, setNewOpoPoints] = useState('');

  const opoGroups = cert.opoGroups || [];
  const materialScopes = cert.materialScopes || [];

  const certExpiryStatus = cert.expiryDate
    ? checkNaksCertStatus(cert.expiryDate)
    : null;
  const workConfStatus = checkWorkConfirmationStatus(
    cert.lastWorkConfirmationDate,
    cert.issueDate
  );

  const handleAddOpoGroup = () => {
    const code = newOpoGroup.trim().toUpperCase();
    if (!code) return;
    const pts = parsePointsInput(newOpoPoints);
    const existsIdx = opoGroups.findIndex(
      (g) => g.group.toUpperCase() === code
    );
    let next: NaksOpoGroupScope[];
    if (existsIdx >= 0) {
      next = opoGroups.map((g, i) =>
        i === existsIdx
          ? {
              group: code,
              points: Array.from(new Set([...(g.points || []), ...pts])),
            }
          : g
      );
    } else {
      next = [...opoGroups, { group: code, points: pts }];
    }
    onChange({ opoGroups: next });
    setNewOpoPoints('');
  };

  const handleRemoveOpoGroup = (gIdx: number) => {
    onChange({ opoGroups: opoGroups.filter((_, i) => i !== gIdx) });
  };

  const handleUpdateOpoPoints = (gIdx: number, raw: string) => {
    const next = opoGroups.map((g, i) =>
      i === gIdx ? { ...g, points: parsePointsInput(raw) } : g
    );
    onChange({ opoGroups: next });
  };

  const syncSteelGroups = (scopes: NaksMaterialScope[]) => {
    const derivedGroups = Array.from(
      new Set(scopes.map((s) => s.steelGroup.trim()).filter(Boolean))
    );
    onChange({
      materialScopes: scopes,
      steelGroups: derivedGroups.length > 0 ? derivedGroups : undefined,
    });
  };

  const handleAddMaterialScope = (presetGroup?: string) => {
    const steelGroup =
      presetGroup ||
      STANDARD_NAKS_STEEL_GROUPS.find(
        (g) => !materialScopes.some((s) => s.steelGroup === g)
      ) ||
      'М01';
    syncSteelGroups([
      ...materialScopes,
      {
        steelGroup,
        minWallThicknessMm: undefined,
        maxWallThicknessMm: undefined,
        minDiameterMm: undefined,
        maxDiameterMm: undefined,
      },
    ]);
  };

  const handleUpdateMaterialScope = (
    sIdx: number,
    patch: Partial<NaksMaterialScope>
  ) => {
    const next = materialScopes.map((s, i) =>
      i === sIdx ? { ...s, ...patch } : s
    );
    syncSteelGroups(next);
  };

  const handleRemoveMaterialScope = (sIdx: number) => {
    syncSteelGroups(materialScopes.filter((_, i) => i !== sIdx));
  };

  const parseNumOrUndefined = (val: string): number | undefined => {
    if (!val.trim()) return undefined;
    const parsed = parseFloat(val);
    return Number.isFinite(parsed) ? parsed : undefined;
  };

  return (
    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
      {/* Шапка удостоверения */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold text-[#1e3799]">
            Удостоверение №{index + 1}
          </span>
          <label className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border cursor-pointer select-none transition-colors text-[11px] font-semibold bg-white border-slate-300 hover:border-sky-400">
            <input
              type="checkbox"
              checked={Boolean(cert.isGazpromAttested)}
              onChange={(e) =>
                onChange({ isGazpromAttested: e.target.checked })
              }
              className="rounded border-slate-300 text-[#1e3799] focus:ring-[#1e3799] cursor-pointer"
            />
            <ShieldCheck
              className={`w-3.5 h-3.5 ${
                cert.isGazpromAttested ? 'text-sky-700' : 'text-slate-400'
              }`}
            />
            <span
              className={
                cert.isGazpromAttested ? 'text-[#1e3799]' : 'text-slate-600'
              }
            >
              Допуск ПАО «Газпром»
            </span>
          </label>
          {certExpiryStatus && certExpiryStatus.badgeVariant !== 'unknown' && (
            <span
              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                certExpiryStatus.badgeVariant === 'expired'
                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                  : certExpiryStatus.badgeVariant === 'expiring'
                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              }`}
            >
              {certExpiryStatus.message}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onRemove}
          className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
          title="Удалить удостоверение"
          aria-label={`Удалить удостоверение №${index + 1}`}
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Основные реквизиты: способ, № удостоверения, даты */}
      <div className="grid grid-cols-1 sm:grid-cols-[105px_1fr_132px_132px] gap-2 items-end">
        <div>
          <label className="block text-[10px] text-slate-500 mb-0.5">
            Способ
          </label>
          <select
            value={cert.weldingType}
            onChange={(e) =>
              onChange({ weldingType: e.target.value as WeldingType })
            }
            className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded font-mono text-xs"
          >
            {allWeldingMethods.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[10px] text-slate-500 mb-0.5">
            № удостоверения НАКС *
          </label>
          <input
            type="text"
            value={cert.certNumber}
            onChange={(e) => onChange({ certNumber: e.target.value })}
            placeholder="ТОР-5АЦ-I-13883"
            className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded font-mono text-xs"
          />
        </div>
        <div>
          <label className="block text-[10px] text-slate-500 mb-0.5">
            Выдано
          </label>
          <input
            type="date"
            value={cert.issueDate || ''}
            onChange={(e) => onChange({ issueDate: e.target.value })}
            className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded font-mono text-xs"
          />
        </div>
        <div>
          <label className="block text-[10px] text-slate-500 mb-0.5">
            Действует до
          </label>
          <input
            type="date"
            value={cert.expiryDate || ''}
            onChange={(e) => onChange({ expiryDate: e.target.value })}
            className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded font-mono text-xs"
          />
        </div>
      </div>

      {/* Группы ТУ ОПО */}
      <div className="p-2.5 rounded-md bg-white border border-slate-200 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wide text-slate-600">
            Группы технических устройств ОПО
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={newOpoGroup}
              onChange={(e) => setNewOpoGroup(e.target.value)}
              aria-label="Группа ТУ ОПО"
              className="px-2 py-1 bg-slate-50 border border-slate-300 rounded font-mono text-[11px]"
            >
              {NAKS_OPO_GROUPS.map((g) => (
                <option key={g.code} value={g.code}>
                  {g.code}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newOpoPoints}
              onChange={(e) => setNewOpoPoints(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddOpoGroup();
                }
              }}
              placeholder="Пункты: 3, 4"
              aria-label="Пункты ТУ ОПО"
              className="w-28 px-2 py-1 bg-white border border-slate-300 rounded font-mono text-[11px]"
            />
            <button
              type="button"
              onClick={handleAddOpoGroup}
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-sky-300 bg-sky-50 text-[#1e3799] hover:bg-sky-100 text-[11px] font-semibold cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Добавить</span>
            </button>
          </div>
        </div>

        {opoGroups.length === 0 ? (
          <div className="text-[11px] text-slate-400">
            Добавьте группы ТУ ОПО с удостоверения, например НГДО пп. 3, 4 или ОХНВП п. 16.
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {opoGroups.map((g, gIdx) => (
              <div
                key={`${g.group}-${gIdx}`}
                className="inline-flex items-center gap-1.5 pl-2 pr-1 py-0.5 rounded bg-slate-100 border border-slate-300 text-[11px]"
              >
                <span className="font-mono font-bold text-[#1e3799]">
                  {g.group}
                </span>
                <span className="text-slate-400">пп.</span>
                <input
                  type="text"
                  value={(g.points || []).join(', ')}
                  onChange={(e) => handleUpdateOpoPoints(gIdx, e.target.value)}
                  placeholder="—"
                  aria-label={`Пункты для ${g.group}`}
                  className="w-16 px-1 py-0.25 bg-white border border-slate-200 rounded font-mono text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveOpoGroup(gIdx)}
                  className="p-0.5 text-slate-400 hover:text-red-600 cursor-pointer"
                  aria-label={`Удалить группу ${g.group}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Допуски по группам свариваемых сталей: S и Ø отдельно на каждую группу */}
      <div className="p-2.5 rounded-md bg-white border border-slate-200 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wide text-slate-600">
              Допуски по группам сталей, толщине и диаметру
            </span>
            <span className="ml-2 text-[10px] text-slate-400">
              Пустое поле «до» означает «и выше»
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {QUICK_STEEL_GROUPS.map((sg) => (
              <button
                key={sg}
                type="button"
                onClick={() => handleAddMaterialScope(sg)}
                className="px-1.5 py-0.5 rounded border border-slate-300 bg-slate-50 hover:bg-sky-50 hover:border-sky-300 text-[#1e3799] font-mono text-[10px] font-semibold cursor-pointer"
                title={`Добавить строку для ${sg}`}
              >
                +{sg}
              </button>
            ))}
            <button
              type="button"
              onClick={() => handleAddMaterialScope()}
              className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded border border-sky-300 bg-sky-50 text-[#1e3799] hover:bg-sky-100 text-[10px] font-semibold cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Строка</span>
            </button>
          </div>
        </div>

        {materialScopes.length > 0 ? (
          <div className="space-y-1.5">
            <div className="grid grid-cols-[120px_1fr_1fr_1fr_1fr_24px] gap-1.5 text-[10px] text-slate-500 font-medium px-0.5">
              <span>Группа стали</span>
              <span>S от, мм</span>
              <span>S до, мм</span>
              <span>Ø от, мм</span>
              <span>Ø до, мм</span>
              <span />
            </div>
            {materialScopes.map((scope, sIdx) => (
              <div
                key={sIdx}
                className="grid grid-cols-[120px_1fr_1fr_1fr_1fr_24px] gap-1.5 items-center"
              >
                <input
                  type="text"
                  value={scope.steelGroup}
                  onChange={(e) =>
                    handleUpdateMaterialScope(sIdx, {
                      steelGroup: e.target.value,
                    })
                  }
                  placeholder="М01 / 2(М03)"
                  aria-label="Группа стали"
                  className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono text-[11px] font-semibold text-slate-800"
                />
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={scope.minWallThicknessMm ?? ''}
                  onChange={(e) =>
                    handleUpdateMaterialScope(sIdx, {
                      minWallThicknessMm: parseNumOrUndefined(e.target.value),
                    })
                  }
                  placeholder="3.0"
                  aria-label="Мин. толщина, мм"
                  className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono text-[11px]"
                />
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={scope.maxWallThicknessMm ?? ''}
                  onChange={(e) =>
                    handleUpdateMaterialScope(sIdx, {
                      maxWallThicknessMm: parseNumOrUndefined(e.target.value),
                    })
                  }
                  placeholder="и выше"
                  aria-label="Макс. толщина, мм"
                  className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono text-[11px]"
                />
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={scope.minDiameterMm ?? ''}
                  onChange={(e) =>
                    handleUpdateMaterialScope(sIdx, {
                      minDiameterMm: parseNumOrUndefined(e.target.value),
                    })
                  }
                  placeholder="28.5"
                  aria-label="Мин. диаметр, мм"
                  className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono text-[11px]"
                />
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={scope.maxDiameterMm ?? ''}
                  onChange={(e) =>
                    handleUpdateMaterialScope(sIdx, {
                      maxDiameterMm: parseNumOrUndefined(e.target.value),
                    })
                  }
                  placeholder="и выше"
                  aria-label="Макс. диаметр, мм"
                  className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveMaterialScope(sIdx)}
                  className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                  aria-label={`Удалить допуск ${scope.steelGroup}`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          /* Обратная совместимость: общие поля Ø и S, если строки по сталям ещё не разбиты */
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div>
              <label className="block text-[10px] text-slate-500 mb-0.5">
                Ø от, мм
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={cert.minDiameterMm ?? ''}
                onChange={(e) =>
                  onChange({
                    minDiameterMm: parseNumOrUndefined(e.target.value),
                  })
                }
                placeholder="28.5"
                className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono text-[11px]"
              />
            </div>
            <div>
              <label className="block text-[10px] text-slate-500 mb-0.5">
                Ø до, мм
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={cert.maxDiameterMm ?? ''}
                onChange={(e) =>
                  onChange({
                    maxDiameterMm: parseNumOrUndefined(e.target.value),
                  })
                }
                placeholder="и выше"
                className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono text-[11px]"
              />
            </div>
            <div>
              <label className="block text-[10px] text-slate-500 mb-0.5">
                S от, мм
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={cert.minWallThicknessMm ?? ''}
                onChange={(e) =>
                  onChange({
                    minWallThicknessMm: parseNumOrUndefined(e.target.value),
                  })
                }
                placeholder="3.0"
                className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono text-[11px]"
              />
            </div>
            <div>
              <label className="block text-[10px] text-slate-500 mb-0.5">
                S до, мм
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={cert.maxWallThicknessMm ?? ''}
                onChange={(e) =>
                  onChange({
                    maxWallThicknessMm: parseNumOrUndefined(e.target.value),
                  })
                }
                placeholder="и выше"
                className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono text-[11px]"
              />
            </div>
          </div>
        )}
      </div>

      {/* Технологические параметры допуска: виды швов, деталей, корня, положения и покрытия электродов */}
      <WelderNaksTechScopeEditor cert={cert} onChange={onChange} />

      {/* Реквизиты бланка НАКС: протокол, аттестационный центр, ссылка проверки в реестре */}
      <WelderNaksBlankRequisitesEditor cert={cert} onChange={onChange} />

      {/* Допускной лист и 6-месячное подтверждение работы (стр. 4) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-start">
        <div>
          <label className="block text-[10px] text-slate-500 mb-0.5">
            № допускного листа
          </label>
          <input
            type="text"
            value={cert.admissionSheetNumber || ''}
            onChange={(e) =>
              onChange({ admissionSheetNumber: e.target.value })
            }
            placeholder="ДЛ-045/26-01"
            className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono text-[11px]"
          />
        </div>
        <div>
          <label className="block text-[10px] text-slate-500 mb-0.5">
            Дата допускного листа
          </label>
          <input
            type="date"
            value={cert.admissionSheetDate || ''}
            onChange={(e) =>
              onChange({ admissionSheetDate: e.target.value })
            }
            className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono text-[11px]"
          />
        </div>
        <div>
          <label className="flex items-center justify-between text-[10px] text-slate-500 mb-0.5">
            <span className="inline-flex items-center gap-1">
              <CalendarClock className="w-3 h-3 text-slate-400" />
              Подтверждение работы раз в 6 мес.
            </span>
            {workConfStatus.dueDateIso && (
              <span className="font-mono text-[#1e3799]">
                до {formatDateDDMMYY(workConfStatus.dueDateIso)}
              </span>
            )}
          </label>
          <input
            type="date"
            value={cert.lastWorkConfirmationDate || ''}
            onChange={(e) =>
              onChange({ lastWorkConfirmationDate: e.target.value })
            }
            className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono text-[11px]"
          />
          {workConfStatus.status !== 'unknown' && (
            <div
              className={`mt-0.5 text-[10px] font-medium ${
                workConfStatus.status === 'expired'
                  ? 'text-rose-700'
                  : workConfStatus.status === 'expiring'
                    ? 'text-amber-700'
                    : 'text-emerald-700'
              }`}
            >
              {workConfStatus.message}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
