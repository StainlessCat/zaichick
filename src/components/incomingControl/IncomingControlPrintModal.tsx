import React from 'react';
import { Printer, X } from 'lucide-react';
import {
  IC_DOC_TYPE_LABELS,
  type IncomingControlAct,
} from '../../types/incomingControl';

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

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-900/70 print:static print:bg-white">
      {/* Панель управления (скрывается при печати) */}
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
          <div className="flex justify-end text-right text-[11px] leading-snug">
            <div>
              <div className="font-semibold">
                {isForm33 ? 'Форма № 3.3' : 'Форма № 2.1'}
              </div>
              <div>
                {isForm33
                  ? 'ВСН 012-88 Ч. II'
                  : 'СП 392.1325800.2018'}
              </div>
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

          <div className="mt-4 flex items-center justify-between text-[11px]">
            <div>
              <span className="font-semibold">Объект строительства:</span> {act.objectName}
            </div>
            <div className="shrink-0 font-medium">{formatDateLongRu(act.actDate)}</div>
          </div>

          <div className="mt-2.5 space-y-1 text-[11px] leading-relaxed">
            <div>
              <span className="font-semibold">Вид контроля:</span> {act.inspectionType}
            </div>
            {act.supplierName && (
              <div>
                <span className="font-semibold">Поставщик:</span> {act.supplierName}
              </div>
            )}
            {act.contractOrWaybill && (
              <div>
                <span className="font-semibold">Сопроводительный документ:</span>{' '}
                {act.contractOrWaybill}
              </div>
            )}
            {act.rdSpecRef && (
              <div>
                <span className="font-semibold">Рабочая документация и спецификация:</span>{' '}
                {act.rdSpecRef}
              </div>
            )}
            {act.otkCodes && (
              <div>
                <span className="font-semibold">Технологические карты сварки:</span> {act.otkCodes}
              </div>
            )}
          </div>

          <p className="mt-3 text-[11px] leading-relaxed">
            Комиссия в составе представителей, указанных ниже, провела входной контроль
            поступивших изделий и материалов в следующем составе:
          </p>

          {/* Таблица позиций */}
          <table className="mt-2.5 w-full border-collapse border border-black text-[10px] leading-snug">
            <thead>
              <tr className="bg-slate-100 print:bg-transparent">
                <th className="border border-black px-1.5 py-1 text-center font-semibold">№</th>
                <th className="border border-black px-1.5 py-1 text-left font-semibold">
                  Код ЛРВ и шифр РД
                </th>
                <th className="border border-black px-1.5 py-1 text-left font-semibold">
                  Наименование продукции по сертификату
                </th>
                <th className="border border-black px-1.5 py-1 text-right font-semibold">
                  Кол-во
                </th>
                <th className="border border-black px-1.5 py-1 text-left font-semibold">
                  Сертификат / паспорт и НТД
                </th>
                <th className="border border-black px-1.5 py-1 text-left font-semibold">
                  Плавка, партия, заводские номера
                </th>
                <th className="border border-black px-1.5 py-1 text-left font-semibold">
                  Результат
                </th>
              </tr>
            </thead>
            <tbody>
              {act.items.map((item, idx) => {
                const identParts: string[] = [];
                if (item.heatNumber) identParts.push(`Плавка: ${item.heatNumber}`);
                if (item.batchNumber) identParts.push(`Партия: ${item.batchNumber}`);
                if (item.bundleNumber) identParts.push(`Пакет: ${item.bundleNumber}`);
                if (item.serialNumbers.length > 0) {
                  identParts.push(`Зав. №: ${item.serialNumbers.join(', ')}`);
                }
                return (
                  <tr key={item.id}>
                    <td className="border border-black px-1.5 py-1 text-center tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="border border-black px-1.5 py-1 font-mono">
                      <div className="font-semibold">{item.lrvCode}</div>
                      {item.rdCode && <div className="text-[9px]">{item.rdCode}</div>}
                    </td>
                    <td className="border border-black px-1.5 py-1">
                      <div>{item.productName}</div>
                      {item.manufacturer && (
                        <div className="text-[9px]">Изг.: {item.manufacturer}</div>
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
                    <td className="border border-black px-1.5 py-1">
                      <div>
                        {item.certificateNumber ? `№ ${item.certificateNumber}` : '—'}
                        {item.certificateDate ? ` от ${formatDateShortRu(item.certificateDate)}` : ''}
                      </div>
                      {item.manufacturingNtd && (
                        <div className="text-[9px]">{item.manufacturingNtd}</div>
                      )}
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

          {/* Перечень приложений */}
          {act.documents.length > 0 && (
            <div className="mt-3 text-[11px]">
              <div className="font-semibold">Приложения к акту:</div>
              <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-[10.5px]">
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
                  className="grid grid-cols-[1.5fr_0.9fr_1fr] items-end gap-4"
                >
                  <div>
                    <div className="font-medium">{m.roleLabel || 'Представитель'}</div>
                    <div className="text-[10px] text-slate-700 print:text-black">
                      {[m.organization, m.position].filter(Boolean).join(', ') || '—'}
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
