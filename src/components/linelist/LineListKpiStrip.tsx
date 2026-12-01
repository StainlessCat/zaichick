import React from 'react';
import { CheckCircle2, FileCheck2, Layers, Ruler, Wrench } from 'lucide-react';
import { useUiStyle } from '../../hooks/useUiStyle';

export interface LineListKpiSummary {
  visibleLines: number;
  totalLines: number;
  weldedJoints: number;
  totalJoints: number;
  jointsReadinessPct: number;
  weldedEdi: number;
  totalEdi: number;
  ediReadinessPct: number;
  ndtSufficientLines: number;
  ndtInsufficientLines: number;
  signedIdLines: number;
  totalActualLengthM: number;
  totalPipesLengthM: number;
  linesWithLengthCount: number;
}

interface LineListKpiStripProps {
  summary: LineListKpiSummary;
}

export const LineListKpiStrip: React.FC<LineListKpiStripProps> = ({ summary }) => {
  const isIndustrial = useUiStyle() === 'industrial';
  const signedPct =
    summary.visibleLines > 0
      ? Math.round((summary.signedIdLines / summary.visibleLines) * 100)
      : 0;
  const ndtPct =
    summary.visibleLines > 0
      ? Math.round((summary.ndtSufficientLines / summary.visibleLines) * 100)
      : 0;

  return (
    <div className="zaychick-kpi-strip grid grid-cols-2 lg:grid-cols-5 gap-2">
      <div className="bg-white rounded-xl border border-slate-200 px-3 py-2 shadow-2xs flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-slate-500 truncate">
            Линий в выборке
          </div>
          <div className="flex items-baseline gap-1.5 mt-0.5">
            <span className="font-mono text-base font-bold text-[#1e3799]">
              {summary.visibleLines}
            </span>
            {summary.visibleLines !== summary.totalLines && (
              <span className="font-mono text-[11px] text-slate-400">
                из {summary.totalLines}
              </span>
            )}
          </div>
        </div>
        <Layers className="w-4 h-4 text-[#1e3799]/70 shrink-0" />
      </div>

      <div className="bg-white rounded-xl border border-slate-200 px-3 py-2 shadow-2xs flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-slate-500 truncate">
            Сварка стыков · EDI
          </div>
          <div className="flex items-baseline gap-1.5 mt-0.5">
            <span className="font-mono text-base font-bold text-slate-900">
              {summary.jointsReadinessPct}%
            </span>
            <span className="font-mono text-[11px] text-slate-500 truncate">
              {summary.weldedJoints}/{summary.totalJoints} ст. · {summary.ediReadinessPct}% EDI
            </span>
          </div>
        </div>
        <Wrench className="w-4 h-4 text-[#1e3799]/70 shrink-0" />
      </div>

      <div className="bg-white rounded-xl border border-slate-200 px-3 py-2 shadow-2xs flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-slate-500 truncate">
            НК выполнен по норме
          </div>
          <div className="flex items-baseline gap-1.5 mt-0.5">
            <span className={`font-mono text-base font-bold tabular-nums ${isIndustrial ? (summary.ndtInsufficientLines > 0 ? "text-amber-700" : "text-slate-900") : "text-emerald-700"}`}>
              {summary.ndtSufficientLines}
            </span>
            <span className="font-mono text-[11px] text-slate-500">
              {ndtPct}%
              {summary.ndtInsufficientLines > 0
                ? ` · дефицит: ${summary.ndtInsufficientLines}`
                : ''}
            </span>
          </div>
        </div>
        <CheckCircle2 className={isIndustrial ? "w-4 h-4 text-slate-400 shrink-0" : "w-4 h-4 text-emerald-600/80 shrink-0"} />
      </div>

      <div className="bg-white rounded-xl border border-slate-200 px-3 py-2 shadow-2xs flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-slate-500 truncate">
            ИД подписана
          </div>
          <div className="flex items-baseline gap-1.5 mt-0.5">
            <span className={`font-mono text-base font-bold tabular-nums ${isIndustrial ? "text-slate-900" : "text-emerald-700"}`}>
              {summary.signedIdLines}
            </span>
            <span className="font-mono text-[11px] text-slate-500">
              из {summary.visibleLines} · {signedPct}%
            </span>
          </div>
        </div>
        <FileCheck2 className={isIndustrial ? "w-4 h-4 text-slate-400 shrink-0" : "w-4 h-4 text-emerald-600/80 shrink-0"} />
      </div>

      <div className="bg-white rounded-xl border border-slate-200 px-3 py-2 shadow-2xs flex items-center justify-between gap-2 col-span-2 lg:col-span-1">
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-slate-500 truncate">
            Факт. длина, м
          </div>
          <div className="flex items-baseline gap-1.5 mt-0.5">
            <span className="font-mono text-base font-bold text-[#1e3799] tabular-nums">
              {summary.totalActualLengthM > 0
                ? summary.totalActualLengthM.toLocaleString('ru-RU', {
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 1,
                  })
                : '—'}
            </span>
            {summary.totalActualLengthM > 0 && (
              <span className="font-mono text-[11px] text-slate-500 truncate">
                трубы:{' '}
                {summary.totalPipesLengthM.toLocaleString('ru-RU', {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                })}
              </span>
            )}
          </div>
        </div>
        <Ruler className="w-4 h-4 text-[#1e3799]/70 shrink-0" />
      </div>
    </div>
  );
};
