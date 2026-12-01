import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Layers,
  Ruler,
  X,
} from 'lucide-react';
import { ProjectLineItem } from '../../types/welding';
import type {
  LineActualLengthSummary,
  LineLengthElementGroup,
} from '../../utils/lineLengthCalc';

export interface LineLengthBreakdownModalProps {
  isOpen: boolean;
  line: ProjectLineItem | null;
  summary: LineActualLengthSummary | null;
  onOpenLineInRegistry?: (uniqueLineId: string) => void;
  onClose: () => void;
}

type DetailTab = 'diameters' | 'numbered' | 'unnumbered' | 'missing';

function formatMeters(value: number): string {
  return value.toLocaleString('ru-RU', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function getGroupLabel(group: Exclude<LineLengthElementGroup, 'excluded'>): string {
  switch (group) {
    case 'pipe':
      return 'Труба';
    case 'fitting':
      return 'СДТ';
    case 'valve':
      return 'ЗРА';
    default:
      return 'Прочее';
  }
}

export const LineLengthBreakdownModal: React.FC<LineLengthBreakdownModalProps> = ({
  isOpen,
  line,
  summary,
  onOpenLineInRegistry,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<DetailTab>('diameters');

  const tabs = useMemo(() => {
    if (!summary) return [];
    const list: Array<{ key: DetailTab; label: string; count: number }> = [
      { key: 'diameters', label: 'По диаметрам', count: summary.byDiameter.length },
      {
        key: 'numbered',
        label: 'С зав. №',
        count: summary.numberedElements.length,
      },
      {
        key: 'unnumbered',
        label: 'Без номера по L/k',
        count: summary.unnumberedGroups.length,
      },
    ];
    if (summary.missingLengthJointNumbers.length > 0) {
      list.push({
        key: 'missing',
        label: 'Без длины',
        count: summary.missingLengthJointNumbers.length,
      });
    }
    return list;
  }, [summary]);

  if (!isOpen || !line || !summary) return null;

  const effectiveTab: DetailTab =
    activeTab === 'missing' && summary.missingLengthJointNumbers.length === 0
      ? 'diameters'
      : activeTab;

  const hasErrors = summary.warnings.some((w) => w.severity === 'error');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 zaychick-drawer-wrap"
      role="dialog"
      aria-modal="true"
      aria-label={`Фактическая длина линии ${line.lineNumber}`}
    >
      <div
        className="fixed inset-0 bg-slate-900/55 backdrop-blur-[1px] zaychick-drawer-backdrop"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-4xl max-h-[88vh] bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col zaychick-drawer-panel">
        {/* Шапка */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-[#1e3799] text-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Ruler className="w-5 h-5 text-sky-300 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold truncate">
                Фактическая длина линии — {line.lineNumber}
              </h2>
              <p className="text-[11px] text-sky-200 truncate">
                {line.uniqueLineId}
                {line.lineName ? ` · ${line.lineName}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenLineInRegistry && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLineInRegistry(line.uniqueLineId);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Открыть стыки</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть окно расчёта длины"
              className="p-1.5 rounded-lg text-sky-100 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Тело окна */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4 bg-slate-50/70">
          {/* Сводные показатели */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs">
              <div className="text-[11px] text-slate-500 font-medium">Итого по линии</div>
              <div className="mt-1 font-mono text-lg font-bold text-[#1e3799] tabular-nums">
                {formatMeters(summary.totalLengthM)} м
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                Стыков в расчёте: {summary.activeJointsCount}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs">
              <div className="text-[11px] text-slate-500 font-medium">Трубы и катушки</div>
              <div className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                {formatMeters(summary.pipesLengthM)} м
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                Уникальных зав. №: {summary.numberedElementsCount}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs">
              <div className="text-[11px] text-slate-500 font-medium">СДТ и ЗРА</div>
              <div className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                {formatMeters(summary.fittingsValvesLengthM)} м
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                Отводы, переходы, тройники, краны
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-2xs">
              <div className="text-[11px] text-slate-500 font-medium">Доля по зав. №</div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="font-mono text-lg font-bold text-emerald-700 tabular-nums">
                  {summary.exactSharePct}%
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  {formatMeters(summary.exactLengthM)} м
                </span>
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                По L/k: {formatMeters(summary.estimatedLengthM)} м
              </div>
            </div>
          </div>

          {/* Замечания по качеству данных */}
          {summary.warnings.length > 0 && (
            <div
              className={`rounded-xl border p-3 space-y-1.5 ${
                hasErrors
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <AlertTriangle
                  className={`w-4 h-4 shrink-0 ${
                    hasErrors ? 'text-rose-600' : 'text-amber-600'
                  }`}
                />
                <span>Требуют проверки</span>
              </div>
              <ul className="space-y-1 text-[11px] leading-snug list-disc pl-5">
                {summary.warnings.map((w, idx) => (
                  <li key={`${w.kind}-${w.factoryNumber || idx}`}>{w.message}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Вкладки детализации */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="px-3 py-2 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center gap-1.5">
              {tabs.map((tab) => {
                const active = effectiveTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1e3799] text-white'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`px-1.5 py-0.25 rounded font-mono text-[10px] ${
                        active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="overflow-x-auto">
              {effectiveTab === 'diameters' && (
                summary.byDiameter.length === 0 ? (
                  <div className="py-10 px-4 text-center text-xs text-slate-500">
                    В паспортах стыков этой линии пока не указаны длины элементов.
                  </div>
                ) : (
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                        <th className="py-2 px-3 text-left font-semibold">Диаметр, мм</th>
                        <th className="py-2 px-3 text-right font-semibold">Трубы и катушки, м</th>
                        <th className="py-2 px-3 text-right font-semibold">СДТ и ЗРА, м</th>
                        <th className="py-2 px-3 text-right font-semibold">По зав. №, м</th>
                        <th className="py-2 px-3 text-right font-semibold">По L/k, м</th>
                        <th className="py-2 px-3 text-right font-semibold">Итого, м</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {summary.byDiameter.map((row) => (
                        <tr key={row.diameterMm} className="hover:bg-sky-50/50">
                          <td className="py-2 px-3 font-mono font-bold text-[#1e3799]">
                            {row.diameterMm > 0 ? `Ø ${row.diameterMm}` : 'Не указан'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800">
                            {formatMeters(row.pipesLengthM)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                            {formatMeters(row.fittingsValvesLengthM)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700">
                            {formatMeters(row.exactLengthM)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">
                            {formatMeters(row.estimatedLengthM)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold tabular-nums text-slate-900">
                            {formatMeters(row.totalLengthM)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-100/90 border-t-2 border-slate-300 font-bold text-slate-900">
                        <td className="py-2.5 px-3">Всего по линии</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {formatMeters(summary.pipesLengthM)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {formatMeters(summary.fittingsValvesLengthM)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700">
                          {formatMeters(summary.exactLengthM)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                          {formatMeters(summary.estimatedLengthM)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#1e3799]">
                          {formatMeters(summary.totalLengthM)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                )
              )}

              {effectiveTab === 'numbered' && (
                summary.numberedElements.length === 0 ? (
                  <div className="py-10 px-4 text-center text-xs text-slate-500">
                    Элементы с заполненным заводским номером и длиной не найдены.
                  </div>
                ) : (
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                        <th className="py-2 px-3 text-left font-semibold">Зав. №</th>
                        <th className="py-2 px-3 text-left font-semibold">Элемент</th>
                        <th className="py-2 px-3 text-right font-semibold">Ø, мм</th>
                        <th className="py-2 px-3 text-right font-semibold">Длина, м</th>
                        <th className="py-2 px-3 text-left font-semibold">Стыки</th>
                        <th className="py-2 px-3 text-left font-semibold">Контроль</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {summary.numberedElements.map((el) => (
                        <tr
                          key={el.factoryNumber}
                          className={
                            el.hasLengthConflict
                              ? 'bg-rose-50/70'
                              : el.hasExcessMentions
                                ? 'bg-amber-50/70'
                                : 'hover:bg-sky-50/50'
                          }
                        >
                          <td className="py-2 px-3 font-mono font-bold text-[#1e3799] whitespace-nowrap">
                            <span>{el.factoryNumber}</span>
                            {el.isSpool && (
                              <span className="ml-1.5 px-1.5 py-0.25 rounded bg-sky-100 text-[#1e3799] text-[10px] font-sans font-semibold">
                                Катушка
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-slate-800">
                            <span className="mr-1.5 px-1.5 py-0.25 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                              {getGroupLabel(el.categoryGroup)}
                            </span>
                            <span>{el.elemName}</span>
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                            {el.diameterMm > 0 ? el.diameterMm : '—'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold tabular-nums text-slate-900">
                            {formatMeters(el.lengthM)}
                          </td>
                          <td className="py-2 px-3 font-mono text-[11px] text-slate-600">
                            {el.jointNumbers.join(', ')}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            {el.hasLengthConflict ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                Конфликт длин
                              </span>
                            ) : el.hasExcessMentions ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                {el.mentionsCount} стыков
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Норма
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              )}

              {effectiveTab === 'unnumbered' && (
                summary.unnumberedGroups.length === 0 ? (
                  <div className="py-10 px-4 text-center text-xs text-slate-500">
                    Все элементы с указанной длиной имеют заводской номер.
                  </div>
                ) : (
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                        <th className="py-2 px-3 text-left font-semibold">Элемент</th>
                        <th className="py-2 px-3 text-right font-semibold">Ø, мм</th>
                        <th className="py-2 px-3 text-center font-semibold">Концов k</th>
                        <th className="py-2 px-3 text-right font-semibold">Упоминаний</th>
                        <th className="py-2 px-3 text-right font-semibold">Оценка, шт</th>
                        <th className="py-2 px-3 text-right font-semibold">Вклад, м</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {summary.unnumberedGroups.map((g) => (
                        <tr key={g.key} className="hover:bg-sky-50/50">
                          <td className="py-2 px-3 text-slate-800">
                            <span className="mr-1.5 px-1.5 py-0.25 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                              {getGroupLabel(g.categoryGroup)}
                            </span>
                            <span>{g.elemName}</span>
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                            {g.diameterMm > 0 ? g.diameterMm : '—'}
                          </td>
                          <td className="py-2 px-3 text-center font-mono text-slate-600">
                            {g.endpointsK}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">
                            {g.mentionsCount}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                            {g.estimatedPieces}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold tabular-nums text-slate-900">
                            {formatMeters(g.totalLengthM)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              )}

              {effectiveTab === 'missing' && (
                <div className="p-4 space-y-2">
                  <div className="text-xs text-slate-700">
                    В перечисленных стыках хотя бы у одного стыкуемого элемента не заполнена длина:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {summary.missingLengthJointNumbers.map((num) => (
                      <span
                        key={num}
                        className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 font-mono text-xs font-semibold text-amber-900"
                      >
                        ст. {num}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Методика расчёта */}
          <div className="flex items-start gap-2 text-[11px] text-slate-500 bg-white rounded-xl border border-slate-200 px-3.5 py-2.5">
            <Layers className="w-4 h-4 text-[#1e3799]/70 shrink-0 mt-0.5" />
            <div>
              Каждый уникальный заводской номер — включая катушки через дробь вроде{' '}
              <span className="font-mono text-slate-700">4812/1</span>,{' '}
              <span className="font-mono text-slate-700">4812/2</span> — учитывается строго 1 раз.
              Позиции без номера делятся на число сварных концов k: проходные трубы, отводы,
              переходы и ЗРА — на 2; тройники — на 3; фланцы и заглушки — на 1. Вырезанные стыки,
              угловые соединения, штуцеры и бобышки из осевой длины исключаются
              {summary.excludedCutOutJointsCount > 0 || summary.excludedAngularJointsCount > 0
                ? ` · исключено вырезанных: ${summary.excludedCutOutJointsCount}, угловых: ${summary.excludedAngularJointsCount}`
                : ''}
              .
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
