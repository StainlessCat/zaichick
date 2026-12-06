import React from 'react';
import {
  IC_DOC_TYPE_LABELS,
  type IncomingControlAct,
} from '../../../types/incomingControl';
import { normalizeInspectionMode } from '../incomingControlHelpers';
import {
  collectUniqueNtdList,
  formatDateLongRuPlain,
  formatDateShortRu,
  formatItemIdentParts,
  mapCommissionToVsn012Slots,
  summarizeActQuantities,
} from './printFormatters';

interface Form33Vsn012SheetProps {
  act: IncomingControlAct;
}

const DEFAULT_CONCLUSION_TEXT =
  'Предъявленные материалы и изделия соответствуют требованиям проектной и нормативной документации, допускаются в монтаж.';

export const Form33Vsn012Sheet: React.FC<Form33Vsn012SheetProps> = ({ act }) => {
  const firstItem = act.items[0];
  const rdCode = (act.rdCode || firstItem?.rdCode || '').trim();
  const productName = firstItem?.productName?.trim() || '';
  const geometry = firstItem?.geometry?.trim() || '';
  const constructionObjectText = (act.constructionObject || act.objectName || '').trim();
  const inspectionWord =
    normalizeInspectionMode(act.inspectionType) === 'Выборочный'
      ? 'выборочный'
      : 'сплошной';
  const hasRejected = act.items.some((i) => i.verdict === 'rejected');
  const qtySummary = summarizeActQuantities(act.items);
  const ntdSummary = collectUniqueNtdList(act.items);

  const baseProductTitle = [productName, geometry].filter(Boolean).join(' ');
  const titleItemsSummary = [
    baseProductTitle,
    qtySummary && qtySummary !== '—' ? `в кол-ве ${qtySummary}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const itemDescriptions = act.items
    .map((item) => {
      const ident = formatItemIdentParts(item);
      return [
        item.productName?.trim(),
        item.geometry?.trim(),
        item.manufacturer?.trim() ? `изготовитель: ${item.manufacturer.trim()}` : '',
        ident,
      ]
        .filter(Boolean)
        .join(', ');
    })
    .filter(Boolean)
    .join('; ');

  const geometrySummary = act.items
    .map((item) => {
      const ident = formatItemIdentParts(item);
      const qtyPart = `${item.quantity} ${item.unit}${
        item.secondaryQtyNote ? ` (${item.secondaryQtyNote})` : ''
      }`;
      const rejPart =
        item.verdict === 'rejected' && item.rejectionReason?.trim()
          ? `несоответствие: ${item.rejectionReason.trim()}`
          : '';
      return [
        item.geometry?.trim() || item.productName?.trim(),
        `в кол-ве ${qtyPart}`,
        ident,
        rejPart,
      ]
        .filter(Boolean)
        .join(', ');
    })
    .filter(Boolean)
    .join('; ');

  const certEntries = act.items
    .map((item) =>
      [
        item.certificateNumber?.trim() ? `Паспорт №${item.certificateNumber.trim()}` : '',
        item.certificateDate ? `от ${formatDateShortRu(item.certificateDate)}` : '',
      ]
        .filter(Boolean)
        .join(' ')
    )
    .filter(Boolean);

  const supportingDocEntries = (act.supportingDocs || []).map((sd) =>
    [
      sd.title || 'Сопроводительный документ',
      sd.number ? `№${sd.number}` : '',
      sd.date ? `от ${formatDateShortRu(sd.date)}` : '',
    ]
      .filter(Boolean)
      .join(' ')
  );

  const allDocsText = [
    ...certEntries,
    ...supportingDocEntries,
    act.contractOrWaybill?.trim() ? `ТТН ${act.contractOrWaybill.trim()}` : '',
    act.supplierName?.trim() ? `поставщик ${act.supplierName.trim()}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  const uploadedDocsText = (act.documents || [])
    .map((doc) =>
      [
        IC_DOC_TYPE_LABELS[doc.docType] || doc.docType,
        doc.docNumber ? `№${doc.docNumber}` : '',
        doc.docDate ? `от ${formatDateShortRu(doc.docDate)}` : '',
        doc.issuer ? `— ${doc.issuer}` : '',
      ]
        .filter(Boolean)
        .join(' ')
    )
    .filter(Boolean);

  const customConclusion =
    act.conclusionText?.trim() &&
    act.conclusionText.trim() !== DEFAULT_CONCLUSION_TEXT
      ? act.conclusionText.trim()
      : '';

  const { slots: vsnSlots, extraMembers } = mapCommissionToVsn012Slots(
    act.commissionMembers || []
  );

  return (
    <div className="ic-print-sheet ntd-times-font mx-auto w-full max-w-[210mm] min-h-[297mm] bg-white px-[15mm] py-[11mm] text-[10pt] leading-[1.25] font-normal text-black shadow-lg print:max-w-none print:min-h-0 print:p-0 print:shadow-none">
      {/* Верхняя шапка бланка по ВСН 012-88 (часть II) Форма №3.3 */}
      <div className="flex items-start justify-between gap-5 text-[9.5pt] leading-[1.2]">
        <div className="w-[41%] space-y-[3px]">
          <div className="flex items-baseline gap-2">
            <span className="shrink-0">Министерство</span>
            <span className="flex-1 border-b border-black px-1 pb-[1px] min-h-[14pt] italic">
              {act.orgMinistry?.trim() || '\u00A0'}
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="shrink-0">Объединение, трест</span>
            <span className="flex-1 border-b border-black px-1 pb-[1px] min-h-[14pt] italic">
              {act.orgTrust?.trim() || '\u00A0'}
            </span>
          </div>
          <div className="pt-2.5 flex items-baseline gap-2">
            <span className="shrink-0">СМУ, СУ, ПМК, КТП</span>
            <span className="flex-1 border-b border-black px-1 pb-[1px] min-h-[14pt] italic">
              {act.orgSmu?.trim() || '\u00A0'}
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="shrink-0">Участок</span>
            <span className="flex-1 border-b border-black px-1 pb-[1px] min-h-[14pt] italic">
              {act.orgSite?.trim() || '\u00A0'}
            </span>
          </div>
        </div>

        <div className="w-[55%]">
          <div className="leading-[1.2]">Форма №3.3 (рекомендуемая)</div>
          <div className="flex items-start gap-2 mt-[2px]">
            <span className="shrink-0 pt-[1px]">Основание</span>
            <div className="flex-1 text-center">
              <div className="border-b border-black px-1 pb-[1px] leading-[1.2]">
                ВСН 012-88(часть II)
              </div>
              <div className="text-[8.5pt] leading-[1.15] pt-[1px]">
                Миннефтегазстрой
              </div>
            </div>
          </div>

          <div className="mt-1 ntd-ruled-lines text-[9.5pt] min-h-[15.5pt]">
            <span className="ntd-ruled-label pb-[2px]">Строительство:</span>
            <span className="italic">{act.constructionProject?.trim() || '\u00A0'}</span>
          </div>

          <div className="mt-1.5 ntd-ruled-lines text-[9.5pt] min-h-[15.5pt]">
            <span className="ntd-ruled-label pb-[2px]">Объект:</span>
            <span className="italic">{constructionObjectText || '\u00A0'}</span>
          </div>
        </div>
      </div>

      {/* Заголовок и дата */}
      <div className="mt-3 text-center">
        <div className="text-[11pt] leading-[1.2]">
          <span className="font-bold">АКТ №</span>{' '}
          <span className="inline-block min-w-[24mm] border-b border-black px-2 font-bold">
            {act.actNumber || '\u00A0'}
          </span>
        </div>
        <div className="mt-[2px] text-[10.5pt] font-bold leading-[1.2]">
          о результатах проверки изделий
        </div>
      </div>

      <div className="mt-1">
        <div className="ntd-ruled-lines text-center text-[10pt] italic min-h-[15.5pt]">
          {titleItemsSummary || '\u00A0'}
        </div>
        <div className="text-center text-[8pt] leading-[1.15] pt-[1px]">
          (вид изделий: трубы, детали, синтетические силовые пояса для балластирующих устройств, ...)
        </div>
      </div>

      <div className="mt-1 text-center text-[10pt] leading-[1.2]">
        на соответствие техдокументации
      </div>

      <div className="mt-[2px] flex items-baseline justify-center gap-3 text-[10pt]">
        <span className="font-bold">от</span>
        <span className="inline-block min-w-[54mm] border-b border-black px-2 text-center italic">
          {formatDateLongRuPlain(act.actDate)}
        </span>
      </div>

      {/* Состав комиссии */}
      <div className="mt-2 space-y-[3px]">
        <div className="text-[10pt] leading-[1.2]">Составлен представителями:</div>
        {vsnSlots.map((slot) => {
          const m = slot.member;
          const memberLine = m
            ? [m.position, m.organization, m.fullName]
                .map((s) => (s || '').trim())
                .filter(Boolean)
                .join(' ')
            : '';
          return (
            <div key={slot.roleKey} className="flex items-start gap-2.5">
              <div className="shrink-0 pt-[1px] text-[10pt] leading-[1.2]">
                {slot.roleTitleInline}
              </div>
              <div className="flex-1 min-w-0">
                <div className="border-b border-black px-1.5 min-h-[14.5pt] text-[9.5pt] leading-[1.2] italic">
                  {memberLine || '\u00A0'}
                </div>
                <div className="text-center text-[8pt] leading-[1.1]">
                  (должность, организация, фамилия, инициалы)
                </div>
              </div>
            </div>
          );
        })}
        {extraMembers.map((m, idx) => {
          const memberLine = [m.position, m.organization, m.fullName]
            .map((s) => (s || '').trim())
            .filter(Boolean)
            .join(' ');
          return (
            <div key={`extra-top-${idx}`} className="flex items-start gap-2.5">
              <div className="shrink-0 pt-[1px] text-[10pt] leading-[1.2]">
                {m.roleLabel || 'представителя'}
              </div>
              <div className="flex-1 min-w-0">
                <div className="border-b border-black px-1.5 min-h-[14.5pt] text-[9.5pt] leading-[1.2] italic">
                  {memberLine || '\u00A0'}
                </div>
                <div className="text-center text-[8pt] leading-[1.1]">
                  (должность, организация, фамилия, инициалы)
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Повествовательная часть бланка ВСН 012-88 Форма № 3.3 */}
      <div className="mt-1.5 space-y-[4px] text-[10pt]">
        <div className="leading-[1.2]">в том, что</div>

        <div>
          <div className="ntd-ruled-lines min-h-[15.5pt]">
            <span className="ntd-ruled-label pb-[2px]">
              произведен{' '}
              <span className="inline-block min-w-[30mm] border-b border-black px-2 text-center italic">
                {inspectionWord}
              </span>{' '}
              осмотр
            </span>
            <span className="italic">{baseProductTitle || '\u00A0'}</span>
          </div>
          <div className="flex text-[8pt] leading-[1.1]">
            <span className="pl-[21mm] text-center whitespace-nowrap">
              (сплошной, выборочный с выборкой )
            </span>
            <span className="flex-1 text-center">(наименование изделий)</span>
          </div>
        </div>

        <div className="flex items-start gap-2.5">
          <span className="shrink-0 pt-[1px] leading-[1.2]">предназначенных проектом</span>
          <div className="flex-1 min-w-0">
            <div className="border-b border-black px-2 min-h-[14.5pt] leading-[1.2] italic">
              {rdCode || '\u00A0'}
            </div>
            <div className="text-center text-[8pt] leading-[1.1]">
              (номер проекта, чертежа, дата)
            </div>
          </div>
        </div>

        <div className="flex items-start gap-2.5">
          <span className="shrink-0 pt-[1px] leading-[1.2]">
            для строительства на участке трубопровода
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

        {/* Пункт 1 */}
        <div>
          <div className="ntd-ruled-lines min-h-[15.5pt]">
            <span className="ntd-ruled-label pb-[2px]">
              1. Осмотром геометрических размеров и маркировки
            </span>
            <span className="italic">{itemDescriptions || baseProductTitle || '\u00A0'}</span>
          </div>
          <div className="text-center text-[8pt] leading-[1.1]">
            (труб, деталей, силовых поясов и т.д.)
          </div>
        </div>

        <div className="flex items-start gap-2.5">
          <span className="shrink-0 pt-[1px] leading-[1.2]">
            совместно с проектом и сопроводительной документацией
          </span>
          <div className="flex-1 min-w-0">
            <div className="border-b border-black px-2 min-h-[14.5pt] leading-[1.2] italic">
              {allDocsText || '\u00A0'}
            </div>
            <div className="text-center text-[8pt] leading-[1.1]">
              (сертификатами, паспортами)
            </div>
          </div>
        </div>

        <div>
          <div className="ntd-ruled-lines min-h-[15.5pt]">
            <span className="ntd-ruled-label pb-[2px]">на изделия установлено, что</span>
            <span className="italic">{baseProductTitle || '\u00A0'}</span>
          </div>
          <div className="text-center text-[8pt] leading-[1.1]">
            (труб, деталей, силовых поясов и т.д.)
          </div>
        </div>

        <div>
          <div className="ntd-ruled-lines min-h-[15.5pt]">
            <span className="ntd-ruled-label pb-[2px]">по своим геометрическим размерам</span>
            <span className="italic">{geometrySummary || '\u00A0'}</span>
          </div>
          <div className="text-center text-[8pt] leading-[1.1]">
            (для труб указать диаметр, толщину стенки, мм, для отводов - угол изгиба, град. и т.д.)
          </div>
        </div>

        <div className="flex items-start gap-2.5">
          <span className="shrink-0 pt-[1px] leading-[1.2]">
            и номеру технических условий, указанному на изделии,
          </span>
          <div className="flex-1 min-w-0">
            <div className="border-b border-black px-2 min-h-[14.5pt] text-center leading-[1.2] italic">
              {hasRejected ? 'не соответствует' : 'соответствует'}
            </div>
            <div className="text-center text-[8pt] leading-[1.1]">
              (соответствует, не соответствует)
            </div>
          </div>
          <span className="shrink-0 pt-[1px] leading-[1.2]">проекту,</span>
        </div>

        <div className="flex items-baseline gap-2.5">
          <span className="shrink-0 leading-[1.2]">рабочие чертежи №</span>
          <span className="min-w-[60mm] border-b border-black px-2 leading-[1.2] italic">
            {rdCode || '\u00A0'}
          </span>
        </div>

        {/* Пункт 2 */}
        <div className="pt-[2px]">
          <div className="flex items-baseline gap-2">
            <span className="shrink-0 leading-[1.2]">2. Сопроводительная документация</span>
            <span className="flex-1 border-b border-black px-2 min-h-[14.5pt] leading-[1.2] italic">
              {allDocsText || '\u00A0'}
            </span>
          </div>
          <div className="leading-[1.25] pt-[2px]">
            {hasRejected ? 'имеется с замечаниями.' : 'имеется в полном комплекте.'}
          </div>
        </div>

        {/* Пункт 3 */}
        <div className="pt-[1px]">
          <div className="flex items-start gap-2.5">
            <span className="shrink-0 pt-[1px] leading-[1.2]">
              3. Характеристики механических свойств
            </span>
            <div className="flex-1 min-w-0">
              <div className="border-b border-black px-2 min-h-[14.5pt] text-center leading-[1.2] italic">
                по данным сопроводительной документации
              </div>
              <div className="text-center text-[8pt] leading-[1.1]">
                (по данным сопроводительной документации, при необходимости - результатам испытаний)
              </div>
            </div>
          </div>

          <div className="flex items-baseline gap-2.5 mt-[2px]">
            <span className="shrink-0 leading-[1.2]">соответствуют требованиям проекта</span>
            <span className="flex-1 border-b border-black px-2 min-h-[14.5pt] leading-[1.2] italic">
              {rdCode || '\u00A0'}
            </span>
          </div>

          <div className="flex items-baseline gap-2.5 mt-[2px]">
            <span className="shrink-0 leading-[1.2]">технических условий</span>
            <span className="flex-1 border-b border-black px-2 min-h-[14.5pt] leading-[1.2] italic">
              {ntdSummary || '\u00A0'}
            </span>
          </div>
        </div>

        {(customConclusion || uploadedDocsText.length > 0) && (
          <div className="pt-1 space-y-1 text-[9.5pt]">
            {customConclusion && (
              <div className="ntd-ruled-lines min-h-[15.5pt]">
                <span className="ntd-ruled-label pb-[2px]">Заключение комиссии:</span>
                <span className="italic">{customConclusion}</span>
              </div>
            )}
            {uploadedDocsText.length > 0 && (
              <div className="ntd-ruled-lines min-h-[15.5pt]">
                <span className="ntd-ruled-label pb-[2px]">Приложения:</span>
                <span className="italic">{uploadedDocsText.join('; ')}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Подписи представителей (строго под линиями без табличных рамок) */}
      <div className="mt-5 space-y-3 text-[10pt]">
        {vsnSlots.map((slot) => {
          const m = slot.member;
          return (
            <div key={slot.roleKey} className="flex items-start gap-4">
              <div className="w-[27%] shrink-0 whitespace-pre-line leading-[1.15]">
                {slot.roleTitleSignature}
              </div>
              <div className="flex-1 grid grid-cols-[1.5fr_1fr_0.85fr] items-start gap-4 pt-1">
                <div>
                  <div className="border-b border-black px-1 min-h-[14.5pt] text-center leading-[1.2] italic">
                    {m?.fullName?.trim() || '\u00A0'}
                  </div>
                  <div className="text-center text-[8pt] leading-[1.1]">
                    (Фамилия И.О.)
                  </div>
                </div>
                <div>
                  <div className="border-b border-black min-h-[14.5pt]">&nbsp;</div>
                  <div className="text-center text-[8pt] leading-[1.1]">(подпись)</div>
                </div>
                <div>
                  <div className="border-b border-black px-1 min-h-[14.5pt] text-center leading-[1.2] italic">
                    {m ? formatDateShortRu(act.actDate) || '\u00A0' : '\u00A0'}
                  </div>
                  <div className="text-center text-[8pt] leading-[1.1]">(дата)</div>
                </div>
              </div>
            </div>
          );
        })}

        {extraMembers.map((m, idx) => (
          <div key={`extra-sig-${idx}`} className="flex items-start gap-4">
            <div className="w-[27%] shrink-0 leading-[1.15]">
              {m.roleLabel || 'Представитель'}
            </div>
            <div className="flex-1 grid grid-cols-[1.5fr_1fr_0.85fr] items-start gap-4 pt-1">
              <div>
                <div className="border-b border-black px-1 min-h-[14.5pt] text-center leading-[1.2] italic">
                  {m.fullName?.trim() || '\u00A0'}
                </div>
                <div className="text-center text-[8pt] leading-[1.1]">
                  (Фамилия И.О.)
                </div>
              </div>
              <div>
                <div className="border-b border-black min-h-[14.5pt]">&nbsp;</div>
                <div className="text-center text-[8pt] leading-[1.1]">(подпись)</div>
              </div>
              <div>
                <div className="border-b border-black px-1 min-h-[14.5pt] text-center leading-[1.2] italic">
                  {formatDateShortRu(act.actDate) || '\u00A0'}
                </div>
                <div className="text-center text-[8pt] leading-[1.1]">(дата)</div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
