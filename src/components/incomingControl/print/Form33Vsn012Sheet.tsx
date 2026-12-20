import React from 'react';
import {
  IC_DOC_TYPE_LABELS,
  type IncomingControlAct,
} from '../../../types/incomingControl';
import type { FacilityObject } from '../../../types/welding';
import type { SvokRdEntry } from '../../../utils/svokValidation';
import { normalizeInspectionMode } from '../incomingControlHelpers';
import {
  cleanCommaFragments,
  cleanPunctuationEdges,
  collectUniqueNtdList,
  formatDateLongRu,
  formatDateShortRu,
  formatFioNonBreaking,
  formatItemIdentParts,
  formatNoValue,
  formatRdCodeWithSvokRevision,
  formatVsn012ExtraRoleTitle,
  mapCommissionToVsn012Slots,
  normalizeNoSignSpaces,
  normalizeRdCodeForPrint,
  preventSingleWordAfterSentence,
  resolveSvokRdTitleForAct,
  summarizeActQuantities,
} from './printFormatters';

interface Form33Vsn012SheetProps {
  act: IncomingControlAct;
  facilities?: FacilityObject[];
  svokEntries?: SvokRdEntry[];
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

export const Form33Vsn012Sheet: React.FC<Form33Vsn012SheetProps> = ({
  act,
  facilities = [],
  svokEntries,
}) => {
  const firstItem = act.items[0];
  const rdCode = normalizeRdCodeForPrint(act.rdCode || firstItem?.rdCode || '');
  const rdCodeWithRevision = formatRdCodeWithSvokRevision(
    rdCode,
    act,
    facilities,
    svokEntries
  );
  const productName = firstItem?.productName?.trim() || '';
  const constructionObjectText = (act.constructionObject || act.objectName || '').trim();
  const svokRdTitle = resolveSvokRdTitleForAct(rdCode, act, facilities, svokEntries);
  const siteSectionText =
    svokRdTitle ||
    cleanCommaFragments([act.orgSite, act.pipelineBinding]) ||
    constructionObjectText;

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
  const projectText = preventSingleWordAfterSentence(
    cleanPunctuationEdges(act.constructionProject)
  );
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

  // Форма № 3.3 п. 1 («по своим геометрическим размерам»): выводим ТОЛЬКО значение из поля «Геометрия»
  const geometrySummary = Array.from(
    new Set(
      act.items
        .map((item) => (item.geometry || '').trim())
        .filter(Boolean)
    )
  ).join('; ');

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

  const STANDARD_PRESET_LABELS = new Set([
    'представитель субподрядчика',
    'ск подрядчика',
    'ск застройщика / тех. заказчика',
    'застройщик / тех. заказчик',
  ]);

  const resolvePreambleRole = (defaultRole: string, rawRoleLabel?: string | null) => {
    const custom = (rawRoleLabel || '').trim();
    if (custom && !STANDARD_PRESET_LABELS.has(custom.toLowerCase())) {
      return custom;
    }
    return defaultRole;
  };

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
    const posText = (position || '').trim();
    const orgText = (organization || '').trim();
    const rightText = formatFioNonBreaking(fullName);

    return (
      <div key={key} className="pt-[1pt] text-black">
        <div className="text-[9.5pt] leading-[1.1]">{roleHeading}</div>
        <div className="border-b border-black w-full min-h-[12.5pt] pb-[1px] text-[9pt] leading-[1.15] italic flex items-end justify-between gap-2 px-1">
          <div className="w-2/3 max-w-[66.666%] text-left">
            {posText ? <div>{renderTextWithBoundNo(posText)}</div> : null}
            {orgText ? <div>{renderTextWithBoundNo(orgText)}</div> : null}
            {!posText && !orgText ? <div>{'\u00A0'}</div> : null}
          </div>
          <span className="shrink-0 text-right whitespace-nowrap">
            {rightText || '\u00A0'}
          </span>
        </div>
        <div className="text-center text-[7pt] leading-[1.05] pt-[0.5pt]">
          (должность, организация, фамилия, инициалы)
        </div>
      </div>
    );
  };

