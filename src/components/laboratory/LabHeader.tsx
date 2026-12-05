import React, { useMemo } from 'react';
import {
  AlertTriangle,
  Archive,
  BookOpen,
  BookText,
  CheckCircle2,
  FileCheck2,
  FileSpreadsheet,
  Layers,
  Plus,
  Radiation,
  RotateCcw,
  Search,
  Wrench,
  X,
} from 'lucide-react';
import { NdtDeficitStatementResult } from '../../utils/laboratoryLogic';
import { LaboratorySubTab } from './types';
import { Button, Input, SearchableRdSelect, type SearchableRdOption } from '../ui';

interface LabHeaderProps {
  selectedRdCode: string;
  onSelectRdCode: (code: string) => void;
  availableRdCodes: { code: string; title: string; contours: string[] }[];
  onExportExcel: () => void;
  onOpenCodeReference: () => void;
  onOpenCreateRequest?: () => void;
  canCreateRequest?: boolean;
  deficitStatement: NdtDeficitStatementResult;
  requestCounts: {
    total: number;
    submitted: number;
    inWork: number;
    completed: number;
  };
  activeTab: LaboratorySubTab;
  setActiveTab: (tab: LaboratorySubTab) => void;
  onlyDeficitLines: boolean;
  setOnlyDeficitLines: (val: boolean) => void;
  conclusionsCount: number;
  journalCount?: number;
  libraryCount?: number;
  resourcesAlertCount?: number;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  statusBanner: { type: 'success' | 'error'; message: string } | null;
  onDismissStatusBanner: () => void;
  hasActiveFilters?: boolean;
  onResetAllFilters?: () => void;
}

