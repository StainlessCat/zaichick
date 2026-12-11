import React from 'react';
import { ShieldCheck, Trash2 } from 'lucide-react';
import {
  WelderNaksCert,
  WeldingType,
} from '../../types/welding';
import {
  checkNaksCertStatus,
  checkWorkConfirmationStatus,
} from '../../utils/weldingLogic';
import { WelderNaksScopeColumnsEditor } from './WelderNaksScopeColumnsEditor';
import { WelderNaksBlankRequisitesEditor } from './WelderNaksBlankRequisitesEditor';
import { NaksOpoGroupPicker } from './NaksOpoGroupPicker';

export interface WelderNaksCertCardProps {
  index: number;
  cert: WelderNaksCert;
  allWeldingMethods: WeldingType[];
  attestationCenterSuggestions?: string[];
  opoPointsSuggestions?: string[];
  onChange: (patch: Partial<WelderNaksCert>) => void;
  onRemove: () => void;
}

export const WelderNaksCertCard: React.FC<WelderNaksCertCardProps> = ({
  index,
  cert,
  allWeldingMethods,
  attestationCenterSuggestions = [],
  onChange,
  onRemove,
}) => {
  const opoGroups = cert.opoGroups || [];

  const certExpiryStatus = cert.expiryDate
    ? checkNaksCertStatus(cert.expiryDate)
    : null;

  const workStatus =
    cert.lastWorkConfirmationDate && cert.lastWorkConfirmationDate.trim()
      ? checkWorkConfirmationStatus(cert.lastWorkConfirmationDate, cert.issueDate)
      : null;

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
            value={cert.weldingType || ''}
            onChange={(e) =>
              onChange({ weldingType: e.target.value as WeldingType })
            }
            className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded font-mono text-xs"
          >
            <option value="">— Выберите —</option>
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
          <label className="flex items-center justify-between text-[10px] text-slate-500 mb-0.5">
            <span>Отметка о работе</span>
            <span className="text-slate-400">необязательно</span>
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

      {/* Группы ТУ ОПО — только выбор из справочника с описанием НАКС */}
      <NaksOpoGroupPicker
        value={opoGroups}
        onChange={(next) => onChange({ opoGroups: next })}
      />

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
