import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FileText,
  Loader2,
  Paperclip,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  IC_DOC_TYPE_LABELS,
  type IncomingControlDocScope,
  type IncomingControlDocType,
  type IncomingControlDocumentMeta,
  type SupportingDocEntry,
} from '../../types/incomingControl';
import {
  findMatchingLibraryDocs,
  inferSupportingDocType,
} from '../../utils/incomingControlDocMatching';

interface ActDocumentationSectionProps {
  supportingDocs: SupportingDocEntry[];
  onChangeSupportingDocs: (docs: SupportingDocEntry[]) => void;
  facilityId: string;
  actNumber: string;
  actDate: string;
  productName: string;
  libraryDocuments: IncomingControlDocumentMeta[];
  attachedDocs: IncomingControlDocumentMeta[];
  attachedDocIds: string[];
  onAttachLibraryDoc: (docId: string) => void;
  onDetachDoc: (docId: string) => void;
  onUploadLocalFile: (params: {
    file: File;
    facilityId: string;
    scope: IncomingControlDocScope;
    docType: IncomingControlDocType;
    docNumber?: string;
    docDate?: string;
    issuer?: string;
    title?: string;
  }) => Promise<IncomingControlDocumentMeta>;
  onPreviewDoc?: (doc: IncomingControlDocumentMeta) => void;
  onError: (msg: string) => void;
}

