import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Loader2,
  Paperclip,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  IncomingControlDocScope,
  IncomingControlDocType,
  IncomingControlDocumentMeta,
} from '../../types/incomingControl';
import type { LRVItem, LrvUnit } from '../../types/welding';
import { findMatchingLibraryDocs } from '../../utils/incomingControlDocMatching';
import { resolveEffectiveLrvFields } from '../../utils/materialControlLogic';

export interface CertificateDraft {
  key: string;
  certificateNumber: string;
  certificateDate: string;
  unit: LrvUnit;
  quantity: string;
  secondaryQtyNote: string;
  manufacturingNtd: string;
  manufacturingNtd2: string;
  manufacturer: string;
  serialNumbersText: string;
  batchAndBundle: string;
  heatNumber: string;
  verdict: 'accepted' | 'rejected';
  rejectionReason: string;
}

const UNIT_OPTIONS: LrvUnit[] = ['шт', 'м', 'кг', 'т', 'м³', 'м²', 'л', 'упак', 'компл'];

interface ActCertificatesSectionProps {
  certificates: CertificateDraft[];
  matchedLrv: LRVItem | null;
  facilityId: string;
  productName: string;
  libraryDocuments: IncomingControlDocumentMeta[];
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
  onChangeCertificate: (key: string, patch: Partial<CertificateDraft>) => void;
  onAddCertificate: () => void;
  onRemoveCertificate: (key: string) => void;
}

