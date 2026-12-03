import React from 'react';
import { Printer, X } from 'lucide-react';
import {
  IC_DOC_TYPE_LABELS,
  type IncomingControlAct,
} from '../../types/incomingControl';
import {
  formatBatchAndBundle,
  formatCombinedNtd,
  normalizeInspectionMode,
} from './incomingControlHelpers';

interface IncomingControlPrintModalProps {
  act: IncomingControlAct | null;
  onClose: () => void;
}

function formatDateLongRu(iso: string): string {
  if (!iso) return '«___» ____________ 20__ г.';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso;
  const months = [
    'января',
    'февраля',
    'марта',
    'апреля',
    'мая',
    'июня',
    'июля',
    'августа',
    'сентября',
    'октября',
    'ноября',
    'декабря',
  ];
  const monthIdx = Math.max(0, Math.min(11, parseInt(m[2], 10) - 1));
  return `«${m[3]}» ${months[monthIdx]} ${m[1]} г.`;
}

function formatDateShortRu(iso?: string): string {
  if (!iso) return '';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso;
  return `${m[3]}.${m[2]}.${m[1]}`;
}

export const IncomingControlPrintModal: React.FC<IncomingControlPrintModalProps> = ({
  act,
  onClose,
}) => {
  if (!act) return null;

  const isForm33 = act.formType === 'FORM_3_3';
  const firstItem = act.items[0];
  const rdCode = act.rdCode || firstItem?.rdCode || '';
  const constructionObjectText = act.constructionObject || act.objectName;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-900/70 print:static print:bg-white">
      {/* Панель управления */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3 print:hidden">
        <div>
          <div className="text-sm font-semibold text-slate-900">
            Печать акта входного контроля № {act.actNumber}
          </div>
          <div className="text-xs text-slate-500">
            {isForm33
              ? 'Форма № 3.3 по ВСН 012-88 Ч. II'
              : 'Форма № 2.1 по СП 392.1325800.2018'}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1e3799] px-4 py-2 text-xs font-medium text-white hover:bg-[#15276e]"
          >
            <Printer className="h-4 w-4" />
            <span>Печать акта</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            aria-label="Закрыть печать"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Лист A4 */}
      <div className="min-h-0 flex-1 overflow-y-auto p-6 print:overflow-visible print:p-0">
        <div className="ic-print-sheet mx-auto w-full max-w-[210mm] bg-white p-[14mm] text-black shadow-lg print:max-w-none print:p-0 print:shadow-none">
          {/* Верхняя шапка бланка: организация слева, форма справа */}
          <div className="flex items-start justify-between gap-6 text-[10.5px] leading-snug">
            <div className="w-[62%] space-y-1">
              <div className="border-b border-black pb-0.5">
                <span className="font-semibold">Объединение, трест: </span>
                <span>{act.orgTrust || '________________________________'}</span>
              </div>
              <div className="border-b border-black pb-0.5">
                <span className="font-semibold">СМУ, СУ, ПМК, КТП: </span>
                <span>{act.orgSmu || '________________________________'}</span>
              </div>
              <div className="border-b border-black pb-0.5">
                <span className="font-semibold">Участок: </span>
                <span>{act.orgSite || '________________________________'}</span>
              </div>
            </div>

            <div className="text-right shrink-0">
              <div className="font-semibold">{isForm33 ? 'Форма № 3.3' : 'Форма № 2.1'}</div>
              <div>{isForm33 ? 'ВСН 012-88 Ч. II' : 'СП 392.1325800.2018'}</div>
            </div>
          </div>

          {/* Строительство и Объект */}
          <div className="mt-3 space-y-1 text-[10.5px] leading-snug">
            <div className="border-b border-black pb-0.5">
              <span className="font-semibold">Строительство: </span>
              <span>{act.constructionProject || '________________________________'}</span>
            </div>
            <div className="border-b border-black pb-0.5">
              <span className="font-semibold">Объект: </span>
              <span>{constructionObjectText}</span>
            </div>
          </div>

          <div className="mt-4 text-center">
            <h1 className="text-[14px] font-bold uppercase tracking-wide">
              {isForm33
                ? `АКТ № ${act.actNumber}`
                : `АКТ ВХОДНОГО КОНТРОЛЯ № ${act.actNumber}`}
            </h1>
            <div className="mt-1 text-[12px] font-semibold">
              {isForm33
                ? 'о результатах проверки изделий на соответствие требованиям НТД и рабочей документации'
                : 'о результатах входного контроля материально-технических ресурсов и оборудования'}
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between text-[11px]">
            <div>
              <span className="font-semibold">Осмотр:</span>{' '}
              {normalizeInspectionMode(act.inspectionType)}
            </div>
            <div className="shrink-0 font-medium">{formatDateLongRu(act.actDate)}</div>
          </div>

          <div className="mt-2 space-y-1 text-[11px] leading-relaxed">
            {rdCode && (
              <div>
                <span className="font-semibold">Шифр РД:</span> {rdCode}
              </div>
            )}
            {firstItem && (
              <div>
                <span className="font-semibold">Код ЛРВ:</span> {firstItem.lrvCode}
                {' · '}
                <span className="font-semibold">Наименование:</span> {firstItem.productName}
                {firstItem.geometry ? ` · Геометрия: ${firstItem.geometry}` : ''}
              </div>
            )}
          </div>

          <p className="mt-3 text-[11px] leading-relaxed">
            Комиссия в составе представителей, указанных ниже, провела входной контроль
            поступивших изделий и материалов по следующим паспортам и сертификатам качества:
          </p>

          {/* Таблица паспортов / сертификатов */}
          <table className="mt-2.5 w-full border-collapse border border-black text-[10px] leading-snug">
            <thead>
              <tr className="bg-slate-100 print:bg-transparent">
                <th className="border border-black px-1.5 py-1 text-center font-semibold">№</th>
                <th className="border border-black px-1.5 py-1 text-left font-semibold">
                  № и дата паспорта / сертификата
                </th>
                <th className="border border-black px-1.5 py-1 text-right font-semibold">
                  Кол-во и доп. мера
                </th>
                <th className="border border-black px-1.5 py-1 text-left font-semibold">
                  НТД изготовления
                </th>
                <th className="border border-black px-1.5 py-1 text-left font-semibold">
                  Завод-изготовитель
                </th>
                <th className="border border-black px-1.5 py-1 text-left font-semibold">
                  Зав. №, партия/пакет, плавка
                </th>
                <th className="border border-black px-1.5 py-1 text-left font-semibold">
                  Результат
                </th>
              </tr>
            </thead>
            <tbody>
              {act.items.map((item, idx) => {
                const identParts: string[] = [];
                if (item.serialNumbers.length > 0) {
                  identParts.push(`Зав. №: ${item.serialNumbers.join(', ')}`);
                }
                const batchLabel = formatBatchAndBundle(item);
                if (batchLabel) identParts.push(`Партия/пакет: ${batchLabel}`);
                if (item.heatNumber) identParts.push(`Плавка: ${item.heatNumber}`);
                const ntdText = formatCombinedNtd(item);

                return (
                  <tr key={item.id}>
                    <td className="border border-black px-1.5 py-1 text-center tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="border border-black px-1.5 py-1">
                      <div>
                        {item.certificateNumber ? `№ ${item.certificateNumber}` : '—'}
                      </div>
                      {item.certificateDate && (
                        <div className="text-[9px]">
                          от {formatDateShortRu(item.certificateDate)}
                        </div>
                      )}
                    </td>
                    <td className="border border-black px-1.5 py-1 text-right tabular-nums whitespace-nowrap">
                      <div>
                        {item.quantity} {item.unit}
                      </div>
                      {item.secondaryQtyNote && (
                        <div className="text-[9px]">{item.secondaryQtyNote}</div>
                      )}
                    </td>
                    <td className="border border-black px-1.5 py-1">{ntdText || '—'}</td>
                    <td className="border border-black px-1.5 py-1">
                      {item.manufacturer || '—'}
                    </td>
                    <td className="border border-black px-1.5 py-1 font-mono text-[9.5px]">
                      {identParts.length > 0 ? identParts.join('; ') : '—'}
                    </td>
                    <td className="border border-black px-1.5 py-1">
                      <div className="font-semibold">
                        {item.verdict === 'rejected' ? 'Не соответствует' : 'Соответствует'}
                      </div>
                      {item.rejectionReason && (
                        <div className="text-[9px]">{item.rejectionReason}</div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* Заключение */}
          <div className="mt-4 text-[11px] leading-relaxed">
            <span className="font-semibold">Заключение комиссии:</span>{' '}
            {act.conclusionText ||
              'Предъявленная продукция соответствует требованиям НТД и допущена к применению.'}
          </div>

          {/* Документация: сопроводительные документы и приложенные сканы */}
          {((act.supportingDocs && act.supportingDocs.length > 0) ||
            act.documents.length > 0) && (
            <div className="mt-3 text-[11px]">
              <div className="font-semibold">Документация и приложения к акту:</div>
              <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-[10.5px]">
                {(act.supportingDocs || []).map((sd) => (
                  <li key={sd.id}>
                    {sd.title || 'Сопроводительный документ'}
                    {sd.number ? ` № ${sd.number}` : ''}
                    {sd.date ? ` от ${formatDateShortRu(sd.date)}` : ''}
                  </li>
                ))}
                {act.documents.map((doc) => (
                  <li key={doc.id}>
                    {IC_DOC_TYPE_LABELS[doc.docType] || doc.docType}
                    {doc.docNumber ? ` № ${doc.docNumber}` : ''}
                    {doc.docDate ? ` от ${formatDateShortRu(doc.docDate)}` : ''}
                    {doc.issuer ? ` — ${doc.issuer}` : ''}
                    {doc.title && !doc.docNumber ? ` — ${doc.title}` : ''}
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* Подписи комиссии */}
          <div className="mt-6">
            <div className="mb-2 text-[11px] font-semibold">Подписи членов комиссии:</div>
            <div className="space-y-4 text-[11px]">
              {(act.commissionMembers || []).map((m, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-[1.6fr_0.8fr_1fr] items-end gap-4"
                >
                  <div>
                    <div className="font-medium">{m.organization || '—'}</div>
                    <div className="text-[10px] text-slate-700 print:text-black">
                      {m.position || m.roleLabel || '—'}
                    </div>
                  </div>
                  <div className="border-b border-black pb-0.5 text-center text-[9px] text-slate-500 print:text-black">
                    подпись
                  </div>
                  <div className="border-b border-black pb-0.5 text-right font-medium">
                    {m.fullName || '________________'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          .ic-print-sheet,
          .ic-print-sheet * {
            visibility: visible !important;
          }
          .ic-print-sheet {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 10mm !important;
            background: #ffffff !important;
          }
        }
      `}</style>
    </div>
  );
};
