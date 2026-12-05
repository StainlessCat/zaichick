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
  formatDateLongRu,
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
  const productName = firstItem?.productName?.trim() || '—';
  const geometry = firstItem?.geometry?.trim() || '';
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
    <div className="ic-print-sheet mx-auto w-full max-w-[210mm] bg-white p-[14mm] text-black shadow-lg print:max-w-none print:p-0 print:shadow-none">
      {/* Обозначение формы справа сверху по СП 392.1325800.2018 */}
      <div className="flex justify-end text-[10.5px] leading-snug">
        <div className="text-right">
          <div className="font-semibold">Форма № 2.1</div>
          <div>СП 392.1325800.2018</div>
        </div>
      </div>

      {/* Шапка СП 392: только наименование объекта строительства */}
      <div className="mt-3 text-[11px] leading-snug">
        <div className="border-b border-black pb-0.5">
          <span className="font-semibold">Объект строительства: </span>
          <span>{constructionLine || '________________________________'}</span>
        </div>
      </div>

      {/* Заголовок акта */}
      <div className="mt-4 text-center">
        <h1 className="text-[14px] font-bold uppercase tracking-wide">
          АКТ № {act.actNumber}
        </h1>
        <div className="mt-0.5 text-[12px] font-semibold">
          результатов входного контроля МТР и оборудования
        </div>
      </div>

      {/* Наименование МТР и дата составления */}
      <div className="mt-3 flex items-baseline justify-between gap-4 border-b border-black pb-1 text-[11px]">
        <div className="min-w-0">
          <span className="font-semibold">Наименование МТР и оборудования: </span>
          <span>
            {productName}
            {geometry ? `, ${geometry}` : ''}
          </span>
        </div>
        <div className="shrink-0 font-medium">{formatDateLongRu(act.actDate)}</div>
      </div>

      {/* Вводная часть */}
      <p className="mt-3 text-[11px] leading-relaxed">
        Комиссия в составе представителей, указанных в разделе подписей настоящего акта, провела{' '}
        <span className="font-semibold">{inspectionLabel}</span> входной контроль предъявленных
        материально-технических ресурсов и оборудования, предназначенных проектной документацией{' '}
        <span className="font-semibold">{rdCode ? `(${rdCode})` : '(________________)'}</span>
        {act.pipelineBinding?.trim()
          ? `, для строительства на участке: ${act.pipelineBinding.trim()}`
          : ''}
        .
      </p>

      {/* Сведения о поставке, количестве и документах о качестве (без таблицы Приложения Б) */}
      <div className="mt-2.5 space-y-1 text-[10.5px] leading-snug border border-black/30 px-3 py-2">
        <div>
          <span className="font-semibold">Поставщик: </span>
          <span>{act.supplierName?.trim() || '________________________________'}</span>
          <span className="mx-2">·</span>
          <span className="font-semibold">ТТН / накладная: </span>
          <span>{act.contractOrWaybill?.trim() || '________________________________'}</span>
        </div>
        <div>
          <span className="font-semibold">Количество предъявленных МТР: </span>
          <span>{qtySummary}</span>
        </div>
        <div>
          <div className="font-semibold">Документы о качестве (паспорта, сертификаты):</div>
          <ol className="mt-1 list-decimal space-y-1 pl-5">
            {act.items.map((item) => {
              const ident = formatItemIdentParts(item);
              const ntd = formatCombinedNtd(item);
              return (
                <li key={item.id}>
                  <span className="font-medium">
                    {item.certificateNumber
                      ? `Паспорт / сертификат № ${item.certificateNumber}`
                      : 'Без номера паспорта / сертификата'}
                    {item.certificateDate ? ` от ${formatDateShortRu(item.certificateDate)}` : ''}
                  </span>
                  {` — ${item.quantity} ${item.unit}`}
                  {item.secondaryQtyNote ? ` (${item.secondaryQtyNote})` : ''}
                  {item.manufacturer ? `; завод-изготовитель: ${item.manufacturer}` : ''}
                  {ntd ? `; НТД: ${ntd}` : ''}
                  {ident ? `; ${ident}` : ''}
                  {` — `}
                  <span className="font-semibold">
                    {item.verdict === 'rejected' ? 'не соответствует' : 'соответствует'}
                  </span>
                  {item.verdict === 'rejected' && item.rejectionReason
                    ? ` (${item.rejectionReason})`
                    : ''}
                  .
                </li>
              );
            })}
          </ol>
        </div>
      </div>

      {/* Нумерованные пункты по СП 392.1325800.2018 Форма № 2.1 */}
      <div className="mt-3 space-y-2 text-[11px] leading-relaxed">
        <div>
          <span className="font-semibold">1.</span> Осмотром геометрических размеров, маркировки
          МТР и оборудования и проверкой сопроводительной документации (паспортов, сертификатов)
          установлено, что предъявленные МТР и оборудование по своим техническим параметрам,
          требованиям стандартов и технических условий ({ntdSummary || 'НТД изготовления'}),
          техническим характеристикам и проектной документации ({rdCode || 'РД'}){' '}
          <span className="font-semibold">
            {hasRejected ? 'не соответствуют' : 'соответствуют'}
          </span>
          .
        </div>

        <div>
          <span className="font-semibold">2.</span> Сопроводительная документация на МТР и
          оборудование (паспорта, сертификаты качества
          {attachmentLines.length > 0 ? ' и приложенные документы' : ''}){' '}
          <span className="font-semibold">
            {hasRejected
              ? 'имеется с замечаниями, отражёнными в настоящем акте'
              : 'имеется в полном комплекте'}
          </span>
          .
        </div>

        <div>
          <span className="font-semibold">3. Заключение комиссии:</span>{' '}
          {act.conclusionText?.trim() ||
            'Предъявленные материально-технические ресурсы и оборудование соответствуют требованиям проектной и нормативной документации, допускаются к применению.'}
        </div>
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

      {/* Все 4 стандартные строки подписей по СП 392.1325800.2018 с прочерками для незаполненных ролей */}
      <div className="mt-5">
        <div className="mb-2.5 text-[11px] font-semibold">Подписи представителей комиссии:</div>
        <div className="space-y-4 text-[10.5px]">
          {sp392Slots.map((slot) => {
            const m = slot.member;
            const orgPos = m
              ? [m.organization, m.position].filter(Boolean).join(', ')
              : '';
            return (
              <div key={slot.roleKey} className="space-y-1">
                <div className="font-semibold">{slot.roleTitle}:</div>
                <div className="grid grid-cols-[1.7fr_0.75fr_1fr_0.9fr_auto] items-end gap-2.5">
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
                      {m?.fullName || '\u00A0'}
                    </div>
                    <div className="text-center text-[8.5px] text-slate-600 print:text-black">
                      Ф.И.О.
                    </div>
                  </div>
                  <div>
                    <div className="min-h-[16px] border-b border-black pb-0.5 text-center text-[9.5px]">
                      «___» ________ 20__ г.
                    </div>
                    <div className="text-center text-[8.5px] text-slate-600 print:text-black">
                      дата
                    </div>
                  </div>
                  <div className="pb-3 pl-1 text-[10px] font-semibold whitespace-nowrap">
                    М.П.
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