export const ActCertificatesSection: React.FC<ActCertificatesSectionProps> = ({
  certificates,
  matchedLrv,
  facilityId,
  productName,
  libraryDocuments,
  attachedDocIds,
  onAttachLibraryDoc,
  onDetachDoc,
  onUploadLocalFile,
  onPreviewDoc,
  onError,
  onChangeCertificate,
  onAddCertificate,
  onRemoveCertificate,
}) => {
  const [uploadingCertKey, setUploadingCertKey] = useState<string | null>(null);
  const certFileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const effectiveLrv = matchedLrv ? resolveEffectiveLrvFields(matchedLrv).effective : null;
  const catalogManufacturer = (effectiveLrv?.manufacturer || '').trim();

  const handleCertFileUpload = async (
    cert: CertificateDraft,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !facilityId) return;
    setUploadingCertKey(cert.key);
    try {
      const certNum = cert.certificateNumber.trim();
      const titleBase = productName.trim() || 'Сертификат качества';
      const title = certNum ? `${titleBase} · № ${certNum}` : titleBase;
      const uploaded = await onUploadLocalFile({
        file,
        facilityId,
        scope: 'LIBRARY',
        docType: 'FACTORY_CERT',
        docNumber: certNum || undefined,
        docDate: cert.certificateDate || undefined,
        issuer: cert.manufacturer.trim() || undefined,
        title,
      });
      onAttachLibraryDoc(uploaded.id);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Ошибка загрузки скана сертификата');
    } finally {
      setUploadingCertKey(null);
    }
  };

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            Паспорт/сертификат
          </h4>
          <span className="text-xs text-slate-400 tabular-nums">
            · {certificates.length}
          </span>
        </div>
        <button
          type="button"
          onClick={onAddCertificate}
          className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100 transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Добавить сертификат
        </button>
      </div>

      <div className="space-y-3">
        {certificates.map((cert, idx) => {
          const enteredMfr = cert.manufacturer.trim();
          const mfrStatusHint =
            matchedLrv && enteredMfr
              ? catalogManufacturer && catalogManufacturer !== enteredMfr
                ? `Заменит в базе ЛРВ: ${catalogManufacturer}`
                : catalogManufacturer
                  ? 'Совпадает с базой материалов'
                  : 'Запишется в базу материалов'
              : null;

          const matchingScans = findMatchingLibraryDocs(libraryDocuments, {
            docNumber: cert.certificateNumber,
            docDate: cert.certificateDate,
            docType: 'FACTORY_CERT',
          });
          const attachedScan =
            matchingScans.find((d) => attachedDocIds.includes(d.id)) || null;
          const unattachedScan =
            matchingScans.find((d) => !attachedDocIds.includes(d.id)) || null;
          const isUploadingThis = uploadingCertKey === cert.key;

          return (
            <div
              key={cert.key}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 pb-2">
                <div className="text-xs font-semibold text-slate-700 tabular-nums">
                  Сертификат / паспорт № {idx + 1}
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={cert.verdict}
                    onChange={(e) =>
                      onChangeCertificate(cert.key, {
                        verdict: e.target.value as 'accepted' | 'rejected',
                      })
                    }
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                      cert.verdict === 'rejected'
                        ? 'border-rose-300 bg-rose-50 text-rose-800'
                        : 'border-emerald-300 bg-emerald-50 text-emerald-800'
                    }`}
                  >
                    <option value="accepted">Соответствует</option>
                    <option value="rejected">Не соответствует</option>
                  </select>
                  {certificates.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onRemoveCertificate(cert.key)}
                      className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                      title="Удалить сертификат"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                <div className="md:col-span-4">
                  <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                    № Паспорта/Сертификата
                  </label>
                  <input
                    type="text"
                    value={cert.certificateNumber}
                    onChange={(e) =>
                      onChangeCertificate(cert.key, { certificateNumber: e.target.value })
                    }
                    placeholder="Например: 3421-А"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                    Дата сертификата / паспорта
                  </label>
                  <input
                    type="date"
                    value={cert.certificateDate}
                    onChange={(e) =>
                      onChangeCertificate(cert.key, { certificateDate: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-800 tabular-nums"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                    Ед. изм.
                  </label>
                  <select
                    value={cert.unit}
                    onChange={(e) =>
                      onChangeCertificate(cert.key, { unit: e.target.value as LrvUnit })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-800"
                  >
                    {UNIT_OPTIONS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                    Количество *
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.001"
                    value={cert.quantity}
                    onChange={(e) =>
                      onChangeCertificate(cert.key, { quantity: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800 tabular-nums"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                    Доп. мера
                  </label>
                  <input
                    type="text"
                    value={cert.secondaryQtyNote}
                    onChange={(e) =>
                      onChangeCertificate(cert.key, { secondaryQtyNote: e.target.value })
                    }
                    placeholder="45,2 м / 1,8 т"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800"
                  />
                </div>

                {/* Встроенная строка привязки/загрузки скана сертификата по реквизитам */}
                <div className="md:col-span-12 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/90 bg-white px-2.5 py-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <Paperclip className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    {attachedScan ? (
                      <>
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Скан прикреплён</span>
                        </span>
                        <span className="text-[11px] text-slate-700 truncate max-w-[260px]">
                          {attachedScan.title || attachedScan.originalFilename}
                        </span>
                        {onPreviewDoc && (
                          <button
                            type="button"
                            onClick={() => onPreviewDoc(attachedScan)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Открыть</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDetachDoc(attachedScan.id)}
                          className="rounded border border-slate-200 px-2 py-0.5 text-[11px] text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          Открепить
                        </button>
                      </>
                    ) : unattachedScan ? (
                      <>
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Скан есть в библиотеке</span>
                        </span>
                        <span className="text-[11px] text-slate-600 truncate max-w-[240px]">
                          {unattachedScan.title || unattachedScan.originalFilename}
                        </span>
                        {onPreviewDoc && (
                          <button
                            type="button"
                            onClick={() => onPreviewDoc(unattachedScan)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Открыть</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onAttachLibraryDoc(unattachedScan.id)}
                          className="rounded bg-emerald-600 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                        >
                          Прикрепить
                        </button>
                      </>
                    ) : (
                      <span className="text-[11px] text-slate-500">
                        {cert.certificateNumber.trim()
                          ? 'Скан с таким номером в библиотеке не найден'
                          : 'Укажите № сертификата для поиска скана в библиотеке или загрузите файл'}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      ref={(el) => {
                        certFileInputRefs.current[cert.key] = el;
                      }}
                      type="file"
                      accept=".pdf,image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => void handleCertFileUpload(cert, e)}
                    />
                    <button
                      type="button"
                      disabled={isUploadingThis || !facilityId}
                      onClick={() => certFileInputRefs.current[cert.key]?.click()}
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-50 cursor-pointer"
                    >
                      {isUploadingThis ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Upload className="w-3 h-3" />
                      )}
                      <span>Загрузить скан</span>
                    </button>
                  </div>
                </div>

                <div className="md:col-span-3">
                  <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                    НТД изготовления 1
                  </label>
                  <input
                    type="text"
                    value={cert.manufacturingNtd}
                    onChange={(e) =>
                      onChangeCertificate(cert.key, { manufacturingNtd: e.target.value })
                    }
                    placeholder="ГОСТ / ТУ"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                    НТД изготовления 2
                  </label>
                  <input
                    type="text"
                    value={cert.manufacturingNtd2}
                    onChange={(e) =>
                      onChangeCertificate(cert.key, { manufacturingNtd2: e.target.value })
                    }
                    placeholder="Дополнительный ГОСТ / ТУ"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800"
                  />
                </div>

                <div className="md:col-span-6">
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <label className="block text-[11px] font-medium text-slate-600">
                      Завод-изготовитель
                    </label>
                    {mfrStatusHint && (
                      <span
                        className={`text-[10px] truncate ${
                          catalogManufacturer && catalogManufacturer !== enteredMfr
                            ? 'text-amber-700 font-medium'
                            : 'text-emerald-700'
                        }`}
                      >
                        {mfrStatusHint}
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    value={cert.manufacturer}
                    onChange={(e) =>
                      onChangeCertificate(cert.key, { manufacturer: e.target.value })
                    }
                    placeholder="Наименование завода-изготовителя"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800"
                  />
                </div>

                <div className="md:col-span-6">
                  <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                    Заводские номера
                  </label>
                  <input
                    type="text"
                    value={cert.serialNumbersText}
                    onChange={(e) =>
                      onChangeCertificate(cert.key, { serialNumbersText: e.target.value })
                    }
                    placeholder="Через запятую: 1024, 1025, 1026"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                    Партия/пакет
                  </label>
                  <input
                    type="text"
                    value={cert.batchAndBundle}
                    onChange={(e) =>
                      onChangeCertificate(cert.key, { batchAndBundle: e.target.value })
                    }
                    placeholder="№ партии или пакета"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                    Плавка
                  </label>
                  <input
                    type="text"
                    value={cert.heatNumber}
                    onChange={(e) =>
                      onChangeCertificate(cert.key, { heatNumber: e.target.value })
                    }
                    placeholder="№ плавки"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800"
                  />
                </div>
              </div>

              {cert.verdict === 'rejected' && (
                <div>
                  <label className="block text-[11px] font-medium text-rose-700 mb-0.5">
                    Причина несоответствия / брака
                  </label>
                  <input
                    type="text"
                    value={cert.rejectionReason}
                    onChange={(e) =>
                      onChangeCertificate(cert.key, { rejectionReason: e.target.value })
                    }
                    placeholder="Укажите выявленные дефекты или несоответствия"
                    className="w-full rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-sm text-rose-900"
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