  const renderSignatureRow = (
    key: string,
    roleTitle: string,
    fullName?: string,
    hasMember?: boolean
  ) => (
    <tr key={key} className="ic-sig-row bg-transparent text-black">
      <td className="align-bottom p-0 pr-[3.5mm] pb-[2.5pt] bg-transparent text-black">
        <div className="min-h-[21pt] flex flex-col justify-end text-[9.5pt] leading-[10.5pt] whitespace-pre-line">
          {roleTitle}
        </div>
        <div className="text-[7pt] leading-[1.05] pt-[0.5pt] select-none" aria-hidden="true">
          {'\u00A0'}
        </div>
      </td>
      <td className="align-bottom p-0 px-[2mm] pb-[2.5pt] bg-transparent text-black">
        <div className="border-b border-black px-1 h-[13pt] leading-[13pt] text-center italic truncate">
          {fullName?.trim() || '\u00A0'}
        </div>
        <div className="text-center text-[7pt] leading-[1.05] pt-[0.5pt]">
          (Фамилия И.О.)
        </div>
      </td>
      <td className="align-bottom p-0 px-[2mm] pb-[2.5pt] bg-transparent text-black">
        <div className="border-b border-black h-[13pt] leading-[13pt]">
          {'\u00A0'}
        </div>
        <div className="text-center text-[7pt] leading-[1.05] pt-[0.5pt]">
          (подпись)
        </div>
      </td>
      <td className="align-bottom p-0 pl-[2mm] pb-[2.5pt] bg-transparent text-black">
        <div className="border-b border-black px-1 h-[13pt] leading-[13pt] text-center italic whitespace-nowrap">
          {hasMember ? formatDateShortRu(act.actDate) || '\u00A0' : '\u00A0'}
        </div>
        <div className="text-center text-[7pt] leading-[1.05] pt-[0.5pt]">
          (дата)
        </div>
      </td>
    </tr>
  );

