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
  collectForm21Block2Documents,
  collectUniqueNtdList,
  formatDateLongRu,
  formatDateShortRu,
  formatItemIdentParts,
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
  const rdCode = (act.rdCode || firstItem?.rdCode || '').trim();
  const svokRdTitle = resolveSvokRdTitleForAct(rdCode, act, facilities, svokEntries);
  const siteSectionText = svokRdTitle || act.pipelineBinding?.trim() || '';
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

  const rawSlots = mapCommissionToSp392Slots(act.commissionMembers || []);
  const slotByKey = new Map(rawSlots.map((s) => [s.roleKey, s]));
  const orderedSignatureSlots = [
    slotByKey.get('subcontractor'),
    slotByKey.get('contractor_sk'),
    slotByKey.get('developer'),
    slotByKey.get('developer_sk'),
  ].filter((s): s is NonNullable<typeof s> => Boolean(s));

  const constructionOrgLine =
    [act.orgTrust, act.orgSmu]
      .map((s) => (s || '').trim())
      .filter(Boolean)
      .join(', ') ||
    slotByKey.get('subcontractor')?.member?.organization?.trim() ||
    '';

  const block2Docs = collectForm21Block2Documents(act, IC_DOC_TYPE_LABELS);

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
    <div className="ic-print-sheet ntd-times-font mx-auto w-[210mm] min-h-[297mm] bg-white pt-[13mm] pr-[10mm] pb-[12mm] pl-[20mm] text-[10pt] leading-[1.2] font-normal text-black shadow-lg">
      {/* Обозначение формы справа сверху по СП 392.1325800.2018 */}
      <div className="flex justify-end text-[9.5pt] leading-[1.15]">
        <div className="text-right">
          <div>Форма № 2.1</div>
          <div>СП 392.1325800.2018</div>
        </div>
      </div>

      {/* Шапка СП 392: строительная организация и объект строительства */}
      <div className="mt-[4pt]">
        <div className="ntd-ruled-lines text-[10pt] min-h-[13.5pt]">
          <span className="ntd-ruled-label pb-[1px]">Строительная организация:</span>
          <span className="italic">{constructionOrgLine || '\u00A0'}</span>
        </div>
        <div className="text-center text-[7.5pt] leading-[1.05] pt-[1.5px]">
          (наименование строительной организации)
        </div>
      </div>

      <div className="mt-[3pt]">
        <div className="ntd-ruled-lines text-[10pt] min-h-[13.5pt]">
          <span className="ntd-ruled-label pb-[1px]">Объект строительства:</span>
          <span className="italic">{constructionLine || '\u00A0'}</span>
        </div>
        <div className="text-center text-[7.5pt] leading-[1.05] pt-[1.5px]">
          (наименование объекта строительства)
        </div>
      </div>

      {/* Заголовок акта */}
      <div className="mt-[6pt] text-center">
        <div className="text-[11pt] leading-[1.2]">
          <span className="font-bold">АКТ №</span>{' '}
          <span className="inline-block min-w-[24mm] border-b border-black px-2 font-bold align-baseline">
            {act.actNumber || '\u00A0'}
          </span>
        </div>
        <div className="mt-[2pt] text-[10.5pt] font-bold leading-[1.15]">
          результатов входного контроля МТР и оборудования
        </div>
        <div className="mt-[2pt] text-[10pt] leading-[1.2]">
          <span className="font-bold">от</span>{' '}
          <span className="inline-block min-w-[52mm] border-b border-black px-2 text-center italic align-baseline">
            {formatDateLongRu(act.actDate)}
          </span>
        </div>
      </div>

      {/* Наименование МТР и оборудования */}
      <div className="mt-[4pt]">
        <div className="ntd-ruled-lines text-[10pt] min-h-[13.5pt]">
          <span className="ntd-ruled-label pb-[1px]">
            Наименование МТР и оборудования:
          </span>
          <span className="italic">{productFull || '\u00A0'}</span>
        </div>
        <div className="text-center text-[7.5pt] leading-[1.05] pt-[1.5px]">
          (наименование, марка, типоразмер МТР и оборудования)
        </div>
      </div>

      {/* Условия контроля, шифр документации, привязка, поставка и количество */}
      <div className="mt-[4pt] space-y-[3pt] text-[10pt]">
        <div className="leading-[13.5pt]">
          <span>Комиссия в составе представителей, указанных ниже, провела </span>
          <span className="inline-flex flex-col align-baseline mx-[3pt] min-w-[30mm]">
            <span className="border-b border-black px-1.5 min-h-[13pt] leading-[13pt] text-center italic">
              {inspectionLabel}
            </span>
            <span className="text-center text-[7.5pt] leading-[1.05] pt-[1.5px] whitespace-nowrap">
              (сплошной, выборочный)
            </span>
          </span>
          <span> входной контроль</span>
        </div>

        <div className="flex items-start gap-2">
          <span className="shrink-0 leading-[13.5pt]">
            МТР и оборудования, предназначенных проектной документацией
          </span>
          <span className="inline-flex flex-col flex-1 min-w-[40mm] align-baseline">
            <span className="ntd-ruled-lines px-1.5 min-h-[13.5pt] italic">
              {rdCode || '\u00A0'}
            </span>
            <span className="text-center text-[7.5pt] leading-[1.05] pt-[1.5px]">
              (шифр проектной, рабочей документации)
            </span>
          </span>
        </div>

        <div className="flex items-start gap-2">
          <span className="shrink-0 leading-[13.5pt]">
            для строительства на участке
          </span>
          <span className="inline-flex flex-col flex-1 min-w-[55mm] align-baseline">
            <span className="ntd-ruled-lines px-1.5 min-h-[13.5pt] italic">
              {siteSectionText || '\u00A0'}
            </span>
            <span className="text-center text-[7.5pt] leading-[1.05] pt-[1.5px]">
              (привязка, км/ПК)
            </span>
          </span>
        </div>

        <div className="flex items-start gap-2">
          <span className="shrink-0 leading-[13.5pt]">Поставщик:</span>
          <span className="inline-flex flex-col flex-1 min-w-[55mm] align-baseline">
            <span className="ntd-ruled-lines px-1.5 min-h-[13.5pt] italic">
              {act.supplierName?.trim() || '\u00A0'}
            </span>
            <span className="text-center text-[7.5pt] leading-[1.05] pt-[1.5px]">
              (наименование поставщика)
            </span>
          </span>
        </div>

        <div className="flex items-start gap-2">
          <span className="shrink-0 leading-[13.5pt]">ТТН / накладная:</span>
          <span className="inline-flex flex-col flex-1 min-w-[55mm] align-baseline">
            <span className="ntd-ruled-lines px-1.5 min-h-[13.5pt] italic">
              {act.contractOrWaybill?.trim() || '\u00A0'}
            </span>
            <span className="text-center text-[7.5pt] leading-[1.05] pt-[1.5px]">
              (номер и дата документа)
            </span>
          </span>
        </div>

        <div className="flex items-start gap-2">
          <span className="shrink-0 leading-[13.5pt]">
            Количество предъявленных МТР:
          </span>
          <span className="inline-flex flex-col flex-1 min-w-[55mm] align-baseline">
            <span className="ntd-ruled-lines px-1.5 min-h-[13.5pt] italic">
              {qtySummary !== '—' ? qtySummary : '\u00A0'}
            </span>
            <span className="text-center text-[7.5pt] leading-[1.05] pt-[1.5px]">
              (количество, единица измерения)
            </span>
          </span>
        </div>

        <div className="pt-[1pt]">
          <div className="leading-[1.15]">
            Документы о качестве (паспорта, сертификаты):
          </div>
          <ol className="mt-[2pt] list-decimal space-y-[1.5pt] pl-5 text-[9.5pt]">
            {act.items.map((item) => {
              const ident = formatItemIdentParts(item);
              const ntd = formatCombinedNtd(item);
              const docTitle = item.certificateTitle?.trim() || 'Паспорт / сертификат';
              const cleanCertNum = (item.certificateNumber || '').trim().replace(/^№\s*/u, '');
              const lineParts = [
                cleanCertNum
                  ? `${docTitle} №\u00A0${cleanCertNum}`
                  : `Без номера (${docTitle})`,
                item.certificateDate ? `от ${formatDateShortRu(item.certificateDate)}` : '',
                `— ${item.quantity} ${item.unit}${
                  item.secondaryQtyNote ? ` (${item.secondaryQtyNote})` : ''
                }`,
                item.manufacturer ? `завод-изготовитель: ${item.manufacturer}` : '',
                ntd || '',
                ident || '',
              ]
                .filter(Boolean)
                .join('; ');

              return (
                <li key={item.id} className="leading-[1.2]">
                  <span className="border-b border-black pb-[0.5px] italic">
                    {lineParts}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>

      {/* Нумерованные пункты по СП 392.1325800.2018 Форма № 2.1 */}
      <div className="mt-[4pt] space-y-[3pt] text-[10pt]">
        <div className="leading-[1.2]">
          1. Осмотром геометрических размеров, маркировки МТР и оборудования и проверкой
          сопроводительной документации (паспортов, сертификатов) установлено, что
          предъявленные МТР и оборудование по своим техническим параметрам, требованиям
          стандартов и технических условий (
          <span className="italic">{ntdSummary || 'НТД изготовления'}</span>
          ), техническим характеристикам и проектной документации (
          <span className="italic">{rdCode || 'РД'}</span>
          ){' '}
          <span className="inline-block min-w-[36mm] border-b border-black px-1.5 text-center italic align-baseline">
            {hasRejected ? 'не соответствуют' : 'соответствуют'}
          </span>
          .
        </div>

        <div className="leading-[1.2]">
          2. Сопроводительная документация на МТР и оборудование (паспорта, сертификаты
          качества{attachmentLines.length > 0 ? ' и приложенные документы' : ''}){' '}
          <span className="border-b border-black px-1.5 italic align-baseline">
            {hasRejected
              ? 'имеется с замечаниями, отражёнными в настоящем акте'
              : 'имеется в полном комплекте'}
          </span>
          {block2Docs.length > 0 ? (
            <>
              {': '}
              <span className="border-b border-black pb-[0.5px] italic">
                {block2Docs.join('; ')}
              </span>
              .
            </>
          ) : (
            '.'
          )}
        </div>

        <div className="ntd-ruled-lines min-h-[13.5pt]">
          <span className="ntd-ruled-label pb-[1px]">3. Заключение комиссии:</span>
          <span className="italic">
            {act.conclusionText?.trim() ||
              'Предъявленные материально-технические ресурсы и оборудование соответствуют требованиям проектной и нормативной документации, допускаются к применению.'}
          </span>
        </div>
      </div>

      {attachmentLines.length > 0 && (
        <div className="mt-[3pt] text-[9.5pt]">
          <div className="leading-[1.15]">Приложения:</div>
          <ol className="mt-[1pt] list-decimal space-y-[1pt] pl-5 italic">
            {attachmentLines.map((line, idx) => (
              <li key={idx} className="leading-[1.15]">{line}</li>
            ))}
          </ol>
        </div>
      )}

      {/* Подписи 4 сторон по СП 392.1325800.2018: (организация, должность), М.П., (подпись), (Ф.И.О.), (дата) */}
      <table className="w-full table-fixed border-collapse mt-[6pt] text-[9.5pt]">
        <colgroup>
          <col className="w-[42%]" />
          <col className="w-[8%]" />
          <col className="w-[15%]" />
          <col className="w-[20%]" />
          <col className="w-[15%]" />
        </colgroup>
        {orderedSignatureSlots.map((slot) => {
          const m = slot.member;
          const orgPos = m
            ? [m.organization, m.position]
                .map((s) => (s || '').trim())
                .filter(Boolean)
                .join(', ')
            : '';
          return (
            <tbody key={slot.roleKey} className="ic-sig-row">
              <tr>
                <td
                  colSpan={5}
                  className="p-0 pt-[3.5pt] pb-[1pt] leading-[1.15] whitespace-nowrap"
                >
                  {slot.roleTitle}:
                </td>
              </tr>
              <tr>
                <td className="align-top p-0 pr-[2mm] pb-[2pt]">
                  <div className="border-b border-black px-1 min-h-[13pt] leading-[13pt] italic">
                    {orgPos || '\u00A0'}
                  </div>
                  <div className="text-center text-[7.5pt] leading-[1.05] pt-[1.5px]">
                    (организация, должность)
                  </div>
                </td>
                <td className="align-top p-0 px-[1mm] pb-[2pt]">
                  <div className="min-h-[13pt] leading-[13pt] text-center whitespace-nowrap">
                    М.П.
                  </div>
                </td>
                <td className="align-top p-0 px-[1.5mm] pb-[2pt]">
                  <div className="border-b border-black min-h-[13pt] leading-[13pt]">
                    {'\u00A0'}
                  </div>
                  <div className="text-center text-[7.5pt] leading-[1.05] pt-[1.5px]">
                    (подпись)
                  </div>
                </td>
                <td className="align-top p-0 px-[1.5mm] pb-[2pt]">
                  <div className="border-b border-black px-1 min-h-[13pt] leading-[13pt] text-center italic">
                    {m?.fullName?.trim() || '\u00A0'}
                  </div>
                  <div className="text-center text-[7.5pt] leading-[1.05] pt-[1.5px]">
                    (Ф.И.О.)
                  </div>
                </td>
                <td className="align-top p-0 pl-[1.5mm] pb-[2pt]">
                  <div className="border-b border-black px-1 min-h-[13pt] leading-[13pt] text-center italic">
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
