import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileSpreadsheet, Printer, X } from 'lucide-react';
import type { LineSpecificationItemRecord } from '../../../api/lineSpecificationsApi';
import { DEFAULT_APP_PAGE_TITLE } from '../../incomingControl/IncomingControlPrintModal';
import { sanitizeExportFileNamePart } from '../../incomingControl/print/printFormatters';
import { Gost32569Form1Sheet } from './Gost32569Form1Sheet';
import { exportLineSpecificationToXlsx } from './specificationExcelExport';

interface SpecificationPrintModalProps {
  isOpen: boolean;
  lineNumber: string;
  lineDesignation: string;
  smuName: string;
  mountingLeadName: string;
  items: LineSpecificationItemRecord[];
  onClose: () => void;
}

export const SpecificationPrintModal: React.FC<SpecificationPrintModalProps> = ({
  isOpen,
  lineNumber,
  lineDesignation,
  smuName,
  mountingLeadName,
  items,
  onClose,
}) => {
  const [fitToOnePage, setFitToOnePage] = useState(false);

  const restoreDefaultTitle = useCallback(() => {
    if (typeof document !== 'undefined') {
      document.title = DEFAULT_APP_PAGE_TITLE;
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    document.body.classList.add('spec-printing-sheet');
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
      document.body.classList.remove('spec-printing-sheet');
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('afterprint', restoreDefaultTitle);
      restoreDefaultTitle();
    };
  }, [isOpen, onClose, restoreDefaultTitle]);

  const handlePrint = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (typeof document !== 'undefined') {
      const safeLine = sanitizeExportFileNamePart(lineNumber);
      document.title = safeLine
        ? `Спецификация ГОСТ 32569-2013, Линия ${safeLine}`
        : 'Спецификация ГОСТ 32569-2013';
    }
    window.addEventListener('afterprint', restoreDefaultTitle, { once: true });
    window.print();
  }, [lineNumber, restoreDefaultTitle]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div className="spec-print-portal fixed inset-0 z-50 flex flex-col bg-slate-900/70">
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3 print:hidden">
        <div>
          <div className="text-sm font-semibold text-slate-900">
            Спецификация изделий · Линия {lineNumber}
          </div>
          <div className="text-xs text-slate-500">Форма 1 · ГОСТ 32569-2013</div>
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
              exportLineSpecificationToXlsx({
                lineNumber,
                lineDesignation,
                smuName,
                mountingLeadName,
                items,
                fitToOnePage,
              })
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
            <span>Печать спецификации</span>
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

      <div
        className={`spec-print-scroll min-h-0 flex-1 overflow-y-auto p-6 ${
          fitToOnePage ? 'spec-fit-one-page' : ''
        }`}
      >
        <Gost32569Form1Sheet
          lineDesignation={lineDesignation}
          smuName={smuName}
          mountingLeadName={mountingLeadName}
          items={items}
        />
      </div>

      <style>{`
        .ntd-times-font,
        .ntd-times-font * {
          font-family: 'Times New Roman', 'Liberation Serif', 'Nimbus Roman', Times, serif !important;
          font-variant-numeric: tabular-nums;
        }
        .spec-print-sheet {
          box-sizing: border-box;
          background: #ffffff !important;
          color: #000000 !important;
        }
        .spec-print-sheet table thead {
          display: table-header-group;
        }
        .spec-print-sheet table,
        .spec-print-sheet th,
        .spec-print-sheet td {
          border-color: #000000 !important;
          color: #000000 !important;
          background: transparent !important;
        }
        @media print {
          @page {
            size: A4 portrait;
            margin: 0;
          }
          html,
          body.spec-printing-sheet {
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            overflow: visible !important;
          }
          body.spec-printing-sheet > *:not(.spec-print-portal) {
            display: none !important;
          }
          .spec-print-portal {
            position: static !important;
            inset: auto !important;
            display: block !important;
            width: auto !important;
            height: auto !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            overflow: visible !important;
          }
          .spec-print-portal .spec-print-scroll {
            display: block !important;
            overflow: visible !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .spec-print-sheet {
            width: 210mm !important;
            max-width: 210mm !important;
            min-height: 0 !important;
            height: auto !important;
            margin: 0 !important;
            padding: 12mm 10mm 12mm 20mm !important;
            box-shadow: none !important;
            background: #ffffff !important;
          }
          .spec-fit-one-page .spec-print-sheet {
            padding: 8mm 8mm 8mm 18mm !important;
            zoom: 0.88;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
        }
      `}</style>
    </div>,
    document.body
  );
};
