import React, { useEffect, useState } from 'react';
import { Download, Eye, FileText, Loader2, X } from 'lucide-react';
import { incomingControlApi } from '../../api/incomingControlApi';
import {
  IC_DOC_TYPE_LABELS,
  IC_FORM_SHORT_LABELS,
  type IncomingControlDocumentMeta,
  type LrvLinkedIncomingControlSummary,
} from '../../types/incomingControl';
import { formatApiErrorForUser } from '../../utils/apiErrorTranslator';

interface IncomingControlDocPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  /** Direct single document or list of documents to browse. */
  documents?: IncomingControlDocumentMeta[];
  initialDocId?: string;
  /** Optional LRV lookup mode for PTO/OGS/PIL/SK read-only inspection. */
  lrvItemId?: string;
  lrvCode?: string;
  rdCode?: string;
  isServerConnected?: boolean;
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} МБ`;
}

export const IncomingControlDocPreviewModal: React.FC<IncomingControlDocPreviewModalProps> = ({
  isOpen,
  onClose,
  title = 'Документы входного контроля',
  documents: directDocuments,
  initialDocId,
  lrvItemId,
  lrvCode,
  rdCode,
  isServerConnected = true,
}) => {
  const [linkedActs, setLinkedActs] = useState<LrvLinkedIncomingControlSummary[]>([]);
  const [docs, setDocs] = useState<IncomingControlDocumentMeta[]>(directDocuments || []);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(initialDocId || null);
  const [loadingList, setLoadingList] = useState(false);
  const [loadingBlob, setLoadingBlob] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewMime, setPreviewMime] = useState<string>('application/pdf');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);

    if (directDocuments) {
      setDocs(directDocuments);
      setLinkedActs([]);
      setSelectedDocId(initialDocId || directDocuments[0]?.id || null);
      return;
    }

    if (!lrvItemId && !lrvCode) {
      setDocs([]);
      setLinkedActs([]);
      setSelectedDocId(null);
      return;
    }

    if (!isServerConnected) {
      // Offline demo lookup from localStorage
      try {
        const rawActs = window.localStorage.getItem('zaychick_ic_acts_v1');
        const parsed = rawActs ? JSON.parse(rawActs) : [];
        const matchedSummaries: LrvLinkedIncomingControlSummary[] = [];
        const flatDocs: IncomingControlDocumentMeta[] = [];
        const seenDocIds = new Set<string>();
        for (const act of Array.isArray(parsed) ? parsed : []) {
          const items = Array.isArray(act.items) ? act.items : [];
          const hit = items.some(
            (it: Record<string, unknown>) =>
              (lrvItemId && it.lrvItemId === lrvItemId) ||
              (lrvCode &&
                String(it.lrvCode || '') === lrvCode &&
                (!rdCode || !it.rdCode || String(it.rdCode) === rdCode))
          );
          if (!hit) continue;
          const actDocs: IncomingControlDocumentMeta[] = Array.isArray(act.documents)
            ? act.documents
            : [];
          matchedSummaries.push({
            actId: String(act.id),
            actNumber: String(act.actNumber || ''),
            actDate: String(act.actDate || ''),
            formType: act.formType === 'FORM_3_3' ? 'FORM_3_3' : 'FORM_2_1',
            recordStatus: act.recordStatus || 'DRAFT',
            objectName: String(act.objectName || ''),
            documents: actDocs,
          });
          for (const d of actDocs) {
            if (!seenDocIds.has(d.id)) {
              seenDocIds.add(d.id);
              flatDocs.push(d);
            }
          }
        }
        setLinkedActs(matchedSummaries);
        setDocs(flatDocs);
        setSelectedDocId(flatDocs[0]?.id || null);
      } catch {
        setLinkedActs([]);
        setDocs([]);
      }
      return;
    }

    let cancelled = false;
    setLoadingList(true);
    const fetcher = lrvItemId
      ? incomingControlApi.listByLrvItem(lrvItemId)
      : incomingControlApi.listByLrvCode(lrvCode || '', rdCode);

    fetcher
      .then((summaries) => {
        if (cancelled) return;
        setLinkedActs(summaries);
        const flatDocs: IncomingControlDocumentMeta[] = [];
        const seen = new Set<string>();
        for (const summary of summaries) {
          for (const doc of summary.documents || []) {
            if (!seen.has(doc.id)) {
              seen.add(doc.id);
              flatDocs.push(doc);
            }
          }
        }
        setDocs(flatDocs);
        setSelectedDocId(initialDocId || flatDocs[0]?.id || null);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(formatApiErrorForUser(err, 'Не удалось загрузить список документов.'));
      })
      .finally(() => {
        if (!cancelled) setLoadingList(false);
      });

    return () => {
      cancelled = true;
    };
  }, [directDocuments, initialDocId, isOpen, isServerConnected, lrvCode, lrvItemId, rdCode]);

  const selectedDoc = docs.find((d) => d.id === selectedDocId) || null;

  useEffect(() => {
    if (!isOpen || !selectedDoc) {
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
    incomingControlApi
      .fetchDocumentBlob(selectedDoc.id, false)
      .then(({ blob }) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setPreviewUrl(objectUrl);
        setPreviewMime(blob.type || selectedDoc.mimeType || 'application/pdf');
      })
      .catch((err) => {
        if (cancelled) return;
        setError(formatApiErrorForUser(err, 'Не удалось открыть файл.'));
      })
      .finally(() => {
        if (!cancelled) setLoadingBlob(false);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [isOpen, selectedDoc]);

  const handleDownload = async (doc: IncomingControlDocumentMeta) => {
    try {
      if (doc.localDataUrl) {
        const a = document.createElement('a');
        a.href = doc.localDataUrl;
        a.download = doc.originalFilename || 'document.pdf';
        a.click();
        return;
      }
      const { blob } = await incomingControlApi.fetchDocumentBlob(doc.id, true);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.originalFilename || 'document.pdf';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(formatApiErrorForUser(err, 'Не удалось скачать документ.'));
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="flex h-[88vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{title}</h2>
            {(lrvCode || linkedActs.length > 0) && (
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                {lrvCode && <span className="font-mono">ЛРВ {lrvCode}</span>}
                {rdCode && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{rdCode}</span>
                  </>
                )}
                {linkedActs.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">Актов ВК: {linkedActs.length}</span>
                  </>
                )}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Закрыть окно просмотра"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[320px_1fr]">
          <div className="flex min-h-0 flex-col border-b border-slate-200 bg-slate-50/70 md:border-b-0 md:border-r">
            {linkedActs.length > 0 && (
              <div className="border-b border-slate-200 px-4 py-3">
                <div className="text-xs font-medium text-slate-500">Связанные акты ВК</div>
                <div className="mt-2 space-y-1.5">
                  {linkedActs.map((act) => (
                    <div
                      key={act.actId}
                      className="rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs"
                    >
                      <div className="font-medium text-slate-900 tabular-nums">
                        Акт № {act.actNumber} от {act.actDate}
                      </div>
                      <div className="mt-0.5 text-slate-500">
                        {IC_FORM_SHORT_LABELS[act.formType]} · Сканов: {act.documents.length}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              <div className="mb-2 px-1 text-xs font-medium text-slate-500">
                Прикреплённые файлы
              </div>

              {loadingList ? (
                <div className="flex items-center gap-2 px-2 py-6 text-xs text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Загрузка списка документов…</span>
                </div>
              ) : docs.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 bg-white p-4 text-center text-xs text-slate-500">
                  К выбранной позиции пока не прикреплены сканы актов ВК или сертификатов.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {docs.map((doc) => {
                    const active = doc.id === selectedDocId;
                    return (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => setSelectedDocId(doc.id)}
                        className={`w-full rounded-lg border px-3 py-2.5 text-left transition-colors ${
                          active
                            ? 'border-[#1e3799] bg-[#e8f1fc]/60 text-slate-900'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="truncate text-xs font-semibold text-slate-900">
                            {doc.title || doc.docNumber || doc.originalFilename}
                          </span>
                          <Eye className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                        </div>
                        <div className="mt-1 text-[11px] text-slate-500">
                          {IC_DOC_TYPE_LABELS[doc.docType] || doc.docType}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500 tabular-nums">
                          {doc.docNumber && <span>№ {doc.docNumber}</span>}
                          {doc.docDate && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{doc.docDate}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{formatFileSize(doc.fileSizeBytes)}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="flex min-h-0 flex-col bg-slate-100">
            {selectedDoc && (
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-slate-900">
                    {selectedDoc.originalFilename}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span>{IC_DOC_TYPE_LABELS[selectedDoc.docType] || selectedDoc.docType}</span>
                    {selectedDoc.issuer && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{selectedDoc.issuer}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatFileSize(selectedDoc.fileSizeBytes)}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDownload(selectedDoc)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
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
              ) : !selectedDoc || !previewUrl ? (
                <div className="flex flex-col items-center gap-2 text-slate-400">
                  <FileText className="h-10 w-10" />
                  <span className="text-sm">Выберите документ для просмотра</span>
                </div>
              ) : previewMime.startsWith('image/') ? (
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
