import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Edit3,
  FileText,
  Lock,
  Printer,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  IC_FORM_SHORT_LABELS,
  type IncomingControlAct,
} from '../../types/incomingControl';
import type { RecordStatus } from '../../types/welding';
import {
  formatDateRu,
  getIncomingControlActMissingFields,
  normalizeInspectionMode,
} from './incomingControlHelpers';

interface IncomingControlActsTableProps {
  acts: IncomingControlAct[];
  loading: boolean;
  canManage: boolean;
  canApprove: boolean;
  canUnlock: boolean;
  onEdit: (act: IncomingControlAct) => void;
  onClone: (act: IncomingControlAct) => void;
  onPrint: (act: IncomingControlAct) => void;
  onPreviewDocs: (act: IncomingControlAct) => void;
  onChangeStatus: (act: IncomingControlAct, target: RecordStatus) => void;
  onDelete: (act: IncomingControlAct) => void;
  onCreateFirst: () => void;
}

const STATUS_LABEL: Record<RecordStatus, { text: string; cls: string }> = {
  DRAFT: { text: 'Черновик', cls: 'text-amber-700' },
  VERIFIED: { text: 'Проведён', cls: 'text-emerald-700' },
  LOCKED: { text: 'Закрыт', cls: 'text-slate-700' },
};

