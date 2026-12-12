import React from 'react';
import {
  IC_DOC_TYPE_LABELS,
  type IncomingControlAct,
} from '../../../types/incomingControl';
import type { FacilityObject } from '../../../types/welding';
import type { SvokRdEntry } from '../../../utils/svokValidation';
import {
  formatCombinedNtd,
  normalizeInspectionMode,
} from '../incomingControlHelpers';
import {
  applyForm21Typography,
  cleanCommaFragments,
  cleanPunctuationEdges,
  collectForm21Block2Documents,
  collectUniqueNtdList,
  formatDateLongRu,
  formatDateShortRu,
  formatItemIdentParts,
  formatNoValue,
  formatSignatoryOrgPosition,
  mapCommissionToSp392Slots,
  resolveSvokRdTitleForAct,
  summarizeActQuantities,
} from './printFormatters';

interface Form21Sp392SheetProps {
  act: IncomingControlAct;
  facilities?: FacilityObject[];
  svokEntries?: SvokRdEntry[];
}

export const Form21Sp392Sheet: React.FC<Form21Sp392SheetProps> = ({
  act,
  facilities = [],
  svokEntries,
}) => {
  const firstItem = act.items[0];
  const rdCode = cleanPunctuationEdges(act.rdCode || firstItem?.rdCode || '');
  const svokRdTitle = resolveSvokRdTitleForAct(rdCode, act, facilities, svokEntries);
  const siteSectionText = applyForm21Typography(
    cleanPunctuationEdges(svokRdTitle || act.pipelineBinding || '')
  );

  // В строку «Наименование МТР и оборудования:» выводим только наименование/марку/типоразмер без поля «Геометрия»
  const productNames = Array.from(
    new Set(
      (act.items || [])
        .map((item) => cleanPunctuationEdges(item.productName))
        .filter(Boolean)
    )
  );
  const productDisplay = applyForm21Typography(productNames.join('; '));

  const inspectionLabel =
    normalizeInspectionMode(act.inspectionType) === 'Выборочный'
      ? 'выборочный'
      : 'сплошной';
  const hasRejected = act.items.some((i) => i.verdict === 'rejected');
  const ntdSummary = applyForm21Typography(collectUniqueNtdList(act.items));
  const rawQtySummary = summarizeActQuantities(act.items);
  const qtyDisplay =
    rawQtySummary && rawQtySummary !== '—' ? applyForm21Typography(rawQtySummary) : '';

  const constructionObjectText = cleanPunctuationEdges(
    act.constructionObject || act.objectName || ''
  );
  const constructionLine = applyForm21Typography(
    cleanCommaFragments([act.constructionProject, constructionObjectText])
  );

  const rawSlots = mapCommissionToSp392Slots(act.commissionMembers || []);
  const slotByKey = new Map(rawSlots.map((s) => [s.roleKey, s]));
  const orderedSignatureSlots = [
    slotByKey.get('subcontractor'),
    slotByKey.get('contractor_sk'),
    slotByKey.get('developer'),
    slotByKey.get('developer_sk'),
  ].filter((s): s is NonNullable<typeof s> => Boolean(s));

  const constructionOrgLine = applyForm21Typography(
    cleanCommaFragments([act.orgTrust, act.orgSmu]) ||
      cleanPunctuationEdges(slotByKey.get('subcontractor')?.member?.organization)
  );

  const actNoClean = (act.actNumber || '').trim().replace(/^№[ \t\u00A0]*/u, '');
  const block2Docs = collectForm21Block2Documents(act, IC_DOC_TYPE_LABELS);

  const attachmentLines: string[] = [
    ...(act.supportingDocs || []).map((sd) =>
      applyForm21Typography(
        [
          cleanPunctuationEdges(sd.title) || 'Сопроводительный документ',
          formatNoValue(sd.number),
          sd.date ? `от ${formatDateShortRu(sd.date)}` : '',
        ]
          .filter(Boolean)
          .join(' ')
      )
    ),
    ...(act.documents || []).map((doc) =>
      applyForm21Typography(
        [
          IC_DOC_TYPE_LABELS[doc.docType] || doc.docType,
          formatNoValue(doc.docNumber),
          doc.docDate ? `от ${formatDateShortRu(doc.docDate)}` : '',
          doc.issuer ? `— ${cleanPunctuationEdges(doc.issuer)}` : '',
          doc.title && !doc.docNumber ? `— ${cleanPunctuationEdges(doc.title)}` : '',
        ]
          .filter(Boolean)
          .join(' ')
      )
    ),
  ];

  const defaultConclusion =
    'Предъявленные материально-технические ресурсы и оборудование соответствуют требованиям проектной и нормативной документации, допускаются к применению.';
  const conclusionDisplay = applyForm21Typography(
    cleanPunctuationEdges(act.conclusionText) || defaultConclusion
  );

  return (
    <div className="ic-print-sheet ntd-times-font mx-auto w-[210mm] min-h-[297mm] bg-white pt-[13mm] pr-[10mm] pb-[12mm] pl-[20mm] text-[10pt] leading-[1.2] font-normal text-black shadow-lg">
      {/* Обозначение формы справа сверху по СП 392.1325800.2018 */}
      <div className="flex justify-end text-[9.5pt] leading-[1.15]">
        <div className="text-right">
          <div>{'Форма №\u00A02.1'}</div>
          <div>{'СП\u00A0392.1325800.2018'}</div>
        </div>
      </div>

      {/* Шапка СП 392: строительная организация и объект строительства */}
      <div className="mt-[4pt] flex items-start gap-2 break-inside-avoid">
        <span className="shrink-0 leading-[13.5pt]">Строительная организация:</span>
        <div className="flex flex-1 min-w-0 flex-col">
          <div className="ntd-ruled-field border-b border-black w-full px-1.5 min-h-[13.5pt] leading-[13.5pt] italic">
            {constructionOrgLine || '\u00A0'}
          </div>
          <div className="text-center text-[7.5pt] leading-[1.05] pt-[1.5px]">
            (наименование строительной организации)
          </div>
        </div>
      </div>

      <div className="mt-[3pt] flex items-start gap-2 break-inside-avoid">
        <span className="shrink-0 leading-[13.5pt]">Объект строительства:</span>
        <div className="flex flex-1 min-w-0 flex-col">
          <div className="ntd-ruled-field border-b border-black w-full px-1.5 min-h-[13.5pt] leading-[13.5pt] italic">
            {constructionLine || '\u00A0'}
          </div>
          <div className="text-center text-[7.5pt] leading-[1.05] pt-[1.5px]">
            (наименование объекта строительства)
          </div>
        </div>
      </div>

      {/* Заголовок акта */}
      <div className="mt-[6pt] text-center">
        <div className="text-[11pt] leading-[1.2]">
          <span className="inline-flex items-baseline whitespace-nowrap">
            <span className="font-bold">{'АКТ №\u00A0'}</span>
            <span className="inline-block min-w-[24mm] border-b border-black px-2 font-bold align-baseline">
              {actNoClean || '\u00A0'}
            </span>
          </span>
        </div>
        <div className="mt-[2pt] text-[10.5pt] font-bold leading-[1.15]">
          {'результатов входного контроля МТР и\u00A0оборудования'}
        </div>
        <div className="mt-[2pt] text-[10pt] leading-[1.2]">
          <span className="inline-flex items-baseline whitespace-nowrap">
            <span className="font-bold">{'от\u00A0'}</span>
            <span className="inline-block min-w-[52mm] border-b border-black px-2 text-center italic align-baseline whitespace-nowrap">
              {formatDateLongRu(act.actDate)}
            </span>
          </span>
        </div>
      </div>

      {/* Наименование МТР и оборудования */}
      <div className="mt-[4pt] flex items-start gap-2 break-inside-avoid">
        <span className="shrink-0 leading-[13.5pt]">
          {'Наименование МТР и\u00A0оборудования:'}
        </span>
        <div className="flex flex-1 min-w-0 flex-col">
          <div className="ntd-ruled-field border-b border-black w-full px-1.5 min-h-[13.5pt] leading-[13.5pt] italic">
            {productDisplay || '\u00A0'}
          </div>
          <div className="text-center text-[7.5pt] leading-[1.05] pt-[1.5px]">
            {'(наименование, марка, типоразмер МТР и\u00A0оборудования)'}
          </div>
        </div>
      </div>

      {/* Условия контроля, шифр документации, привязка и количество */}
      <div className="mt-[4pt] space-y-[3pt] text-[10pt]">
        <div className="leading-[13.5pt]">
          <span>{'Комиссия в\u00A0составе представителей, указанных ниже, провела '}</span>
          <span className="inline-flex flex-col align-baseline mx-[3pt] min-w-[30mm]">
            <span className="border-b border-black px-1.5 min-h-[13.5pt] leading-[13.5pt] text-center italic">
              {inspectionLabel}
            </span>
            <span className="text-center text-[7.5pt] leading-[1.05] pt-[1.5px] whitespace-nowrap">
              (сплошной, выборочный)
            </span>
          </span>
          <span>{' входной\u00A0контроль'}</span>
        </div>

        <div className="flex items-start gap-2 break-inside-avoid">
          <span className="shrink-0 leading-[13.5pt]">
            {'МТР и\u00A0оборудования, предназначенных проектной документацией'}
          </span>
          <span className="inline-flex flex-col flex-1 min-w-0 align-baseline">
            <span className="ntd-ruled-field border-b border-black w-full px-1.5 min-h-[13.5pt] leading-[13.5pt] italic">
              {applyForm21Typography(rdCode) || '\u00A0'}
            </span>
            <span className="text-center text-[7.5pt] leading-[1.05] pt-[1.5px]">
              (шифр проектной, рабочей документации)
            </span>
          </span>
        </div>

        <div className="flex items-start gap-2 break-inside-avoid">
          <span className="shrink-0 leading-[13.5pt]">
            {'для\u00A0строительства на\u00A0участке'}
          </span>
          <span className="inline-flex flex-col flex-1 min-w-0 align-baseline">
            <span className="ntd-ruled-field border-b border-black w-full px-1.5 min-h-[13.5pt] leading-[13.5pt] italic">
              {siteSectionText || '\u00A0'}
            </span>
            <span className="text-center text-[7.5pt] leading-[1.05] pt-[1.5px]">
              (привязка, км/ПК)
            </span>
          </span>
        </div>

        <div className="flex items-start gap-2 break-inside-avoid">
          <span className="shrink-0 leading-[13.5pt]">
            Количество предъявленных МТР:
          </span>
          <span className="inline-flex flex-col flex-1 min-w-0 align-baseline">
            <span className="ntd-ruled-field border-b border-black w-full px-1.5 min-h-[13.5pt] leading-[13.5pt] italic">
              {qtyDisplay || '\u00A0'}
            </span>
            <span className="text-center text-[7.5pt] leading-[1.05] pt-[1.5px]">
              (количество, единица измерения)
            </span>
          </span>
        </div>

        <div className="pt-[1pt]">
          <div className="leading-[1.15]">
            {'Документы о\u00A0качестве (паспорта, сертификаты):'}
          </div>
          <ol className="mt-[2pt] list-decimal space-y-[1.5pt] pl-5 text-[9.5pt]">
            {act.items.map((item) => {
              const ident = formatItemIdentParts(item);
              const ntd = formatCombinedNtd(item);
              const docTitle =
                cleanPunctuationEdges(item.certificateTitle) || 'Паспорт / сертификат';
              const cleanCertNum = (item.certificateNumber || '')
                .trim()
                .replace(/^№[ \t\u00A0]*/u, '');
              const certPrefix = cleanCertNum
                ? `${docTitle} №\u00A0${cleanCertNum}`
                : `Без номера (${docTitle})`;
              const datePart = item.certificateDate
                ? `от\u00A0${formatDateShortRu(item.certificateDate)}`
                : '';
              const qtyPart = `— ${item.quantity}\u00A0${item.unit}${
                item.secondaryQtyNote ? ` (${item.secondaryQtyNote})` : ''
              }`;
              const headerSegment = [certPrefix, datePart, qtyPart]
                .filter(Boolean)
                .join(' ');
              const rawLine = [
                headerSegment,
                item.manufacturer
                  ? `завод-изготовитель: ${cleanPunctuationEdges(item.manufacturer)}`
                  : '',
                cleanPunctuationEdges(ntd),
                cleanPunctuationEdges(ident),
              ]
                .filter(Boolean)
                .join('; ');
              const formattedLine = applyForm21Typography(rawLine);

              return (
                <li key={item.id} className="leading-[1.25]">
                  <span className="ntd-inline-underline border-b border-black pb-[0.5px] italic">
                    {formattedLine}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>

      {/* Нумерованные пункты по СП 392.1325800.2018 Форма № 2.1 */}
      <div className="mt-[4pt] space-y-[3pt] text-[10pt]">
        <div className="leading-[1.25]">
          {'1.\u00A0'}
          {applyForm21Typography(
            'Осмотром геометрических размеров, маркировки МТР и оборудования и проверкой сопроводительной документации (паспортов, сертификатов) установлено, что предъявленные МТР и оборудование по своим техническим параметрам, требованиям стандартов и технических условий'
          )}{' '}
          (
          <span className="ntd-inline-underline border-b border-black px-1 italic">
            {ntdSummary || 'НТД\u00A0изготовления'}
          </span>
          ),{' '}
          {applyForm21Typography('техническим характеристикам и проектной документации')}{' '}
          (
          <span className="ntd-inline-underline border-b border-black px-1 italic">
            {applyForm21Typography(rdCode) || 'РД'}
          </span>
          ){' '}
          <span className="inline-block min-w-[36mm] border-b border-black px-1.5 text-center italic align-baseline whitespace-nowrap">
            {hasRejected ? 'не\u00A0соответствуют' : 'соответствуют'}
          </span>
          .
        </div>

        <div className="leading-[1.25]">
          {'2.\u00A0'}
          {applyForm21Typography(
            `Сопроводительная документация на МТР и оборудование (паспорта, сертификаты качества${
              attachmentLines.length > 0 ? ' и приложенные документы' : ''
            })`
          )}{' '}
          <span className="ntd-inline-underline border-b border-black px-1.5 italic align-baseline">
            {applyForm21Typography(
              hasRejected
                ? 'имеется с замечаниями, отражёнными в настоящем акте'
                : 'имеется в полном комплекте'
            )}
          </span>
          {block2Docs.length > 0 ? (
            <>
              {': '}
              <span className="ntd-inline-underline border-b border-black pb-[0.5px] italic">
                {applyForm21Typography(block2Docs.join('; '))}
              </span>
              .
            </>
          ) : (
            '.'
          )}
        </div>

        <div className="ntd-ruled-lines min-h-[13.5pt]">
          <span className="ntd-ruled-label pb-[1px]">
            {'3.\u00A0Заключение комиссии:'}
          </span>
          <span className="italic">{conclusionDisplay}</span>
        </div>
      </div>

      {attachmentLines.length > 0 && (
        <div className="mt-[3pt] text-[9.5pt]">
          <div className="leading-[1.15]">Приложения:</div>
          <ol className="mt-[1pt] list-decimal space-y-[1pt] pl-5 italic">
            {attachmentLines.map((line, idx) => (
              <li key={idx} className="leading-[1.15]">
                {line}
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* Подписи 4 сторон по СП 392.1325800.2018: выравнивание ячеек по нижнему краю */}
      <table className="w-full table-fixed border-collapse mt-[6pt] text-[9.5pt]">
        <colgroup>
          <col className="w-[41%]" />
          <col className="w-[7%]" />
          <col className="w-[15%]" />
          <col className="w-[22%]" />
          <col className="w-[15%]" />
        </colgroup>
        {orderedSignatureSlots.map((slot) => {
          const m = slot.member;
          const orgPos = formatSignatoryOrgPosition(m);
          return (
            <tbody key={slot.roleKey} className="ic-sig-row">
              <tr>
                <td
                  colSpan={5}
                  className="p-0 pt-[4pt] pb-[1pt] leading-[1.15]"
                >
                  {applyForm21Typography(`${slot.roleTitle}:`)}
                </td>
              </tr>
              <tr>
                <td className="align-bottom p-0 pr-[2mm] pb-[3pt]">
                  <div className="border-b border-black px-1 min-h-[13.5pt] leading-[13.5pt] italic">
                    {orgPos}
                  </div>
                  <div className="text-center text-[7.5pt] leading-[1.05] pt-[1.5px]">
                    (организация, должность)
                  </div>
                </td>
                <td className="align-bottom p-0 px-[1mm] pb-[3pt]">
                  <div className="min-h-[13.5pt] leading-[13.5pt] text-center whitespace-nowrap">
                    М.П.
                  </div>
                  <div
                    className="text-[7.5pt] leading-[1.05] pt-[1.5px] select-none"
                    aria-hidden="true"
                  >
                    {'\u00A0'}
                  </div>
                </td>
                <td className="align-bottom p-0 px-[1.5mm] pb-[3pt]">
                  <div className="border-b border-black min-h-[13.5pt] leading-[13.5pt]">
                    {'\u00A0'}
                  </div>
                  <div className="text-center text-[7.5pt] leading-[1.05] pt-[1.5px]">
                    (подпись)
                  </div>
                </td>
                <td className="align-bottom p-0 px-[1.5mm] pb-[3pt]">
                  <div className="border-b border-black px-1 min-h-[13.5pt] leading-[13.5pt] text-center italic">
                    {m?.fullName?.trim() || '\u00A0'}
                  </div>
                  <div className="text-center text-[7.5pt] leading-[1.05] pt-[1.5px]">
                    (Ф.И.О.)
                  </div>
                </td>
                <td className="align-bottom p-0 pl-[1.5mm] pb-[3pt]">
                  <div className="border-b border-black px-1 min-h-[13.5pt] leading-[13.5pt] text-center italic whitespace-nowrap">
                    {m ? formatDateShortRu(act.actDate) || '\u00A0' : '\u00A0'}
                  </div>
                  <div className="text-center text-[7.5pt] leading-[1.05] pt-[1.5px]">
                    (дата)
                  </div>
                </td>
              </tr>
            </tbody>
          );
        })}
      </table>
    </div>
  );
};
