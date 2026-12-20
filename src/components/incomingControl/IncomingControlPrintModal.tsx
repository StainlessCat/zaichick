import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileSpreadsheet, Printer, X } from 'lucide-react';
import type { IncomingControlAct } from '../../types/incomingControl';
import type { FacilityObject } from '../../types/welding';
import { Form21Sp392Sheet } from './print/Form21Sp392Sheet';
import { Form33Vsn012Sheet } from './print/Form33Vsn012Sheet';
import { exportForm21ToXlsx } from './print/form21ExcelExport';
import { exportForm33ToXlsx } from './print/form33ExcelExport';
import { buildActExportBaseName } from './print/printFormatters';

export const DEFAULT_APP_PAGE_TITLE = 'ligatura — Учёт сварных стыков трубопроводов';

interface IncomingControlPrintModalProps {
  act: IncomingControlAct | null;
  facilities?: FacilityObject[];
  onClose: () => void;
}

export const IncomingControlPrintModal: React.FC<IncomingControlPrintModalProps> = ({
  act,
  facilities = [],
  onClose,
}) => {
  const [fitToOnePage, setFitToOnePage] = useState(false);

  const restoreDefaultTitle = useCallback(() => {
    if (typeof document !== 'undefined') {
      document.title = DEFAULT_APP_PAGE_TITLE;
    }
  }, []);

  useEffect(() => {
    if (!act) return;
    document.body.classList.add('ic-printing-act');
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('afterprint', restoreDefaultTitle);
    return () => {
      document.body.classList.remove('ic-printing-act');
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('afterprint', restoreDefaultTitle);
      restoreDefaultTitle();
    };
  }, [act, onClose, restoreDefaultTitle]);

  const handlePrint = useCallback(() => {
    if (!act || typeof window === 'undefined') return;
    if (typeof document !== 'undefined') {
      document.title = buildActExportBaseName(act);
    }
    window.addEventListener('afterprint', restoreDefaultTitle, { once: true });
    window.print();
  }, [act, restoreDefaultTitle]);

  if (!act || typeof document === 'undefined') return null;

  const isForm33 = act.formType === 'FORM_3_3';

  return createPortal(
    <div className="ic-print-portal fixed inset-0 z-50 flex flex-col bg-slate-900/70">
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3 print:hidden">
        <div>
          <div className="text-sm font-semibold text-slate-900">
            Печать акта входного контроля №{'\u00A0'}
            {act.actNumber}
          </div>
          <div className="text-xs text-slate-500">
            {isForm33
              ? 'Форма № 3.3 · ВСН 012-88 Ч. II'
              : 'Форма № 2.1 · СП 392.1325800.2018'}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <label className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 cursor-pointer select-none hover:bg-slate-100">
            <input
              type="checkbox"
              checked={fitToOnePage}
              onChange={(e) => setFitToOnePage(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-[#1e3799] focus:ring-[#1e3799] cursor-pointer"
            />
            <span>Уместить на 1 страницу</span>
          </label>
          <button
            type="button"
            onClick={() =>
              isForm33
                ? exportForm33ToXlsx(act, facilities, undefined, { fitToOnePage })
                : exportForm21ToXlsx(act, facilities, undefined, { fitToOnePage })
            }
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#1e3799] cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
            <span>Выгрузить в Excel</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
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

      <div className={`ic-print-scroll min-h-0 flex-1 overflow-y-auto p-6 ${fitToOnePage ? 'ic-fit-one-page' : ''}`}>
        {isForm33 ? (
          <Form33Vsn012Sheet act={act} facilities={facilities} />
        ) : (
          <Form21Sp392Sheet act={act} facilities={facilities} />
        )}
      </div>

      <style>{`
        .ntd-times-font,
        .ntd-times-font * {
          font-family: 'Times New Roman', 'Liberation Serif', 'Nimbus Roman', Times, serif !important;
          font-variant-numeric: tabular-nums;
        }
        .ic-print-sheet {
          box-sizing: border-box;
          word-break: normal;
          overflow-wrap: break-word;
          hyphens: none;
        }
        .ic-print-sheet * {
          word-break: normal;
          overflow-wrap: break-word;
          hyphens: none;
        }
        .ntd-ruled-lines {
          line-height: 13.5pt;
          border-top: none !important;
          background-color: transparent !important;
          background-image: repeating-linear-gradient(
            to bottom,
            transparent 0,
            transparent calc(13.5pt - 1px),
            #000000 calc(13.5pt - 1px),
            #000000 13.5pt
          );
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        .ntd-ruled-field {
          line-height: 13.5pt;
          border-top: none !important;
          background-color: transparent !important;
          background-image: repeating-linear-gradient(
            to bottom,
            transparent 0,
            transparent calc(13.5pt - 1px),
            #000000 calc(13.5pt - 1px),
            #000000 13.5pt
          );
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        .sp392-single-line {
          line-height: 14pt;
          min-height: 14pt;
          border-top: none !important;
          border-bottom: 1px solid #000000 !important;
          background: transparent !important;
          background-color: transparent !important;
        }
        .sp392-ruled-block {
          line-height: 14pt;
          min-height: 14pt;
          border-top: none !important;
          border-bottom: none !important;
          background-color: transparent !important;
          background-image: repeating-linear-gradient(
            to bottom,
            transparent 0,
            transparent calc(14pt - 1px),
            #000000 calc(14pt - 1px),
            #000000 14pt
          );
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        .sp392-static-label {
          background-color: #ffffff !important;
          padding-right: 4px;
          padding-bottom: 1.5px;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        .sp392-static-label-trailing {
          background-color: #ffffff !important;
          padding-left: 4px;
          padding-bottom: 1.5px;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        .ntd-inline-underline {
          border-bottom: 1px solid #000000;
          padding-bottom: 0.5px;
          box-decoration-break: clone;
          -webkit-box-decoration-break: clone;
        }
        .ntd-ruled-label {
          background: #ffffff;
          padding-right: 5px;
          position: relative;
          z-index: 1;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        .ic-print-sheet,
        .ic-print-sheet table,
        .ic-print-sheet thead,
        .ic-print-sheet tbody,
        .ic-print-sheet tr,
        .ic-print-sheet tr:nth-child(even),
        .ic-print-sheet tr:hover,
        .ic-print-sheet th,
        .ic-print-sheet td {
          background: transparent !important;
          background-color: transparent !important;
          color: #000000 !important;
          border-color: #000000 !important;
        }
        .ic-print-sheet {
          background: #ffffff !important;
          background-color: #ffffff !important;
        }
        .ic-print-sheet table tbody td {
          font-size: inherit !important;
          line-height: inherit !important;
        }
        .ic-sig-row {
          break-inside: avoid;
          page-break-inside: avoid;
        }
        @media print {
          @page {
            size: A4 portrait;
            margin: 0;
          }
          html,
          body.ic-printing-act {
            margin: 0 !important;
            padding: 0 !important;
            width: auto !important;
            height: auto !important;
            min-height: 0 !important;
            background: #ffffff !important;
            overflow: visible !important;
          }
          body.ic-printing-act > *:not(.ic-print-portal) {
            display: none !important;
          }
          .ic-print-portal {
            position: static !important;
            inset: auto !important;
            display: block !important;
            width: auto !important;
            height: auto !important;
            min-height: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            overflow: visible !important;
          }
          .ic-print-portal .ic-print-scroll {
            display: block !important;
            overflow: visible !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .ic-print-sheet {
            width: 210mm !important;
            max-width: 210mm !important;
            min-height: 0 !important;
            height: auto !important;
            margin: 0 !important;
            padding: 13mm 10mm 12mm 20mm !important;
            background: #ffffff !important;
            box-shadow: none !important;
            box-sizing: border-box !important;
            page-break-inside: avoid;
            break-inside: avoid;
          }
          .ic-fit-one-page .ic-print-sheet {
            padding: 7mm 9mm 6mm 18mm !important;
            zoom: 0.91;
          }
          .ic-print-sheet.ic-print-sheet-21 {
            page-break-inside: auto !important;
            break-inside: auto !important;
          }
          .ic-fit-one-page .ic-print-sheet.ic-print-sheet-21 {
            padding: 7mm 9mm 6mm 18mm !important;
            zoom: 0.86;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .ic-print-sheet.ic-print-sheet-33 {
            padding: 9mm 10mm 8mm 20mm !important;
          }
        }
      `}</style>
    </div>,
    document.body
  );
};

