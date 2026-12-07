import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FileCheck2,
  Loader2,
  Paperclip,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  IncomingControlDocScope,
  IncomingControlDocType,
  IncomingControlDocumentMeta,
} from '../../types/incomingControl';
import { formatApiErrorForUser } from '../../utils/apiErrorTranslator';
import { findMatchingLibraryDocs } from '../../utils/incomingControlDocMatching';

interface ActSignedScanWidgetProps {
  facilityId: string;
  editingActId?: string;
  actNumber: string;
  actDate: string;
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
    actId?: string;
  }) => Promise<IncomingControlDocumentMeta>;
  onPreviewDoc?: (doc: IncomingControlDocumentMeta) => void;
  onError: (msg: string) => void;
}

export const ActSignedScanWidget: React.FC<ActSignedScanWidgetProps> = ({
  facilityId,
  editingActId,
  actNumber,
  actDate,
  libraryDocuments,
  attachedDocs,
  attachedDocIds,
  onAttachLibraryDoc,
  onDetachDoc,
  onUploadLocalFile,
  onPreviewDoc,
  onError,
}) => {
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const attachedSignedDocs = useMemo(
    () => attachedDocs.filter((d) => d.docType === 'SIGNED_ACT'),
    [attachedDocs]
  );

  const matchingLibrarySignedDocs = useMemo(
    () =>
      findMatchingLibraryDocs(libraryDocuments, {
        docNumber: actNumber,
        docDate: actDate,
        docType: 'SIGNED_ACT',
      }).filter((d) => d.docType === 'SIGNED_ACT'),
    [actDate, actNumber, libraryDocuments]
  );

  const unattachedMatch = useMemo(
    () =>
      matchingLibrarySignedDocs.find((d) => !attachedDocIds.includes(d.id)) || null,
    [attachedDocIds, matchingLibrarySignedDocs]
  );

  const handleUploadSignedAct = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !facilityId) return;
    const trimmedNumber = actNumber.trim();
    const title = trimmedNumber
      ? `Акт входного контроля № ${trimmedNumber}`
      : 'Акт входного контроля';

    setUploading(true);
    try {
      const uploaded = await onUploadLocalFile({
        file,
        facilityId,
        scope: 'LIBRARY',
        docType: 'SIGNED_ACT',
        docNumber: trimmedNumber || undefined,
        docDate: actDate || undefined,
        title,
        actId: editingActId,
      });
      onAttachLibraryDoc(uploaded.id);
    } catch (err) {
      onError(formatApiErrorForUser(err, 'Не удалось загрузить скан подписанного акта.'));
    } finally {
      setUploading(false);
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#e8f1fc] text-[#1e3799] flex items-center justify-center shrink-0">
            <FileCheck2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
              Скан подписанного акта ВК
            </h4>
            <p className="text-[11px] text-slate-500 truncate mt-0.5">
              {actNumber.trim()
                ? `Реквизиты при загрузке: № ${actNumber.trim()}${actDate ? ` от ${actDate}` : ''}`
                : 'Укажите номер и дату акта для автозаполнения реквизитов скана'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {unattachedMatch && (
            <div className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-[11px] font-medium text-emerald-800">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Скан есть в библиотеке</span>
              {onPreviewDoc && (
                <button
                  type="button"
                  onClick={() => onPreviewDoc(unattachedMatch)}
                  className="ml-1 inline-flex items-center gap-0.5 text-emerald-700 hover:underline cursor-pointer"
                >
                  <Eye className="w-3 h-3" />
                  <span>Открыть</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onAttachLibraryDoc(unattachedMatch.id)}
                className="ml-1 rounded bg-emerald-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-emerald-700 cursor-pointer"
              >
                Прикрепить
              </button>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => void handleUploadSignedAct(e)}
          />
          <button
            type="button"
            disabled={uploading || !facilityId}
            onClick={() => fileInputRef.current?.click()}
            className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-[#1e3799] hover:bg-blue-100 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {uploading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Upload className="w-3.5 h-3.5" />
            )}
            <span>Загрузить скан подписанного акта</span>
          </button>
        </div>
      </div>

      {attachedSignedDocs.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {attachedSignedDocs.map((doc) => (
            <div
              key={doc.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/40 px-3 py-2"
            >
              <div className="min-w-0 flex items-center gap-2">
                <Paperclip className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-800 truncate">
                    {doc.title || doc.originalFilename}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {doc.docNumber ? `№ ${doc.docNumber}` : doc.originalFilename}
                    {doc.docDate ? ` · ${doc.docDate}` : ''}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {onPreviewDoc && (
                  <button
                    type="button"
                    onClick={() => onPreviewDoc(doc)}
                    className="p-1.5 rounded-md text-slate-500 hover:text-[#1e3799] hover:bg-sky-50 cursor-pointer"
                    title="Открыть скан"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onDetachDoc(doc.id)}
                  className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                  title="Открепить скан"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
