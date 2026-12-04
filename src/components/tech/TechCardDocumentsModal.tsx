import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Eye,
  FileImage,
  FileText,
  Loader2,
  Paperclip,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ApiError, zaychickApi } from '../../api';
import {
  TechCardDocumentMeta,
  TechCardDocumentType,
  TechCardItem,
} from '../../types/welding';
import {
  ACCEPTED_SCAN_EXTENSIONS,
  formatDateDDMMYYYY,
  formatFileSizeBytes,
  isImageMimeType,
  isPdfMimeType,
} from '../../utils/weldingLogic';
import {
  isTechCardPersistedUuid,
  MAX_TECH_CARD_SCAN_MB,
  TECH_CARD_DOC_TYPE_LABELS,
  validateTechCardScanFileClient,
} from '../../utils/techCardCompliance';

export interface TechCardDocumentsModalProps {
  isOpen: boolean;
  techCard: TechCardItem | null;
  initialDocType?: TechCardDocumentType;
  initialFilter?: 'ALL' | TechCardDocumentType;
  canEdit: boolean;
  onDocumentsChanged?: (techCardId: string, docs: TechCardDocumentMeta[]) => void;
  onClose: () => void;
}

const FILTER_TABS: Array<{ key: 'ALL' | TechCardDocumentType; label: string }> = [
  { key: 'ALL', label: 'Все файлы' },
  { key: 'TECH_CARD_SCAN', label: 'Скан ТК' },
  { key: 'APPROVAL_SHEET', label: 'Согласование' },
  { key: 'APPENDIX', label: 'Приложения' },
  { key: 'OTHER', label: 'Прочее' },
];

