import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  Eye,
  FilePlus2,
  Loader2,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { laboratoryApi } from '../../../api/laboratoryApi';
import type { LabDocumentMeta, LabDocumentType } from '../../../types/laboratory';
import type { LabConclusionMethodKey } from '../../../types/welding';
import { CANONICAL_LAB_METHODS } from '../../../utils/laboratoryLogic';
import type { UploadLabDocParams } from '../hooks/useLabDocumentsState';
import { LAB_DOC_TYPE_LABELS, LabDocPreviewModal } from './LabDocPreviewModal';

interface LabLibraryTabProps {
  facilityId: string;
  documents: LabDocumentMeta[];
  loadingDocs: boolean;
  availableRdCodes: { code: string; title: string }[];
  canEdit: boolean;
  onUploadDocument: (params: UploadLabDocParams) => Promise<LabDocumentMeta>;
  onDeleteDocument: (docId: string) => Promise<void>;
  onBanner: (type: 'success' | 'error', message: string) => void;
}

function formatSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} МБ`;
}

export const LabLibraryTab: React.FC<LabLibraryTabProps> = ({
  facilityId,
  documents,
  loadingDocs,
  availableRdCodes,
  canEdit,
  onUploadDocument,
  onDeleteDocument,
  onBanner,
}) => {
  const [typeFilter, setTypeFilter] = useState<'ALL' | LabDocumentType>('ALL');
  const [methodFilter, setMethodFilter] = useState<'ALL' | LabConclusionMethodKey>('ALL');
  const [rdFilter, setRdFilter] = useState<string>('ALL');
  const [localSearch, setLocalSearch] = useState('');

  // Загрузка нового файла в библиотеку
  const [showUploadBox, setShowUploadBox] = useState(false);
  const [docType, setDocType] = useState<LabDocumentType>('CONCLUSION_SCAN');
  const [docNumber, setDocNumber] = useState('');
  const [docDate, setDocDate] = useState(new Date().toISOString().slice(0, 10));
  const [method, setMethod] = useState<LabConclusionMethodKey | ''>('РК');
  const [jointMarking, setJointMarking] = useState('');
  const [rdCode, setRdCode] = useState('');
  const [title, setTitle] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [previewDocId, setPreviewDocId] = useState<string | null>(null);

  const filteredDocs = useMemo(() => {
    const q = localSearch.trim().toLowerCase();
    return documents.filter((d) => {
      if (typeFilter !== 'ALL' && d.docType !== typeFilter) return false;
      if (methodFilter !== 'ALL' && d.method !== methodFilter) return false;
      if (rdFilter !== 'ALL' && d.rdCode !== rdFilter) return false;
      if (!q) return true;
      return (
        (d.docNumber || '').toLowerCase().includes(q) ||
        (d.title || '').toLowerCase().includes(q) ||
        (d.jointMarking || '').toLowerCase().includes(q) ||
        d.originalFilename.toLowerCase().includes(q)
      );
    });
  }, [documents, localSearch, methodFilter, rdFilter, typeFilter]);

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !facilityId) return;
    setUploading(true);
    try {
      await onUploadDocument({
        file,
        facilityId,
        scope: 'LIBRARY',
        docType,
        docNumber: docNumber.trim() || undefined,
        docDate: docDate || undefined,
        method: method || undefined,
        jointMarking: jointMarking.trim() || undefined,
        rdCode: rdCode.trim() || undefined,
        title: title.trim() || file.name,
      });
      setDocNumber('');
      setJointMarking('');
      setTitle('');
      setShowUploadBox(false);
      onBanner('success', `Файл «${file.name}» добавлен в Библиотеку ЛНК.`);
    } catch (err) {
      onBanner('error', err instanceof Error ? err.message : 'Ошибка загрузки документа в Библиотеку ЛНК.');
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (doc: LabDocumentMeta) => {
    try {
      if (doc.localDataUrl) {
        const a = document.createElement('a');
        a.href = doc.localDataUrl;
        a.download = doc.originalFilename || 'document';
        a.click();
        return;
      }
      const { blob } = await laboratoryApi.fetchDocumentBlob(doc.id, true);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.originalFilename || 'document';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      onBanner('error', err instanceof Error ? err.message : 'Не удалось скачать документ');
    }
  };

  return (
    <div className="space-y-3">
      {/* Фильтры Библиотеки ЛНК */}
      <div className="bg-white rounded-xl border border-slate-200 px-3 py-2.5 shadow-2xs flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'ALL' | LabDocumentType)}
            aria-label="Тип документа"
            className="h-8 px-2.5 rounded-lg border border-slate-300 bg-slate-50 font-medium"
          >
            <option value="ALL">Все типы документов</option>
            {(Object.keys(LAB_DOC_TYPE_LABELS) as LabDocumentType[]).map((t) => (
              <option key={t} value={t}>
                {LAB_DOC_TYPE_LABELS[t]}
              </option>
            ))}
          </select>

          <select
            value={methodFilter}
            onChange={(e) =>
              setMethodFilter(e.target.value as 'ALL' | LabConclusionMethodKey)
            }
            aria-label="Метод НК"
            className="h-8 px-2.5 rounded-lg border border-slate-300 bg-slate-50 font-mono font-medium"
          >
            <option value="ALL">Все методы НК</option>
            {CANONICAL_LAB_METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <select
            value={rdFilter}
            onChange={(e) => setRdFilter(e.target.value)}
            aria-label="Шифр РД"
            className="h-8 px-2.5 rounded-lg border border-slate-300 bg-slate-50 font-mono"
          >
            <option value="ALL">Все шифры РД</option>
            {availableRdCodes.map((r) => (
              <option key={r.code} value={r.code}>
                {r.code}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="№ заключения, маркировка, файл..."
              className="h-8 pl-8 pr-3 rounded-lg border border-slate-300 bg-white w-56"
            />
          </div>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={() => setShowUploadBox((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1e3799] hover:bg-[#15276e] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>{showUploadBox ? 'Скрыть форму' : 'Загрузить скан или архив'}</span>
          </button>
        )}
      </div>

      {/* Панель загрузки в Библиотеку */}
      {canEdit && showUploadBox && (
        <div className="bg-[#f4f8fe] rounded-xl border border-sky-200 p-4 space-y-3 text-xs">
          <div className="font-bold text-[#1e3799]">
            Загрузка документа в общую библиотеку ЛНК
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Тип документа</label>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value as LabDocumentType)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
              >
                {(Object.keys(LAB_DOC_TYPE_LABELS) as LabDocumentType[]).map((t) => (
                  <option key={t} value={t}>
                    {LAB_DOC_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Метод НК</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as LabConclusionMethodKey | '')}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
              >
                <option value="">Без метода</option>
                {CANONICAL_LAB_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">№ документа</label>
              <input
                type="text"
                value={docNumber}
                onChange={(e) => setDocNumber(e.target.value)}
                placeholder="РК-01-101-Л-1-010"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Дата документа</label>
              <input
                type="date"
                value={docDate}
                onChange={(e) => setDocDate(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Шифр РД</label>
              <input
                type="text"
                value={rdCode}
                onChange={(e) => setRdCode(e.target.value)}
                placeholder="РД-01"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Маркировка стыка</label>
              <input
                type="text"
                value={jointMarking}
                onChange={(e) => setJointMarking(e.target.value)}
                placeholder="01-101-Л-1-010"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Наименование</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Краткое описание файла"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
              />
            </div>

            <div className="sm:col-span-2 flex items-end">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,image/jpeg,image/png,image/webp,.dcm,.diconde,.zip,.rar,.7z,.utd,.raw"
                className="hidden"
                onChange={(e) => void handleFilePicked(e)}
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1e3799] hover:bg-[#15276e] disabled:bg-slate-300 text-white font-bold cursor-pointer"
              >
                {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                <span>Выбрать и загрузить файл</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Таблица документов библиотеки */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        {loadingDocs ? (
          <div className="p-8 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-[#1e3799]" />
            <span>Загрузка библиотеки документов ЛНК…</span>
          </div>
        ) : filteredDocs.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            В Библиотеке ЛНК пока нет загруженных сканов заключений, журналов Д.2 или цифровых исходников.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#1e3799] text-white font-semibold">
                  <th className="py-2.5 px-3 border-r border-white/15">Тип документа</th>
                  <th className="py-2.5 px-3 border-r border-white/15">Метод / № / Дата</th>
                  <th className="py-2.5 px-3 border-r border-white/15">Маркировка / Шифр РД</th>
                  <th className="py-2.5 px-3 border-r border-white/15">Файл и размер</th>
                  <th className="py-2.5 px-3 border-r border-white/15">Привязки</th>
                  <th className="py-2.5 px-3 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredDocs.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-medium text-slate-800">
                      {LAB_DOC_TYPE_LABELS[doc.docType] || doc.docType}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums">
                      <span className="font-bold text-[#1e3799]">
                        {doc.method ? `${doc.method} · ` : ''}
                        {doc.docNumber ? `№ ${doc.docNumber}` : 'без №'}
                      </span>
                      {doc.docDate && <span className="text-slate-500 ml-1.5">{doc.docDate}</span>}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-700">
                      {[doc.jointMarking, doc.rdCode].filter(Boolean).join(' · ') || '—'}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-slate-900 truncate max-w-xs">
                        {doc.title || doc.originalFilename}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {doc.originalFilename} · {formatSize(doc.fileSizeBytes)}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600">
                      {doc.linkedConclusionsCount > 0
                        ? `Заключений: ${doc.linkedConclusionsCount}`
                        : 'Не привязан'}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setPreviewDocId(doc.id)}
                        title="Просмотреть"
                        className="p-1.5 rounded text-slate-600 hover:text-[#1e3799] hover:bg-slate-100 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDownload(doc)}
                        title="Скачать"
                        className="p-1.5 rounded text-slate-600 hover:text-[#1e3799] hover:bg-slate-100 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => {
                            void onDeleteDocument(doc.id).then(() =>
                              onBanner('success', `Файл «${doc.originalFilename}» удалён.`)
                            );
                          }}
                          title="Удалить"
                          className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <LabDocPreviewModal
        isOpen={Boolean(previewDocId)}
        onClose={() => setPreviewDocId(null)}
        documents={filteredDocs}
        initialDocId={previewDocId || undefined}
        title="Библиотека документов ЛНК"
      />
    </div>
  );
};
