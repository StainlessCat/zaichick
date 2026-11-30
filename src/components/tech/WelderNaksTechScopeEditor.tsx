import React, { useState } from 'react';
import { ChevronDown, ChevronRight, SlidersHorizontal } from 'lucide-react';
import { WelderNaksCert } from '../../types/welding';
import {
  NAKS_CERT_WELDING_POSITIONS,
  NAKS_DETAIL_TYPES,
  NAKS_ELECTRODE_COATINGS,
  NAKS_JOINT_ROOT_TYPES,
  NAKS_SEAM_TYPES,
} from '../../utils/weldingLogic';

export interface WelderNaksTechScopeEditorProps {
  cert: WelderNaksCert;
  onChange: (patch: Partial<WelderNaksCert>) => void;
}

const STANDARD_ALL_POSITIONS = ['В1', 'Г', 'Н1', 'Н2', 'Н45', 'П1', 'П2'];

export const WelderNaksTechScopeEditor: React.FC<WelderNaksTechScopeEditorProps> = ({
  cert,
  onChange,
}) => {
  const seamTypes = cert.seamTypes || [];
  const detailTypes = cert.detailTypes || [];
  const jointRootTypes = cert.jointRootTypes || [];
  const weldingPositions = cert.weldingPositions || [];
  const electrodeCoatingTypes = cert.electrodeCoatingTypes || [];

  const filledCount =
    (seamTypes.length > 0 ? 1 : 0) +
    (detailTypes.length > 0 ? 1 : 0) +
    (jointRootTypes.length > 0 ? 1 : 0) +
    (weldingPositions.length > 0 ? 1 : 0) +
    (electrodeCoatingTypes.length > 0 ? 1 : 0);

  const [isExpanded, setIsExpanded] = useState(filledCount > 0);

  const toggleItem = (
    field:
      | 'seamTypes'
      | 'detailTypes'
      | 'jointRootTypes'
      | 'weldingPositions'
      | 'electrodeCoatingTypes',
    current: string[],
    code: string
  ) => {
    const exists = current.includes(code);
    const next = exists
      ? current.filter((item) => item !== code)
      : [...current, code];
    onChange({ [field]: next.length > 0 ? next : undefined });
  };

  const showElectrodeCoatings =
    cert.weldingType === 'РД' ||
    cert.weldingType === 'РАД+РД' ||
    electrodeCoatingTypes.length > 0;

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
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#1e3799] shrink-0" />
          <span className="text-[10px] font-bold uppercase tracking-wide text-slate-700">
            Технологические параметры допуска
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-[10px] text-slate-500 font-mono truncate">
          {filledCount === 0 ? (
            <span className="text-slate-400 font-sans">Не заполнено</span>
          ) : (
            <span className="truncate text-[#1e3799] font-semibold">
              {[
                seamTypes.join(', '),
                detailTypes.join(', '),
                weldingPositions.length > 0 ? `${weldingPositions.length} пол.` : '',
                electrodeCoatingTypes.length > 0
                  ? `покр. ${electrodeCoatingTypes.join(', ')}`
                  : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          )}
        </div>
      </button>

      {isExpanded && (
        <div className="px-2.5 pb-2.5 pt-1 border-t border-slate-100 space-y-2.5">
          {/* Строка 1: Вид шва и Вид деталей */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <div className="text-[10px] font-semibold text-slate-500 mb-1">
                Вид шва
              </div>
              <div className="flex flex-wrap gap-1">
                {NAKS_SEAM_TYPES.map((item) => {
                  const active = seamTypes.includes(item.code);
                  return (
                    <button
                      key={item.code}
                      type="button"
                      title={item.label}
                      onClick={() => toggleItem('seamTypes', seamTypes, item.code)}
                      className={`px-2 py-0.5 rounded border text-[11px] font-mono font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1e3799] text-white border-[#1e3799]'
                          : 'bg-slate-50 text-slate-700 border-slate-300 hover:border-sky-400'
                      }`}
                    >
                      {item.code}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-[10px] font-semibold text-slate-500 mb-1">
                Вид свариваемых деталей
              </div>
              <div className="flex flex-wrap gap-1">
                {NAKS_DETAIL_TYPES.map((item) => {
                  const active = detailTypes.includes(item.code);
                  return (
                    <button
                      key={item.code}
                      type="button"
                      title={item.label}
                      onClick={() => toggleItem('detailTypes', detailTypes, item.code)}
                      className={`px-2 py-0.5 rounded border text-[11px] font-mono font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1e3799] text-white border-[#1e3799]'
                          : 'bg-slate-50 text-slate-700 border-slate-300 hover:border-sky-400'
                      }`}
                    >
                      {item.code}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Строка 2: Корень шва и вид соединения */}
          <div>
            <div className="text-[10px] font-semibold text-slate-500 mb-1">
              Вид соединения и корень шва
            </div>
            <div className="flex flex-wrap gap-1">
              {NAKS_JOINT_ROOT_TYPES.map((item) => {
                const active = jointRootTypes.includes(item.code);
                return (
                  <button
                    key={item.code}
                    type="button"
                    title={item.label}
                    onClick={() =>
                      toggleItem('jointRootTypes', jointRootTypes, item.code)
                    }
                    className={`px-2 py-0.5 rounded border text-[11px] font-mono font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1e3799] text-white border-[#1e3799]'
                        : 'bg-slate-50 text-slate-700 border-slate-300 hover:border-sky-400'
                    }`}
                  >
                    {item.code}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Строка 3: Положения при сварке */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-[10px] font-semibold text-slate-500">
                Положения при сварке
              </span>
              <button
                type="button"
                onClick={() =>
                  onChange({
                    weldingPositions:
                      weldingPositions.length >= STANDARD_ALL_POSITIONS.length
                        ? undefined
                        : [...STANDARD_ALL_POSITIONS],
                  })
                }
                className="text-[10px] font-semibold text-[#1e3799] hover:underline cursor-pointer"
              >
                {weldingPositions.length >= STANDARD_ALL_POSITIONS.length
                  ? 'Очистить'
                  : 'Отметить стандартные'}
              </button>
            </div>
            <div className="flex flex-wrap gap-1">
              {NAKS_CERT_WELDING_POSITIONS.map((item) => {
                const active = weldingPositions.includes(item.code);
                return (
                  <button
                    key={item.code}
                    type="button"
                    title={item.label}
                    onClick={() =>
                      toggleItem('weldingPositions', weldingPositions, item.code)
                    }
                    className={`px-2 py-0.5 rounded border text-[11px] font-mono font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1e3799] text-white border-[#1e3799]'
                        : 'bg-slate-50 text-slate-700 border-slate-300 hover:border-sky-400'
                    }`}
                  >
                    {item.code}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Строка 4: Типы покрытий электродов (актуально для РД / РАД+РД) */}
          {showElectrodeCoatings && (
            <div>
              <div className="text-[10px] font-semibold text-slate-500 mb-1">
                Типы покрытий электродов
              </div>
              <div className="flex flex-wrap gap-1">
                {NAKS_ELECTRODE_COATINGS.map((item) => {
                  const active = electrodeCoatingTypes.includes(item.code);
                  return (
                    <button
                      key={item.code}
                      type="button"
                      title={item.label}
                      onClick={() =>
                        toggleItem(
                          'electrodeCoatingTypes',
                          electrodeCoatingTypes,
                          item.code
                        )
                      }
                      className={`px-2 py-0.5 rounded border text-[11px] font-mono font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-sky-700 text-white border-sky-700'
                          : 'bg-slate-50 text-slate-700 border-slate-300 hover:border-sky-400'
                      }`}
                    >
                      {item.code}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
