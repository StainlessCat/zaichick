import React from 'react';
import {
  IC_DOC_TYPE_LABELS,
  type IncomingControlAct,
} from '../../../types/incomingControl';
import { normalizeInspectionMode } from '../incomingControlHelpers';
import {
  collectUniqueNtdList,
  formatDateLongRu,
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
  const constructionObjectText = (act.constructionObject || act.objectName || '').trim();
  const inspectionWord =
    normalizeInspectionMode(act.inspectionType) === 'Выборочный'
      ? 'выборочный'
      : 'сплошной';
  const hasRejected = act.items.some((i) => i.verdict === 'rejected');
  const qtySummary = summarizeActQuantities(act.items);
  const ntdSummary = collectUniqueNtdList(act.items);

  const baseProductTitle = productName;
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

  const allDocsText = [...certEntries, ...supportingDocEntries]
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
    <div className="ic-print-sheet ntd-times-font mx-auto w-[210mm] min-h-[297mm] bg-white pt-[13mm] pr-[10mm] pb-[12mm] pl-[20mm] text-[10pt] leading-[1.2] font-normal text-black shadow-lg">
      {/* Верхняя шапка бланка по ВСН 012-88 (часть II) Форма № 3.3 */}
      <table className="w-full table-fixed border-collapse text-[9.5pt] leading-[1.15]">
        <colgroup>
          <col className="w-[43%]" />
          <col className="w-[57%]" />
        </colgroup>
        <tbody>
          <tr>
            <td className="align-top p-0 pr-[5mm]">
              <div className="space-y-[2.5pt]">
                <div className="flex items-baseline gap-1.5">
                  <span className="shrink-0">Министерство</span>
                  <span className="flex-1 min-w-0 border-b border-black px-1 min-h-[12.5pt] leading-[12.5pt] italic">
                    {act.orgMinistry?.trim() || '\u00A0'}
                  </span>
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="shrink-0">Объединение, трест</span>
                  <span className="flex-1 min-w-0 border-b border-black px-1 min-h-[12.5pt] leading-[12.5pt] italic">
                    {act.orgTrust?.trim() || '\u00A0'}
                  </span>
                </div>
                <div className="pt-[5pt] flex items-baseline gap-1.5">
                  <span className="shrink-0">СМУ, СУ, ПМК, КТП</span>
                  <span className="flex-1 min-w-0 border-b border-black px-1 min-h-[12.5pt] leading-[12.5pt] italic">
                    {act.orgSmu?.trim() || '\u00A0'}
                  </span>
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="shrink-0">Участок</span>
                  <span className="flex-1 min-w-0 border-b border-black px-1 min-h-[12.5pt] leading-[12.5pt] italic">
                    {act.orgSite?.trim() || '\u00A0'}
                  </span>
                </div>
              </div>
            </td>
            <td className="align-top p-0">
              <div>Форма № 3.3 (рекомендуемая)</div>
              <div className="flex items-start gap-1.5 mt-[2pt]">
                <span className="shrink-0 leading-[12.5pt]">Основание</span>
                <div className="flex-1 min-w-0 text-center">
                  <div className="border-b border-black px-1 min-h-[12.5pt] leading-[12.5pt]">
                    ВСН 012-88 (часть II)
                  </div>
                  <div className="text-[7.5pt] leading-[1.1] pt-[1pt]">
                    Миннефтегазстрой
                  </div>
                </div>
              </div>
              <div className="mt-[3pt] ntd-ruled-lines text-[9.5pt] min-h-[13.5pt]">
                <span className="ntd-ruled-label pb-[1px]">Строительство:</span>
                <span className="italic">{act.constructionProject?.trim() || '\u00A0'}</span>
              </div>
              <div className="mt-[3pt] ntd-ruled-lines text-[9.5pt] min-h-[13.5pt]">
                <span className="ntd-ruled-label pb-[1px]">Объект:</span>
                <span className="italic">{constructionObjectText || '\u00A0'}</span>
              </div>
            </td>
          </tr>
        </tbody>
      </table>

      {/* Заголовок и дата в строгой последовательности */}
      <div className="mt-[7pt] text-center">
        <div className="text-[11pt] leading-[1.2]">
          <span className="font-bold">АКТ №</span>{' '}
          <span className="inline-block min-w-[24mm] border-b border-black px-2 font-bold align-baseline">
            {act.actNumber || '\u00A0'}
          </span>
        </div>
        <div className="mt-[2pt] text-[10.5pt] font-bold leading-[1.15]">
          о результатах проверки изделий
        </div>
        <div className="mt-[3pt] text-left">
          <div className="ntd-ruled-lines text-center text-[10pt] italic min-h-[13.5pt]">
            {titleItemsSummary || '\u00A0'}
          </div>
          <div className="text-center text-[7.5pt] leading-[1.1] pt-[1pt]">
            (вид изделий: трубы, детали, синтетические силовые пояса для балластирующих устройств, ...)
          </div>
        </div>
        <div className="mt-[2pt] text-[10pt] leading-[1.15]">
          на соответствие техдокументации
        </div>
        <div className="mt-[2pt] text-[10pt] leading-[1.2]">
          <span className="font-bold">от</span>{' '}
          <span className="inline-block min-w-[52mm] border-b border-black px-2 text-center italic align-baseline">
            {formatDateLongRu(act.actDate)}
          </span>
        </div>
      </div>

      {/* Состав комиссии */}
      <div className="mt-[6pt] space-y-[2.5pt]">
        <div className="text-[10pt] leading-[1.15]">Составлен представителями:</div>
        {vsnSlots.map((slot) => {
          const m = slot.member;
          const memberLine = m
            ? [m.position, m.organization, m.fullName]
                .map((s) => (s || '').trim())
                .filter(Boolean)
                .join(' ')
            : '';
          return (
            <div key={slot.roleKey} className="flex items-start gap-2">
              <span className="shrink-0 leading-[13.5pt] text-[10pt]">
                {slot.roleTitleInline}
              </span>
              <span className="inline-flex flex-col flex-1 min-w-0 align-baseline">
                <span className="ntd-ruled-lines w-full px-1.5 min-h-[13.5pt] text-[9.5pt] italic">
                  {memberLine || '\u00A0'}
                </span>
                <span className="text-center text-[7.5pt] leading-[1.1] pt-[1pt]">
                  (должность, организация, фамилия, инициалы)
                </span>
              </span>
            </div>
          );
        })}
        {extraMembers.map((m, idx) => {
          const memberLine = [m.position, m.organization, m.fullName]
            .map((s) => (s || '').trim())
            .filter(Boolean)
            .join(' ');
          return (
            <div key={`extra-top-${idx}`} className="flex items-start gap-2">
              <span className="shrink-0 leading-[13.5pt] text-[10pt]">
                {m.roleLabel || 'представителя'}
              </span>
              <span className="inline-flex flex-col flex-1 min-w-0 align-baseline">
                <span className="ntd-ruled-lines w-full px-1.5 min-h-[13.5pt] text-[9.5pt] italic">
                  {memberLine || '\u00A0'}
                </span>
                <span className="text-center text-[7.5pt] leading-[1.1] pt-[1pt]">
                  (должность, организация, фамилия, инициалы)
                </span>
              </span>
            </div>
          );
        })}
      </div>

      {/* Повествовательная часть бланка ВСН 012-88 (часть II) Форма № 3.3 */}
      <div className="mt-[5pt] space-y-[3.5pt] text-[10pt]">
        <div className="leading-[1.15]">в том, что</div>

        <div className="flex items-start gap-1.5">
          <span className="shrink-0 leading-[13.5pt]">произведен</span>
          <span className="inline-flex flex-col shrink-0 min-w-[26mm] align-baseline">
            <span className="border-b border-black px-1.5 min-h-[13.5pt] leading-[13.5pt] text-center italic">
              {inspectionWord}
            </span>
            <span className="text-center text-[7pt] leading-[1.1] pt-[1pt] whitespace-nowrap">
              (сплошной, выборочный)
            </span>
          </span>
          <span className="shrink-0 leading-[13.5pt]">осмотр</span>
          <span className="inline-flex flex-col flex-1 min-w-[45mm] align-baseline">
            <span className="ntd-ruled-lines px-1.5 min-h-[13.5pt] italic">
              {baseProductTitle || '\u00A0'}
            </span>
            <span className="text-center text-[7.5pt] leading-[1.1] pt-[1pt]">
              (наименование изделий)
            </span>
          </span>
        </div>

        <div className="flex items-start gap-2">
          <span className="shrink-0 leading-[13.5pt]">предназначенных проектом</span>
          <span className="inline-flex flex-col flex-1 min-w-[45mm] align-baseline">
            <span className="ntd-ruled-lines px-1.5 min-h-[13.5pt] italic">
              {rdCode || '\u00A0'}
            </span>
            <span className="text-center text-[7.5pt] leading-[1.1] pt-[1pt]">
              (номер проекта, чертежа, дата)
            </span>
          </span>
        </div>

        <div className="flex items-start gap-2">
          <span className="shrink-0 leading-[13.5pt]">
            для строительства на участке трубопровода
          </span>
          <span className="inline-flex flex-col flex-1 min-w-[55mm] align-baseline">
            <span className="ntd-ruled-lines px-1.5 min-h-[13.5pt] italic">
              {act.pipelineBinding?.trim() || '\u00A0'}
            </span>
            <span className="text-center text-[7.5pt] leading-[1.1] pt-[1pt]">
              (привязка, км/ПК)
            </span>
          </span>
        </div>

        {/* Пункт 1 */}
        <div>
          <div className="ntd-ruled-lines min-h-[13.5pt]">
            <span className="ntd-ruled-label pb-[1px]">
              1. Осмотром геометрических размеров и маркировки
            </span>
            <span className="italic">{itemDescriptions || baseProductTitle || '\u00A0'}</span>
          </div>
          <div className="text-center text-[7.5pt] leading-[1.1] pt-[1pt]">
            (труб, деталей, силовых поясов и т.д.)
          </div>
        </div>

        <div className="flex items-start gap-1.5">
          <span className="shrink-0 leading-[13.5pt]">совместно с проектом и</span>
          <span className="inline-flex flex-col shrink-0 align-baseline">
            <span className="leading-[13.5pt]">сопроводительной документацией</span>
            <span className="text-center text-[7pt] leading-[1.1] pt-[1pt]">
              (сертификатами, паспортами)
            </span>
          </span>
          <span className="flex-1 min-w-[42mm] ntd-ruled-lines px-1.5 min-h-[13.5pt] italic">
            {allDocsText || '\u00A0'}
          </span>
        </div>

        <div>
          <div className="ntd-ruled-lines min-h-[13.5pt]">
            <span className="ntd-ruled-label pb-[1px]">на изделия установлено, что</span>
            <span className="italic">{baseProductTitle || '\u00A0'}</span>
          </div>
          <div className="text-center text-[7.5pt] leading-[1.1] pt-[1pt]">
            (труб, деталей, силовых поясов и т.д.)
          </div>
        </div>

        <div>
          <div className="ntd-ruled-lines min-h-[13.5pt]">
            <span className="ntd-ruled-label pb-[1px]">по своим геометрическим размерам</span>
            <span className="italic">{geometrySummary || '\u00A0'}</span>
          </div>
          <div className="text-center text-[7.5pt] leading-[1.1] pt-[1pt]">
            (для труб указать диаметр, толщину стенки, мм, для отводов — угол изгиба, град. и т.д.)
          </div>
        </div>

        <div className="leading-[14pt]">
          <span>и номеру технических условий, указанному на изделии, </span>
          <span className="inline-flex flex-col align-baseline mx-[2pt] min-w-[34mm]">
            <span className="border-b border-black px-1.5 min-h-[13pt] leading-[13pt] text-center italic">
              {hasRejected ? 'не соответствует' : 'соответствует'}
            </span>
            <span className="text-center text-[7pt] leading-[1.1] pt-[1pt]">
              (соответствует, не соответствует)
            </span>
          </span>
          <span> проекту, рабочим чертежам № </span>
          <span className="inline-block min-w-[38mm] border-b border-black px-1.5 min-h-[13pt] leading-[13pt] italic align-baseline">
            {rdCode || '\u00A0'}
          </span>
          <span> и техническим условиям </span>
          <span className="inline-block min-w-[44mm] border-b border-black px-1.5 min-h-[13pt] leading-[13pt] italic align-baseline">
            {ntdSummary || '\u00A0'}
          </span>
          <span>.</span>
        </div>

        {/* Пункт 2 */}
        <div className="pt-[2pt]">
          <div className="flex items-start gap-2">
            <span className="shrink-0 leading-[13.5pt]">2. Сопроводительная документация</span>
            <span className="inline-flex flex-col flex-1 min-w-[55mm] align-baseline">
              <span className="ntd-ruled-lines px-1.5 min-h-[13.5pt] italic">
                {allDocsText || '\u00A0'}
              </span>
              <span className="text-center text-[7.5pt] leading-[1.1] pt-[1pt]">
                (перечислить паспорта, сертификаты, накладные и др.)
              </span>
            </span>
          </div>
          <div className="leading-[1.2] pt-[1pt]">
            {hasRejected ? 'имеется с замечаниями.' : 'имеется в полном комплекте.'}
          </div>
        </div>

        {/* Пункт 3 */}
        <div className="pt-[1pt]">
          <div className="flex items-start gap-2">
            <span className="shrink-0 leading-[13.5pt]">
              3. Характеристики механических свойств
            </span>
            <span className="inline-flex flex-col flex-1 min-w-[55mm] align-baseline">
              <span className="border-b border-black px-1.5 min-h-[13.5pt] leading-[13.5pt] text-center italic">
                по данным сопроводительной документации
              </span>
              <span className="text-center text-[7.5pt] leading-[1.1] pt-[1pt]">
                (по данным сопроводительной документации, при необходимости — результатам испытаний)
              </span>
            </span>
          </div>

          <div className="mt-[2pt] leading-[14pt]">
            <span>соответствуют требованиям проекта </span>
            <span className="inline-block min-w-[42mm] border-b border-black px-1.5 min-h-[13pt] leading-[13pt] italic align-baseline">
              {rdCode || '\u00A0'}
            </span>
            <span> и технических условий </span>
            <span className="inline-block min-w-[48mm] border-b border-black px-1.5 min-h-[13pt] leading-[13pt] italic align-baseline">
              {ntdSummary || '\u00A0'}
            </span>
            <span>.</span>
          </div>
        </div>

        {(customConclusion || uploadedDocsText.length > 0) && (
          <div className="pt-[2pt] space-y-[2pt] text-[9.5pt]">
            {customConclusion && (
              <div className="ntd-ruled-lines min-h-[13.5pt]">
                <span className="ntd-ruled-label pb-[1px]">Заключение комиссии:</span>
                <span className="italic">{customConclusion}</span>
              </div>
            )}
            {uploadedDocsText.length > 0 && (
              <div className="ntd-ruled-lines min-h-[13.5pt]">
                <span className="ntd-ruled-label pb-[1px]">Приложения:</span>
                <span className="italic">{uploadedDocsText.join('; ')}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Подписи представителей (компактная табличная сетка без рамок и обрезки) */}
      <table className="w-full table-fixed border-collapse mt-[8pt] text-[10pt]">
        <colgroup>
          <col className="w-[33%]" />
          <col className="w-[27%]" />
          <col className="w-[21%]" />
          <col className="w-[19%]" />
        </colgroup>
        <tbody>
          {vsnSlots.map((slot) => {
            const m = slot.member;
            return (
              <tr key={slot.roleKey} className="ic-sig-row">
                <td className="align-top p-0 pr-[4mm] pt-[1pt] pb-[5pt] leading-[1.15] whitespace-pre-line">
                  {slot.roleTitleSignature}
                </td>
                <td className="align-top p-0 px-[2.5mm] pb-[5pt]">
                  <div className="border-b border-black px-1 min-h-[13.5pt] leading-[13.5pt] text-center italic">
                    {m?.fullName?.trim() || '\u00A0'}
                  </div>
                  <div className="text-center text-[7.5pt] leading-[1.1] pt-[1pt]">
                    (Фамилия И.О.)
                  </div>
                </td>
                <td className="align-top p-0 px-[2.5mm] pb-[5pt]">
                  <div className="border-b border-black min-h-[13.5pt] leading-[13.5pt]">
                    {'\u00A0'}
                  </div>
                  <div className="text-center text-[7.5pt] leading-[1.1] pt-[1pt]">
                    (подпись)
                  </div>
                </td>
                <td className="align-top p-0 pl-[2.5mm] pb-[5pt]">
                  <div className="border-b border-black px-1 min-h-[13.5pt] leading-[13.5pt] text-center italic">
                    {m ? formatDateShortRu(act.actDate) || '\u00A0' : '\u00A0'}
                  </div>
                  <div className="text-center text-[7.5pt] leading-[1.1] pt-[1pt]">
                    (дата)
                  </div>
                </td>
              </tr>
            );
          })}

          {extraMembers.map((m, idx) => (
            <tr key={`extra-sig-${idx}`} className="ic-sig-row">
              <td className="align-top p-0 pr-[4mm] pt-[1pt] pb-[5pt] leading-[1.15]">
                {m.roleLabel || 'Представитель'}
              </td>
              <td className="align-top p-0 px-[2.5mm] pb-[5pt]">
                <div className="border-b border-black px-1 min-h-[13.5pt] leading-[13.5pt] text-center italic">
                  {m.fullName?.trim() || '\u00A0'}
                </div>
                <div className="text-center text-[7.5pt] leading-[1.1] pt-[1pt]">
                  (Фамилия И.О.)
                </div>
              </td>
              <td className="align-top p-0 px-[2.5mm] pb-[5pt]">
                <div className="border-b border-black min-h-[13.5pt] leading-[13.5pt]">
                  {'\u00A0'}
                </div>
                <div className="text-center text-[7.5pt] leading-[1.1] pt-[1pt]">
                  (подпись)
                </div>
              </td>
              <td className="align-top p-0 pl-[2.5mm] pb-[5pt]">
                <div className="border-b border-black px-1 min-h-[13.5pt] leading-[13.5pt] text-center italic">
                  {formatDateShortRu(act.actDate) || '\u00A0'}
                </div>
                <div className="text-center text-[7.5pt] leading-[1.1] pt-[1pt]">
                  (дата)
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
