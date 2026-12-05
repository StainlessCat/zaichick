import React from 'react';
import {
  IC_DOC_TYPE_LABELS,
  type IncomingControlAct,
} from '../../../types/incomingControl';
import {
  formatBatchAndBundle,
  formatCombinedNtd,
  normalizeInspectionMode,
} from '../incomingControlHelpers';
import {
  formatDateLongRu,
  formatDateShortRu,
} from './printFormatters';

interface Form33Vsn012SheetProps {
  act: IncomingControlAct;
}

export const Form33Vsn012Sheet: React.FC<Form33Vsn012SheetProps> = ({ act }) => {
  const firstItem = act.items[0];
  const rdCode = (act.rdCode || firstItem?.rdCode || '').trim();
  const productName = firstItem?.productName?.trim() || 'изделий';
  const geometry = firstItem?.geometry?.trim() || '';
  const constructionObjectText = (act.constructionObject || act.objectName || '').trim();
  const inspectionAdj =
    normalizeInspectionMode(act.inspectionType) === 'Выборочный'
      ? 'выборочным'
      : 'сплошным';
  const hasRejected = act.items.some((i) => i.verdict === 'rejected');

  const attachmentLines: string[] = [
    ...(act.supportingDocs || []).map((sd) =>
      [
        sd.title || 'Сопроводительный документ',
        sd.number ? `№ ${sd.number}` : '',
        sd.date ? `от ${formatDateShortRu(sd.date)}` : '',
      ]
        .filter(Boolean)
        .join(' ')
    ),
    ...(act.documents || []).map((doc) =>
      [
        IC_DOC_TYPE_LABELS[doc.docType] || doc.docType,
        doc.docNumber ? `№ ${doc.docNumber}` : '',
        doc.docDate ? `от ${formatDateShortRu(doc.docDate)}` : '',
        doc.issuer ? `— ${doc.issuer}` : '',
        doc.title && !doc.docNumber ? `— ${doc.title}` : '',
      ]
        .filter(Boolean)
        .join(' ')
    ),
  ];

  const signRows =
    act.commissionMembers && act.commissionMembers.length > 0
      ? act.commissionMembers
      : [
          { roleLabel: '', organization: '', position: '', fullName: '' },
          { roleLabel: '', organization: '', position: '', fullName: '' },
          { roleLabel: '', organization: '', position: '', fullName: '' },
        ];

  return (
    <div className="ic-print-sheet mx-auto w-full max-w-[210mm] bg-white p-[14mm] text-black shadow-lg print:max-w-none print:p-0 print:shadow-none">
      {/* Верхняя шапка бланка по ВСН 012-88 Ч. II */}
      <div className="flex items-start justify-between gap-6 text-[10.5px] leading-snug">
        <div className="w-[64%] space-y-1">
          <div className="border-b border-black pb-0.5">
            <span className="font-semibold">Министерство: </span>
            <span>{act.orgMinistry?.trim() || '________________________________'}</span>
          </div>
          <div className="border-b border-black pb-0.5">
            <span className="font-semibold">Объединение, трест: </span>
            <span>{act.orgTrust?.trim() || '________________________________'}</span>
          </div>
          <div className="border-b border-black pb-0.5">
            <span className="font-semibold">СМУ, СУ, ПМК, КТП: </span>
            <span>{act.orgSmu?.trim() || '________________________________'}</span>
          </div>
          <div className="border-b border-black pb-0.5">
            <span className="font-semibold">Участок: </span>
            <span>{act.orgSite?.trim() || '________________________________'}</span>
          </div>
        </div>

        <div className="shrink-0 text-right">
          <div className="font-semibold">Форма № 3.3</div>
          <div>ВСН 012-88 Ч. II</div>
        </div>
      </div>

      {/* Строительство и Объект */}
      <div className="mt-3 space-y-1 text-[10.5px] leading-snug">
        <div className="border-b border-black pb-0.5">
          <span className="font-semibold">Строительство: </span>
          <span>{act.constructionProject?.trim() || '________________________________'}</span>
        </div>
        <div className="border-b border-black pb-0.5">
          <span className="font-semibold">Объект: </span>
          <span>{constructionObjectText || '________________________________'}</span>
        </div>
      </div>

      {/* Заголовок и дата */}
      <div className="mt-4 text-center">
        <h1 className="text-[14px] font-bold uppercase tracking-wide">
          АКТ № {act.actNumber}
        </h1>
        <div className="mt-0.5 text-[12px] font-semibold">
          о результатах проверки изделий
        </div>
      </div>

      <div className="mt-2 flex justify-end text-[11px] font-medium">
        {formatDateLongRu(act.actDate)}
      </div>

      {/* Пункт 1 по ВСН 012-88 Ч. II Форма № 3.3 */}
      <p className="mt-3 text-[11px] leading-relaxed">
        <span className="font-semibold">1.</span> Осмотром ({inspectionAdj}) геометрических размеров
        и маркировки изделий —{' '}
        <span className="font-medium">
          {productName}
          {geometry ? ` (${geometry})` : ''}
        </span>{' '}
        — совместно с проектом ({rdCode ? `шифр РД ${rdCode}` : 'шифр РД ________________'}) и
        сопроводительной документацией (паспортами, сертификатами
        {act.contractOrWaybill?.trim() ? `, ТТН ${act.contractOrWaybill.trim()}` : ''}) установлено,
        что изделия
        {act.supplierName?.trim() ? ` (поставщик: ${act.supplierName.trim()})` : ''}, предназначенные
        проектом для строительства на участке трубопровода{' '}
        <span className="font-medium">
          {act.pipelineBinding?.trim() || '________________'}
        </span>
        , по своим геометрическим размерам, маркировке, техническим условиям и данным паспортов
        (сертификатов){' '}
        <span className="font-semibold">
          {hasRejected ? 'не соответствуют' : 'соответствуют'}
        </span>{' '}
        требованиям проекта и НТД.
      </p>

      {/* Таблица Формы № 3.3 (5 граф НТД + выделенная графа Количество) */}
      <table className="mt-3 w-full border-collapse border border-black text-[10px] leading-snug">
        <thead>
          <tr className="bg-slate-100 print:bg-transparent">
            <th className="w-8 border border-black px-1.5 py-1 text-center font-semibold">
              № п/п
            </th>
            <th className="border border-black px-1.5 py-1 text-left font-semibold">
              Наименование изделий, тип, марка, ГОСТ, ТУ
            </th>
            <th className="border border-black px-1.5 py-1 text-right font-semibold whitespace-nowrap">
              Количество
            </th>
            <th className="border border-black px-1.5 py-1 text-left font-semibold">
              Завод-изготовитель
            </th>
            <th className="border border-black px-1.5 py-1 text-left font-semibold">
              Номер и дата паспорта (сертификата)
            </th>
            <th className="border border-black px-1.5 py-1 text-left font-semibold">
              Результаты проверки
            </th>
          </tr>
        </thead>
        <tbody>
          {act.items.map((item, idx) => {
            const ntdText = formatCombinedNtd(item);
            const identParts: string[] = [];
            if (item.serialNumbers && item.serialNumbers.length > 0) {
              identParts.push(`Зав. №: ${item.serialNumbers.join(', ')}`);
            }
            const batchLabel = formatBatchAndBundle(item);
            if (batchLabel) identParts.push(`Партия/пакет: ${batchLabel}`);
            if (item.heatNumber?.trim()) identParts.push(`Плавка: ${item.heatNumber.trim()}`);

            return (
              <tr key={item.id}>
                <td className="border border-black px-1.5 py-1 text-center tabular-nums">
                  {idx + 1}
                </td>
                <td className="border border-black px-1.5 py-1">
                  <div className="font-medium">
                    {item.productName}
                    {item.geometry ? `, ${item.geometry}` : ''}
                  </div>
                  {ntdText && <div className="text-[9.5px]">{ntdText}</div>}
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
                  {item.manufacturer?.trim() || '—'}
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
                <td className="border border-black px-1.5 py-1">
                  <div className="font-semibold">
                    {item.verdict === 'rejected' ? 'Не соответствует' : 'Соответствует'}
                  </div>
                  {item.verdict === 'rejected' && item.rejectionReason && (
                    <div className="text-[9px]">{item.rejectionReason}</div>
                  )}
                  {identParts.length > 0 && (
                    <div className="mt-0.5 text-[9px] font-mono">
                      {identParts.join('; ')}
                    </div>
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
        {act.conclusionText?.trim() ||
          'Предъявленные изделия соответствуют требованиям НТД и рабочей документации, допускаются к монтажу.'}
      </div>

      {attachmentLines.length > 0 && (
        <div className="mt-3 text-[10.5px]">
          <div className="font-semibold">Приложения:</div>
          <ol className="mt-0.5 list-decimal space-y-0.5 pl-5">
            {attachmentLines.map((line, idx) => (
              <li key={idx}>{line}</li>
            ))}
          </ol>
        </div>
      )}

      {/* Подписи комиссии */}
      <div className="mt-6">
        <div className="mb-2.5 text-[11px] font-semibold">Подписи членов комиссии:</div>
        <div className="space-y-4 text-[10.5px]">
          {signRows.map((m, idx) => {
            const orgPos = [m.organization, m.position].filter(Boolean).join(', ');
            return (
              <div
                key={idx}
                className="grid grid-cols-[1.7fr_0.8fr_1fr] items-end gap-4"
              >
                <div>
                  <div className="min-h-[16px] border-b border-black pb-0.5 text-[10px]">
                    {orgPos || '\u00A0'}
                  </div>
                  <div className="text-center text-[8.5px] text-slate-600 print:text-black">
                    организация, должность
                  </div>
                </div>
                <div>
                  <div className="min-h-[16px] border-b border-black pb-0.5">&nbsp;</div>
                  <div className="text-center text-[8.5px] text-slate-600 print:text-black">
                    подпись
                  </div>
                </div>
                <div>
                  <div className="min-h-[16px] border-b border-black pb-0.5 text-center font-medium">
                    {m.fullName || '\u00A0'}
                  </div>
                  <div className="text-center text-[8.5px] text-slate-600 print:text-black">
                    Ф.И.О.
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