export const IncomingControlActsTable: React.FC<IncomingControlActsTableProps> = ({
  acts,
  loading,
  canManage,
  canApprove,
  canUnlock,
  onEdit,
  onClone,
  onPrint,
  onPreviewDocs,
  onChangeStatus,
  onDelete,
  onCreateFirst,
}) => {
  if (loading) {
    return (
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="divide-y divide-slate-100 p-4">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="flex items-center gap-4 py-3">
              <div className="h-4 w-20 animate-pulse rounded bg-slate-200" />
              <div className="h-4 w-24 animate-pulse rounded bg-slate-200" />
              <div className="h-4 flex-1 animate-pulse rounded bg-slate-200" />
              <div className="h-4 w-28 animate-pulse rounded bg-slate-200" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (acts.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white px-6 py-12 text-center">
        <div className="text-base font-semibold text-slate-900">
          Акты входного контроля пока не зарегистрированы
        </div>
        <p className="mx-auto mt-1.5 max-w-lg text-sm text-slate-500">
          Создайте первый акт по Форме № 2.1 или Форме № 3.3, укажите материал по коду ЛРВ,
          сертификаты качества и прикрепите сканы. После проведения партии поступят в базу
          материалов и паспорт стыка.
        </p>
        {canManage && (
          <button
            type="button"
            onClick={onCreateFirst}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#1e3799] px-4 py-2 text-sm font-medium text-white hover:bg-[#15276e]"
          >
            Создать первый акт
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="min-w-full border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <th className="px-3.5 py-2.5 font-semibold whitespace-nowrap">Акт №</th>
            <th className="px-3.5 py-2.5 font-semibold whitespace-nowrap">Дата</th>
            <th className="px-3.5 py-2.5 font-semibold whitespace-nowrap">Форма и осмотр</th>
            <th className="px-3.5 py-2.5 font-semibold">Код ЛРВ и шифр РД</th>
            <th className="px-3.5 py-2.5 font-semibold">Материал и сертификаты</th>
            <th className="px-3.5 py-2.5 text-right font-semibold whitespace-nowrap">
              Сертификатов
            </th>
            <th className="px-3.5 py-2.5 font-semibold whitespace-nowrap">Решение и статус</th>
            <th className="px-3.5 py-2.5 text-right font-semibold whitespace-nowrap">Действия</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {acts.map((act) => {
            const st = STATUS_LABEL[act.recordStatus] || STATUS_LABEL.DRAFT;
            const hasRejected = act.items.some((i) => i.verdict === 'rejected');
            const firstItem = act.items[0];
            const rdCode = act.rdCode || firstItem?.rdCode || '';
            const certList = Array.from(
              new Set(act.items.map((i) => i.certificateNumber).filter(Boolean))
            )
              .slice(0, 2)
              .join(', ');
            const manufacturer = firstItem?.manufacturer || '';
            const totalDocs = act.documents.length + (act.supportingDocs?.length || 0);
            const missingFields = getIncomingControlActMissingFields(act);
            const isIncomplete = missingFields.length > 0;
            const missingTooltip = isIncomplete
              ? `Не заполнены обязательные поля: ${missingFields.join(', ')}`
              : undefined;

            return (
              <tr
                key={act.id}
                data-incomplete={isIncomplete ? 'true' : undefined}
                title={missingTooltip}
                className={
                  isIncomplete
                    ? 'transition-colors bg-amber-50/95 hover:bg-amber-100/90 dark:bg-amber-950/35 dark:hover:bg-amber-900/45 border-l-4 border-l-amber-500 dark:border-l-amber-400'
                    : 'transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                }
              >
                <td className="px-3.5 py-2.5 font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                  {act.actNumber || (
                    <span className="text-amber-800 dark:text-amber-200 font-medium">
                      Без номера
                    </span>
                  )}
                </td>
                <td className="px-3.5 py-2.5 font-mono text-slate-700 tabular-nums whitespace-nowrap">
                  {formatDateRu(act.actDate)}
                </td>
                <td className="px-3.5 py-2.5 whitespace-nowrap">
                  <div className="text-slate-800">{IC_FORM_SHORT_LABELS[act.formType]}</div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    {normalizeInspectionMode(act.inspectionType)}
                  </div>
                </td>
                <td className="max-w-[220px] px-3.5 py-2.5">
                  <div
                    className={`truncate font-mono font-medium ${
                      firstItem?.lrvCode?.trim()
                        ? 'text-slate-900'
                        : 'text-amber-800 dark:text-amber-200'
                    }`}
                  >
                    {firstItem?.lrvCode?.trim() || 'Не указан'}
                  </div>
                  <div
                    className={`mt-0.5 truncate text-[11px] ${
                      rdCode
                        ? 'text-slate-600'
                        : 'text-amber-800 dark:text-amber-200 font-medium'
                    }`}
                    title={rdCode || 'Шифр РД не указан'}
                  >
                    {rdCode || 'Шифр РД не указан'}
                  </div>
                </td>
                <td className="max-w-[340px] px-3.5 py-2.5">
                  <div
                    className={`truncate font-medium ${
                      firstItem?.productName?.trim()
                        ? 'text-slate-800'
                        : 'text-amber-800 dark:text-amber-200'
                    }`}
                    title={firstItem?.productName || ''}
                  >
                    {firstItem?.productName?.trim() || 'Материал не указан'}
                    {firstItem?.geometry ? ` · ${firstItem.geometry}` : ''}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                    {certList ? (
                      <span>Серт. {certList}</span>
                    ) : (
                      <span className="text-amber-800 dark:text-amber-200 font-medium">
                        № сертификата не указан
                      </span>
                    )}
                    {manufacturer && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{manufacturer}</span>
                      </>
                    )}
                    {totalDocs > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">Док.: {totalDocs}</span>
                      </>
                    )}
                  </div>
                </td>
                <td className="px-3.5 py-2.5 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                  {act.items.length}
                </td>
                <td className="px-3.5 py-2.5 whitespace-nowrap">
                  <div className={`font-medium ${st.cls}`}>{st.text}</div>
                  <div
                    className={`mt-0.5 text-[11px] ${
                      hasRejected ? 'text-red-600' : 'text-slate-500'
                    }`}
                  >
                    {hasRejected ? 'Есть несоответствие' : 'Соответствует'}
                  </div>
                  {isIncomplete && (
                    <div
                      className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 dark:text-amber-200"
                      title={missingTooltip}
                    >
                      <AlertTriangle className="h-3 w-3 shrink-0 text-amber-600 dark:text-amber-300" />
                      <span>Не все поля заполнены</span>
                    </div>
                  )}
                </td>
                <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                  <div className="inline-flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => onPreviewDocs(act)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                      title="Просмотр прикреплённых сканов"
                    >
                      <FileText className="h-3.5 w-3.5 text-slate-500" />
                      <span className="tabular-nums">{act.documents.length}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onPrint(act)}
                      className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                      title="Печать акта"
                    >
                      <Printer className="h-3.5 w-3.5" />
                    </button>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => onClone(act)}
                        className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 hover:text-[#1e3799]"
                        title="Создать новый акт на базе этого"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {canManage && act.recordStatus !== 'LOCKED' && (
                      <button
                        type="button"
                        onClick={() => onEdit(act)}
                        className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 hover:text-[#1e3799]"
                        title="Редактировать акт"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {canManage && act.recordStatus === 'DRAFT' && (
                      <button
                        type="button"
                        onClick={() => onChangeStatus(act, 'VERIFIED')}
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100"
                        title="Провести акт и передать партии в базу материалов"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Провести</span>
                      </button>
                    )}
                    {canApprove && act.recordStatus === 'VERIFIED' && (
                      <button
                        type="button"
                        onClick={() => onChangeStatus(act, 'LOCKED')}
                        className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                        title="Закрыть акт от изменений"
                      >
                        <Lock className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {canUnlock && act.recordStatus === 'LOCKED' && (
                      <button
                        type="button"
                        onClick={() => onChangeStatus(act, 'VERIFIED')}
                        className="rounded-md border border-amber-200 bg-amber-50 p-1.5 text-amber-800 hover:bg-amber-100"
                        title="Снять блокировку"
                      >
                        <Unlock className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {canManage && act.recordStatus !== 'LOCKED' && (
                      <button
                        type="button"
                        onClick={() => onDelete(act)}
                        className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                        title="Удалить акт"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
