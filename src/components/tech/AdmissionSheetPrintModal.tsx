import React, { useMemo, useRef } from 'react';
import { Download, FileSpreadsheet, FileText, Printer, X } from 'lucide-react';
import { WelderAdmissionSheet, WelderProfile } from '../../types/welding';
import {
  buildAdmissionSheetPrintHtml,
  downloadAdmissionSheetHtml,
  printAdmissionSheetDocument,
} from '../../utils/admissionSheetPrintHtml';
import { downloadAdmissionSheetXlsx } from '../../utils/excel/admissionSheetExcel';
import { formatDateDDMMYYYY } from '../../utils/weldingLogic';

export interface AdmissionSheetPrintModalProps {
  isOpen: boolean;
  welder: WelderProfile | null;
  sheet: WelderAdmissionSheet | null;
  onClose: () => void;
}

export const AdmissionSheetPrintModal: React.FC<AdmissionSheetPrintModalProps> = ({
  isOpen,
  welder,
  sheet,
  onClose,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const html = useMemo(() => {
    if (!isOpen || !welder || !sheet) return '';
    return buildAdmissionSheetPrintHtml(welder, sheet);
  }, [isOpen, welder, sheet]);

  if (!isOpen || !welder || !sheet) return null;

  const handlePrint = () => {
    const win = iframeRef.current?.contentWindow;
    if (win) {
      win.focus();
      win.print();
      return;
    }
    printAdmissionSheetDocument(welder, sheet);
  };

  const handleDownload = () => {
    downloadAdmissionSheetHtml(welder, sheet);
  };

  const formattedDate = formatDateDDMMYYYY(sheet.date || '');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 zaychick-drawer-wrap"
      role="dialog"
      aria-modal="true"
      aria-label="Предпросмотр допускного листа"
    >
      <div
        className="fixed inset-0 bg-slate-900/55 backdrop-blur-[1px] zaychick-drawer-backdrop"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-5xl h-[92vh] bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col zaychick-drawer-panel">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-[#1e3799] text-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="w-5 h-5 text-sky-300 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold truncate">
                Допускной лист № {sheet.number || 'б/н'}
                {formattedDate ? ` от ${formattedDate}` : ''}
              </h2>
              <p className="text-[11px] text-sky-200 truncate">
                {welder.stamp} — {welder.fullName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white text-[#1e3799] text-xs font-bold hover:bg-sky-50 cursor-pointer transition-colors"
            >
              <Printer className="w-4 h-4" />
              <span>Печать документа</span>
            </button>
            <button
              type="button"
              onClick={() => downloadAdmissionSheetXlsx(welder, sheet)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Выгрузить в Excel</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-700/70 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>Скачать файл</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть предпросмотр"
              className="p-1.5 rounded-lg text-sky-100 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-slate-200 overflow-hidden">
          <iframe
            ref={iframeRef}
            title={`Допускной лист № ${sheet.number || 'б/н'}`}
            srcDoc={html}
            className="w-full h-full border-0 bg-slate-200"
          />
        </div>
      </div>
    </div>
  );
};
