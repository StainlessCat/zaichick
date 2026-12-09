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
  formatNoValue,
  mapCommissionToVsn012Slots,
  normalizeNoSignSpaces,
  preventSingleWordAfterSentence,
  summarizeActQuantities,
} from './printFormatters';

interface Form33Vsn012SheetProps {
  act: IncomingControlAct;
}

const DEFAULT_CONCLUSION_TEXT =
  'Предъявленные материалы и изделия соответствуют требованиям проектной и нормативной документации, допускаются в монтаж.';

function renderTextWithBoundNo(text: string): React.ReactNode {
  if (!text) return null;
  const normalized = normalizeNoSignSpaces(text);
  const parts = normalized.split(/((?:Зав\.\u00A0)?№\u00A0[^ \t,;)]+)/gu);
  if (parts.length <= 1) return normalized;
  return parts.map((part, idx) =>
    part.includes('№\u00A0') ? (
      <span key={idx} className="whitespace-nowrap">
        {part}
      </span>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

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

  const ministryText = preventSingleWordAfterSentence(act.orgMinistry?.trim() || '');
  const trustText = preventSingleWordAfterSentence(act.orgTrust?.trim() || '');
  const smuText = preventSingleWordAfterSentence(act.orgSmu?.trim() || '');
  const siteText = preventSingleWordAfterSentence(act.orgSite?.trim() || '');
  const projectText = preventSingleWordAfterSentence(act.constructionProject?.trim() || '');
  const objectText = preventSingleWordAfterSentence(constructionObjectText);

  const baseProductTitle = productName;
  const titleItemsSummary = [
    baseProductTitle,
    qtySummary && qtySummary !== '—' ? `в кол-ве ${qtySummary}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  // Форма № 3.3: не выводим изготовителя, сохраняем заводской номер и идентификацию партии/плавки
  const itemDescriptions = act.items
    .map((item) => {
      const ident = formatItemIdentParts(item);
      return [item.productName?.trim(), ident].filter(Boolean).join(', ');
    })
    .filter(Boolean)
    .join('; ');

  // Форма № 3.3: не выводим описание несоответствия, сохраняем заводской номер
  const geometrySummary = act.items
    .map((item) => {
      const ident = formatItemIdentParts(item);
      const qtyPart = `${item.quantity} ${item.unit}${
        item.secondaryQtyNote ? ` (${item.secondaryQtyNote})` : ''
      }`;
      return [
        item.geometry?.trim() || item.productName?.trim(),
        `в кол-ве ${qtyPart}`,
        ident,
      ]
        .filter(Boolean)
        .join(', ');
    })
    .filter(Boolean)
    .join('; ');

  const certEntries = act.items
    .map((item) => {
      const docTitle = normalizeNoSignSpaces(item.certificateTitle?.trim() || 'Паспорт');
      const noPart = formatNoValue(item.certificateNumber);
      const datePart = item.certificateDate ? `от ${formatDateShortRu(item.certificateDate)}` : '';
      if (!noPart && !datePart) return '';
      return [noPart ? `${docTitle} ${noPart}` : docTitle, datePart].filter(Boolean).join(' ');
    })
    .filter(Boolean);

  const supportingDocEntries = (act.supportingDocs || []).map((sd) => {
    const noPart = formatNoValue(sd.number);
    return [
      normalizeNoSignSpaces(sd.title || 'Сопроводительный документ'),
      noPart,
      sd.date ? `от ${formatDateShortRu(sd.date)}` : '',
    ]
      .filter(Boolean)
      .join(' ');
  });

  const allDocsText = [...certEntries, ...supportingDocEntries].filter(Boolean).join(', ');

  const uploadedDocsText = (act.documents || [])
    .map((doc) => {
      const noPart = formatNoValue(doc.docNumber);
      return [
        IC_DOC_TYPE_LABELS[doc.docType] || doc.docType,
        noPart,
        doc.docDate ? `от ${formatDateShortRu(doc.docDate)}` : '',
        doc.issuer ? `— ${doc.issuer}` : '',
      ]
        .filter(Boolean)
        .join(' ');
    })
    .filter(Boolean);

  const customConclusion =
    act.conclusionText?.trim() &&
    act.conclusionText.trim() !== DEFAULT_CONCLUSION_TEXT
      ? act.conclusionText.trim()
      : '';

  const { slots: vsnSlots, extraMembers } = mapCommissionToVsn012Slots(
    act.commissionMembers || []
  );

  const actNoClean = (act.actNumber || '').trim().replace(/^№[ \t\u00A0]*/u, '');

  const renderRepresentativeRow = (
    key: string,
    roleHeading: string,
    position?: string,
    organization?: string,
    fullName?: string
  ) => {
    const leftText = [position, organization]
      .map((s) => (s || '').trim())
      .filter(Boolean)
      .join(' ');
    const rightText = (fullName || '').trim();

    return (
      <div key={key} className="pt-[1.5pt] text-black">
        <div className="text-[10pt] leading-[1.15]">{roleHeading}</div>
        <div className="ntd-ruled-lines w-full min-h-[13.5pt] text-[9.5pt] italic flex items-end justify-between gap-3 px-1">
          <span className="min-w-0 text-left">
            {leftText ? renderTextWithBoundNo(leftText) : '\u00A0'}
          </span>
          {rightText ? (
            <span className="shrink-0 text-right whitespace-nowrap">{rightText}</span>
          ) : null}
        </div>
        <div className="text-center text-[7.5pt] leading-[1.1] pt-[1pt]">
          (должность, организация, фамилия, инициалы)
        </div>
      </div>
    );
  };

  return (
    <div className="ic-print-sheet ntd-times-font mx-auto w-[210mm] min-h-[297mm] bg-white pt-[13mm] pr-[10mm] pb-[12mm] pl-[20mm] text-[10pt] leading-[1.2] font-normal text-black shadow-lg">
      {/* Соосная 4-строчная шапка бланка по ВСН 012-88 (часть II) Форма № 3.3 */}
      <table className="w-full table-fixed border-collapse text-[9.5pt] leading-[13.5pt] text-black">
        <colgroup>
          <col className="w-[43%]" />
          <col className="w-[57%]" />
        </colgroup>
        <tbody>
          <tr>
            <td className="align-baseline p-0 pr-[5mm] pb-[2pt] bg-transparent text-black">
              <div className="flex items-baseline gap-1.5">
                <span className="shrink-0 leading-[13.5pt]">Министерство</span>
                <span className="flex-1 min-w-0 border-b border-black px-1 min-h-[13.5pt] leading-[13.5pt] italic">
                  {ministryText ? renderTextWithBoundNo(ministryText) : '\u00A0'}
                </span>
              </div>
            </td>
            <td className="align-baseline p-0 pb-[2pt] bg-transparent text-black">
              <div className="leading-[13.5pt]">
                {renderTextWithBoundNo('Форма №\u00A03.3 (рекомендуемая)')}
              </div>
            </td>
          </tr>
          <tr>
            <td className="align-top p-0 pr-[5mm] pb-[2pt] bg-transparent text-black">
              <div className="flex items-baseline gap-1.5">
                <span className="shrink-0 leading-[13.5pt]">Объединение, трест</span>
                <span className="flex-1 min-w-0 border-b border-black px-1 min-h-[13.5pt] leading-[13.5pt] italic">
                  {trustText ? renderTextWithBoundNo(trustText) : '\u00A0'}
                </span>
              </div>
            </td>
            <td className="align-top p-0 pb-[2pt] bg-transparent text-black">
              <div className="flex items-start gap-1.5">
                <span className="shrink-0 leading-[13.5pt]">Основание</span>
                <div className="flex-1 min-w-0 text-center">
                  <div className="border-b border-black px-1 min-h-[13.5pt] leading-[13.5pt]">
                    ВСН 012-88 (часть II)
                  </div>
                  <div className="text-[7.5pt] leading-[1.05] pt-[1pt]">
                    Миннефтегазстрой
                  </div>
                </div>
              </div>
            </td>
          </tr>
          <tr>
            <td className="align-top p-0 pr-[5mm] pt-[1.5pt] pb-[2pt] bg-transparent text-black">
              <div className="flex items-baseline gap-1.5">
                <span className="shrink-0 leading-[13.5pt]">СМУ, СУ, ПМК, КТП</span>
                <span className="flex-1 min-w-0 border-b border-black px-1 min-h-[13.5pt] leading-[13.5pt] italic">
                  {smuText ? renderTextWithBoundNo(smuText) : '\u00A0'}
                </span>
              </div>
            </td>
            <td className="align-top p-0 pt-[1.5pt] pb-[2pt] bg-transparent text-black">
              <div className="ntd-ruled-lines text-[9.5pt] min-h-[13.5pt]">
                <span className="ntd-ruled-label pb-[1px]">Строительство:</span>
                <span className="italic">
                  {projectText ? renderTextWithBoundNo(projectText) : '\u00A0'}
                </span>
              </div>
            </td>
          </tr>
          <tr>
            <td className="align-top p-0 pr-[5mm] pt-[1.5pt] bg-transparent text-black">
              <div className="flex items-baseline gap-1.5">
                <span className="shrink-0 leading-[13.5pt]">Участок</span>
                <span className="flex-1 min-w-0 border-b border-black px-1 min-h-[13.5pt] leading-[13.5pt] italic">
                  {siteText ? renderTextWithBoundNo(siteText) : '\u00A0'}
                </span>
              </div>
            </td>
            <td className="align-top p-0 pt-[1.5pt] bg-transparent text-black">
              <div className="ntd-ruled-lines text-[9.5pt] min-h-[13.5pt]">
                <span className="ntd-ruled-label pb-[1px]">Объект:</span>
                <span className="italic">
                  {objectText ? renderTextWithBoundNo(objectText) : '\u00A0'}
                </span>
              </div>
            </td>
          </tr>
        </tbody>
      </table>

      {/* Заголовок и дата в строгой последовательности */}
      <div className="mt-[6pt] text-center">
        <div className="text-[11pt] leading-[1.2]">
          <span className="inline-flex items-baseline whitespace-nowrap">
            <span className="font-bold">АКТ №{'\u00A0'}</span>
            <span className="inline-block min-w-[24mm] border-b border-black px-2 font-bold align-baseline">
              {actNoClean || '\u00A0'}
            </span>
          </span>
        </div>
        <div className="mt-[2pt] text-[10.5pt] font-bold leading-[1.15]">
          о результатах проверки изделий
        </div>
        <div className="mt-[2.5pt] text-left">
          <div className="ntd-ruled-lines text-center text-[10pt] italic min-h-[13.5pt]">
            {titleItemsSummary ? renderTextWithBoundNo(titleItemsSummary) : '\u00A0'}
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

      {/* Состав комиссии: под заголовком роли строка с должностью/организацией слева и ФИО справа */}
      <div className="mt-[5pt] space-y-[2pt]">
        <div className="text-[10pt] leading-[1.15]">Составлен представителями:</div>
        {vsnSlots.map((slot) =>
          renderRepresentativeRow(
            slot.roleKey,
            slot.roleTitleInline,
            slot.member?.position,
            slot.member?.organization,
            slot.member?.fullName
          )
        )}
        {extraMembers.map((m, idx) =>
          renderRepresentativeRow(
            `extra-top-${idx}`,
            m.roleLabel || 'представителя',
            m.position,
            m.organization,
            m.fullName
          )
        )}
      </div>

      {/* Повествовательная часть бланка ВСН 012-88 (часть II) Форма № 3.3 */}
      <div className="mt-[4pt] space-y-[3pt] text-[10pt]">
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
            <span className="ntd-ruled-lines w-full px-1.5 min-h-[13.5pt] italic">
              {baseProductTitle ? renderTextWithBoundNo(baseProductTitle) : '\u00A0'}
            </span>
            <span className="text-center text-[7.5pt] leading-[1.1] pt-[1pt]">
              (наименование изделий)
            </span>
          </span>
        </div>

        <div className="flex items-start gap-2">
          <span className="shrink-0 leading-[13.5pt]">предназначенных проектом</span>
          <span className="inline-flex flex-col flex-1 min-w-[45mm] align-baseline">
            <span className="ntd-ruled-lines w-full px-1.5 min-h-[13.5pt] italic">
              {rdCode ? renderTextWithBoundNo(rdCode) : '\u00A0'}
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
            <span className="ntd-ruled-lines w-full px-1.5 min-h-[13.5pt] italic">
              {act.pipelineBinding?.trim()
                ? renderTextWithBoundNo(act.pipelineBinding.trim())
                : '\u00A0'}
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
            <span className="italic">
              {itemDescriptions || baseProductTitle
                ? renderTextWithBoundNo(itemDescriptions || baseProductTitle)
                : '\u00A0'}
            </span>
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
            {allDocsText ? renderTextWithBoundNo(allDocsText) : '\u00A0'}
          </span>
        </div>

        <div>
          <div className="ntd-ruled-lines min-h-[13.5pt]">
            <span className="ntd-ruled-label pb-[1px]">на изделия установлено, что</span>
            <span className="italic">
              {baseProductTitle ? renderTextWithBoundNo(baseProductTitle) : '\u00A0'}
            </span>
          </div>
          <div className="text-center text-[7.5pt] leading-[1.1] pt-[1pt]">
            (труб, деталей, силовых поясов и т.д.)
          </div>
        </div>

        <div>
          <div className="ntd-ruled-lines min-h-[13.5pt]">
            <span className="ntd-ruled-label pb-[1px]">по своим геометрическим размерам</span>
            <span className="italic">
              {geometrySummary ? renderTextWithBoundNo(geometrySummary) : '\u00A0'}
            </span>
          </div>
          <div className="text-center text-[7.5pt] leading-[1.1] pt-[1pt]">
            (для труб указать диаметр, толщину стенки, мм, для отводов — угол изгиба, град. и т.д.)
          </div>
        </div>

        <div className="space-y-[1.5pt]">
          <div className="leading-[13.5pt]">
            <span>и номеру технических условий, указанному на изделии, </span>
            <span className="inline-flex flex-col align-baseline mx-[2pt] min-w-[34mm]">
              <span className="border-b border-black px-1.5 min-h-[13pt] leading-[13pt] text-center italic">
                {hasRejected ? 'не соответствует' : 'соответствует'}
              </span>
              <span className="text-center text-[7pt] leading-[1.1] pt-[1pt]">
                (соответствует, не соответствует)
              </span>
            </span>
            <span>
              {' '}
              проекту,{' '}
              <span className="whitespace-nowrap">
                рабочим чертежам №{'\u00A0'}
                <span className="italic">{rdCode || '—'}</span>
              </span>
            </span>
          </div>
          <div className="flex items-start gap-2">
            <span className="shrink-0 leading-[13.5pt]">и техническим условиям</span>
            <span className="flex-1 min-w-0 ntd-ruled-lines px-1.5 min-h-[13.5pt] italic">
              {ntdSummary ? renderTextWithBoundNo(ntdSummary) : '\u00A0'}
            </span>
          </div>
        </div>

        {/* Пункт 2 */}
        <div className="pt-[1.5pt]">
          <div className="flex items-start gap-2">
            <span className="shrink-0 leading-[13.5pt]">2. Сопроводительная документация</span>
            <span className="inline-flex flex-col flex-1 min-w-[55mm] align-baseline">
              <span className="ntd-ruled-lines w-full px-1.5 min-h-[13.5pt] italic">
                {allDocsText ? renderTextWithBoundNo(allDocsText) : '\u00A0'}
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
              <span className="border-b border-black w-full px-1.5 min-h-[13.5pt] leading-[13.5pt] text-center italic">
                по данным сопроводительной документации
              </span>
              <span className="text-center text-[7.5pt] leading-[1.1] pt-[1pt]">
                (по данным сопроводительной документации, при необходимости — результатам испытаний)
              </span>
            </span>
          </div>

          <div className="mt-[2pt] space-y-[1.5pt]">
            <div className="leading-[13.5pt]">
              <span>соответствуют требованиям проекта</span>
              {rdCode ? (
                <span className="italic ml-3">{renderTextWithBoundNo(rdCode)}</span>
              ) : null}
            </div>
            <div className="flex items-start gap-2">
              <span className="shrink-0 leading-[13.5pt]">и технических условий</span>
              <span className="flex-1 min-w-0 ntd-ruled-lines px-1.5 min-h-[13.5pt] italic">
                {ntdSummary ? renderTextWithBoundNo(ntdSummary) : '\u00A0'}
              </span>
            </div>
          </div>
        </div>

        {(customConclusion || uploadedDocsText.length > 0) && (
          <div className="pt-[2pt] space-y-[1.5pt] text-[9.5pt] leading-[1.2] text-black">
            {customConclusion && (
              <div>
                <span>Заключение комиссии: </span>
                <span className="italic">{renderTextWithBoundNo(customConclusion)}</span>
              </div>
            )}
            {uploadedDocsText.length > 0 && (
              <div>
                <span>Приложения: </span>
                <span className="italic">
                  {renderTextWithBoundNo(uploadedDocsText.join('; '))}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Подписи представителей: выравнивание по нижнему краю, строго чёрный текст на белом фоне */}
      <table className="w-full table-fixed border-collapse mt-[7pt] text-[10pt] text-black bg-white">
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
              <tr key={slot.roleKey} className="ic-sig-row bg-transparent text-black">
                <td className="align-bottom p-0 pr-[4mm] pt-[1pt] pb-[5pt] leading-[1.15] bg-transparent text-black">
                  <div className="whitespace-pre-line">{slot.roleTitleSignature}</div>
                  <div className="text-[7.5pt] leading-[1.1] pt-[1pt] select-none" aria-hidden="true">
                    {'\u00A0'}
                  </div>
                </td>
                <td className="align-bottom p-0 px-[2.5mm] pb-[5pt] bg-transparent text-black">
                  <div className="border-b border-black px-1 min-h-[13.5pt] leading-[13.5pt] text-center italic">
                    {m?.fullName?.trim() || '\u00A0'}
                  </div>
                  <div className="text-center text-[7.5pt] leading-[1.1] pt-[1pt]">
                    (Фамилия И.О.)
                  </div>
                </td>
                <td className="align-bottom p-0 px-[2.5mm] pb-[5pt] bg-transparent text-black">
                  <div className="border-b border-black min-h-[13.5pt] leading-[13.5pt]">
                    {'\u00A0'}
                  </div>
                  <div className="text-center text-[7.5pt] leading-[1.1] pt-[1pt]">
                    (подпись)
                  </div>
                </td>
                <td className="align-bottom p-0 pl-[2.5mm] pb-[5pt] bg-transparent text-black">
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
            <tr key={`extra-sig-${idx}`} className="ic-sig-row bg-transparent text-black">
              <td className="align-bottom p-0 pr-[4mm] pt-[1pt] pb-[5pt] leading-[1.15] bg-transparent text-black">
                <div>{m.roleLabel || 'Представитель'}</div>
                <div className="text-[7.5pt] leading-[1.1] pt-[1pt] select-none" aria-hidden="true">
                  {'\u00A0'}
                </div>
              </td>
              <td className="align-bottom p-0 px-[2.5mm] pb-[5pt] bg-transparent text-black">
                <div className="border-b border-black px-1 min-h-[13.5pt] leading-[13.5pt] text-center italic">
                  {m.fullName?.trim() || '\u00A0'}
                </div>
                <div className="text-center text-[7.5pt] leading-[1.1] pt-[1pt]">
                  (Фамилия И.О.)
                </div>
              </td>
              <td className="align-bottom p-0 px-[2.5mm] pb-[5pt] bg-transparent text-black">
                <div className="border-b border-black min-h-[13.5pt] leading-[13.5pt]">
                  {'\u00A0'}
                </div>
                <div className="text-center text-[7.5pt] leading-[1.1] pt-[1pt]">
                  (подпись)
                </div>
              </td>
              <td className="align-bottom p-0 pl-[2.5mm] pb-[5pt] bg-transparent text-black">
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
