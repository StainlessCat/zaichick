import React, { useMemo, useRef, useState } from 'react';
import { Eye, FilePlus2, Search, Trash2, Upload } from 'lucide-react';
import {
  IC_DOC_TYPE_LABELS,
  type IncomingControlDocType,
  type IncomingControlDocumentMeta,
} from '../../types/incomingControl';
import type { FacilityObject } from '../../types/welding';

interface IncomingControlLibraryTabProps {
  documents: IncomingControlDocumentMeta[];
  facilities: FacilityObject[];
  selectedFacilityId: string;
  canManage: boolean;
  onUpload: (params: {
    file: File;
    facilityId: string;
    scope: 'LIBRARY';
    docType: IncomingControlDocType;
    docNumber?: string;
    docDate?: string;
    issuer?: string;
    title?: string;
    notes?: string;
  }) => Promise<IncomingControlDocumentMeta>;
  onPreview: (doc: IncomingControlDocumentMeta) => void;
  onDelete: (doc: IncomingControlDocumentMeta) => Promise<void> | void;
}

const LIBRARY_DOC_TYPES: IncomingControlDocType[] = [
  'FACTORY_CERT',
  'NAKS_CERT',
  'LETTER',
  'STS_ACT',
  'SPEC_EXCERPT',
  'SIGNED_ACT',
  'OTHER',
];

