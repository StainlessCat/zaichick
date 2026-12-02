import React, { useMemo, useState } from 'react';
import { AlertTriangle, FileText, Paperclip } from 'lucide-react';
import type { TechCardItem, WelderProfile, WeldJoint } from '../../types/welding';
import {
  evaluateJointTechCardCompliance,
  isTechCardPersistedUuid,
} from '../../utils/techCardCompliance';
import { TechCardDocumentsModal } from '../tech/TechCardDocumentsModal';

export interface PassportTechCardSummaryProps {
  form: WeldJoint;
  selectedTechCard?: TechCardItem;
  welders: WelderProfile[];
}

function getStatusClasses(status?: string): string {
  switch (status) {
    case 'Черновик':
      return 'bg-slate-100 text-slate-700 border-slate-300';
    case 'На согласовании':
      return 'bg-amber-50 text-amber-800 border-amber-300';
    case 'Архив':
      return 'bg-rose-50 text-rose-800 border-rose-300';
    case 'Утверждена':
    default:
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
  }
}

export const PassportTechCardSummary: React.FC<PassportTechCardSummaryProps> = ({
  form,
  selectedTechCard,
  welders,
}) => {
  const [isDocsOpen, setIsDocsOpen] = useState(false);

  const compliance = useMemo(
    () =>
      evaluateJointTechCardCompliance({
        joint: form,
        techCard: selectedTechCard,
        welders,
      }),
    [form, selectedTechCard, welders]
  );

  if (!selectedTechCard) return null;

  const docsCount =
    selectedTechCard.documentsCount ?? selectedTechCard.documents?.length ?? 0;
  const canOpenScan =
    isTechCardPersistedUuid(selectedTechCard.id) || docsCount > 0;
  const approvalStatus = selectedTechCard.approvalStatus || 'Утверждена';

  return (
    <>
      <div className="rounded-xl bg-white border border-slate-200 p-3.5 space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <FileText className="w-4 h-4 text-[#1e3799] shrink-0" />
            <span className="font-mono font-bold text-[#1e3799]">
              ТК {selectedTechCard.number}
            </span>
            {selectedTechCard.revision && (
              <span className="font-mono text-[11px] text-slate-500">
                Изм. {selectedTechCard.revision}
              </span>
            )}
            <span
              className={`px-1.5 py-0.25 rounded border text-[10px] font-semibold ${getStatusClasses(
                approvalStatus
              )}`}
            >
              {approvalStatus}
            </span>
            {selectedTechCard.maxJoinedWallThicknessMm ? (
              <span className="font-mono tabular-nums text-[11px] text-slate-600">
                · S {selectedTechCard.minWallThicknessMm}–{selectedTechCard.maxWallThicknessMm} мм · Sn макс ≤ {selectedTechCard.maxJoinedWallThicknessMm} мм
              </span>
            ) : null}
          </div>

          {canOpenScan && (
            <button
              type="button"
              onClick={() => setIsDocsOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-sky-300 bg-sky-50 text-[#1e3799] hover:bg-sky-100 text-[11px] font-semibold cursor-pointer shrink-0"
              title="Открыть скан технологической карты и приложения"
            >
              <Paperclip className="w-3.5 h-3.5" />
              <span>Скан ТК</span>
              {docsCount > 0 && (
                <span className="font-mono tabular-nums text-[10px] text-slate-600">
                  · {docsCount}
                </span>
              )}
            </button>
          )}
        </div>

        {compliance.reminders.length > 0 && (
          <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-1.5 text-[11px]">
            {compliance.reminders.map((rem) => (
              <div key={rem.id} className="min-w-0">
                <dt className="text-[10px] text-slate-500">{rem.label}</dt>
                <dd
                  className={`font-medium ${
                    rem.emphasis === 'warning'
                      ? 'text-amber-900 font-semibold'
                      : 'text-slate-800'
                  }`}
                >
                  {rem.value}
                </dd>
              </div>
            ))}
          </dl>
        )}

        {compliance.warnings.length > 0 && (
          <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-[11px] text-amber-900">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>Предупреждения по ТК</span>
            </div>
            <ul className="space-y-1 text-[11px] text-amber-900">
              {compliance.warnings.map((w) => (
                <li key={w.id} className="leading-snug">
                  <span className="font-semibold">{w.title}:</span> {w.message}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <TechCardDocumentsModal
        isOpen={isDocsOpen}
        techCard={selectedTechCard}
        canEdit={false}
        onClose={() => setIsDocsOpen(false)}
      />
    </>
  );
};
