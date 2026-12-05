import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FileArchive,
  FileCheck2,
  Loader2,
  Paperclip,
  Trash2,
  Upload,
} from 'lucide-react';
import type { LabDocLinkRole, LabDocumentMeta } from '../../../types/laboratory';
import type { LabConclusionMethodKey } from '../../../types/welding';
import { findMatchingLabDocs } from '../../../utils/laboratoryLogic';
import type { UploadLabDocParams } from '../hooks/useLabDocumentsState';

interface LabConclusionScanWidgetProps {
  facilityId: string;
  conclusionId?: string;
  reportNumber: string;
  reportDate: string;
  method: LabConclusionMethodKey;
  jointMarking: string;
  rdCode: string;
  libraryDocs: LabDocumentMeta[];
  attachedDocs: Array<{ doc: LabDocumentMeta; role: LabDocLinkRole }>;
  canEdit: boolean;
  onAttachDoc: (doc: LabDocumentMeta, role: LabDocLinkRole) => void;
  onDetachDoc: (docId: string) => void;
  onUploadDoc: (params: UploadLabDocParams) => Promise<LabDocumentMeta>;
  onPreviewDoc: (doc: LabDocumentMeta) => void;
  onError: (msg: string) => void;
}

export const LabConclusionScanWidget: React.FC<LabConclusionScanWidgetProps> = ({
  facilityId,
  conclusionId,
  reportNumber,
  reportDate,
  method,
  jointMarking,
  rdCode,
  libraryDocs,
  attachedDocs,
  canEdit,
  onAttachDoc,
  onDetachDoc,
  onUploadDoc,
  onPreviewDoc,
  onError,
}) => {
  const [uploadingRole, setUploadingRole] = useState<'SCAN' | 'RAW' | null>(null);
  const scanInputRef = useRef<HTMLInputElement | null>(null);
  const rawInputRef = useRef<HTMLInputElement | null>(null);

  const attachedIds = useMemo(
    () => new Set(attachedDocs.map((a) => a.doc.id)),
    [attachedDocs]
  );

  const matchedLibraryScan = useMemo(() => {
    const matches = findMatchingLabDocs(libraryDocs, {
      docNumber: reportNumber,
      docDate: reportDate,
      method,
      docType: 'CONCLUSION_SCAN',
    });
    return matches.find((m) => !attachedIds.has(m.doc.id))?.doc || null;
  }, [attachedIds, libraryDocs, method, reportDate, reportNumber]);

  const handleUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'SCAN' | 'RAW'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !facilityId) return;

    const cleanNum = reportNumber.trim();
    const docType = kind === 'SCAN' ? 'CONCLUSION_SCAN' : 'RAW_NDT_ARCHIVE';
    const linkRole: LabDocLinkRole = kind === 'SCAN' ? 'SIGNED_SCAN' : 'RAW_FILE';
    const title =
      kind === 'SCAN'
        ? `Заключение ${method}${cleanNum ? ` № ${cleanNum}` : ''}`
        : `Цифровой исходник ${method}${cleanNum ? ` № ${cleanNum}` : ''}`;

    setUploadingRole(kind);
    try {
      const uploaded = await onUploadDoc({
        file,
        facilityId,
        scope: 'LIBRARY',
        docType,
        docNumber: cleanNum || undefined,
        docDate: reportDate || undefined,
        method,
        jointMarking: jointMarking || undefined,
        rdCode: rdCode || undefined,
        title,
        conclusionId,
        linkRole,
      });
      onAttachDoc(uploaded, linkRole);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка загрузки файла в библиотеку ЛНК');
    } finally {
      setUploadingRole(null);
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <FileCheck2 className="w-4 h-4 text-[#1e3799] shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-800">
              Скан подписанного заключения и цифровые исходники
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              {reportNumber.trim()
                ? `Автопривязка к библиотеке: ${method} · № ${reportNumber.trim()}${
                    reportDate ? ` от ${reportDate}` : ''
                  }`
                : 'Укажите номер заключения для автоподбора скана из Библиотеки ЛНК'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {matchedLibraryScan && canEdit && (
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-900">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Найден скан в Библиотеке</span>
              <button
                type="button"
                onClick={() => onPreviewDoc(matchedLibraryScan)}
                className="text-emerald-700 hover:underline cursor-pointer"
              >
                Открыть
              </button>
              <button
                type="button"
                onClick={() => onAttachDoc(matchedLibraryScan, 'SIGNED_SCAN')}
                className="rounded bg-emerald-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-emerald-700 cursor-pointer"
              >
                Прикрепить
              </button>
            </div>
          )}

          {canEdit && (
            <>
              <input
                ref={scanInputRef}
                type="file"
                accept=".pdf,image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => void handleUpload(e, 'SCAN')}
              />
              <button
                type="button"
                disabled={uploadingRole !== null}
                onClick={() => scanInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[11px] font-semibold text-[#1e3799] hover:bg-blue-100 cursor-pointer whitespace-nowrap"
              >
                {uploadingRole === 'SCAN' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>Загрузить скан Г</span>
              </button>

              <input
                ref={rawInputRef}
                type="file"
                accept=".dcm,.diconde,.zip,.rar,.7z,.utd,.raw,.pdf,image/jpeg,image/png"
                className="hidden"
                onChange={(e) => void handleUpload(e, 'RAW')}
              />
              <button
                type="button"
                disabled={uploadingRole !== null}
                onClick={() => rawInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                {uploadingRole === 'RAW' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileArchive className="w-3.5 h-3.5" />
                )}
                <span>Загрузить исходник НК</span>
              </button>
            </>
          )}
        </div>
      </div>

      {attachedDocs.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {attachedDocs.map(({ doc, role }) => (
            <div
              key={`${doc.id}-${role}`}
              className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5"
            >
              <div className="min-w-0 flex items-center gap-2">
                <Paperclip className="w-3.5 h-3.5 text-[#1e3799] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-800 truncate">
                    {doc.title || doc.originalFilename}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {role === 'RAW_FILE'
                      ? 'Цифровой исходник'
                      : role === 'DEFECT_SKETCH'
                      ? 'Фото эскиза'
                      : 'Скан заключения'}
                    {doc.docNumber ? ` · № ${doc.docNumber}` : ''}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onPreviewDoc(doc)}
                  className="p-1 rounded text-slate-500 hover:text-[#1e3799] hover:bg-white cursor-pointer"
                  title="Открыть файл"
                >
                  <Eye className="w-3.5 h-3.5" />
                </button>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => onDetachDoc(doc.id)}
                    className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    title="Открепить"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
