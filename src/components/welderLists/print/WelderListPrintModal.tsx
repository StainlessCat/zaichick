import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileSpreadsheet, Printer, X } from 'lucide-react';
import { DEFAULT_APP_PAGE_TITLE } from '../../incomingControl/IncomingControlPrintModal';
import type {
  GostForm5Row,
  VsnForm23Row,
  WelderListFormType,
  WelderListHeaderContext,
} from '../welderListBuilder';
import { Gost32569Form5Sheet } from './Gost32569Form5Sheet';
import { Vsn012Form23Sheet } from './Vsn012Form23Sheet';
import {
  buildWelderListExportBaseName,
  exportWelderListToXlsx,
} from './welderListExcelExport';

interface WelderListPrintModalProps {
  isOpen: boolean;
  formType: WelderListFormType;
  header: WelderListHeaderContext;
  gostRows: GostForm5Row[];
  vsnRows: VsnForm23Row[];
  documentDate: string;
  weldingLeadName: string;
  mountingLeadName: string;
  onClose: () => void;
}

export const WelderListPrintModal: React.FC<WelderListPrintModalProps> = ({
  isOpen,
  formType,
  header,
  gostRows,
  vsnRows,
  documentDate,
  weldingLeadName,
  mountingLeadName,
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
    document.body.classList.add('wl-printing-list');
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
      document.body.classList.remove('wl-printing-list');
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('afterprint', restoreDefaultTitle);
      restoreDefaultTitle();
    };
  }, [isOpen, onClose, restoreDefaultTitle]);

  const handlePrint = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (typeof document !== 'undefined') {
      document.title = buildWelderListExportBaseName(formType, header.lineNumber);
    }
    window.addEventListener('afterprint', restoreDefaultTitle, { once: true });
    window.print();
  }, [formType, header.lineNumber, restoreDefaultTitle]);

  if (!isOpen || typeof document === 'undefined') return null;

  const isGost = formType === 'GOST_32569_FORM_5';

  return createPortal(
    <div className="wl-print-portal fixed inset-0 z-50 flex flex-col bg-slate-900/70">
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3 print:hidden">
        <div>
          <div className="text-sm font-semibold text-slate-900">
            Список сварщиков · Линия {header.lineNumber}
          </div>
          <div className="text-xs text-slate-500">
            {isGost
              ? 'Форма 5 · ГОСТ 32569-2013'
              : 'Форма № 2.3 · ВСН 012-88 Часть II'}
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
              exportWelderListToXlsx({
                formType,
                header,
                gostRows,
                vsnRows,
                documentDate,
                weldingLeadName,
                mountingLeadName,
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
            <span>Печать списка</span>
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
        className={`wl-print-scroll min-h-0 flex-1 overflow-y-auto p-6 ${
          fitToOnePage ? 'wl-fit-one-page' : ''
        }`}
      >
        {isGost ? (
          <Gost32569Form5Sheet
            header={header}
            rows={gostRows}
            weldingLeadName={weldingLeadName}
            mountingLeadName={mountingLeadName}
          />
        ) : (
          <Vsn012Form23Sheet
            header={header}
            rows={vsnRows}
            documentDate={documentDate}
            weldingLeadName={weldingLeadName}
            mountingLeadName={mountingLeadName}
          />
        )}
      </div>

      <style>{`
        .ntd-times-font,
        .ntd-times-font * {
          font-family: 'Times New Roman', 'Liberation Serif', 'Nimbus Roman', Times, serif !important;
          font-variant-numeric: tabular-nums;
        }
        .wl-print-sheet {
          box-sizing: border-box;
          background: #ffffff !important;
          color: #000000 !important;
        }
        .wl-print-sheet table thead {
          display: table-header-group;
        }
        .wl-print-sheet table,
        .wl-print-sheet th,
        .wl-print-sheet td {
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
          body.wl-printing-list {
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            overflow: visible !important;
          }
          body.wl-printing-list > *:not(.wl-print-portal) {
            display: none !important;
          }
          .wl-print-portal {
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
          .wl-print-portal .wl-print-scroll {
            display: block !important;
            overflow: visible !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .wl-print-sheet {
            width: 210mm !important;
            max-width: 210mm !important;
            min-height: 0 !important;
            height: auto !important;
            margin: 0 !important;
            padding: 12mm 10mm 12mm 20mm !important;
            box-shadow: none !important;
            background: #ffffff !important;
          }
          .wl-fit-one-page .wl-print-sheet {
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