  return (
    <div className="ic-print-sheet ic-print-sheet-33 ntd-times-font mx-auto w-[210mm] min-h-[297mm] bg-white pt-[10mm] pr-[10mm] pb-[9mm] pl-[20mm] text-[9.5pt] leading-[1.15] font-normal text-black shadow-lg">
      {/* Соосная 4-строчная шапка бланка по ВСН 012-88 (часть II) Форма № 3.3 */}
      <table className="w-full table-fixed border-collapse text-[9pt] leading-[12.5pt] text-black">
        <colgroup>
          <col className="w-[43%]" />
          <col className="w-[57%]" />
        </colgroup>
        <tbody>
          <tr>
            <td className="align-baseline p-0 pr-[5mm] pb-[1pt] bg-transparent text-black">
              <div className="flex items-baseline gap-1.5">
                <span className="shrink-0 leading-[12.5pt]">Министерство</span>
                <span className="flex-1 min-w-0 border-b border-black px-1 min-h-[12.5pt] leading-[12.5pt] italic">
                  {ministryText ? renderTextWithBoundNo(ministryText) : '\u00A0'}
                </span>
              </div>
            </td>
            <td className="align-baseline p-0 pb-[1pt] bg-transparent text-black">
              <div className="leading-[12.5pt]">
                {renderTextWithBoundNo('Форма №\u00A03.3 (рекомендуемая)')}
              </div>
            </td>
          </tr>
          <tr>
            <td className="align-top p-0 pr-[5mm] pb-[1pt] bg-transparent text-black">
              <div className="flex items-baseline gap-1.5">
                <span className="shrink-0 leading-[12.5pt]">Объединение, трест</span>
                <span className="flex-1 min-w-0 border-b border-black px-1 min-h-[12.5pt] leading-[12.5pt] italic">
                  {trustText ? renderTextWithBoundNo(trustText) : '\u00A0'}
                </span>
              </div>
            </td>
            <td className="align-top p-0 pb-[1pt] bg-transparent text-black">
              <div className="flex items-start gap-1.5">
                <span className="shrink-0 leading-[12.5pt]">Основание</span>
                <div className="flex-1 min-w-0 text-center">
                  <div className="border-b border-black px-1 min-h-[12.5pt] leading-[12.5pt]">
                    ВСН 012-88 (часть II)
                  </div>
                  <div className="text-[7pt] leading-[1.05] pt-[0.5pt]">
                    Миннефтегазстрой
                  </div>
                </div>
              </div>
            </td>
          </tr>
          <tr>
            <td className="align-top p-0 pr-[5mm] pt-[1pt] pb-[1pt] bg-transparent text-black">
              <div className="flex items-baseline gap-1.5">
                <span className="shrink-0 leading-[12.5pt]">СМУ, СУ, ПМК, КТП</span>
                <span className="flex-1 min-w-0 border-b border-black px-1 min-h-[12.5pt] leading-[12.5pt] italic">
                  {smuText ? renderTextWithBoundNo(smuText) : '\u00A0'}
                </span>
              </div>
            </td>
            <td className="align-top p-0 pt-[1pt] pb-[1pt] bg-transparent text-black">
              <div className="ntd-ruled-lines text-[9pt] min-h-[12.5pt]">
                <span className="ntd-ruled-label pb-[1px]">Строительство:</span>
                <span className="italic">
                  {projectText ? renderTextWithBoundNo(projectText) : '\u00A0'}
                </span>
              </div>
            </td>
          </tr>
          <tr>
            <td className="align-top p-0 pr-[5mm] pt-[1pt] bg-transparent text-black">
              <div className="flex items-baseline gap-1.5">
                <span className="shrink-0 leading-[12.5pt]">Участок</span>
                <span className="flex-1 min-w-0 border-b border-black px-1 min-h-[12.5pt] leading-[12.5pt] italic">
                  {siteText ? renderTextWithBoundNo(siteText) : '\u00A0'}
                </span>
              </div>
            </td>
            <td className="align-top p-0 pt-[1pt] bg-transparent text-black">
              <div className="ntd-ruled-lines text-[9pt] min-h-[12.5pt]">
                <span className="ntd-ruled-label pb-[1px]">Объект:</span>
                <span className="italic">
                  {objectText ? renderTextWithBoundNo(objectText) : '\u00A0'}
                </span>
              </div>
            </td>
          </tr>
        </tbody>
      </table>

      {/* Заголовок и дата в строгой последовательности (вертикальный интервал в 1 строку после шапки) */}
      <div className="mt-[16pt] text-center">
        <div className="text-[10.5pt] leading-[1.15]">
          <span className="inline-flex items-baseline whitespace-nowrap">
            <span className="font-bold">АКТ №{'\u00A0'}</span>
            <span className="inline-block min-w-[26mm] border-b border-black px-2 font-bold align-baseline">
              {actNoClean || '\u00A0'}
            </span>
          </span>
        </div>
        <div className="mt-[1.5pt] text-[10pt] font-bold leading-[1.15]">
          о результатах проверки изделий
        </div>
        <div className="mt-[2pt] text-left">
          <div className="ntd-ruled-lines text-center text-[9.5pt] italic min-h-[13pt]">
            {titleItemsSummary ? renderTextWithBoundNo(titleItemsSummary) : '\u00A0'}
          </div>
          <div className="text-center text-[7pt] leading-[1.05] pt-[0.5pt]">
            (вид изделий: трубы, детали, синтетические силовые пояса для балластирующих устройств, ...)
          </div>
        </div>
        <div className="mt-[1.5pt] text-[9.5pt] leading-[1.15] text-center">
          на соответствие техдокументации
        </div>
        <div className="mt-[1.5pt] text-[9.5pt] leading-[1.15] text-center">
          <span className="inline-flex items-baseline justify-center whitespace-nowrap">
            <span className="font-bold">от</span>{'\u00A0'}
            <span className="inline-block min-w-[50mm] border-b border-black px-2 text-center italic align-baseline">
              {formatDateLongRu(act.actDate)}
            </span>
          </span>
        </div>
      </div>

      {/* Состав комиссии: единая нижняя граница на строке члена комиссии без промежуточных линий между перенесёнными строками */}
      <div className="mt-[3.5pt] space-y-[1pt]">
        <div className="text-[9.5pt] leading-[1.1]">Составлен представителями:</div>
        {vsnSlots.map((slot) =>
          renderRepresentativeRow(
            slot.roleKey,
            resolvePreambleRole(slot.roleTitleInline, slot.member?.roleLabel),
            slot.member?.position,
            slot.member?.organization,
            slot.member?.fullName
          )
        )}
        {extraMembers.map((m, idx) =>
          renderRepresentativeRow(
            `extra-top-${idx}`,
            resolvePreambleRole(
              formatVsn012ExtraRoleTitle(m, { inlineCase: true }),
              m.roleLabel
            ),
            m.position,
            m.organization,
            m.fullName
          )
        )}
      </div>

      {/* Повествовательная часть бланка ВСН 012-88 (часть II) Форма № 3.3 */}
      <div className="mt-[3pt] space-y-[2pt] text-[9.5pt]">
        <div className="leading-[1.1]">в том, что</div>

        <div className="flex items-start gap-1.5">
          <span className="shrink-0 leading-[13pt]">произведен</span>
          <span className="inline-flex flex-col shrink-0 min-w-[26mm] align-baseline">
            <span className="border-b border-black px-1.5 min-h-[13pt] leading-[13pt] text-center italic">
              {inspectionWord}
            </span>
            <span className="text-center text-[7pt] leading-[1.05] pt-[0.5pt] whitespace-nowrap">
              (сплошной, выборочный)
            </span>
          </span>
          <span className="shrink-0 leading-[13pt]">осмотр</span>
          <span className="inline-flex flex-col flex-1 min-w-[45mm] align-baseline">
            <span className="ntd-ruled-lines w-full px-1.5 min-h-[13pt] italic">
              {baseProductTitle ? renderTextWithBoundNo(baseProductTitle) : '\u00A0'}
            </span>
            <span className="text-center text-[7pt] leading-[1.05] pt-[0.5pt]">
              (наименование изделий)
            </span>
          </span>
        </div>

        <div className="flex items-start gap-2">
          <span className="shrink-0 leading-[13pt]">предназначенных проектом</span>
          <span className="inline-flex flex-col flex-1 min-w-[45mm] align-baseline">
            <span className="ntd-ruled-lines w-full px-1.5 min-h-[13pt] italic">
              {rdCodeWithRevision ? renderTextWithBoundNo(rdCodeWithRevision) : '\u00A0'}
            </span>
            <span className="text-center text-[7pt] leading-[1.05] pt-[0.5pt]">
              (номер проекта, чертежа, дата)
            </span>
          </span>
        </div>

        <div className="flex items-start gap-2">
          <span className="shrink-0 leading-[13pt]">
            для строительства на участке трубопровода
          </span>
          <span className="inline-flex flex-col flex-1 min-w-[55mm] align-baseline">
            <span className="ntd-ruled-lines w-full px-1.5 min-h-[13pt] italic">
              {siteSectionText ? renderTextWithBoundNo(siteSectionText) : '\u00A0'}
            </span>
            <span className="text-center text-[7pt] leading-[1.05] pt-[0.5pt]">
              (привязка, км/ПК)
            </span>
          </span>
        </div>

        {/* Пункт 1 */}
        <div>
          <div className="ntd-ruled-lines min-h-[13pt]">
            <span className="ntd-ruled-label pb-[1px]">
              1. Осмотром геометрических размеров и маркировки
            </span>
            <span className="italic">
              {itemDescriptions || baseProductTitle
                ? renderTextWithBoundNo(itemDescriptions || baseProductTitle)
                : '\u00A0'}
            </span>
          </div>
          <div className="text-center text-[7pt] leading-[1.05] pt-[0.5pt]">
            (труб, деталей, силовых поясов и т.д.)
          </div>
        </div>

        <div>
          <div className="ntd-ruled-lines min-h-[13pt]">
            <span className="ntd-ruled-label pb-[1px]">
              совместно с проектом и сопроводительной документацией
            </span>
            <span className="italic">
              {allDocsText ? renderTextWithBoundNo(allDocsText) : '\u00A0'}
            </span>
          </div>
          <div className="text-center text-[7pt] leading-[1.05] pt-[0.5pt]">
            (сертификатами, паспортами)
          </div>
        </div>

        <div>
          <div className="ntd-ruled-lines min-h-[13pt]">
            <span className="ntd-ruled-label pb-[1px]">на изделия установлено, что</span>
            <span className="italic">
              {baseProductTitle ? renderTextWithBoundNo(baseProductTitle) : '\u00A0'}
            </span>
          </div>
          <div className="text-center text-[7pt] leading-[1.05] pt-[0.5pt]">
            (труб, деталей, силовых поясов и т.д.)
          </div>
        </div>

        <div>
          <div className="ntd-ruled-lines min-h-[13pt]">
            <span className="ntd-ruled-label pb-[1px]">по своим геометрическим размерам</span>
            <span className="italic">
              {geometrySummary ? renderTextWithBoundNo(geometrySummary) : '\u00A0'}
            </span>
          </div>
          <div className="text-center text-[7pt] leading-[1.05] pt-[0.5pt]">
            (для труб указать диаметр, толщину стенки, мм, для отводов — угол изгиба, град. и т.д.)
          </div>
        </div>

        <div className="space-y-[1pt]">
          <div className="leading-[13pt]">
            <span>и номеру технических условий, указанному на изделии, </span>
            <span className="inline-flex flex-col align-baseline mx-[2pt] min-w-[34mm]">
              <span className="border-b border-black px-1.5 min-h-[12.5pt] leading-[12.5pt] text-center italic">
                {hasRejected ? 'не соответствует' : 'соответствует'}
              </span>
              <span className="text-center text-[7pt] leading-[1.05] pt-[0.5pt]">
                (соответствует, не соответствует)
              </span>
            </span>
            <span>
              {' '}
              проекту, рабочим чертежам №{'\u00A0'}
              <span className="border-b border-black px-1.5 pb-[0.5px] italic">
                {rdCodeWithRevision ? renderTextWithBoundNo(rdCodeWithRevision) : '—'}
              </span>
            </span>
          </div>
          <div className="flex items-start gap-2">
            <span className="shrink-0 leading-[13pt]">и техническим условиям</span>
            <span className="flex-1 min-w-0 ntd-ruled-lines px-1.5 min-h-[13pt] italic">
              {ntdSummary ? renderTextWithBoundNo(ntdSummary) : '\u00A0'}
            </span>
          </div>
        </div>

        {/* Пункт 2 */}
        <div className="pt-[1pt]">
          <div>
            <div className="ntd-ruled-lines min-h-[13pt]">
              <span className="ntd-ruled-label pb-[1px]">
                2. Сопроводительная документация
              </span>
              <span className="italic">
                {allDocsText ? renderTextWithBoundNo(allDocsText) : '\u00A0'}
              </span>
            </div>
            <div className="text-center text-[7pt] leading-[1.05] pt-[0.5pt]">
              (перечислить паспорта, сертификаты, накладные и др.)
            </div>
          </div>
          <div className="leading-[1.15] pt-[0.5pt]">
            {hasRejected ? 'имеется с замечаниями.' : 'имеется в полном комплекте.'}
          </div>
        </div>

        {/* Пункт 3 */}
        <div className="pt-[0.5pt]">
          <div className="flex items-start gap-2">
            <span className="shrink-0 leading-[13pt]">
              3. Характеристики механических свойств
            </span>
            <span className="inline-flex flex-col flex-1 min-w-[55mm] align-baseline">
              <span className="border-b border-black w-full px-1.5 min-h-[13pt] leading-[13pt] text-left italic">
                по данным сопроводительной документации
              </span>
              <span className="text-center text-[7pt] leading-[1.05] pt-[0.5pt]">
                (по данным сопроводительной документации, при необходимости — результатам испытаний)
              </span>
            </span>
          </div>

          <div className="mt-[1.5pt] space-y-[1pt]">
            <div className="flex items-start gap-2">
              <span className="shrink-0 leading-[13pt]">соответствуют требованиям проекта</span>
              <span className="flex-1 min-w-0 ntd-ruled-lines px-1.5 min-h-[13pt] italic">
                {rdCodeWithRevision ? renderTextWithBoundNo(rdCodeWithRevision) : '\u00A0'}
              </span>
            </div>
            <div className="flex items-start gap-2">
              <span className="shrink-0 leading-[13pt]">и технических условий</span>
              <span className="flex-1 min-w-0 ntd-ruled-lines px-1.5 min-h-[13pt] italic">
                {ntdSummary ? renderTextWithBoundNo(ntdSummary) : '\u00A0'}
              </span>
            </div>
          </div>
        </div>

        {(customConclusion || uploadedDocsText.length > 0) && (
          <div className="pt-[1.5pt] space-y-[1pt] text-[9pt] leading-[1.15] text-black">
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

      {/* Подписи представителей: фиксированная единая высота шага строк для 1- и 2-строчных ролей */}
      <table className="w-full table-fixed border-collapse mt-[4pt] text-[9.5pt] text-black bg-white">
        <colgroup>
          <col className="w-[34%]" />
          <col className="w-[27%]" />
          <col className="w-[21%]" />
          <col className="w-[18%]" />
        </colgroup>
        <tbody>
          {vsnSlots.map((slot) =>
            renderSignatureRow(
              slot.roleKey,
              slot.roleTitleSignature,
              slot.member?.fullName,
              Boolean(slot.member)
            )
          )}

          {extraMembers.map((m, idx) =>
            renderSignatureRow(
              `extra-sig-${idx}`,
              formatVsn012ExtraRoleTitle(m),
              m.fullName,
              true
            )
          )}
        </tbody>
      </table>
    </div>
  );
};
