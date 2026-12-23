import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Download, FileSpreadsheet, Printer, X } from 'lucide-react';
import type { AosrDraft } from '../aosrTypes';
import { formatAosrDateParts } from '../aosrBuilder';
import { AosrPrintSheet } from './AosrPrintSheet';
import { downloadAosrXlsx } from './aosrExcelExport';

interface AosrPrintModalProps {
  isOpen: boolean;
  draft: AosrDraft;
  onClose: () => void;
}

const AOSR_PRINT_STYLES = `
  .aosr-sheet {
    font-family: "Times New Roman", Times, Georgia, serif;
    font-size: 10pt;
    line-height: 1.25;
    color: #000;
    background: #fff;
    font-variant-numeric: tabular-nums;
  }
  .aosr-appendix-stamp {
    margin-left: auto;
    width: 62%;
    text-align: right;
    font-size: 8.5pt;
    line-height: 1.2;
    margin-bottom: 6pt;
  }
  .aosr-field-block {
    margin-bottom: 5pt;
  }
  .aosr-static-label {
    font-style: normal;
    font-weight: 400;
    margin-bottom: 1pt;
  }
  .aosr-underlined-line {
    border-bottom: 0.75pt solid #000;
    min-height: 13pt;
    padding: 0 2pt 1pt 2pt;
    font-style: italic;
    word-break: break-word;
  }
  .aosr-multiline-wrap .aosr-underlined-line {
    margin-bottom: 1pt;
  }
  .aosr-caption {
    text-align: center;
    font-size: 7.5pt;
    font-style: italic;
    line-height: 1.15;
    margin-top: 1pt;
  }
  .aosr-title-block {
    text-align: center;
    margin: 8pt 0 4pt 0;
  }
  .aosr-title-main {
    font-size: 12pt;
    font-weight: 700;
    letter-spacing: 0.04em;
  }
  .aosr-title-sub {
    font-size: 11pt;
    font-weight: 700;
  }
  .aosr-num-date-row {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 8pt;
  }
  .aosr-inline-val {
    display: inline-block;
    border-bottom: 0.75pt solid #000;
    padding: 0 4pt;
    font-style: italic;
  }
  .aosr-num-val {
    min-width: 38mm;
  }
  .aosr-date-col {
    text-align: right;
  }
  .aosr-dates-point {
    margin: 5pt 0 6pt 0;
  }
  .aosr-dates-row {
    display: flex;
    align-items: baseline;
    gap: 6pt;
    margin-bottom: 2pt;
  }
  .aosr-dates-label {
    min-width: 44mm;
  }
  .aosr-copies-row {
    margin: 6pt 0;
  }
  .aosr-signatures {
    margin-top: 8pt;
  }
  .aosr-sig-item {
    break-inside: avoid;
    page-break-inside: avoid;
    margin-bottom: 7pt;
  }
  .aosr-sig-role {
    font-size: 9.5pt;
    margin-bottom: 2pt;
  }
  .aosr-sig-grid {
    display: flex;
    gap: 14mm;
    align-items: flex-end;
  }
  .aosr-sig-name-col {
    flex: 1.4;
  }
  .aosr-sig-sign-col {
    flex: 1;
  }
  @media print {
    @page {
      size: A4 portrait;
      margin: 12mm 10mm 12mm 20mm;
    }
    body > *:not(.aosr-print-portal) {
      display: none !important;
    }
    .aosr-print-portal {
      position: static !important;
      background: #fff !important;
      padding: 0 !important;
      overflow: visible !important;
    }
    .aosr-print-toolbar {
      display: none !important;
    }
    .aosr-print-paper {
      box-shadow: none !important;
      margin: 0 !important;
      padding: 0 !important;
      width: 100% !important;
      max-width: none !important;
    }
  }
`;

export const AosrPrintModal: React.FC<AosrPrintModalProps> = ({
  isOpen,
  draft,
  onClose,
}) => {
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const prevTitle = document.title;
    const dStr = formatAosrDateParts(draft.actDate).dotted;
    document.title = `АОСР № ${draft.actNumber || 'б_н'}${dStr ? ` от ${dStr}` : ''}`;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.title = prevTitle;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, draft.actNumber, draft.actDate, onClose]);

  if (!isOpen) return null;

  const handleDownloadHtml = () => {
    const inner = sheetRef.current?.innerHTML || '';
    const dStr = formatAosrDateParts(draft.actDate).dotted;
    const title = `АОСР № ${draft.actNumber || 'б_н'}${dStr ? ` от ${dStr}` : ''}`;
    const html = `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8" />
<title>${title}</title>
<style>
  @page { size: A4 portrait; margin: 12mm 10mm 12mm 20mm; }
  body { margin: 0; padding: 12mm 10mm 12mm 20mm; background: #fff; }
  @media print { body { padding: 0; } }
  ${AOSR_PRINT_STYLES}
</style>
</head>
<body>${inner}</body>
</html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.replace(/[\\/:*?"<>|]+/g, '_')}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return createPortal(
    <div className="aosr-print-portal fixed inset-0 z-[100] bg-slate-900/75 overflow-y-auto p-4 sm:p-6">
      <style>{AOSR_PRINT_STYLES}</style>

      <div className="aosr-print-toolbar max-w-[210mm] mx-auto mb-3 bg-white rounded-xl border border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-sm">
        <div className="text-xs font-bold text-slate-800">
          АОСР № {draft.actNumber || 'б/н'} · Приказ Минстроя № 344/пр
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#005fb8] text-white text-xs font-semibold hover:bg-[#004f9a] cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Печать</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadHtml}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Скачать бланк</span>
          </button>
          <button
            type="button"
            onClick={() => downloadAosrXlsx(draft)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Выгрузить в Excel</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
            aria-label="Закрыть"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div
        ref={sheetRef}
        className="aosr-print-paper max-w-[210mm] mx-auto bg-white shadow-xl"
        style={{ padding: '12mm 10mm 12mm 20mm' }}
      >
        <AosrPrintSheet draft={draft} />
      </div>
    </div>,
    document.body
  );
};
