import React, { useEffect } from 'react';
import { Printer, X } from 'lucide-react';
import type { IncomingControlAct } from '../../types/incomingControl';
import { Form21Sp392Sheet } from './print/Form21Sp392Sheet';
import { Form33Vsn012Sheet } from './print/Form33Vsn012Sheet';

interface IncomingControlPrintModalProps {
  act: IncomingControlAct | null;
  onClose: () => void;
}

export const IncomingControlPrintModal: React.FC<IncomingControlPrintModalProps> = ({
  act,
  onClose,
}) => {
  useEffect(() => {
    if (!act) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [act, onClose]);

  if (!act) return null;

  const isForm33 = act.formType === 'FORM_3_3';

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-900/70 print:static print:bg-white">
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3 print:hidden">
        <div>
          <div className="text-sm font-semibold text-slate-900">
            Печать акта входного контроля № {act.actNumber}
          </div>
          <div className="text-xs text-slate-500">
            {isForm33
              ? 'Форма № 3.3 · ВСН 012-88 Ч. II'
              : 'Форма № 2.1 · СП 392.1325800.2018'}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1e3799] px-4 text-xs font-semibold text-white hover:bg-[#15276e] cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            <span>Печать акта</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
            aria-label="Закрыть печать"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-6 print:overflow-visible print:p-0">
        {isForm33 ? <Form33Vsn012Sheet act={act} /> : <Form21Sp392Sheet act={act} />}
      </div>

      <style>{`
        .ntd-times-font,
        .ntd-times-font * {
          font-family: 'Times New Roman', 'Liberation Serif', 'Nimbus Roman', Times, serif !important;
        }
        .ntd-ruled-lines {
          line-height: 15.5pt;
          background-image: linear-gradient(
            to bottom,
            transparent calc(15.5pt - 0.75px),
            #000000 calc(15.5pt - 0.75px),
            #000000 15.5pt
          );
          background-size: 100% 15.5pt;
          background-repeat: repeat-y;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        .ntd-ruled-label {
          background: #ffffff;
          padding-right: 6px;
          position: relative;
          z-index: 1;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        @media print {
          @page {
            size: A4 portrait;
            margin: 10mm 10mm 10mm 14mm;
          }
          body * {
            visibility: hidden !important;
          }
          .ic-print-sheet,
          .ic-print-sheet * {
            visibility: visible !important;
            font-family: 'Times New Roman', 'Liberation Serif', 'Nimbus Roman', Times, serif !important;
          }
          .ic-print-sheet {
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
