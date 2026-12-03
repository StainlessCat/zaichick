import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { LRVItem, LrvUnit } from '../../types/welding';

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
  onChangeCertificate: (key: string, patch: Partial<CertificateDraft>) => void;
  onAddCertificate: () => void;
  onRemoveCertificate: (key: string) => void;
}

export const ActCertificatesSection: React.FC<ActCertificatesSectionProps> = ({
  certificates,
  matchedLrv,
  onChangeCertificate,
  onAddCertificate,
  onRemoveCertificate,
}) => {
  const catalogManufacturer = (matchedLrv?.manufacturer || '').trim();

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
          className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100 transition-colors"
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
                      className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                      title="Удалить сертификат"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Exact required field order:
                  1. № Паспорта/Сертификата
                  2. Дата сертификата / паспорта
                  3. Ед. изм.
                  4. Количество
                  5. Доп. мера
                  6. НТД изготовления (2 поля)
                  7. Завод-изготовитель
                  8. Заводские номера
                  9. Партия/пакет
                  10. Плавка */}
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
