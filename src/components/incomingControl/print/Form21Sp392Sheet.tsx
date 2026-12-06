import React from 'react';
import {
  IC_DOC_TYPE_LABELS,
  type IncomingControlAct,
} from '../../../types/incomingControl';
import {
  formatCombinedNtd,
  normalizeInspectionMode,
} from '../incomingControlHelpers';
import {
  collectUniqueNtdList,
  formatDateLongRuPlain,
  formatDateShortRu,
  formatItemIdentParts,
  mapCommissionToSp392Slots,
  summarizeActQuantities,
} from './printFormatters';

interface Form21Sp392SheetProps {
  act: IncomingControlAct;
}

export const Form21Sp392Sheet: React.FC<Form21Sp392SheetProps> = ({ act }) => {
  const firstItem = act.items[0];
  const rdCode = (act.rdCode || firstItem?.rdCode || '').trim();
  const productName = firstItem?.productName?.trim() || '';
  const geometry = firstItem?.geometry?.trim() || '';
  const productFull = [productName, geometry].filter(Boolean).join(', ');
  const inspectionLabel =
    normalizeInspectionMode(act.inspectionType) === 'Выборочный'
      ? 'выборочный'
      : 'сплошной';
  const hasRejected = act.items.some((i) => i.verdict === 'rejected');
  const ntdSummary = collectUniqueNtdList(act.items);
  const qtySummary = summarizeActQuantities(act.items);
  const constructionObjectText = (act.constructionObject || act.objectName || '').trim();
  const constructionLine =
    act.constructionProject &&
    act.constructionProject.trim() &&
    act.constructionProject.trim() !== constructionObjectText
      ? `${act.constructionProject.trim()}, ${constructionObjectText}`
      : constructionObjectText;
  const sp392Slots = mapCommissionToSp392Slots(act.commissionMembers || []);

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

  return (
    <div className="ic-print-sheet ntd-times-font mx-auto w-full max-w-[210mm] min-h-[297mm] bg-white px-[15mm] py-[11mm] text-[10pt] leading-[1.25] font-normal text-black shadow-lg print:max-w-none print:min-h-0 print:p-0 print:shadow-none">
      {/* Обозначение формы справа сверху по СП 392.1325800.2018 */}
      <div className="flex justify-end text-[9.5pt] leading-[1.2]">
        <div className="text-right">
          <div>Форма № 2.1</div>
          <div>СП 392.1325800.2018</div>
        </div>
      </div>

      {/* Шапка СП 392: наименование объекта строительства */}
      <div className="mt-2">
        <div className="ntd-ruled-lines text-[10pt] min-h-[15.5pt]">
          <span className="ntd-ruled-label pb-[2px]">Объект строительства:</span>
          <span className="italic">{constructionLine || '\u00A0'}</span>
        </div>
        <div className="text-center text-[8pt] leading-[1.1]">
          (наименование объекта строительства)
        </div>
      </div>

      {/* Заголовок акта */}
      <div className="mt-3 text-center">
        <div className="text-[11pt] leading-[1.2]">
          <span className="font-bold">АКТ №</span>{' '}
          <span className="inline-block min-w-[24mm] border-b border-black px-2 font-bold">
            {act.actNumber || '\u00A0'}
          </span>
        </div>
        <div className="mt-[2px] text-[10.5pt] font-bold leading-[1.2]">
          результатов входного контроля МТР и оборудования
        </div>
        <div className="mt-[2px] flex items-baseline justify-center gap-3 text-[10pt]">
          <span className="font-bold">от</span>
          <span className="inline-block min-w-[54mm] border-b border-black px-2 text-center italic">
            {formatDateLongRuPlain(act.actDate)}
          </span>
        </div>
      </div>

      {/* Наименование МТР и оборудования */}
      <div className="mt-2.5">
        <div className="ntd-ruled-lines text-[10pt] min-h-[15.5pt]">
          <span className="ntd-ruled-label pb-[2px]">
            Наименование МТР и оборудования:
          </span>
          <span className="italic">{productFull || '\u00A0'}</span>
        </div>
        <div className="text-center text-[8pt] leading-[1.1]">
          (наименование, марка, типоразмер МТР и оборудования)
        </div>
      </div>

      {/* Условия контроля, поставка, количество и паспорта (без таблицы Приложения Б) */}
      <div className="mt-2 space-y-1.5 text-[10pt]">
        <div className="flex items-start gap-2.5">
          <span className="shrink-0 pt-[1px] leading-[1.2]">
            Комиссия в составе представителей, указанных ниже, провела
          </span>
          <div className="w-[34mm] shrink-0">
            <div className="border-b border-black px-1 min-h-[14.5pt] text-center leading-[1.2] italic">
              {inspectionLabel}
            </div>
            <div className="text-center text-[8pt] leading-[1.1]">
              (сплошной, выборочный)
            </div>
          </div>
          <span className="shrink-0 pt-[1px] leading-[1.2]">входной контроль</span>
        </div>

        <div className="flex items-start gap-2.5">
          <span className="shrink-0 pt-[1px] leading-[1.2]">
            МТР и оборудования, предназначенных проектной документацией
          </span>
          <div className="flex-1 min-w-0">
            <div className="border-b border-black px-2 min-h-[14.5pt] leading-[1.2] italic">
              {rdCode || '\u00A0'}
            </div>
            <div className="text-center text-[8pt] leading-[1.1]">
              (шифр проектной, рабочей документации)
            </div>
          </div>
        </div>

        <div className="flex items-start gap-2.5">
          <span className="shrink-0 pt-[1px] leading-[1.2]">
            для строительства на участке
          </span>
          <div className="flex-1 min-w-0">
            <div className="border-b border-black px-2 min-h-[14.5pt] leading-[1.2] italic">
              {act.pipelineBinding?.trim() || '\u00A0'}
            </div>
            <div className="text-center text-[8pt] leading-[1.1]">
              (привязка, км/ПК)
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-[2px]">
          <div className="flex items-start gap-2">
            <span className="shrink-0 pt-[1px] leading-[1.2]">Поставщик</span>
            <div className="flex-1 min-w-0">
              <div className="border-b border-black px-2 min-h-[14.5pt] leading-[1.2] italic">
                {act.supplierName?.trim() || '\u00A0'}
              </div>
              <div className="text-center text-[8pt] leading-[1.1]">
                (наименование поставщика)
              </div>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <span className="shrink-0 pt-[1px] leading-[1.2]">ТТН / накладная</span>
            <div className="flex-1 min-w-0">
              <div className="border-b border-black px-2 min-h-[14.5pt] leading-[1.2] italic">
                {act.contractOrWaybill?.trim() || '\u00A0'}
              </div>
              <div className="text-center text-[8pt] leading-[1.1]">
                (номер и дата документа)
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-start gap-2.5">
          <span className="shrink-0 pt-[1px] leading-[1.2]">
            Количество предъявленных МТР:
          </span>
          <div className="flex-1 min-w-0">
            <div className="border-b border-black px-2 min-h-[14.5pt] leading-[1.2] italic">
              {qtySummary !== '—' ? qtySummary : '\u00A0'}
            </div>
            <div className="text-center text-[8pt] leading-[1.1]">
              (количество, единица измерения)
            </div>
          </div>
        </div>

        <div className="pt-[2px]">
          <div className="leading-[1.2]">
            Документы о качестве (паспорта, сертификаты):
          </div>
          <ol className="mt-1 list-decimal space-y-1 pl-5">
            {act.items.map((item) => {
              const ident = formatItemIdentParts(item);
              const ntd = formatCombinedNtd(item);
              const lineParts = [
                item.certificateNumber
                  ? `Паспорт / сертификат № ${item.certificateNumber}`
                  : 'Без номера паспорта / сертификата',
                item.certificateDate ? `от ${formatDateShortRu(item.certificateDate)}` : '',
                `— ${item.quantity} ${item.unit}${
                  item.secondaryQtyNote ? ` (${item.secondaryQtyNote})` : ''
                }`,
                item.manufacturer ? `завод-изготовитель: ${item.manufacturer}` : '',
                ntd ? `НТД: ${ntd}` : '',
                ident || '',
                item.verdict === 'rejected'
                  ? `не соответствует${item.rejectionReason ? ` (${item.rejectionReason})` : ''}`
                  : 'соответствует',
              ]
                .filter(Boolean)
                .join('; ');

              return (
                <li key={item.id} className="leading-[1.3]">
                  <span className="border-b border-black pb-[1px] italic">
                    {lineParts}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>

      {/* Нумерованные пункты по СП 392.1325800.2018 Форма № 2.1 */}
      <div className="mt-2.5 space-y-1.5 text-[10pt]">
        <div className="leading-[1.3]">
          1. Осмотром геометрических размеров, маркировки МТР и оборудования и проверкой
          сопроводительной документации (паспортов, сертификатов) установлено, что
          предъявленные МТР и оборудование по своим техническим параметрам, требованиям
          стандартов и технических условий (
          <span className="italic">{ntdSummary || 'НТД изготовления'}</span>
          ), техническим характеристикам и проектной документации (
          <span className="italic">{rdCode || 'РД'}</span>
          ){' '}
          <span className="inline-block min-w-[38mm] border-b border-black px-2 text-center italic">
            {hasRejected ? 'не соответствуют' : 'соответствуют'}
          </span>
          .
        </div>

        <div className="leading-[1.3]">
          2. Сопроводительная документация на МТР и оборудование (паспорта, сертификаты
          качества{attachmentLines.length > 0 ? ' и приложенные документы' : ''}){' '}
          <span className="border-b border-black px-2 italic">
            {hasRejected
              ? 'имеется с замечаниями, отражёнными в настоящем акте'
              : 'имеется в полном комплекте'}
          </span>
          .
        </div>

        <div className="ntd-ruled-lines min-h-[15.5pt]">
          <span className="ntd-ruled-label pb-[2px]">3. Заключение комиссии:</span>
          <span className="italic">
            {act.conclusionText?.trim() ||
              'Предъявленные материально-технические ресурсы и оборудование соответствуют требованиям проектной и нормативной документации, допускаются к применению.'}
          </span>
        </div>
      </div>

      {attachmentLines.length > 0 && (
        <div className="mt-2 text-[9.5pt]">
          <div className="leading-[1.2]">Приложения:</div>
          <ol className="mt-0.5 list-decimal space-y-0.5 pl-5 italic">
            {attachmentLines.map((line, idx) => (
              <li key={idx}>{line}</li>
            ))}
          </ol>
        </div>
      )}

      {/* Все 4 стандартные роли подписей по СП 392.1325800.2018 без табличных рамок */}
      <div className="mt-4 space-y-2.5 text-[9.5pt]">
        {sp392Slots.map((slot) => {
          const m = slot.member;
          const orgPos = m
            ? [m.organization, m.position].filter(Boolean).join(', ')
            : '';
          return (
            <div key={slot.roleKey} className="space-y-[2px]">
              <div className="leading-[1.2]">{slot.roleTitle}:</div>
              <div className="grid grid-cols-[1.7fr_0.75fr_1fr_0.85fr_auto] items-start gap-2.5">
                <div>
                  <div className="min-h-[14.5pt] border-b border-black px-1 leading-[1.2] italic">
                    {orgPos || '\u00A0'}
                  </div>
                  <div className="text-center text-[8pt] leading-[1.1]">
                    (организация, должность)
                  </div>
                </div>
                <div>
                  <div className="min-h-[14.5pt] border-b border-black leading-[1.2]">
                    &nbsp;
                  </div>
                  <div className="text-center text-[8pt] leading-[1.1]">(подпись)</div>
                </div>
                <div>
                  <div className="min-h-[14.5pt] border-b border-black px-1 text-center leading-[1.2] italic">
                    {m?.fullName?.trim() || '\u00A0'}
                  </div>
                  <div className="text-center text-[8pt] leading-[1.1]">(Ф.И.О.)</div>
                </div>
                <div>
                  <div className="min-h-[14.5pt] border-b border-black px-1 text-center leading-[1.2] italic">
                    {m ? formatDateShortRu(act.actDate) || '\u00A0' : '\u00A0'}
                  </div>
                  <div className="text-center text-[8pt] leading-[1.1]">(дата)</div>
                </div>
                <div className="pt-[2px] pl-1 text-[9.5pt] whitespace-nowrap">
                  М.П.
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