export const TechCardDocumentsModal: React.FC<TechCardDocumentsModalProps> = ({
  isOpen,
  techCard,
  initialDocType = 'TECH_CARD_SCAN',
  initialFilter = 'ALL',
  canEdit,
  onDocumentsChanged,
  onClose,
}) => {
  const [documents, setDocuments] = useState<TechCardDocumentMeta[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [activeFilter, setActiveFilter] = useState<'ALL' | TechCardDocumentType>(initialFilter);
  const [uploadDocType, setUploadDocType] = useState<TechCardDocumentType>(initialDocType);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadNotes, setUploadNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [selectedDoc, setSelectedDoc] = useState<TechCardDocumentMeta | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [imageFitFull, setImageFitFull] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const previewRequestIdRef = useRef(0);

  const revokeCurrentPreview = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewUrl(null);
  }, []);

  const openDocumentPreview = useCallback(
    async (doc: TechCardDocumentMeta) => {
      const reqId = ++previewRequestIdRef.current;
      setSelectedDoc(doc);
      setPreviewError('');
      setPreviewLoading(true);
      setImageFitFull(false);
      revokeCurrentPreview();
      try {
        const { blob } = await zaychickApi.fetchTechCardDocumentBlob(
          doc.id,
          doc.originalFilename,
          false
        );
        if (previewRequestIdRef.current !== reqId) {
          return;
        }
        const url = URL.createObjectURL(blob);
        previewUrlRef.current = url;
        setPreviewUrl(url);
      } catch (err) {
        if (previewRequestIdRef.current !== reqId) {
          return;
        }
        setPreviewError(
          err instanceof ApiError
            ? err.message
            : 'Не удалось загрузить скан технологической карты для просмотра.'
        );
      } finally {
        if (previewRequestIdRef.current === reqId) {
          setPreviewLoading(false);
        }
      }
    },
    [revokeCurrentPreview]
  );

  const canUploadToServer = Boolean(techCard?.id && isTechCardPersistedUuid(techCard.id));

  useEffect(() => {
    if (!isOpen || !techCard) {
      previewRequestIdRef.current += 1;
      revokeCurrentPreview();
      setSelectedDoc(null);
      return;
    }

    setActiveFilter(initialFilter);
    setUploadDocType(initialDocType);
    const defaultTechTitle = `ТК ${techCard.number}${
      techCard.revision ? ` · ред. ${techCard.revision}` : ''
    }`;
    setUploadTitle(defaultTechTitle);
    setUploadNotes('');
    setSelectedFile(null);
    setErrorMsg('');
    setConfirmDeleteId(null);
    const initialDocs = techCard.documents || [];
    setDocuments(initialDocs);

    if (!techCard.id || !isTechCardPersistedUuid(techCard.id)) {
      return;
    }

    let cancelled = false;
    setIsLoadingList(true);
    zaychickApi
      .listTechCardDocuments(techCard.id)
      .then((rows) => {
        if (cancelled) return;
        setDocuments(rows);
        onDocumentsChanged?.(techCard.id, rows);
        const primaryScan =
          rows.find((d) => d.docType === 'TECH_CARD_SCAN') || rows[0] || null;
        if (primaryScan) {
          void openDocumentPreview(primaryScan);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setErrorMsg(
          err instanceof ApiError
            ? err.message
            : 'Не удалось загрузить список сканов с сервера.'
        );
      })
      .finally(() => {
        if (!cancelled) setIsLoadingList(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    techCard?.id,
    initialDocType,
    initialFilter,
    revokeCurrentPreview,
    openDocumentPreview,
  ]);

  useEffect(() => {
    return () => {
      previewRequestIdRef.current += 1;
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  const handleDownloadDocument = async (doc: TechCardDocumentMeta) => {
    setErrorMsg('');
    try {
      const { blob, filename } = await zaychickApi.fetchTechCardDocumentBlob(
        doc.id,
        doc.originalFilename,
        true
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename || doc.originalFilename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Не удалось скачать файл скана.'
      );
    }
  };

  const handleFileChosen = (file: File | null) => {
    setErrorMsg('');
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const validationErr = validateTechCardScanFileClient(file);
    if (validationErr) {
      setErrorMsg(validationErr);
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!techCard?.id || !isTechCardPersistedUuid(techCard.id)) {
      setErrorMsg('Сохраните технологическую карту на сервере перед загрузкой сканов.');
      return;
    }
    if (!selectedFile) {
      setErrorMsg('Выберите файл скана для загрузки.');
      return;
    }
    const validationErr = validateTechCardScanFileClient(selectedFile);
    if (validationErr) {
      setErrorMsg(validationErr);
      return;
    }

    const fallbackTitle = `ТК ${techCard.number}${
      techCard.revision ? ` · ред. ${techCard.revision}` : ''
    }`;

    setErrorMsg('');
    setIsUploading(true);
    try {
      const created = await zaychickApi.uploadTechCardDocument(techCard.id, {
        file: selectedFile,
        docType: uploadDocType,
        title: uploadTitle.trim() || fallbackTitle,
        notes: uploadNotes,
      });
      const nextDocs = [created, ...documents];
      setDocuments(nextDocs);
      onDocumentsChanged?.(techCard.id, nextDocs);
      setSelectedFile(null);
      setUploadTitle(fallbackTitle);
      setUploadNotes('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      void openDocumentPreview(created);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Не удалось загрузить скан ТК.'
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteDocument = async (doc: TechCardDocumentMeta) => {
    if (!techCard?.id) return;
    setErrorMsg('');
    setDeletingId(doc.id);
    try {
      await zaychickApi.deleteTechCardDocument(doc.id);
      const nextDocs = documents.filter((d) => d.id !== doc.id);
      setDocuments(nextDocs);
      onDocumentsChanged?.(techCard.id, nextDocs);
      setConfirmDeleteId(null);
      if (selectedDoc?.id === doc.id) {
        revokeCurrentPreview();
        setSelectedDoc(null);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Не удалось удалить скан ТК.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  const counts = useMemo(() => {
    const map: Record<'ALL' | TechCardDocumentType, number> = {
      ALL: documents.length,
      TECH_CARD_SCAN: 0,
      APPROVAL_SHEET: 0,
      APPENDIX: 0,
      OTHER: 0,
    };
    for (const d of documents) {
      if (d.docType in map) {
        map[d.docType] += 1;
      } else {
        map.OTHER += 1;
      }
    }
    return map;
  }, [documents]);

  const filteredDocuments = useMemo(() => {
    if (activeFilter === 'ALL') return documents;
    return documents.filter((d) => d.docType === activeFilter);
  }, [documents, activeFilter]);

  if (!isOpen || !techCard) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 zaychick-drawer-wrap"
      role="dialog"
      aria-modal="true"
      aria-label="Сканы технологической карты"
    >
      <div
        className="fixed inset-0 bg-slate-900/55 backdrop-blur-[1px] zaychick-drawer-backdrop"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-6xl h-[90vh] bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col zaychick-drawer-panel">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-[#1e3799] text-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Paperclip className="w-5 h-5 text-sky-300 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold truncate">
                Сканы технологической карты — {techCard.number}
              </h2>
              <p className="text-[11px] text-sky-200 truncate">
                {techCard.title}
                {techCard.revision ? ` · Изм. ${techCard.revision}` : ''} · файлов: {documents.length}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно сканов ТК"
            className="p-1.5 rounded-lg text-sky-100 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          <div className="lg:col-span-5 border-r border-slate-200 flex flex-col min-h-0 bg-slate-50/70">
            {errorMsg && (
              <div className="mx-3 mt-3 p-2.5 rounded-lg bg-rose-50 border border-rose-300 text-rose-800 text-[11px] font-medium flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {canEdit && (
              <div className="p-3 border-b border-slate-200 bg-white">
                {!canUploadToServer ? (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
                    Сохраните технологическую карту на сервере, чтобы прикреплять сканы PDF.
                  </div>
                ) : (
                  <form onSubmit={handleUploadSubmit} className="space-y-2 text-xs">
                    <div className="text-[11px] font-bold text-[#1e3799]">
                      Прикрепить скан ТК или приложение
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] text-slate-600 mb-0.5">
                          Тип файла
                        </label>
                        <select
                          value={uploadDocType}
                          onChange={(e) =>
                            setUploadDocType(e.target.value as TechCardDocumentType)
                          }
                          className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-[11px]"
                        >
                          <option value="TECH_CARD_SCAN">Скан ТК</option>
                          <option value="APPROVAL_SHEET">Лист согласования</option>
                          <option value="APPENDIX">Приложение</option>
                          <option value="OTHER">Прочее</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] text-slate-600 mb-0.5">
                          Наименование
                        </label>
                        <input
                          type="text"
                          value={uploadTitle}
                          onChange={(e) => setUploadTitle(e.target.value)}
                          placeholder="Напр.: Утверждённый скан, ред. 002"
                          className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-[11px]"
                        />
                      </div>
                    </div>

                    <div>
                      <input
                        type="text"
                        value={uploadNotes}
                        onChange={(e) => setUploadNotes(e.target.value)}
                        placeholder="Примечание к документу"
                        className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-[11px]"
                      />
                    </div>

                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDragging(true);
                      }}
                      onDragLeave={() => setIsDragging(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDragging(false);
                        const dropped = e.dataTransfer.files?.[0] || null;
                        handleFileChosen(dropped);
                      }}
                      className={`p-2.5 rounded-lg border border-dashed transition-colors flex flex-wrap items-center justify-between gap-2 ${
                        isDragging
                          ? 'border-[#1e3799] bg-sky-50'
                          : 'border-slate-300 bg-slate-50/70'
                      }`}
                    >
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept={ACCEPTED_SCAN_EXTENSIONS}
                        onChange={(e) => handleFileChosen(e.target.files?.[0] || null)}
                        className="hidden"
                      />
                      <div className="min-w-0 flex-1">
                        {selectedFile ? (
                          <div className="text-[11px] font-semibold text-slate-900 truncate">
                            {selectedFile.name}{' '}
                            <span className="font-mono font-normal text-slate-500">
                              · {formatFileSizeBytes(selectedFile.size)}
                            </span>
                          </div>
                        ) : (
                          <div className="text-[11px] text-slate-500">
                            Перетащите PDF, JPG, PNG или WebP до {MAX_TECH_CARD_SCAN_MB} МБ
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 text-[11px] font-semibold cursor-pointer"
                        >
                          Выбрать файл
                        </button>
                        <button
                          type="submit"
                          disabled={!selectedFile || isUploading}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded bg-[#1e3799] text-white hover:bg-[#15276e] disabled:opacity-50 text-[11px] font-semibold cursor-pointer"
                        >
                          {isUploading ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Upload className="w-3.5 h-3.5" />
                          )}
                          <span>Загрузить</span>
                        </button>
                      </div>
                    </div>
                  </form>
                )}
              </div>
            )}

            <div className="px-3 py-2 border-b border-slate-200 bg-white flex flex-wrap items-center gap-1">
              {FILTER_TABS.map((tab) => {
                const active = activeFilter === tab.key;
                const count = counts[tab.key];
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveFilter(tab.key)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#1e3799] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`px-1 rounded font-mono tabular-nums text-[10px] ${
                        active ? 'bg-white/20 text-white' : 'bg-white text-slate-600'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {isLoadingList ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-[#1e3799]" />
                  <span>Загрузка списка документов...</span>
                </div>
              ) : filteredDocuments.length === 0 ? (
                <div className="py-10 px-4 text-center text-xs text-slate-500 bg-white rounded-lg border border-dashed border-slate-300">
                  Прикреплённых сканов в этой категории пока нет.
                </div>
              ) : (
                filteredDocuments.map((doc) => {
                  const isSelected = selectedDoc?.id === doc.id;
                  const isPdf = isPdfMimeType(doc.mimeType);
                  return (
                    <div
                      key={doc.id}
                      onClick={() => void openDocumentPreview(doc)}
                      className={`p-2.5 rounded-lg border transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-sky-50 border-[#1e3799]'
                          : 'bg-white border-slate-200 hover:border-sky-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          <div
                            className={`mt-0.5 p-1.5 rounded shrink-0 border ${
                              isPdf
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-sky-50 text-[#1e3799] border-sky-200'
                            }`}
                          >
                            {isPdf ? (
                              <FileText className="w-4 h-4" />
                            ) : (
                              <FileImage className="w-4 h-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-[10px] font-semibold text-slate-500 mb-0.5">
                              {TECH_CARD_DOC_TYPE_LABELS[doc.docType] || doc.docType}
                            </div>
                            <div
                              className="text-xs font-semibold text-slate-900 truncate"
                              title={doc.title || doc.originalFilename}
                            >
                              {doc.title || doc.originalFilename}
                            </div>
                            <div className="text-[10px] text-slate-500 font-mono tabular-nums truncate">
                              {doc.originalFilename} · {formatFileSizeBytes(doc.fileSizeBytes)}
                              {doc.createdAt
                                ? ` · ${formatDateDDMMYYYY(doc.createdAt.slice(0, 10))}`
                                : ''}
                            </div>
                            {doc.uploadedByName && (
                              <div className="text-[10px] text-slate-400 truncate">
                                Загрузил: {doc.uploadedByName}
                              </div>
                            )}
                          </div>
                        </div>

                        <div
                          className="flex items-center gap-1 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => void openDocumentPreview(doc)}
                            title="Просмотреть скан"
                            className="p-1 rounded text-slate-500 hover:text-[#1e3799] hover:bg-sky-100 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDownloadDocument(doc)}
                            title="Скачать файл"
                            className="p-1 rounded text-slate-500 hover:text-[#1e3799] hover:bg-sky-100 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          {canEdit &&
                            (confirmDeleteId === doc.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={deletingId === doc.id}
                                  onClick={() => void handleDeleteDocument(doc)}
                                  className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold hover:bg-red-700 cursor-pointer"
                                >
                                  Удалить
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-1 py-0.5 rounded border border-slate-300 text-slate-600 text-[10px] cursor-pointer"
                                >
                                  Нет
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(doc.id)}
                                title="Удалить скан"
                                className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            ))}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col min-h-0 bg-slate-100">
            {selectedDoc ? (
              <>
                <div className="px-4 py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">
                      {selectedDoc.title || selectedDoc.originalFilename}
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono tabular-nums truncate">
                      {TECH_CARD_DOC_TYPE_LABELS[selectedDoc.docType] || selectedDoc.docType} ·{' '}
                      {formatFileSizeBytes(selectedDoc.fileSizeBytes)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isImageMimeType(selectedDoc.mimeType) && previewUrl && (
                      <button
                        type="button"
                        onClick={() => setImageFitFull((v) => !v)}
                        className="px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-[11px] font-semibold cursor-pointer"
                      >
                        {imageFitFull ? 'По размеру окна' : 'Исходный масштаб'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDownloadDocument(selectedDoc)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1e3799] text-white hover:bg-[#15276e] text-[11px] font-semibold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Скачать файл</span>
                    </button>
                  </div>
                </div>

                <div className="flex-1 min-h-0 overflow-auto flex items-center justify-center p-3">
                  {previewLoading ? (
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Loader2 className="w-5 h-5 animate-spin text-[#1e3799]" />
                      <span>Загрузка документа...</span>
                    </div>
                  ) : previewError ? (
                    <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                      {previewError}
                    </div>
                  ) : previewUrl && isPdfMimeType(selectedDoc.mimeType) ? (
                    <iframe
                      title={selectedDoc.originalFilename}
                      src={previewUrl}
                      className="w-full h-full rounded-lg border border-slate-300 bg-white"
                    />
                  ) : previewUrl && isImageMimeType(selectedDoc.mimeType) ? (
                    <img
                      src={previewUrl}
                      alt={selectedDoc.title || selectedDoc.originalFilename}
                      className={
                        imageFitFull
                          ? 'max-w-none rounded shadow-md bg-white'
                          : 'max-w-full max-h-full object-contain rounded shadow-md bg-white'
                      }
                    />
                  ) : (
                    <div className="text-xs text-slate-500">
                      Предпросмотр для этого формата недоступен. Используйте кнопку скачивания.
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-slate-500">
                <Paperclip className="w-10 h-10 text-slate-300 mb-3" />
                <div className="text-sm font-semibold text-slate-700 mb-1">
                  Выберите скан для просмотра
                </div>
                <div className="text-xs max-w-sm">
                  Нажмите на любой прикреплённый файл в списке слева, чтобы открыть PDF или изображение без скачивания.
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