function formatSize(bytes: number): string {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} МБ`;
}

export const IncomingControlLibraryTab: React.FC<IncomingControlLibraryTabProps> = ({
  documents,
  facilities,
  selectedFacilityId,
  canManage,
  onUpload,
  onPreview,
  onDelete,
}) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [showUploadForm, setShowUploadForm] = useState(false);

  const [uploadFacilityId, setUploadFacilityId] = useState(
    selectedFacilityId !== 'ALL' ? selectedFacilityId : facilities[0]?.id || ''
  );
  const [docType, setDocType] = useState<IncomingControlDocType>('FACTORY_CERT');
  const [docNumber, setDocNumber] = useState('');
  const [docDate, setDocDate] = useState('');
  const [issuer, setIssuer] = useState('');
  const [title, setTitle] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const facilityMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of facilities) map.set(f.id, f.shortName || f.name);
    return map;
  }, [facilities]);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((doc) => {
      if (selectedFacilityId !== 'ALL' && doc.facilityId !== selectedFacilityId) return false;
      if (typeFilter !== 'ALL' && doc.docType !== typeFilter) return false;
      if (q) {
        const hay = `${doc.docNumber || ''} ${doc.issuer || ''} ${doc.title || ''} ${
          doc.originalFilename
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [documents, search, selectedFacilityId, typeFilter]);

  const handleSubmitUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const effFacilityId = uploadFacilityId || facilities[0]?.id || '';
    if (!effFacilityId) {
      setFormError('Выберите объект строительства');
      return;
    }
    if (!file) {
      setFormError('Выберите файл PDF или изображение скана');
      return;
    }
    setSubmitting(true);
    try {
      await onUpload({
        file,
        facilityId: effFacilityId,
        scope: 'LIBRARY',
        docType,
        docNumber: docNumber.trim() || undefined,
        docDate: docDate || undefined,
        issuer: issuer.trim() || undefined,
        title: title.trim() || undefined,
      });
      setDocNumber('');
      setDocDate('');
      setIssuer('');
      setTitle('');
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setShowUploadForm(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Ошибка загрузки документа');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск по номеру, поставщику, файлу…"
              className="w-64 rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1e3799] focus:outline-none"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-[#1e3799] focus:outline-none"
          >
            <option value="ALL">Все типы документов</option>
            {LIBRARY_DOC_TYPES.map((t) => (
              <option key={t} value={t}>
                {IC_DOC_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => setShowUploadForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1e3799] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#15276e] whitespace-nowrap"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            <span>{showUploadForm ? 'Скрыть форму загрузки' : 'Загрузить документ в библиотеку'}</span>
          </button>
        )}
      </div>

      {showUploadForm && canManage && (
        <form
          onSubmit={handleSubmitUpload}
          className="rounded-lg border border-slate-200 bg-white p-4"
        >
          <div className="mb-3 text-sm font-semibold text-slate-900">
            Новый переиспользуемый документ объекта
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Объект строительства
              </label>
              <select
                value={uploadFacilityId}
                onChange={(e) => setUploadFacilityId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#1e3799] focus:outline-none"
              >
                {facilities.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.shortName || f.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Тип документа</label>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value as IncomingControlDocType)}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#1e3799] focus:outline-none"
              >
                {LIBRARY_DOC_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {IC_DOC_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Номер сертификата или письма
              </label>
              <input
                type="text"
                value={docNumber}
                onChange={(e) => setDocNumber(e.target.value)}
                placeholder="Напр. 04-4909 или 27/02236"
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#1e3799] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Дата документа</label>
              <input
                type="date"
                value={docDate}
                onChange={(e) => setDocDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#1e3799] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Завод-изготовитель или организация
              </label>
              <input
                type="text"
                value={issuer}
                onChange={(e) => setIssuer(e.target.value)}
                placeholder="Напр. АО «СТЗ», ПАО «ТМК», НАКС"
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#1e3799] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Краткое наименование
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Напр. Сертификат на трубы 57х6 К48"
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#1e3799] focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="text-xs text-slate-700 file:mr-2.5 file:rounded-md file:border file:border-slate-300 file:bg-slate-50 file:px-3 file:py-1 file:text-xs file:font-medium file:text-slate-700 hover:file:bg-slate-100"
              />
              {file && (
                <span className="text-xs text-slate-500 tabular-nums">
                  {formatSize(file.size)}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowUploadForm(false)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1e3799] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#15276e] disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{submitting ? 'Загрузка…' : 'Сохранить в библиотеку'}</span>
              </button>
            </div>
          </div>
          {formError && <p className="mt-2 text-xs text-red-600">{formError}</p>}
        </form>
      )}

      {filteredDocs.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white px-6 py-10 text-center">
          <div className="text-sm font-semibold text-slate-900">
            В библиотеке пока нет загруженных документов
          </div>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
            Загружайте сюда общие заводские сертификаты, свидетельства НАКС и разрешительные письма
            один раз — затем их можно привязывать ко всем актам входного контроля без дублирования.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="min-w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-3.5 py-2.5 font-semibold">Документ и файл</th>
                <th className="px-3.5 py-2.5 font-semibold">Тип</th>
                <th className="px-3.5 py-2.5 font-semibold whitespace-nowrap">Номер и дата</th>
                <th className="px-3.5 py-2.5 font-semibold">Организация / объект</th>
                <th className="px-3.5 py-2.5 text-right font-semibold whitespace-nowrap">Размер</th>
                <th className="px-3.5 py-2.5 text-right font-semibold whitespace-nowrap">В актах</th>
                <th className="px-3.5 py-2.5 text-right font-semibold whitespace-nowrap">Действия</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredDocs.map((doc) => (
                <tr key={doc.id} className="hover:bg-slate-50/80">
                  <td className="max-w-[280px] px-3.5 py-2.5">
                    <div className="truncate font-medium text-slate-900">
                      {doc.title || doc.originalFilename}
                    </div>
                    <div className="truncate text-[11px] text-slate-500">
                      {doc.originalFilename}
                    </div>
                  </td>
                  <td className="px-3.5 py-2.5 text-slate-700 whitespace-nowrap">
                    {IC_DOC_TYPE_LABELS[doc.docType] || doc.docType}
                  </td>
                  <td className="px-3.5 py-2.5 font-mono text-slate-700 tabular-nums whitespace-nowrap">
                    {doc.docNumber ? `№ ${doc.docNumber}` : '—'}
                    {doc.docDate ? ` · ${doc.docDate}` : ''}
                  </td>
                  <td className="max-w-[220px] px-3.5 py-2.5">
                    <div className="truncate text-slate-800">{doc.issuer || '—'}</div>
                    <div className="truncate text-[11px] text-slate-500">
                      {facilityMap.get(doc.facilityId) || 'Объект'}
                    </div>
                  </td>
                  <td className="px-3.5 py-2.5 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                    {formatSize(doc.fileSizeBytes)}
                  </td>
                  <td className="px-3.5 py-2.5 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                    {doc.linkedActsCount}
                  </td>
                  <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onPreview(doc)}
                        className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 hover:text-[#1e3799]"
                        title="Открыть документ"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => void onDelete(doc)}
                          className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                          title="Удалить документ"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
