import React, { useEffect } from 'react';
import { Printer, X } from 'lucide-react';
import type { LabDetailedConclusion, LabProfile } from '../../../types/laboratory';
import type { ProjectLineItem, WeldJoint } from '../../../types/welding';
import { FormG1VikSheet } from './FormG1VikSheet';
import { FormG2RnkSheet } from './FormG2RnkSheet';
import { FormG3UzkSheet } from './FormG3UzkSheet';
import { FormG4PvkSheet } from './FormG4PvkSheet';
import { FormG5MpkSheet } from './FormG5MpkSheet';

interface LabConclusionPrintModalProps {
  conclusion: LabDetailedConclusion | null;
  joint: WeldJoint | null;
  lineItem?: ProjectLineItem | null;
  profile: LabProfile;
  onClose: () => void;
}

const APPENDIX_TITLES: Record<string, string> = {
  ВИК: 'Приложение Г.1 · Визуальный и измерительный контроль',
  РК: 'Приложение Г.2 · Радиографический контроль',
  УЗК: 'Приложение Г.3 · Ультразвуковой контроль',
  ПВК: 'Приложение Г.4 · Капиллярный контроль',
  МПК: 'Приложение Г.5 · Магнитопорошковый контроль',
};

export const LabConclusionPrintModal: React.FC<LabConclusionPrintModalProps> = ({
  conclusion,
  joint,
  lineItem,
  profile,
  onClose,
}) => {
  useEffect(() => {
    if (!conclusion) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [conclusion, onClose]);

  if (!conclusion || !joint) return null;

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-slate-900/75 print:static print:bg-white">
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3 print:hidden">
        <div>
          <div className="text-sm font-bold text-slate-900">
            Печать заключения № {conclusion.reportNumber || 'б/н'} · Стык № {joint.jointNumber}
          </div>
          <div className="text-xs text-slate-500">
            {APPENDIX_TITLES[conclusion.method] || conclusion.method} · СТО Газпром 15-1.3-004-2023
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1e3799] px-4 text-xs font-semibold text-white hover:bg-[#15276e] cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            <span>Печать бланка</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть печать"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-6 print:overflow-visible print:p-0">
        {conclusion.method === 'ВИК' && (
          <FormG1VikSheet conclusion={conclusion} joint={joint} lineItem={lineItem} profile={profile} />
        )}
        {conclusion.method === 'РК' && (
          <FormG2RnkSheet conclusion={conclusion} joint={joint} lineItem={lineItem} profile={profile} />
        )}
        {conclusion.method === 'УЗК' && (
          <FormG3UzkSheet conclusion={conclusion} joint={joint} lineItem={lineItem} profile={profile} />
        )}
        {conclusion.method === 'ПВК' && (
          <FormG4PvkSheet conclusion={conclusion} joint={joint} lineItem={lineItem} profile={profile} />
        )}
        {conclusion.method === 'МПК' && (
          <FormG5MpkSheet conclusion={conclusion} joint={joint} lineItem={lineItem} profile={profile} />
        )}
      </div>

      <style>{`
        .ntd-times-font,
        .ntd-times-font * {
          font-family: 'Times New Roman', 'Liberation Serif', 'Nimbus Roman', Times, serif !important;
        }
        @media print {
          @page {
            size: A4 portrait;
            margin: 8mm 8mm 8mm 12mm;
          }
          body * {
            visibility: hidden !important;
          }
          .lab-print-sheet,
          .lab-print-sheet * {
            visibility: visible !important;
            font-family: 'Times New Roman', 'Liberation Serif', 'Nimbus Roman', Times, serif !important;
          }
          .lab-print-sheet {
            position: static !important;
            width: 100% !important;
            max-width: none !important;
            min-height: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            box-shadow: none !important;
          }
        }
      `}</style>
    </div>
  );
};
