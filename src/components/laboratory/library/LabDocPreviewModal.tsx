import React, { useEffect, useState } from 'react';
import { Download, Eye, FileText, Loader2, X } from 'lucide-react';
import { useModalDismiss } from '../../../hooks/useModalDismiss';
import { laboratoryApi } from '../../../api/laboratoryApi';
import type { LabDocumentMeta, LabDocumentType } from '../../../types/laboratory';

export const LAB_DOC_TYPE_LABELS: Record<LabDocumentType, string> = {
  CONCLUSION_SCAN: 'Скан заключения Г.1–Г.5',
  JOURNAL_SCAN: 'Скан журнала Д.2',
  DEFECT_SKETCH: 'Фото и эскиз дефектов',
  RAW_NDT_ARCHIVE: 'Цифровые исходники контроля',
  LAB_RESOURCE_DOC: 'Аттестация и поверка ЛНК',
  OTHER: 'Прочий документ ЛНК',
};

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} МБ`;
}

interface LabDocPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  documents: LabDocumentMeta[];
  initialDocId?: string;
  title?: string;
}

export const LabDocPreviewModal: React.FC<LabDocPreviewModalProps> = ({
  isOpen,
  onClose,
  documents,
  initialDocId,
  title = 'Просмотр документа ЛНК',
}) => {
  const [selectedDocId, setSelectedDocId] = useState<string | null>(initialDocId || null);
  const [loadingBlob, setLoadingBlob] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewMime, setPreviewMime] = useState<string>('application/pdf');
  const [error, setError] = useState<string | null>(null);

  useModalDismiss({ isOpen, isDirty: false, onClose });

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setSelectedDocId(initialDocId || documents[0]?.id || null);
  }, [documents, initialDocId, isOpen]);

  const selectedDoc = documents.find((d) => d.id === selectedDocId) || null;
  const canInlinePreview = Boolean(
    selectedDoc &&
      (selectedDoc.mimeType.startsWith('image/') || selectedDoc.mimeType === 'application/pdf')
  );

  useEffect(() => {
    if (!isOpen || !selectedDoc || !canInlinePreview) {
      setPreviewUrl(null);
      return;
    }
    if (selectedDoc.localDataUrl) {
      setPreviewUrl(selectedDoc.localDataUrl);
      setPreviewMime(selectedDoc.mimeType || 'application/pdf');
      return;
    }

    let cancelled = false;
    let objectUrl: string | null = null;
    setLoadingBlob(true);
    setError(null);

    laboratoryApi
      .fetchDocumentBlob(selectedDoc.id, false)
      .then(({ blob }) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setPreviewUrl(objectUrl);
        setPreviewMime(blob.type || selectedDoc.mimeType || 'application/pdf');
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Не удалось открыть документ');
      })
      .finally(() => {
        if (!cancelled) setLoadingBlob(false);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [canInlinePreview, isOpen, selectedDoc]);

  const handleDownload = async (doc: LabDocumentMeta) => {
    try {
      if (doc.localDataUrl) {
        const a = document.createElement('a');
        a.href = doc.localDataUrl;
        a.download = doc.originalFilename || 'document.pdf';
        a.click();
        return;
      }
      const { blob } = await laboratoryApi.fetchDocumentBlob(doc.id, true);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.originalFilename || 'document.pdf';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось скачать файл');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="flex h-[88vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{title}</h2>
            <div className="mt-0.5 text-xs text-slate-500">
              Документов в подборке: {documents.length}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            aria-label="Закрыть окно просмотра"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[300px_1fr]">
          <div className="min-h-0 overflow-y-auto border-b border-slate-200 bg-slate-50/70 p-3 md:border-b-0 md:border-r space-y-1.5">
            {documents.map((doc) => {
              const active = doc.id === selectedDocId;
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => setSelectedDocId(doc.id)}
                  className={`w-full rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[#1e3799] bg-[#e8f1fc]/60 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-slate-900">
                      {doc.title || doc.docNumber || doc.originalFilename}
                    </span>
                    <Eye className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    {LAB_DOC_TYPE_LABELS[doc.docType] || doc.docType}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500 tabular-nums font-mono">
                    {doc.method && <span>{doc.method}</span>}
                    {doc.docNumber && <span>№ {doc.docNumber}</span>}
                    <span>{formatFileSize(doc.fileSizeBytes)}</span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex min-h-0 flex-col bg-slate-100">
            {selectedDoc && (
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-slate-900">
                    {selectedDoc.originalFilename}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span>{LAB_DOC_TYPE_LABELS[selectedDoc.docType] || selectedDoc.docType}</span>
                    {selectedDoc.docNumber && <span>· № {selectedDoc.docNumber}</span>}
                    {selectedDoc.docDate && <span>· {selectedDoc.docDate}</span>}
                    <span className="tabular-nums">· {formatFileSize(selectedDoc.fileSizeBytes)}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDownload(selectedDoc)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Скачать файл</span>
                </button>
              </div>
            )}

            <div className="relative flex min-h-0 flex-1 items-center justify-center p-3">
              {error ? (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {error}
                </div>
              ) : loadingBlob ? (
                <div className="flex items-center gap-2 text-sm text-slate-600">
                  <Loader2 className="h-5 w-5 animate-spin text-[#1e3799]" />
                  <span>Загрузка документа…</span>
                </div>
              ) : !selectedDoc ? (
                <div className="flex flex-col items-center gap-2 text-slate-400">
                  <FileText className="h-10 w-10" />
                  <span className="text-sm">Выберите файл для просмотра</span>
                </div>
              ) : !canInlinePreview ? (
                <div className="rounded-xl border border-slate-200 bg-white p-6 text-center space-y-3 max-w-md">
                  <FileText className="h-10 w-10 text-[#1e3799] mx-auto" />
                  <div className="text-sm font-semibold text-slate-900">
                    {selectedDoc.originalFilename}
                  </div>
                  <p className="text-xs text-slate-500">
                    Цифровой архив или специализированный формат не отображается в браузере. Используйте кнопку для скачивания.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleDownload(selectedDoc)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1e3799] hover:bg-[#15276e] text-white text-xs font-bold cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Скачать исходник</span>
                  </button>
                </div>
              ) : !previewUrl ? null : previewMime.startsWith('image/') ? (
                <img
                  src={previewUrl}
                  alt={selectedDoc.originalFilename}
                  className="max-h-full max-w-full rounded border border-slate-200 bg-white object-contain shadow-sm"
                />
              ) : (
                <iframe
                  title={selectedDoc.originalFilename}
                  src={previewUrl}
                  className="h-full w-full rounded border border-slate-200 bg-white"
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
