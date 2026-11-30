import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileBadge2,
  QrCode,
} from 'lucide-react';
import { WelderNaksCert } from '../../types/welding';
import {
  formatDateDDMMYYYY,
  isValidHttpUrlInput,
  sanitizeSafeHttpUrl,
} from '../../utils/weldingLogic';

export interface WelderNaksBlankRequisitesEditorProps {
  cert: WelderNaksCert;
  onChange: (patch: Partial<WelderNaksCert>) => void;
}

export const WelderNaksBlankRequisitesEditor: React.FC<
  WelderNaksBlankRequisitesEditorProps
> = ({ cert, onChange }) => {
  const filledCount =
    (cert.protocolNumber?.trim() ? 1 : 0) +
    (cert.protocolDate?.trim() ? 1 : 0) +
    (cert.attestationCenter?.trim() ? 1 : 0) +
    (cert.naksCheckUrl?.trim() ? 1 : 0);

  const [isExpanded, setIsExpanded] = useState(filledCount > 0);

  const safeCheckUrl = sanitizeSafeHttpUrl(cert.naksCheckUrl);
  const urlIsValid = isValidHttpUrlInput(cert.naksCheckUrl);

  return (
    <div className="rounded-md bg-white border border-slate-200 overflow-hidden">
      <button
        type="button"
        onClick={() => setIsExpanded((v) => !v)}
        className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-slate-50 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {isExpanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          )}
          <FileBadge2 className="w-3.5 h-3.5 text-[#1e3799] shrink-0" />
          <span className="text-[10px] font-bold uppercase tracking-wide text-slate-700">
            Реквизиты бланка НАКС и реестр
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-[10px] text-slate-500 font-mono truncate">
          {filledCount === 0 ? (
            <span className="text-slate-400 font-sans">Не заполнено</span>
          ) : (
            <span className="truncate text-[#1e3799] font-semibold">
              {[
                cert.protocolNumber ? `Прот. ${cert.protocolNumber}` : '',
                cert.attestationCenter || '',
                safeCheckUrl ? 'Реестр НАКС' : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          )}
        </div>
      </button>

      {isExpanded && (
        <div className="px-2.5 pb-2.5 pt-1.5 border-t border-slate-100 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px_1.2fr] gap-2 items-end">
            <div>
              <label className="block text-[10px] text-slate-500 mb-0.5">
                № протокола аттестации
              </label>
              <input
                type="text"
                value={cert.protocolNumber || ''}
                onChange={(e) =>
                  onChange({ protocolNumber: e.target.value })
                }
                placeholder="ТОР-5АЦ-I-13883"
                className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono text-[11px]"
              />
            </div>

            <div>
              <label className="flex items-center justify-between text-[10px] text-slate-500 mb-0.5">
                <span>Дата протокола</span>
                {cert.protocolDate && (
                  <span className="font-mono text-[#1e3799]">
                    {formatDateDDMMYYYY(cert.protocolDate)}
                  </span>
                )}
              </label>
              <input
                type="date"
                value={cert.protocolDate || ''}
                onChange={(e) =>
                  onChange({ protocolDate: e.target.value })
                }
                className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono text-[11px]"
              />
            </div>

            <div>
              <label className="block text-[10px] text-slate-500 mb-0.5">
                Аттестационный центр
              </label>
              <input
                type="text"
                value={cert.attestationCenter || ''}
                onChange={(e) =>
                  onChange({ attestationCenter: e.target.value })
                }
                placeholder="ООО «АЦ-ТОР», ТОР-5АЦ"
                className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-[11px]"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-0.5">
              <label className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                <QrCode className="w-3 h-3 text-slate-400" />
                <span>Ссылка проверки в реестре НАКС</span>
              </label>
              {safeCheckUrl && (
                <a
                  href={safeCheckUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#1e3799] hover:underline"
                >
                  <span>Открыть в реестре НАКС</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
            <input
              type="url"
              value={cert.naksCheckUrl || ''}
              onChange={(e) =>
                onChange({ naksCheckUrl: e.target.value })
              }
              placeholder="https://naks.ru/assp/reestrperson/..."
              className={`w-full px-2 py-1 bg-white border rounded font-mono text-[11px] ${
                urlIsValid
                  ? 'border-slate-300'
                  : 'border-rose-400 bg-rose-50/40 text-rose-800'
              }`}
            />
            {!urlIsValid && (
              <div className="mt-0.5 text-[10px] font-medium text-rose-700">
                Укажите корректную ссылку, начинающуюся с https:// или http://
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
