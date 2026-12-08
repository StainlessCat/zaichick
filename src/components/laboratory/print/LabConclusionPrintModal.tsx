import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Printer, X } from 'lucide-react';
import type { LabDetailedConclusion, LabProfile } from '../../../types/laboratory';
import type { ProjectLineItem, WeldJoint } from '../../../types/welding';
import { FormG1VikSheet } from './FormG1VikSheet';
import { FormG2RnkSheet } from './FormG2RnkSheet';
import { FormG3UzkSheet } from './FormG3UzkSheet';
import { FormG4PvkSheet } from './FormG4PvkSheet';
import { FormG5MpkSheet } from './FormG5MpkSheet';
import { downloadFormGHtml } from './labPrintExport';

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
  const sheetContainerRef = useRef<HTMLDivElement | null>(null);
  const printCheckTimerRef = useRef<number | null>(null);
  const beforePrintCleanupRef = useRef<(() => void) | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [printBlockedNotice, setPrintBlockedNotice] = useState(false);

  const isOpen = Boolean(conclusion && joint);
  const conclusionKey = conclusion ? `${conclusion.id}:${conclusion.method}:${conclusion.reportNumber}` : '';

  const clearPendingPrintCheck = () => {
    if (printCheckTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(printCheckTimerRef.current);
      printCheckTimerRef.current = null;
    }
    if (beforePrintCleanupRef.current) {
      beforePrintCleanupRef.current();
      beforePrintCleanupRef.current = null;
    }
  };

  useEffect(() => {
    setPrintBlockedNotice(false);
    return () => clearPendingPrintCheck();
  }, [conclusionKey]);

  useEffect(() => {
    if (!isOpen) return;
    document.body.classList.add('lab-printing-g');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      clearPendingPrintCheck();
      document.body.classList.remove('lab-printing-g');
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [isOpen]);

  if (!conclusion || !joint || typeof document === 'undefined') return null;

  const docTitle = `Заключение № ${conclusion.reportNumber || 'б/н'} · Стык № ${joint.jointNumber} · ${conclusion.method}`;

  const handlePrint = () => {
    clearPendingPrintCheck();
    setPrintBlockedNotice(false);
    document.body.classList.add('lab-printing-g');

    let beforePrintFired = false;
    const onBeforePrint = () => {
      beforePrintFired = true;
      clearPendingPrintCheck();
    };
    if (typeof window.addEventListener === 'function') {
      window.addEventListener('beforeprint', onBeforePrint, { once: true });
      beforePrintCleanupRef.current = () => {
        if (typeof window.removeEventListener === 'function') {
          window.removeEventListener('beforeprint', onBeforePrint);
        }
      };
    }

    try {
      window.print();
    } catch {
      clearPendingPrintCheck();
      setPrintBlockedNotice(true);
      return;
    }

    if (!beforePrintFired) {
      printCheckTimerRef.current = window.setTimeout(() => {
        clearPendingPrintCheck();
        if (!beforePrintFired) {
          setPrintBlockedNotice(true);
        }
      }, 350);
    }
  };

  const handleDownloadHtml = () => {
    const sheetHtml = sheetContainerRef.current?.innerHTML || '';
    if (!sheetHtml) return;
    downloadFormGHtml({
      sheetHtml,
      title: docTitle,
      method: conclusion.method,
      reportNumber: conclusion.reportNumber || 'bn',
      jointNumber: joint.jointNumber,
    });
  };

  return createPortal(
    <div
      className="lab-print-portal fixed inset-0 z-[80] flex flex-col bg-slate-900/75"
      role="dialog"
      aria-modal="true"
      aria-label={`Печать заключения № ${conclusion.reportNumber || 'б/н'}`}
    >
      <div className="lab-print-toolbar border-b border-slate-200 bg-white px-5 py-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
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
              onClick={handlePrint}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1e3799] px-4 text-xs font-semibold text-white hover:bg-[#15276e] cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>Печать бланка</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>Скачать бланк</span>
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
        {printBlockedNotice && (
          <div className="mt-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs text-amber-900">
            Браузер заблокировал прямой вызов печати во встроенном окне предпросмотра. Нажмите «Скачать бланк» и распечатайте открытый файл, либо откройте приложение в отдельной вкладке браузера.
          </div>
        )}
      </div>

      <div ref={sheetContainerRef} className="lab-print-scroll min-h-0 flex-1 overflow-y-auto p-6">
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
          font-variant-numeric: tabular-nums;
        }
        .lab-print-sheet {
          box-sizing: border-box;
          word-break: normal;
          overflow-wrap: break-word;
          hyphens: none;
        }
        .lab-print-sheet * {
          word-break: normal;
          overflow-wrap: break-word;
          hyphens: none;
        }
        @media print {
          @page {
            size: A4 portrait;
            margin: 0;
          }
          html,
          body.lab-printing-g {
            margin: 0 !important;
            padding: 0 !important;
            width: auto !important;
            height: auto !important;
            min-height: 0 !important;
            background: #ffffff !important;
            overflow: visible !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body.lab-printing-g > *:not(.lab-print-portal) {
            display: none !important;
          }
          .lab-print-portal {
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
          .lab-print-portal .lab-print-toolbar {
            display: none !important;
          }
          .lab-print-portal .lab-print-scroll {
            display: block !important;
            overflow: visible !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .lab-print-sheet {
            width: 210mm !important;
            max-width: 210mm !important;
            min-height: 0 !important;
            height: auto !important;
            margin: 0 !important;
            padding: 10mm 8mm 10mm 14mm !important;
            background: #ffffff !important;
            box-shadow: none !important;
            box-sizing: border-box !important;
          }
          .lab-print-sheet * {
            font-family: 'Times New Roman', 'Liberation Serif', 'Nimbus Roman', Times, serif !important;
          }
        }
      `}</style>
    </div>,
    document.body
  );
};

