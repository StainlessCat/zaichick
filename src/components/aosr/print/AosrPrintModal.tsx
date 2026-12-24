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
    font-family: "Times New Roman", "Liberation Serif", Times, Georgia, serif;
    font-size: 9pt;
    line-height: 1.18;
    color: #000;
    background: #fff;
    font-variant-numeric: tabular-nums;
    box-sizing: border-box;
  }
  .aosr-sheet *,
  .aosr-sheet *::before,
  .aosr-sheet *::after {
    box-sizing: border-box;
  }
  .aosr-page {
    width: 210mm;
    min-height: 297mm;
    padding: 7mm 9mm 7mm 9mm;
    background: #fff;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    page-break-after: always;
    break-after: page;
  }
  .aosr-page--p1 {
    font-size: 8.5pt;
    line-height: 1.12;
  }
  .aosr-page--p1 .aosr-appendix-stamp {
    font-size: 7pt;
    line-height: 1.1;
    margin-bottom: 3pt;
  }
  .aosr-page--p1 .aosr-field-block {
    margin-top: 3.5pt;
    margin-bottom: 1pt;
  }
  .aosr-page--p1 .aosr-static-label {
    font-size: 8.5pt;
    line-height: 1.12;
    margin-bottom: 0.5pt;
  }
  .aosr-page--p1 .aosr-underlined-line {
    min-height: 10pt;
    font-size: 8.5pt;
    line-height: 1.12;
    padding: 0 2pt 0.5pt 2pt;
  }
  .aosr-page--p1 .aosr-subline-pair {
    margin-bottom: 1pt;
  }
  .aosr-page--p1 .aosr-caption {
    font-size: 5.5pt;
    line-height: 1.06;
    margin-top: 0.5pt;
  }
  .aosr-page--p1 .aosr-title-block {
    margin: 4pt 0 2pt 0;
  }
  .aosr-page--p1 .aosr-num-date-row {
    margin-bottom: 3pt;
  }
  .aosr-page:last-child {
    page-break-after: auto;
    break-after: auto;
  }
  .aosr-page-body {
    width: 100%;
    max-width: 100%;
  }
  .aosr-page-footer {
    margin-top: auto;
    padding-top: 6pt;
    text-align: right;
    font-size: 7pt;
    font-style: normal;
    font-weight: 400;
    color: #000;
    line-height: 1.15;
  }
  .aosr-bold {
    font-weight: 700;
    font-style: normal;
  }
  .aosr-appendix-stamp {
    margin-left: auto;
    width: 100%;
    max-width: 128mm;
    text-align: right;
    font-size: 7.5pt;
    font-style: italic;
    font-weight: 400;
    line-height: 1.15;
    margin-bottom: 5pt;
  }
  .aosr-field-block {
    width: 100%;
    margin-top: 4pt;
    margin-bottom: 2pt;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .aosr-subline-pair {
    width: 100%;
    break-inside: avoid;
    page-break-inside: avoid;
    margin-bottom: 1.5pt;
  }
  .aosr-static-label {
    font-style: normal;
    font-weight: 700;
    font-size: 9pt;
    line-height: 1.16;
    margin-bottom: 1pt;
  }
  .aosr-below-heading {
    margin-top: 5pt;
    margin-bottom: 2pt;
  }
  .aosr-underlined-line {
    width: 100%;
    border-bottom: 0.75pt solid #000;
    min-height: 11.5pt;
    padding: 0 2pt 0.75pt 2pt;
    font-style: italic;
    font-weight: 400;
    font-size: 9pt;
    line-height: 1.16;
    overflow-wrap: break-word;
    word-break: break-word;
  }
  .aosr-val-center {
    text-align: center;
  }
  .aosr-val-left {
    text-align: left;
  }
  .aosr-multiline-wrap .aosr-underlined-line {
    margin-bottom: 1pt;
  }
  .aosr-caption {
    width: 100%;
    text-align: center;
    font-size: 6pt;
    font-style: italic;
    font-weight: 400;
    line-height: 1.12;
    margin-top: 0.75pt;
  }
  .aosr-title-block {
    text-align: center;
    margin: 6pt 0 3pt 0;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .aosr-title-main {
    font-size: 11pt;
    font-weight: 700;
    font-style: normal;
    letter-spacing: 0.04em;
    line-height: 1.15;
  }
  .aosr-title-sub {
    font-size: 10pt;
    font-weight: 700;
    font-style: normal;
    line-height: 1.15;
  }
  .aosr-num-date-row {
    width: 100%;
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 8mm;
    margin-bottom: 5pt;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .aosr-num-col {
    display: inline-flex;
    align-items: baseline;
    white-space: nowrap;
  }
  .aosr-inline-val {
    display: inline-block;
    border-bottom: 0.75pt solid #000;
    padding: 0 3pt;
    font-style: italic;
    font-weight: 400;
    text-align: center;
  }
  .aosr-num-val {
    min-width: 28mm;
    max-width: 54mm;
  }
  .aosr-day-val {
    min-width: 7mm;
  }
  .aosr-month-val {
    min-width: 22mm;
  }
  .aosr-year-val {
    min-width: 7mm;
  }
  .aosr-copies-val {
    min-width: 12mm;
  }
  .aosr-date-col {
    text-align: right;
    white-space: nowrap;
    flex-shrink: 0;
  }
  .aosr-date-line {
    white-space: nowrap;
  }
  .aosr-dates-point {
    margin: 5pt 0 5pt 0;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .aosr-dates-row {
    display: flex;
    align-items: baseline;
    gap: 6pt;
    margin-bottom: 2.5pt;
  }
  .aosr-dates-label {
    min-width: 42mm;
  }
  .aosr-dates-indent {
    padding-left: 12.5mm;
  }
  .aosr-copies-row {
    margin: 6pt 0 4pt 0;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .aosr-signatures {
    margin-top: 10pt;
    width: 100%;
  }
  .aosr-sig-item {
    width: 100%;
    break-inside: avoid;
    page-break-inside: avoid;
    margin-bottom: 9pt;
  }
  .aosr-sig-role {
    font-size: 9pt;
    font-weight: 700;
    font-style: normal;
    line-height: 1.18;
    margin-bottom: 3pt;
  }
  .aosr-sig-grid {
    width: 100%;
    display: flex;
    gap: 14mm;
    align-items: flex-end;
  }
  .aosr-sig-name-col {
    flex: 1.35;
    min-width: 0;
  }
  .aosr-sig-sign-col {
    flex: 1;
    min-width: 0;
  }
  @media screen {
    .aosr-page {
      margin: 0 auto 14px auto;
      box-shadow: 0 10px 25px rgba(15, 23, 42, 0.25);
    }
    .aosr-page:last-child {
      margin-bottom: 0;
    }
  }
  @media print {
    @page {
      size: A4 portrait;
      margin: 0;
    }
    html,
    body {
      margin: 0 !important;
      padding: 0 !important;
      background: #fff !important;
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
      width: auto !important;
      max-width: none !important;
      background: transparent !important;
    }
    .aosr-page {
      margin: 0 !important;
      box-shadow: none !important;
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
  @page { size: A4 portrait; margin: 0; }
  html, body { margin: 0; padding: 0; background: #e2e8f0; }
  @media print { html, body { background: #fff; } }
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
        className="aosr-print-paper max-w-[210mm] mx-auto"
      >
        <AosrPrintSheet draft={draft} />
      </div>
    </div>,
    document.body
  );
};
