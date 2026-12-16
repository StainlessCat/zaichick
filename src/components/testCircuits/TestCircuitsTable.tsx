import React from 'react';
import {
  AlertTriangle,
  Edit3,
  Eye,
  Link2,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {
  ProjectLineItem,
  TestCircuit,
} from '../../types/welding';
import {
  getCircuitUniqueLineLabel,
  type CircuitNdtReadiness,
} from '../../utils/testCircuitCalc';
import { formatDateDDMMYY } from '../../utils/formatting';
import { RecordStatusBadge } from '../RecordStatusControls';
import {
  CircuitTestStatusBadge,
  ReadinessMiniBar,
  SriStatusBadge,
} from './CircuitStatusBadges';

export type TestCircuitSortKey =
  | 'name'
  | 'weldingJointsPercent'
  | 'weldingDInchPercent'
  | 'ndtPercent'
  | 'plannedDate'
  | 'testStatus';

export interface TestCircuitsTableProps {
  circuits: TestCircuit[];
  projectLineList: ProjectLineItem[];
  selectedObjectName?: string;
  ndtReadinessById: Map<string, CircuitNdtReadiness>;
  confirmDeleteId: string | null;
  setConfirmDeleteId: React.Dispatch<React.SetStateAction<string | null>>;
  isConfirmingDeletePending?: boolean;
  onToggleSort: (key: TestCircuitSortKey) => void;
  renderSortIcon: (key: TestCircuitSortKey) => React.ReactNode;
  onOpenDrawer: (circuit: TestCircuit) => void;
  onOpenAssign: (circuitId: string) => void;
  onOpenEdit: (circuit: TestCircuit) => void;
  onConfirmDelete: (circuit: TestCircuit) => Promise<void> | void;
  canMutateCircuit: (circuit: TestCircuit, action: 'edit' | 'delete') => boolean;
}

export const TestCircuitsTable: React.FC<TestCircuitsTableProps> = ({
  circuits,
  projectLineList,
  selectedObjectName,
  ndtReadinessById,
  confirmDeleteId,
  setConfirmDeleteId,
  onToggleSort: handleToggleSort,
  renderSortIcon,
  onOpenDrawer: handleOpenDrawer,
  onOpenAssign,
  onOpenEdit,
  onConfirmDelete: handleDelete,
  canMutateCircuit,
}) => {
  const sortedCircuits = circuits;

  return (
<div className="overflow-x-auto">
  <table className="w-full text-left border-collapse text-xs">
    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
      <tr>
        <th className="px-4 py-3">
          <button
            type="button"
            onClick={() => handleToggleSort('name')}
            className="inline-flex items-center gap-1 hover:text-slate-800 cursor-pointer uppercase"
          >
            <span>Контур и СРИ</span>
            {renderSortIcon('name')}
          </button>
        </th>
        <th className="px-3 py-3">Включённые линии</th>
        <th className="px-3 py-3">Статус СРИ</th>
        <th className="px-3 py-3">
          <button
            type="button"
            onClick={() => handleToggleSort('weldingJointsPercent')}
            className="inline-flex items-center gap-1 hover:text-slate-800 cursor-pointer uppercase"
          >
            <span>Сварка стыков</span>
            {renderSortIcon('weldingJointsPercent')}
          </button>
        </th>
        <th className="px-3 py-3">
          <button
            type="button"
            onClick={() => handleToggleSort('weldingDInchPercent')}
            className="inline-flex items-center gap-1 hover:text-slate-800 cursor-pointer uppercase"
          >
            <span>Сварка в дюймах</span>
            {renderSortIcon('weldingDInchPercent')}
          </button>
        </th>
        <th className="px-3 py-3">
          <button
            type="button"
            onClick={() => handleToggleSort('ndtPercent')}
            className="inline-flex items-center gap-1 hover:text-slate-800 cursor-pointer uppercase"
          >
            <span>Готовность НК</span>
            {renderSortIcon('ndtPercent')}
          </button>
        </th>
        <th className="px-3 py-3">
          <button
            type="button"
            onClick={() => handleToggleSort('plannedDate')}
            className="inline-flex items-center gap-1 hover:text-slate-800 cursor-pointer uppercase"
          >
            <span>План / Акт</span>
            {renderSortIcon('plannedDate')}
          </button>
        </th>
        <th className="px-3 py-3">
          <button
            type="button"
            onClick={() => handleToggleSort('testStatus')}
            className="inline-flex items-center gap-1 hover:text-slate-800 cursor-pointer uppercase"
          >
            <span>Статус</span>
            {renderSortIcon('testStatus')}
          </button>
        </th>
        <th className="px-4 py-3 text-right">Действия</th>
      </tr>
    </thead>
    <tbody className="divide-y divide-slate-100">
      {circuits.map((circuit) => {
        const canEdit = canMutateCircuit(circuit, 'edit');
        const canDelete = canMutateCircuit(circuit, 'delete');
        const ndt = ndtReadinessById.get(circuit.id);
        const visibleLines = circuit.linesSummary.slice(0, 3);
        const remainingLines = circuit.linesSummary.length - visibleLines.length;

        return (
          <tr
            key={circuit.id}
            onClick={() => void handleOpenDrawer(circuit)}
            className="hover:bg-[#f7faff] transition-colors cursor-pointer"
          >
            <td className="px-4 py-3 align-top">
              <div className="font-bold text-slate-900 text-xs">
                {circuit.name}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {circuit.sriName ? `СРИ: ${circuit.sriName}` : 'СРИ не указана'}
              </div>
              {(!selectedObjectName || selectedObjectName === 'ALL') &&
                circuit.objectName && (
                  <div className="text-[11px] text-slate-500 mt-0.5 truncate max-w-[200px]">
                    {circuit.objectName}
                  </div>
                )}
            </td>

            <td className="px-3 py-3 align-top">
              {circuit.linesSummary.length === 0 ? (
                <span className="text-[11px] text-slate-500">
                  Стыки не назначены
                </span>
              ) : (
                <div className="flex flex-wrap gap-1 max-w-[230px]">
                  {visibleLines.map((ls) => {
                    const badgeLabel = getCircuitUniqueLineLabel(
                      ls,
                      circuit.linesSummary
                    );
                    return (
                      <span
                        key={ls.lineId || ls.uniqueLineId}
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-mono font-semibold border ${
                          ls.isFullLine
                            ? 'bg-[#f0f5fc] border-[#1e3799]/20 text-[#1e3799]'
                            : 'bg-amber-50 border-amber-300 text-amber-900'
                        }`}
                        title={
                          ls.isFullLine
                            ? `Линия ${ls.uniqueLineId} включена полностью`
                            : `Частичное включение: ${ls.assignedJointsCount} из ${ls.lineTotalJointsCount} стыков`
                        }
                      >
                        <span>{badgeLabel}</span>
                        {!ls.isFullLine && (
                          <span className="text-[11px] opacity-80">
                            {ls.assignedJointsCount}/{ls.lineTotalJointsCount}
                          </span>
                        )}
                      </span>
                    );
                  })}
                  {remainingLines > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px] font-semibold">
                      +{remainingLines}
                    </span>
                  )}
                </div>
              )}
            </td>

            <td className="px-3 py-3 align-top whitespace-nowrap">
              <SriStatusBadge status={circuit.sriStatus} />
            </td>

            <td className="px-3 py-3 align-top">
              <ReadinessMiniBar
                percent={circuit.weldingJointsPercent}
                primaryText={`${circuit.weldedJoints} / ${circuit.totalJoints} шт.`}
                defectCount={circuit.defectiveJointsCount}
              />
            </td>

            <td className="px-3 py-3 align-top">
              <ReadinessMiniBar
                percent={circuit.weldingDInchPercent}
                primaryText={`${circuit.weldedDInch.toFixed(1)} / ${circuit.totalDInch.toFixed(1)} d-inch`}
                secondaryText={`EDI: ${circuit.weldedEdi.toFixed(1)} / ${circuit.totalEdi.toFixed(1)}`}
              />
            </td>

            <td className="px-3 py-3 align-top">
              {ndt && ndt.requiredChecks > 0 ? (
                <ReadinessMiniBar
                  percent={ndt.ndtPercent}
                  primaryText={`${ndt.passedChecks} / ${ndt.requiredChecks} пров.`}
                  secondaryText={
                    ndt.deficitDetails.length > 0
                      ? ndt.deficitDetails.join(' · ')
                      : 'Норматив выполнен'
                  }
                />
              ) : (
                <span className="text-[11px] text-slate-500">Нет стыков</span>
              )}
            </td>

            <td className="px-3 py-3 align-top whitespace-nowrap text-[11px] font-mono tabular-nums">
              <div className="text-slate-600">
                План:{' '}
                {circuit.plannedDate ? formatDateDDMMYY(circuit.plannedDate) : '—'}
              </div>
              {circuit.actNumber || circuit.actualTestDate ? (
                <div className="text-emerald-700 font-semibold mt-0.5">
                  Акт {circuit.actNumber || '—'} ·{' '}
                  {circuit.actualTestDate
                    ? formatDateDDMMYY(circuit.actualTestDate)
                    : '—'}
                </div>
              ) : (
                <div className="text-slate-500 mt-0.5">Акт не оформлен</div>
              )}
            </td>

            <td className="px-3 py-3 align-top whitespace-nowrap">
              <div className="flex flex-col items-start gap-1">
                <CircuitTestStatusBadge status={circuit.testStatus} />
                {circuit.recordStatus === 'VERIFIED' && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-semibold bg-sky-50 text-sky-800 border border-sky-200 whitespace-nowrap">
                    <ShieldCheck className="w-3 h-3 shrink-0" />
                    <span>Проверено</span>
                  </span>
                )}
                <RecordStatusBadge status={circuit.recordStatus} compact />
              </div>
            </td>

            <td
              className="px-4 py-3 align-top text-right whitespace-nowrap"
              onClick={(e) => e.stopPropagation()}
            >
              {confirmDeleteId === circuit.id ? (
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void handleDelete(circuit)}
                    className="h-7 px-2.5 rounded-md bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    Удалить
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="h-7 px-2 rounded-md border border-slate-300 bg-white text-slate-700 text-[11px] font-medium cursor-pointer"
                  >
                    Отмена
                  </button>
                </div>
              ) : (
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void handleOpenDrawer(circuit)}
                    title="Открыть состав контура"
                    className="p-1.5 rounded-md text-slate-500 hover:text-[#1e3799] hover:bg-slate-100 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                  {canEdit && (
                    <>
                      <button
                        type="button"
                        onClick={() => onOpenAssign(circuit.id)}
                        title="Привязать линии и стыки"
                        className="p-1.5 rounded-md text-slate-500 hover:text-[#1e3799] hover:bg-slate-100 cursor-pointer"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenEdit(circuit)
                        }
                        title="Редактировать контур"
                        className="p-1.5 rounded-md text-slate-500 hover:text-[#1e3799] hover:bg-slate-100 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(circuit.id)}
                      title="Удалить контур"
                      className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </td>
          </tr>
        );
      })}
    </tbody>
  </table>
</div>
  );
};
