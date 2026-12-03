import React, { useRef, useState } from 'react';
import { FileText, Loader2, Paperclip, Plus, Trash2, Upload } from 'lucide-react';
import {
  IC_DOC_TYPE_LABELS,
  type IncomingControlDocScope,
  type IncomingControlDocType,
  type IncomingControlDocumentMeta,
  type SupportingDocEntry,
} from '../../types/incomingControl';

interface ActDocumentationSectionProps {
  supportingDocs: SupportingDocEntry[];
  onChangeSupportingDocs: (docs: SupportingDocEntry[]) => void;
  facilityId: string;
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
    title?: string;
  }) => Promise<IncomingControlDocumentMeta>;
  onError: (msg: string) => void;
}

export const ActDocumentationSection: React.FC<ActDocumentationSectionProps> = ({
  supportingDocs,
  onChangeSupportingDocs,
  facilityId,
  libraryDocuments,
  attachedDocs,
  attachedDocIds,
  onAttachLibraryDoc,
  onDetachDoc,
  onUploadLocalFile,
  onError,
}) => {
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadDocType, setUploadDocType] = useState<IncomingControlDocType>('FACTORY_CERT');
  const [selectedLibraryId, setSelectedLibraryId] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  const handleUploadChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !facilityId) return;
    setUploadingFile(true);
    try {
      const uploaded = await onUploadLocalFile({
        file,
        facilityId,
        scope: 'ACT_LOCAL',
        docType: uploadDocType,
        title: file.name,
      });
      onAttachLibraryDoc(uploaded.id);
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
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          Добавить документ
        </button>
      </div>

      {/* Supporting documents list: letters, permits, protocols */}
      {supportingDocs.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-3 py-2.5 text-xs text-slate-500">
          Сопроводительные письма, разрешения и дополнительные документы не добавлены.
        </div>
      ) : (
        <div className="space-y-2">
          {supportingDocs.map((doc) => (
            <div
              key={doc.id}
              className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end rounded-lg border border-slate-200 bg-slate-50/70 p-2.5"
            >
              <div className="md:col-span-6">
                <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                  Наименование документа
                </label>
                <input
                  type="text"
                  value={doc.title}
                  onChange={(e) => handleUpdateSupportingDoc(doc.id, { title: e.target.value })}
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
                  onChange={(e) => handleUpdateSupportingDoc(doc.id, { number: e.target.value })}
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
                  onChange={(e) => handleUpdateSupportingDoc(doc.id, { date: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800 tabular-nums"
                />
              </div>
              <div className="md:col-span-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => handleRemoveSupportingDoc(doc.id)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                  title="Удалить документ"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Scan attachment bar inside the same Документация block */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
            <Paperclip className="w-3.5 h-3.5 text-slate-500" />
            Прикреплённые сканы
            <span className="text-slate-400 tabular-nums">· {attachedDocs.length}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 max-w-[260px]"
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

            <select
              value={uploadDocType}
              onChange={(e) => setUploadDocType(e.target.value as IncomingControlDocType)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            >
              {(Object.keys(IC_DOC_TYPE_LABELS) as IncomingControlDocType[]).map((k) => (
                <option key={k} value={k}>
                  {IC_DOC_TYPE_LABELS[k]}
                </option>
              ))}
            </select>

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
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-50 transition-colors"
            >
              {uploadingFile ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              Загрузить скан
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
                <button
                  type="button"
                  onClick={() => onDetachDoc(doc.id)}
                  className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0"
                  title="Открепить скан"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