export const LabHeader: React.FC<LabHeaderProps> = ({
  selectedRdCode,
  onSelectRdCode,
  availableRdCodes,
  onExportExcel,
  onOpenCodeReference,
  onOpenCreateRequest,
  canCreateRequest = false,
  deficitStatement,
  requestCounts,
  activeTab,
  setActiveTab,
  onlyDeficitLines,
  setOnlyDeficitLines,
  conclusionsCount,
  journalCount = 0,
  libraryCount = 0,
  resourcesAlertCount = 0,
  searchQuery,
  setSearchQuery,
  statusBanner,
  onDismissStatusBanner,
  hasActiveFilters = false,
  onResetAllFilters,
}) => {
  const kpiMetrics = useMemo(() => {
    let readyJoints = 0;
    let repairJoints = 0;
    let physRequired = 0;
    let physCompleted = 0;

    for (const row of deficitStatement.allLineRows) {
      readyJoints += row.fullyAcceptedCount;
      repairJoints += row.inRepairCount;
      physRequired += row.rkRequired + row.uzkRequired + row.pvkRequired;
      physCompleted += row.rkCompleted + row.uzkCompleted + row.pvkCompleted;
    }

    const coveragePct =
      physRequired > 0
        ? Math.min(100, Math.round((physCompleted / physRequired) * 1000) / 10)
        : deficitStatement.totals.totalWelded > 0
        ? 100
        : 0;

    return {
      deficit: deficitStatement.totals.totalPhysicalDeficit,
      inWork: deficitStatement.totals.jointsInWorkCount,
      ready: readyJoints,
      requests: requestCounts.total,
      activeRequests: requestCounts.submitted + requestCounts.inWork,
      repair: repairJoints,
      coveragePct,
    };
  }, [deficitStatement, requestCounts]);

  const rdOptions = useMemo<SearchableRdOption[]>(
    () =>
      availableRdCodes.map((r) => ({
        value: r.code,
        label: r.code,
        sublabel: r.title || undefined,
        badge: r.contours.length > 0 ? `${r.contours.length} конт.` : undefined,
      })),
    [availableRdCodes]
  );

  return (
    <>
      <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs space-y-2">
        {/* Компактная однострочная полоса KPI над фильтром шифра РД */}
        <div className="zaychick-kpi-strip grid grid-cols-3 sm:grid-cols-6 border border-slate-200 rounded-lg divide-x divide-y sm:divide-y-0 divide-slate-200 bg-slate-50/70 overflow-hidden">
          <div
            className="px-3 py-1.5 flex items-baseline justify-between gap-2"
            title="Суммарный дефицит физических методов НК по линиям, стыков"
          >
            <span className="text-[11px] font-medium text-slate-500 truncate">
              Дефицит
            </span>
            <span
              className={`font-mono text-sm font-bold tabular-nums ${
                kpiMetrics.deficit > 0 ? 'text-amber-700' : 'text-slate-900'
              }`}
            >
              {kpiMetrics.deficit}
            </span>
          </div>

          <div
            className="px-3 py-1.5 flex items-baseline justify-between gap-2"
            title="Стыки со статусом контроля «В работе»"
          >
            <span className="text-[11px] font-medium text-slate-500 truncate">
              В работе
            </span>
            <span className="font-mono text-sm font-bold tabular-nums text-[#1e3799]">
              {kpiMetrics.inWork}
            </span>
          </div>

          <div
            className="px-3 py-1.5 flex items-baseline justify-between gap-2"
            title="Полностью принятые стыки"
          >
            <span className="text-[11px] font-medium text-slate-500 truncate">
              Готово
            </span>
            <span className="font-mono text-sm font-bold tabular-nums text-emerald-700">
              {kpiMetrics.ready}
            </span>
          </div>

          <div
            className="px-3 py-1.5 flex items-baseline justify-between gap-2"
            title={`Заявок в ЛНК: всего ${kpiMetrics.requests}, активных ${kpiMetrics.activeRequests}`}
          >
            <span className="text-[11px] font-medium text-slate-500 truncate">
              Заявки
            </span>
            <span className="font-mono text-sm font-bold tabular-nums text-slate-900">
              {kpiMetrics.requests}
            </span>
          </div>

          <div
            className="px-3 py-1.5 flex items-baseline justify-between gap-2"
            title="Стыки в открытом ремонте"
          >
            <span className="text-[11px] font-medium text-slate-500 truncate">
              Ремонт
            </span>
            <span
              className={`font-mono text-sm font-bold tabular-nums ${
                kpiMetrics.repair > 0 ? 'text-rose-700' : 'text-slate-900'
              }`}
            >
              {kpiMetrics.repair}
            </span>
          </div>

          <div
            className="px-3 py-1.5 flex items-baseline justify-between gap-2"
            title="Фактическое выполнение объёма физических методов НК к нормативу Лайнлиста"
          >
            <span className="text-[11px] font-medium text-slate-500 truncate">
              Охват НК
            </span>
            <span className="font-mono text-sm font-bold tabular-nums text-[#1e3799]">
              {kpiMetrics.coveragePct}%
            </span>
          </div>
        </div>

        {/* Строка фильтра «Шифр РД», поиска и действий */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-600 whitespace-nowrap">
                Шифр РД:
              </span>
              <SearchableRdSelect
                value={selectedRdCode}
                onChange={onSelectRdCode}
                options={rdOptions}
                allOptionLabel="Все шифры РД"
                searchPlaceholder="Поиск по шифру или наименованию..."
                emptyText="Совпадений по шифру РД нет"
                ariaLabel="Фильтр шифра РД в Лаборатории НК"
                size="sm"
                className="w-48 sm:w-60"
              />
            </div>

            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Стык, линия, маркировка, № заключения..."
                className="w-full h-8 pl-8 pr-7 text-xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Очистить поиск"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {activeTab === 'deficit' && (
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer select-none whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={onlyDeficitLines}
                  onChange={(e) => setOnlyDeficitLines(e.target.checked)}
                  className="rounded border-slate-300 text-[#1e3799] focus:ring-[#1e3799]"
                />
                <span>Только с дефицитом</span>
              </label>
            )}

            {hasActiveFilters && onResetAllFilters && (
              <Button
                type="button"
                variant="secondary"
                onClick={onResetAllFilters}
                title="Сбросить все фильтры"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Сбросить</span>
              </Button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {canCreateRequest && onOpenCreateRequest && (
              <Button
                type="button"
                variant="primary"
                onClick={onOpenCreateRequest}
                title="Создать заявку в ЛНК"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Заявка</span>
              </Button>
            )}

            <Button
              type="button"
              variant="secondary"
              onClick={onOpenCodeReference}
              title="Открыть справочник кодов маркировки"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#1e3799]" />
              <span>Справочник кодов</span>
            </Button>

            <button
              type="button"
              onClick={onExportExcel}
              title="Выгрузить в Excel"
              aria-label="Выгрузить в Excel"
              className="h-8 w-8 inline-flex items-center justify-center rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-[#1e3799] transition-colors cursor-pointer shrink-0"
            >
              <FileSpreadsheet className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Переключатель 6 рабочих вкладок Лаборатории НК */}
        <div className="pt-1.5 border-t border-slate-200 overflow-x-auto">
          <div
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg min-w-max"
            role="tablist"
            aria-label="Вкладки Лаборатории НК"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'deficit'}
              onClick={() => setActiveTab('deficit')}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'deficit'
                  ? 'bg-[#1e3799] text-white shadow-2xs'
                  : 'text-slate-700 hover:text-slate-950 hover:bg-white/60'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Дефицит НК</span>
              <span
                className={`px-1.5 py-0.5 rounded font-mono tabular-nums text-[10px] ${
                  activeTab === 'deficit'
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-200/80 text-slate-700'
                }`}
              >
                {deficitStatement.totals.deficitLinesCount}/{deficitStatement.totals.totalLines}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'requests'}
              onClick={() => setActiveTab('requests')}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'requests'
                  ? 'bg-[#1e3799] text-white shadow-2xs'
                  : 'text-slate-700 hover:text-slate-950 hover:bg-white/60'
              }`}
            >
              <Radiation className="w-3.5 h-3.5" />
              <span>Заявки в ЛНК</span>
              <span
                className={`px-1.5 py-0.5 rounded font-mono tabular-nums text-[10px] ${
                  activeTab === 'requests'
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-200/80 text-slate-700'
                }`}
              >
                {requestCounts.total}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'conclusions'}
              onClick={() => setActiveTab('conclusions')}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'conclusions'
                  ? 'bg-[#1e3799] text-white shadow-2xs'
                  : 'text-slate-700 hover:text-slate-950 hover:bg-white/60'
              }`}
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              <span>Заключения ЛНК</span>
              <span
                className={`px-1.5 py-0.5 rounded font-mono tabular-nums text-[10px] ${
                  activeTab === 'conclusions'
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-200/80 text-slate-700'
                }`}
              >
                {conclusionsCount}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'journal'}
              onClick={() => setActiveTab('journal')}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'journal'
                  ? 'bg-[#1e3799] text-white shadow-2xs'
                  : 'text-slate-700 hover:text-slate-950 hover:bg-white/60'
              }`}
            >
              <BookText className="w-3.5 h-3.5" />
              <span>Журнал Д.2</span>
              <span
                className={`px-1.5 py-0.5 rounded font-mono tabular-nums text-[10px] ${
                  activeTab === 'journal'
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-200/80 text-slate-700'
                }`}
              >
                {journalCount}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'library'}
              onClick={() => setActiveTab('library')}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'library'
                  ? 'bg-[#1e3799] text-white shadow-2xs'
                  : 'text-slate-700 hover:text-slate-950 hover:bg-white/60'
              }`}
            >
              <Archive className="w-3.5 h-3.5" />
              <span>Библиотека ЛНК</span>
              <span
                className={`px-1.5 py-0.5 rounded font-mono tabular-nums text-[10px] ${
                  activeTab === 'library'
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-200/80 text-slate-700'
                }`}
              >
                {libraryCount}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'resources'}
              onClick={() => setActiveTab('resources')}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'resources'
                  ? 'bg-[#1e3799] text-white shadow-2xs'
                  : 'text-slate-700 hover:text-slate-950 hover:bg-white/60'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Ресурсы ЛНК</span>
              {resourcesAlertCount > 0 && (
                <span
                  title="Имеются просроченные удостоверения, поверки или пропуски"
                  className={`px-1.5 py-0.5 rounded font-mono tabular-nums text-[10px] font-bold ${
                    activeTab === 'resources'
                      ? 'bg-amber-300 text-slate-950'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  ! {resourcesAlertCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Информационное уведомление о результате операции */}
      {statusBanner && (
        <div
          role="status"
          className={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${
            statusBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : 'bg-rose-50 border-rose-300 text-rose-950'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{statusBanner.message}</span>
          </div>
          <button
            type="button"
            onClick={onDismissStatusBanner}
            aria-label="Закрыть уведомление"
            className="p-1 rounded hover:bg-black/5 text-slate-600 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </>
  );
};
