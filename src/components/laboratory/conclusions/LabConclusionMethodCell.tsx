import React from 'react';
import {
  FileCheck2,
  FileText,
  Lock,
  Printer,
  Sparkles,
} from 'lucide-react';
import type { LabDetailedConclusion, LabDocumentMeta } from '../../../types/laboratory';
import type { ControlResult, InspectorProfile, LabConclusionMethodKey, WeldJoint } from '../../../types/welding';
import { CONCLUSION_RESULTS_LIST, LabMethodDraft } from '../types';
import { buildPreviewConclusionFromJointDraft } from './previewConclusionBuilder';

interface LabConclusionMethodCellProps {
  joint: WeldJoint;
  method: LabConclusionMethodKey;
  disabledByLine: boolean;
  isCollapsed: boolean;
  canProcessNdt: boolean;
  mDraft: LabMethodDraft;
  autoNum: string;
  inspectors: InspectorProfile[];
  detailedConclusion?: LabDetailedConclusion;
  facilityId?: string;
  lineItem?: import('../../../types/welding').ProjectLineItem | null;
  onUpdateDraft: (patch: Partial<LabMethodDraft>) => void;
  onOpenCard?: (joint: WeldJoint, method: LabConclusionMethodKey) => void;
  onPrintFormG?: (conclusion: LabDetailedConclusion, joint: WeldJoint) => void;
  onPreviewDoc?: (doc: LabDocumentMeta) => void;
}

export const LabConclusionMethodCell: React.FC<LabConclusionMethodCellProps> = ({
  joint,
  method,
  disabledByLine,
  isCollapsed,
  canProcessNdt,
  mDraft,
  autoNum,
  inspectors,
  detailedConclusion,
  facilityId = 'default-facility',
  lineItem,
  onUpdateDraft,
  onOpenCard,
  onPrintFormG,
  onPreviewDoc,
}) => {
  const isMethodDisabled = disabledByLine || !canProcessNdt;
  const signedScanDoc =
    detailedConclusion?.docLinks?.find((l) => l.role === 'SIGNED_SCAN')?.document ||
    detailedConclusion?.documents?.find((d) => d.docType === 'CONCLUSION_SCAN');

  if (disabledByLine) {
    return (
      <td className={`py-2 px-2 border-b border-r border-slate-100 align-top bg-slate-50/80 opacity-60 ${isCollapsed ? 'text-center' : ''}`}>
        <div
          className={`flex items-center ${isCollapsed ? 'justify-center' : ''} gap-1 text-[11px] text-slate-400 font-mono py-1`}
          title="0% по Лайнлисту"
        >
          <Lock className="w-3 h-3 shrink-0" />
          <span>{isCollapsed ? '0%' : '0% по Лайнлисту'}</span>
        </div>
      </td>
    );
  }

  return (
    <td className={`py-2 px-2 border-b border-r border-slate-100 align-top ${isCollapsed ? 'text-center' : ''}`}>
      <div className="space-y-1">
        <div className="flex items-center gap-1">
          <select
            value={mDraft.result}
            disabled={isMethodDisabled}
            onChange={(e) => {
              const nextRes = e.target.value as ControlResult;
              const shouldAutoFill =
                nextRes !== 'Не проводился' &&
                !mDraft.reportNumber.trim() &&
                Boolean(autoNum);
              onUpdateDraft({
                result: nextRes,
                ...(shouldAutoFill ? { reportNumber: autoNum } : {}),
              });
            }}
            aria-label={`Результат ${method} для стыка ${joint.jointNumber}`}
            className={`w-full px-1.5 py-1 rounded border text-[11px] font-bold ${
              mDraft.result === 'Годен'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                : mDraft.result === 'Ремонт' || mDraft.result === 'Вырезать'
                ? 'bg-rose-50 border-rose-300 text-rose-800'
                : mDraft.result === 'В работе'
                ? 'bg-amber-50 border-amber-300 text-amber-800'
                : 'bg-white border-slate-300 text-slate-600'
            }`}
          >
            {CONCLUSION_RESULTS_LIST.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1">
          <input
            type="text"
            value={mDraft.reportNumber}
            disabled={isMethodDisabled}
            onChange={(e) => onUpdateDraft({ reportNumber: e.target.value })}
            placeholder={autoNum || `${method}-...`}
            title={mDraft.reportNumber || undefined}
            aria-label={`Номер заключения ${method} для стыка ${joint.jointNumber}`}
            className="w-full min-w-0 px-1.5 py-1 rounded bg-white border border-slate-300 text-[11px] font-mono text-slate-900 focus:border-[#1e3799] focus:outline-none"
          />
          {autoNum && (
            <button
              type="button"
              disabled={isMethodDisabled}
              onClick={() => onUpdateDraft({ reportNumber: autoNum })}
              title={`Подставить ${autoNum}`}
              className="p-1 rounded bg-slate-100 hover:bg-slate-200 text-[#1e3799] cursor-pointer shrink-0 disabled:opacity-40"
            >
              <Sparkles className="w-3 h-3" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-1">
          <input
            type="date"
            value={mDraft.date}
            min={joint.weldingDate || undefined}
            disabled={isMethodDisabled}
            onChange={(e) => onUpdateDraft({ date: e.target.value })}
            aria-label={`Дата ${method} для стыка ${joint.jointNumber}`}
            className="w-full px-1 py-0.5 rounded bg-white border border-slate-300 text-[10px] font-mono text-slate-800"
          />
          <select
            value={mDraft.inspector}
            disabled={isMethodDisabled}
            onChange={(e) => onUpdateDraft({ inspector: e.target.value })}
            aria-label={`Дефектоскопист ${method} для стыка ${joint.jointNumber}`}
            className="w-full px-1 py-0.5 rounded bg-white border border-slate-300 text-[10px] text-slate-800 truncate"
          >
            {inspectors.map((insp) => (
              <option key={insp.fullName} value={insp.fullName}>
                {insp.fullName}
              </option>
            ))}
          </select>
        </div>

        {/* Действия карточки 1 стык × 1 метод */}
        {(onOpenCard || onPrintFormG || signedScanDoc) && (
          <div className="flex flex-wrap items-center gap-1 pt-0.5">
            {onOpenCard && (
              <button
                type="button"
                onClick={() => onOpenCard(joint, method)}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-blue-200 bg-blue-50/80 text-[10px] font-semibold text-[#1e3799] hover:bg-blue-100 cursor-pointer"
                title="Открыть карточку заключения, развёртку и параметры метода"
              >
                <FileText className="w-2.5 h-2.5" />
                <span>Карточка</span>
              </button>
            )}
            {onPrintFormG && (
              <button
                type="button"
                onClick={() => {
                  const conc =
                    detailedConclusion ||
                    buildPreviewConclusionFromJointDraft({
                      facilityId,
                      joint,
                      lineItem,
                      method,
                      draft: mDraft,
                      autoReportNumber: autoNum,
                    });
                  onPrintFormG(conc, joint);
                }}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-slate-300 bg-white text-[10px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                title="Открыть бланк Приложения Г для просмотра и печати"
              >
                <Printer className="w-2.5 h-2.5" />
                <span>Печать Г</span>
              </button>
            )}
            {signedScanDoc && onPreviewDoc && (
              <button
                type="button"
                onClick={() => onPreviewDoc(signedScanDoc)}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-emerald-200 bg-emerald-50 text-[10px] font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                title={`Открыть скан: ${signedScanDoc.originalFilename}`}
              >
                <FileCheck2 className="w-2.5 h-2.5" />
                <span>Скан</span>
              </button>
            )}
          </div>
        )}
      </div>
    </td>
  );
};
