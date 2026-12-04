import React, { useState } from 'react';
import { Plus, ShieldCheck, Trash2, X } from 'lucide-react';
import {
  NaksOpoGroupScope,
  WelderNaksCert,
  WeldingType,
} from '../../types/welding';
import {
  checkNaksCertStatus,
  checkWorkConfirmationStatus,
  NAKS_OPO_GROUPS,
} from '../../utils/weldingLogic';
import { WelderNaksScopeColumnsEditor } from './WelderNaksScopeColumnsEditor';
import { WelderNaksBlankRequisitesEditor } from './WelderNaksBlankRequisitesEditor';

export interface WelderNaksCertCardProps {
  index: number;
  cert: WelderNaksCert;
  allWeldingMethods: WeldingType[];
  attestationCenterSuggestions?: string[];
  opoPointsSuggestions?: string[];
  onChange: (patch: Partial<WelderNaksCert>) => void;
  onRemove: () => void;
}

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
  attestationCenterSuggestions = [],
  opoPointsSuggestions = [],
  onChange,
  onRemove,
}) => {
  const [newOpoGroup, setNewOpoGroup] = useState('НГДО');
  const [newOpoPoints, setNewOpoPoints] = useState('');
  const opoPointsListId = React.useId();

  const opoGroups = cert.opoGroups || [];

  const certExpiryStatus = cert.expiryDate
    ? checkNaksCertStatus(cert.expiryDate)
    : null;

  const workStatus =
    cert.lastWorkConfirmationDate || cert.issueDate
      ? checkWorkConfirmationStatus(cert.lastWorkConfirmationDate, cert.issueDate)
      : null;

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

      {/* Основные реквизиты: способ, № удостоверения, даты, отметка о работе */}
      <div className="grid grid-cols-1 sm:grid-cols-[95px_1fr_126px_126px_138px] gap-2 items-end">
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
            placeholder="ТОР-5АЦ-I-12642"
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
        <div>
          <label className="block text-[10px] text-slate-500 mb-0.5">
            Отметка о работе
          </label>
          <input
            type="date"
            value={cert.lastWorkConfirmationDate || ''}
            onChange={(e) =>
              onChange({ lastWorkConfirmationDate: e.target.value })
            }
            className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded font-mono text-xs"
          />
        </div>
      </div>

      {workStatus && workStatus.badgeVariant !== 'unknown' && (
        <div
          className={`text-[10px] font-medium px-2 py-1 rounded border ${
            workStatus.badgeVariant === 'expired'
              ? 'bg-rose-50 text-rose-700 border-rose-200'
              : workStatus.badgeVariant === 'expiring'
                ? 'bg-amber-50 text-amber-800 border-amber-200'
                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
          }`}
        >
          {workStatus.message}
        </div>
      )}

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
              list={opoPointsSuggestions.length > 0 ? opoPointsListId : undefined}
              value={newOpoPoints}
              onChange={(e) => setNewOpoPoints(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddOpoGroup();
                }
              }}
              placeholder="Пункты: 1, 2, 3"
              aria-label="Пункты ТУ ОПО"
              className="w-28 px-2 py-1 bg-white border border-slate-300 rounded font-mono text-[11px]"
            />
            {opoPointsSuggestions.length > 0 && (
              <datalist id={opoPointsListId}>
                {opoPointsSuggestions.map((pts) => (
                  <option key={pts} value={pts} />
                ))}
              </datalist>
            )}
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
            Добавьте группы ТУ ОПО с удостоверения, например НГДО пп. 4, ОХНВП пп. 16 или СК пп. 1, 2, 3.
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
                  className="w-20 px-1 py-0.25 bg-white border border-slate-200 rounded font-mono text-[11px]"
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

      {/* Многоколоночная область распространения аттестации (стр. 3 бланка НАКС) */}
      <WelderNaksScopeColumnsEditor cert={cert} onChange={onChange} />

      {/* Реквизиты протокола и бланка НАКС */}
      <WelderNaksBlankRequisitesEditor
        cert={cert}
        onChange={onChange}
        attestationCenterSuggestions={attestationCenterSuggestions}
      />
    </div>
  );
};
