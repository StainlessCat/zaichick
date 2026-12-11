import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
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
import { formatApiErrorForUser } from '../../utils/apiErrorTranslator';
import { findMatchingLibraryDocs } from '../../utils/incomingControlDocMatching';
import { resolveEffectiveLrvFields } from '../../utils/materialControlLogic';
import { DEFAULT_QUALITY_DOC_TITLES } from '../../utils/qualityDocTitleHistory';
import {
  parseSerialNumbersWithRanges,
  validatePieceSerialNumbersSummary,
} from './incomingControlHelpers';

export interface CertificateDraft {
  key: string;
  certificateTitle: string;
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

const LABEL_ROW_CLS = 'flex items-center justify-between gap-2 h-4 mb-1 min-w-0';
const LABEL_TEXT_CLS = 'text-xs font-semibold text-slate-700 truncate select-none';
const INPUT_CLS =
  'w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1e3799] focus:ring-2 focus:ring-[#1e3799]/20 focus:outline-none';

interface ActCertificatesSectionProps {
  certificates: CertificateDraft[];
  actDate?: string;
  matchedLrv: LRVItem | null;
  facilityId: string;
  productName: string;
  qualityDocTitleSuggestions?: string[];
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
  actDate,
  matchedLrv,
  facilityId,
  productName,
  qualityDocTitleSuggestions,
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
      onError(formatApiErrorForUser(err, 'Не удалось загрузить скан сертификата.'));
    } finally {
      setUploadingCertKey(null);
    }
  };

  const titleSuggestions =
    qualityDocTitleSuggestions && qualityDocTitleSuggestions.length > 0
      ? qualityDocTitleSuggestions
      : DEFAULT_QUALITY_DOC_TITLES;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3.5 shadow-2xs">
      <datalist id="ic-quality-doc-title-suggestions">
        {titleSuggestions.map((title) => (
          <option key={title} value={title} />
        ))}
      </datalist>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
            Паспорт / сертификат
          </h4>
          <span className="text-xs font-semibold text-slate-400 tabular-nums">
            · {certificates.length}
          </span>
        </div>
        <button
          type="button"
          onClick={onAddCertificate}
          className="h-8 inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-[#1e3799] hover:bg-blue-100 transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Добавить сертификат</span>
        </button>
      </div>

      <div className="space-y-3">
        {certificates.map((cert, idx) => {
          const enteredMfr = cert.manufacturer.trim();
          const mfrStatusHint =
            matchedLrv && enteredMfr
              ? catalogManufacturer && catalogManufacturer !== enteredMfr
                ? `Заменит: ${catalogManufacturer}`
                : catalogManufacturer
                  ? 'Совпадает с базой ЛРВ'
                  : 'Запишется в базу ЛРВ'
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
          const isCertDateAfterAct = Boolean(
            cert.certificateDate && actDate && cert.certificateDate > actDate
          );
          const expandedSerials = parseSerialNumbersWithRanges(
            cert.serialNumbersText
          );
          const certQtyNum = parseFloat(String(cert.quantity || '').replace(',', '.'));
          const isPieceSerialMismatch =
            cert.unit === 'шт' &&
            Number.isFinite(certQtyNum) &&
            certQtyNum > 0 &&
            Math.abs(expandedSerials.length - certQtyNum) > 1e-6;

          return (
            <div
              key={cert.key}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                <div className="text-xs font-bold text-slate-800 tabular-nums">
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
                    className={`h-8 rounded-lg border px-2.5 text-xs font-semibold cursor-pointer focus:outline-none ${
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
                      className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-rose-600 hover:border-rose-300 hover:bg-rose-50 transition-colors cursor-pointer"
                      title="Удалить сертификат"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-4">
                  <div className={LABEL_ROW_CLS}>
                    <label className={LABEL_TEXT_CLS}>Наименование документа</label>
                  </div>
                  <input
                    type="text"
                    list="ic-quality-doc-title-suggestions"
                    value={cert.certificateTitle}
                    onChange={(e) =>
                      onChangeCertificate(cert.key, { certificateTitle: e.target.value })
                    }
                    placeholder="Паспорт"
                    className={INPUT_CLS}
                  />
                </div>

                <div className="md:col-span-4">
                  <div className={LABEL_ROW_CLS}>
                    <label className={LABEL_TEXT_CLS}>№ документа *</label>
                  </div>
                  <input
                    type="text"
                    value={cert.certificateNumber}
                    onChange={(e) =>
                      onChangeCertificate(cert.key, { certificateNumber: e.target.value })
                    }
                    placeholder="Например: 3421-А"
                    className={`${INPUT_CLS} font-mono font-medium`}
                  />
                </div>

                <div className="md:col-span-4">
                  <div className={LABEL_ROW_CLS}>
                    <label className={LABEL_TEXT_CLS}>Дата выдачи</label>
                  </div>
                  <input
                    type="date"
                    value={cert.certificateDate}
                    onChange={(e) =>
                      onChangeCertificate(cert.key, { certificateDate: e.target.value })
                    }
                    className={`${INPUT_CLS} px-2 tabular-nums ${
                      isCertDateAfterAct
                        ? 'border-rose-400 bg-rose-50/60 text-rose-900 focus:border-rose-500 focus:ring-rose-200'
                        : ''
                    }`}
                  />
                  {isCertDateAfterAct && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-700">
                      <AlertTriangle className="w-3 h-3 shrink-0 text-rose-600" />
                      <span>Дата сертификата не может быть позже даты акта входного контроля</span>
                    </p>
                  )}
                </div>

                <div className="md:col-span-3">
                  <div className={LABEL_ROW_CLS}>
                    <label className={LABEL_TEXT_CLS}>Количество *</label>
                  </div>
                  <input
                    type="number"
                    step="any"
                    min="0.001"
                    value={cert.quantity}
                    onChange={(e) =>
                      onChangeCertificate(cert.key, { quantity: e.target.value })
                    }
                    className={`${INPUT_CLS} font-mono font-semibold tabular-nums`}
                  />
                </div>

                <div className="md:col-span-3">
                  <div className={LABEL_ROW_CLS}>
                    <label className={LABEL_TEXT_CLS}>Ед. изм.</label>
                  </div>
                  <select
                    value={cert.unit}
                    onChange={(e) =>
                      onChangeCertificate(cert.key, { unit: e.target.value as LrvUnit })
                    }
                    className={`${INPUT_CLS} px-2 cursor-pointer`}
                  >
                    {UNIT_OPTIONS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-6">
                  <div className={LABEL_ROW_CLS}>
                    <label className={LABEL_TEXT_CLS}>Доп. мера</label>
                  </div>
                  <input
                    type="text"
                    value={cert.secondaryQtyNote}
                    onChange={(e) =>
                      onChangeCertificate(cert.key, { secondaryQtyNote: e.target.value })
                    }
                    placeholder="45,2 м / 1,8 т"
                    className={INPUT_CLS}
                  />
                </div>

                <div className="md:col-span-12 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <Paperclip className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    {attachedScan ? (
                      <>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Скан прикреплён</span>
                        </span>
                        <span className="text-xs text-slate-700 truncate max-w-[260px]">
                          {attachedScan.title || attachedScan.originalFilename}
                        </span>
                        {onPreviewDoc && (
                          <button
                            type="button"
                            onClick={() => onPreviewDoc(attachedScan)}
                            className="h-7 inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Открыть</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDetachDoc(attachedScan.id)}
                          className="h-7 rounded-md border border-slate-200 px-2.5 text-[11px] font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          Открепить
                        </button>
                      </>
                    ) : unattachedScan ? (
                      <>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Скан есть в библиотеке</span>
                        </span>
                        <span className="text-xs text-slate-600 truncate max-w-[240px]">
                          {unattachedScan.title || unattachedScan.originalFilename}
                        </span>
                        {onPreviewDoc && (
                          <button
                            type="button"
                            onClick={() => onPreviewDoc(unattachedScan)}
                            className="h-7 inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Открыть</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onAttachLibraryDoc(unattachedScan.id)}
                          className="h-7 rounded-md bg-emerald-600 px-2.5 text-[11px] font-semibold text-white hover:bg-emerald-700 cursor-pointer"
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
                      className="h-7 inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-2.5 text-[11px] font-semibold text-[#1e3799] hover:bg-blue-100 disabled:opacity-50 cursor-pointer"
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
                  <div className={LABEL_ROW_CLS}>
                    <label className={LABEL_TEXT_CLS}>НТД изготовления 1</label>
                  </div>
                  <input
                    type="text"
                    value={cert.manufacturingNtd}
                    onChange={(e) =>
                      onChangeCertificate(cert.key, { manufacturingNtd: e.target.value })
                    }
                    placeholder="ГОСТ / ТУ"
                    className={INPUT_CLS}
                  />
                </div>

                <div className="md:col-span-3">
                  <div className={LABEL_ROW_CLS}>
                    <label className={LABEL_TEXT_CLS}>НТД изготовления 2</label>
                  </div>
                  <input
                    type="text"
                    value={cert.manufacturingNtd2}
                    onChange={(e) =>
                      onChangeCertificate(cert.key, { manufacturingNtd2: e.target.value })
                    }
                    placeholder="Дополнительный ГОСТ / ТУ"
                    className={INPUT_CLS}
                  />
                </div>

                <div className="md:col-span-6">
                  <div className={LABEL_ROW_CLS}>
                    <label className={LABEL_TEXT_CLS}>Завод-изготовитель</label>
                    {mfrStatusHint && (
                      <span
                        title={mfrStatusHint}
                        className={`text-[10px] truncate shrink-0 max-w-[55%] ${
                          catalogManufacturer && catalogManufacturer !== enteredMfr
                            ? 'text-amber-700 font-semibold'
                            : 'text-emerald-700 font-medium'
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
                    className={INPUT_CLS}
                  />
                </div>

                <div className="md:col-span-6">
                  <div className={LABEL_ROW_CLS}>
                    <label className={LABEL_TEXT_CLS}>Заводские номера</label>
                    {expandedSerials.length > 0 && (
                      <span
                        className={`text-[10px] font-mono tabular-nums shrink-0 ${
                          isPieceSerialMismatch
                            ? 'text-amber-700 font-semibold'
                            : 'text-slate-500'
                        }`}
                      >
                        Распознано: {expandedSerials.length}
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    value={cert.serialNumbersText}
                    onChange={(e) =>
                      onChangeCertificate(cert.key, { serialNumbersText: e.target.value })
                    }
                    placeholder="Через запятую или диапазон: 101-105, 108"
                    className={`${INPUT_CLS} font-mono ${
                      isPieceSerialMismatch ? 'border-amber-400' : ''
                    }`}
                  />
                  {isPieceSerialMismatch && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-amber-800">
                      <AlertTriangle className="w-3 h-3 shrink-0 text-amber-600" />
                      <span>
                        Указано {expandedSerials.length} зав. № при количестве {certQtyNum} шт.
                      </span>
                    </p>
                  )}
                </div>

                <div className="md:col-span-3">
                  <div className={LABEL_ROW_CLS}>
                    <label className={LABEL_TEXT_CLS}>Партия / пакет</label>
                  </div>
                  <input
                    type="text"
                    value={cert.batchAndBundle}
                    onChange={(e) =>
                      onChangeCertificate(cert.key, { batchAndBundle: e.target.value })
                    }
                    placeholder="№ партии или пакета"
                    className={INPUT_CLS}
                  />
                </div>

                <div className="md:col-span-3">
                  <div className={LABEL_ROW_CLS}>
                    <label className={LABEL_TEXT_CLS}>Плавка</label>
                  </div>
                  <input
                    type="text"
                    value={cert.heatNumber}
                    onChange={(e) =>
                      onChangeCertificate(cert.key, { heatNumber: e.target.value })
                    }
                    placeholder="№ плавки"
                    className={`${INPUT_CLS} font-mono`}
                  />
                </div>
              </div>

              {cert.verdict === 'rejected' && (
                <div>
                  <div className={LABEL_ROW_CLS}>
                    <label className="text-xs font-semibold text-rose-700 truncate">
                      Причина несоответствия / брака
                    </label>
                  </div>
                  <input
                    type="text"
                    value={cert.rejectionReason}
                    onChange={(e) =>
                      onChangeCertificate(cert.key, { rejectionReason: e.target.value })
                    }
                    placeholder="Укажите выявленные дефекты или несоответствия"
                    className="w-full h-9 px-3 rounded-lg border border-rose-300 bg-rose-50 text-xs text-rose-900 focus:border-rose-500 focus:outline-none"
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {(() => {
        const pieceSummary = validatePieceSerialNumbersSummary(certificates);
        if (!pieceSummary.hasPieceItems || !pieceSummary.hasCountMismatch) {
          return null;
        }
        return (
          <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
            <span>
              Количество заводских номеров для штучных изделий ({pieceSummary.totalPieceSerials}) не соответствует общему количеству изделий в акте ({pieceSummary.totalPieceQty} шт.).
            </span>
          </div>
        );
      })()}
    </section>
  );
};