export const ActDocumentationSection: React.FC<ActDocumentationSectionProps> = ({
  supportingDocs,
  onChangeSupportingDocs,
  facilityId,
  actNumber,
  actDate,
  productName,
  libraryDocuments,
  attachedDocs,
  attachedDocIds,
  onAttachLibraryDoc,
  onDetachDoc,
  onUploadLocalFile,
  onPreviewDoc,
  onError,
}) => {
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadingRowId, setUploadingRowId] = useState<string | null>(null);
  const [uploadDocType, setUploadDocType] = useState<IncomingControlDocType>('LETTER');
  const [uploadDocNumber, setUploadDocNumber] = useState('');
  const [uploadDocTitle, setUploadDocTitle] = useState('');
  const [selectedLibraryId, setSelectedLibraryId] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const rowFileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const handleAddSupportingDoc = () => {
    onChangeSupportingDocs([
      ...supportingDocs,
      {
        id: `sdoc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: '',
        number: '',
        date: '',
      },
    ]);
  };

  const handleUpdateSupportingDoc = (id: string, patch: Partial<SupportingDocEntry>) => {
    onChangeSupportingDocs(
      supportingDocs.map((d) => (d.id === id ? { ...d, ...patch } : d))
    );
  };

  const handleRemoveSupportingDoc = (id: string) => {
    onChangeSupportingDocs(supportingDocs.filter((d) => d.id !== id));
  };

  const handleRowUploadChange = async (
    doc: SupportingDocEntry,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !facilityId) return;
    setUploadingRowId(doc.id);
    try {
      const inferredType = inferSupportingDocType(doc.title);
      const docNumber = doc.number.trim() || undefined;
      const title =
        doc.title.trim() ||
        (docNumber ? `${IC_DOC_TYPE_LABELS[inferredType]} № ${docNumber}` : file.name);
      const uploaded = await onUploadLocalFile({
        file,
        facilityId,
        scope: 'LIBRARY',
        docType: inferredType,
        docNumber,
        docDate: doc.date || undefined,
        title,
      });
      onAttachLibraryDoc(uploaded.id);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка загрузки скана документа');
    } finally {
      setUploadingRowId(null);
    }
  };

  const handleUploadChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !facilityId) return;
    setUploadingFile(true);
    try {
      const singleSupp = supportingDocs.length === 1 ? supportingDocs[0] : null;
      const defaultNumber =
        uploadDocType === 'SIGNED_ACT'
          ? actNumber.trim()
          : singleSupp?.number.trim() || '';
      const defaultDate =
        uploadDocType === 'SIGNED_ACT' ? actDate : singleSupp?.date || undefined;
      const defaultTitle =
        uploadDocType === 'SIGNED_ACT'
          ? actNumber.trim()
            ? `Акт входного контроля № ${actNumber.trim()}`
            : 'Акт входного контроля'
          : singleSupp?.title.trim() ||
            (productName.trim()
              ? `${IC_DOC_TYPE_LABELS[uploadDocType]} · ${productName.trim()}`
              : file.name);

      const finalNumber = uploadDocNumber.trim() || defaultNumber || undefined;
      const finalTitle = uploadDocTitle.trim() || defaultTitle;

      const uploaded = await onUploadLocalFile({
        file,
        facilityId,
        scope: 'LIBRARY',
        docType: uploadDocType,
        docNumber: finalNumber,
        docDate: defaultDate,
        title: finalTitle,
      });
      onAttachLibraryDoc(uploaded.id);
      setUploadDocNumber('');
      setUploadDocTitle('');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка загрузки файла');
    } finally {
      setUploadingFile(false);
    }
  };

  const availableLibraryDocs = libraryDocuments.filter(
    (d) => d.scope === 'LIBRARY' && !attachedDocIds.includes(d.id)
  );

  return (
    <section className="space-y-3 border-t border-slate-200 pt-4">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
          Документация
        </h4>
        <button
          type="button"
          onClick={handleAddSupportingDoc}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Добавить документ
        </button>
      </div>

      {/* Сопроводительные документы с автоматической проверкой и загрузкой сканов по реквизитам */}
      {supportingDocs.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-3 py-2.5 text-xs text-slate-500">
          Сопроводительные письма, разрешения и дополнительные документы не добавлены.
        </div>
      ) : (
        <div className="space-y-2">
          {supportingDocs.map((doc) => {
            const inferredType = inferSupportingDocType(doc.title);
            const matches = findMatchingLibraryDocs(libraryDocuments, {
              docNumber: doc.number,
              docDate: doc.date,
              docType: inferredType,
            });
            const attachedMatch =
              matches.find((m) => attachedDocIds.includes(m.id)) || null;
            const unattachedMatch =
              matches.find((m) => !attachedDocIds.includes(m.id)) || null;
            const isUploadingRow = uploadingRowId === doc.id;

            return (
              <div
                key={doc.id}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 space-y-2"
              >
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
                  <div className="md:col-span-6">
                    <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                      Наименование документа
                    </label>
                    <input
                      type="text"
                      value={doc.title}
                      onChange={(e) =>
                        handleUpdateSupportingDoc(doc.id, { title: e.target.value })
                      }
                      placeholder="Например: Письмо о согласовании замены материала"
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                      Номер
                    </label>
                    <input
                      type="text"
                      value={doc.number}
                      onChange={(e) =>
                        handleUpdateSupportingDoc(doc.id, { number: e.target.value })
                      }
                      placeholder="№ документа"
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                      Дата
                    </label>
                    <input
                      type="date"
                      value={doc.date || ''}
                      onChange={(e) =>
                        handleUpdateSupportingDoc(doc.id, { date: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800 tabular-nums"
                    />
                  </div>
                  <div className="md:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleRemoveSupportingDoc(doc.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                      title="Удалить документ"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200/80 bg-white px-2.5 py-1.5">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <Paperclip className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    {attachedMatch ? (
                      <>
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Скан прикреплён</span>
                        </span>
                        <span className="text-[11px] text-slate-600 truncate max-w-[220px]">
                          {attachedMatch.title || attachedMatch.originalFilename}
                        </span>
                        {onPreviewDoc && (
                          <button
                            type="button"
                            onClick={() => onPreviewDoc(attachedMatch)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Открыть</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDetachDoc(attachedMatch.id)}
                          className="rounded border border-slate-200 px-2 py-0.5 text-[11px] text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          Открепить
                        </button>
                      </>
                    ) : unattachedMatch ? (
                      <>
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Скан есть в библиотеке</span>
                        </span>
                        {onPreviewDoc && (
                          <button
                            type="button"
                            onClick={() => onPreviewDoc(unattachedMatch)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Открыть</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onAttachLibraryDoc(unattachedMatch.id)}
                          className="rounded bg-emerald-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                        >
                          Прикрепить
                        </button>
                      </>
                    ) : (
                      <span className="text-[11px] text-slate-500">
                        {IC_DOC_TYPE_LABELS[inferredType]}
                        {doc.number.trim() ? ` · № ${doc.number.trim()}` : ''}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      ref={(el) => {
                        rowFileInputRefs.current[doc.id] = el;
                      }}
                      type="file"
                      accept=".pdf,image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => void handleRowUploadChange(doc, e)}
                    />
                    <button
                      type="button"
                      disabled={isUploadingRow || !facilityId}
                      onClick={() => rowFileInputRefs.current[doc.id]?.click()}
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-50 cursor-pointer"
                    >
                      {isUploadingRow ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Upload className="w-3 h-3" />
                      )}
                      <span>Загрузить скан</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Общая панель прикрепления из библиотеки или быстрой загрузки прочих документов */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
            <Paperclip className="w-3.5 h-3.5 text-slate-500" />
            <span>Прикреплённые сканы</span>
            <span className="text-slate-400 tabular-nums">· {attachedDocs.length}</span>
          </div>

          {availableLibraryDocs.length > 0 && (
            <select
              value={selectedLibraryId}
              onChange={(e) => {
                const id = e.target.value;
                if (id) {
                  onAttachLibraryDoc(id);
                  setSelectedLibraryId('');
                }
              }}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 max-w-[300px]"
            >
              <option value="">Прикрепить из библиотеки объекта...</option>
              {availableLibraryDocs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title || d.originalFilename}
                  {d.docNumber ? ` · № ${d.docNumber}` : ''}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
          <div className="sm:col-span-4">
            <select
              value={uploadDocType}
              onChange={(e) => setUploadDocType(e.target.value as IncomingControlDocType)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            >
              {(Object.keys(IC_DOC_TYPE_LABELS) as IncomingControlDocType[]).map((k) => (
                <option key={k} value={k}>
                  {IC_DOC_TYPE_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <input
              type="text"
              value={uploadDocNumber}
              onChange={(e) => setUploadDocNumber(e.target.value)}
              placeholder={
                uploadDocType === 'SIGNED_ACT' && actNumber.trim()
                  ? `№ ${actNumber.trim()}`
                  : '№ документа'
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
            />
          </div>
          <div className="sm:col-span-3">
            <input
              type="text"
              value={uploadDocTitle}
              onChange={(e) => setUploadDocTitle(e.target.value)}
              placeholder="Наименование файла"
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
            />
          </div>
          <div className="sm:col-span-2 flex justify-end">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => void handleUploadChange(e)}
            />
            <button
              type="button"
              disabled={uploadingFile || !facilityId}
              onClick={() => fileInputRef.current?.click()}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {uploadingFile ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              <span>Загрузить</span>
            </button>
          </div>
        </div>

        {attachedDocs.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {attachedDocs.map((doc) => (
              <div
                key={doc.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2"
              >
                <div className="min-w-0 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-800 truncate">
                      {doc.title || doc.originalFilename}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {IC_DOC_TYPE_LABELS[doc.docType]}
                      {doc.docNumber ? ` · № ${doc.docNumber}` : ''}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {onPreviewDoc && (
                    <button
                      type="button"
                      onClick={() => onPreviewDoc(doc)}
                      className="p-1 rounded text-slate-500 hover:text-[#1e3799] hover:bg-sky-50 cursor-pointer"
                      title="Открыть скан"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDetachDoc(doc.id)}
                    className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    title="Открепить скан"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
