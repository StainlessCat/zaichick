import React from 'react';
import {
  IC_DOC_TYPE_LABELS,
  type CommissionMember,
  type IncomingControlAct,
} from '../../../types/incomingControl';
import type { FacilityObject } from '../../../types/welding';
import type { SvokRdEntry } from '../../../utils/svokValidation';
import {
  normalizeInspectionMode,
  parseActRdCodes,
} from '../incomingControlHelpers';
import {
  applyForm21Typography,
  cleanCommaFragments,
  cleanPunctuationEdges,
  collectForm21Block2Documents,
  collectUniqueNtdList,
  formatDatePartsSp392,
  formatDateShortRu,
  formatFioNonBreaking,
  formatItemIdentParts,
  mapCommissionToSp392Slots,
  resolveSvokRdTitleForAct,
} from './printFormatters';

interface Form21Sp392SheetProps {
  act: IncomingControlAct;
  facilities?: FacilityObject[];
  svokEntries?: SvokRdEntry[];
}

const DEFAULT_LEGACY_CONCLUSION =
  'Предъявленные материально-технические ресурсы и оборудование соответствуют требованиям проектной и нормативной документации, допускаются к применению.';

/**
 * Полноширинное подчёркнутое поле без верхней линии: ровное нижнее подчёркивание каждой строки,
 * курсив для значения и мелкий курсив для подстрочника строго под последней строкой.
 */
const FullWidthRuledField: React.FC<{
  value: string;
  caption: string;
  align?: 'left' | 'center';
  className?: string;
}> = ({ value, caption, align = 'center', className = '' }) => (
  <div className={`w-full ${className}`}>
    <div
      className={`sp392-ruled-block w-full px-1 italic ${
        align === 'center' ? 'text-center' : 'text-left'
      }`}
    >
      {value || '\u00A0'}
    </div>
    <div className="text-center text-[7.5pt] italic leading-[1.05] pt-[1.5px]">
      {caption}
    </div>
  </div>
);

/**
 * Естественный строчный поток с общим базовым выравниванием:
 * статическая подпись слева лежит на одной базовой линии с курсивным значением,
 * значение занимает всю доступную ширину строки и переносится только при реальной нехватке места,
 * а мелкий курсивный подстрочник центрируется строго под последней подчёркнутой строкой.
 */
const FlowRuledField: React.FC<{
  label: string;
  value: string;
  caption: string;
  trailingText?: string;
}> = ({ label, value, caption, trailingText }) => (
  <div className="w-full break-inside-avoid">
    <div className="sp392-ruled-block w-full">
      <span className="sp392-static-label">{label}</span>{' '}
      <span className="italic">{value || '\u00A0'}</span>
      {trailingText ? (
        <>
          {' '}
          <span className="sp392-static-label-trailing">{trailingText}</span>
        </>
      ) : null}
    </div>
    <div className="text-center text-[7.5pt] italic leading-[1.05] pt-[1.5px]">
      {caption}
    </div>
  </div>
);

/**
 * 3-шаговый блок представителя в преамбуле СП 392.1325800.2018:
 * 1) Роль представителя без подчёркивания + перенос строки
 * 2) Должность (курсив, без подчёркивания, слева, max-width 2/3) + перенос строки
 * 3) Сплошная подчёркнутая строка на всю ширину: слева — организация, справа — Фамилия\u00A0И.О.,
 *    под строкой по центру — (должность, организация, ФИО)
 */
const PreambleRepresentativeBlock: React.FC<{
  roleLabel: string;
  member: CommissionMember | null;
}> = ({ roleLabel, member }) => {
  const position = cleanPunctuationEdges(member?.position);
  const organization = cleanPunctuationEdges(member?.organization);
  const fioNbsp = formatFioNonBreaking(member?.fullName);

  return (
    <div className="w-full break-inside-avoid">
      {/* Шаг 1: роль представителя без подчёркивания */}
      <div className="leading-[13pt]">{roleLabel}</div>
      {/* Шаг 2: должность без подчёркивания, выравнивание слева, ширина не более 2/3 */}
      <div className="w-2/3 max-w-[66.666%] text-left italic leading-[13pt] min-h-[13pt]">
        {position ? applyForm21Typography(position) : '\u00A0'}
      </div>
      {/* Шаг 3: одна сплошная подчёркнутая строка на всю ширину (слева организация, справа ФИО) */}
      <div className="sp392-single-line w-full flex items-baseline justify-between gap-2 px-0.5">
        <span className="italic text-left min-w-0">
          {organization ? applyForm21Typography(organization) : '\u00A0'}
        </span>
        <span className="italic text-right whitespace-nowrap shrink-0">
          {fioNbsp || '\u00A0'}
        </span>
      </div>
      <div className="text-center text-[7.5pt] italic leading-[1.05] pt-[1.5px]">
        (должность, организация, ФИО)
      </div>
    </div>
  );
};

export const Form21Sp392Sheet: React.FC<Form21Sp392SheetProps> = ({
  act,
  facilities = [],
  svokEntries,
}) => {
  const firstItem = act.items[0];
  const rdCodesList = parseActRdCodes(act.rdCode || firstItem?.rdCode || '');
  const rdCodesJoined = rdCodesList.join(', ');
  const svokRdTitle = resolveSvokRdTitleForAct(rdCodesJoined, act, facilities, svokEntries);
  const siteSectionText = applyForm21Typography(
    cleanPunctuationEdges(svokRdTitle || act.pipelineBinding || '')
  );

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

  // Маппинг строительной организации строго из поля «СУ, СМУ, ПМК, КТП» (act.orgSmu)
  const constructionOrgLine = applyForm21Typography(cleanPunctuationEdges(act.orgSmu));

  const constructionObjectText = cleanPunctuationEdges(
    act.constructionObject || act.objectName || ''
  );
  const constructionLine = applyForm21Typography(
    cleanCommaFragments([act.constructionProject, constructionObjectText])
  );

  // Роли в строгом порядке СП 392.1325800.2018:
  const rawSlots = mapCommissionToSp392Slots(act.commissionMembers || []);
  const slotByKey = new Map(rawSlots.map((s) => [s.roleKey, s]));
  const orderedSlots = [
    slotByKey.get('subcontractor'),
    slotByKey.get('contractor_sk'),
    slotByKey.get('developer_sk'),
    slotByKey.get('developer'),
  ].filter((s): s is NonNullable<typeof s> => Boolean(s));

  const actNoClean = (act.actNumber || '').trim().replace(/^№[ \t\u00A0]*/u, '');
  const dateParts = formatDatePartsSp392(act.actDate);
  const block2Docs = collectForm21Block2Documents(act, IC_DOC_TYPE_LABELS);
  const docsDisplay = applyForm21Typography(block2Docs.join(', '));

  const itemsWithSerials = applyForm21Typography(
    (act.items || [])
      .map((item) => {
        const ident = formatItemIdentParts(item);
        return [cleanPunctuationEdges(item.productName), ident].filter(Boolean).join(', ');
      })
      .filter(Boolean)
      .join('; ')
  );

  const controlledParams = applyForm21Typography(
    Array.from(
      new Set(
        (act.items || [])
          .map((item) => cleanPunctuationEdges(item.geometry))
          .filter(Boolean)
      )
    ).join('; ')
  );

  const techCharacteristics = docsDisplay
    ? 'по данным сопроводительной документации'
    : '';

  // Пункт 4: номер учётной записи в Реестре (из поля rdSpecRef)
  const registryRecordDisplay = applyForm21Typography(
    cleanPunctuationEdges(act.rdSpecRef)
  );

  // Пункт 5: дополнительно отмечено следующее
  const cleanedConclusion = cleanPunctuationEdges(act.conclusionText);
  const customConclusion =
    cleanedConclusion && cleanedConclusion !== DEFAULT_LEGACY_CONCLUSION
      ? cleanedConclusion
      : '';
  const extraNotesDisplay = applyForm21Typography(
    cleanCommaFragments([customConclusion, act.notes])
  );

  return (
    <div
      data-print-sheet="true"
      className="ic-print-sheet ic-print-sheet-21 ntd-times-font mx-auto w-[210mm] min-h-[297mm] bg-white pt-[13mm] pr-[10mm] pb-[12mm] pl-[20mm] text-[10pt] leading-[1.2] font-normal text-black shadow-lg"
    >
      {/* 1. Правый верхний угол: ТОЛЬКО СП 392.1325800.2018 */}
      <div className="flex justify-end text-[9.5pt] leading-[1.15]">
        <span>{'СП\u00A0392.1325800.2018'}</span>
      </div>

      {/* 2. По центру: Форма № 2.1 */}
      <div className="mt-[2pt] text-center text-[10.5pt] font-bold leading-[1.15]">
        {'Форма №\u00A02.1'}
      </div>

      {/* 3. Строительная организация (ТОЛЬКО из поля «СУ, СМУ, ПМК, КТП») и объект */}
      <FullWidthRuledField
        value={constructionOrgLine}
        caption="(наименование строительной организации)"
        className="mt-[4pt]"
      />
      <FullWidthRuledField
        value={constructionLine}
        caption="(наименование объекта)"
        className="mt-[3pt]"
      />

      {/* 4. Заголовок АКТ № ... результатов входного контроля МТР и оборудования */}
      <div className="mt-[6pt] text-center">
        <div className="text-[11pt] leading-[1.2]">
          <span className="inline-flex items-baseline whitespace-nowrap">
            <span className="font-bold">{'АКТ №\u00A0'}</span>
            <span className="sp392-single-line inline-block min-w-[24mm] px-2 italic font-normal align-baseline">
              {actNoClean || '\u00A0'}
            </span>
          </span>
        </div>
        <div className="mt-[2pt] text-[10.5pt] font-bold leading-[1.15]">
          {'результатов входного контроля МТР и\u00A0оборудования'}
        </div>
      </div>

      {/* 5. Наименование МТР на всю ширину сразу под заголовком */}
      <FullWidthRuledField
        value={productDisplay}
        caption="(наименование МТР)"
        className="mt-[3pt]"
      />

      {/* 6. Дата по центру: от «[ДД]» [месяц прописью] 20[ГГ] г. */}
      <div className="mt-[4pt] text-center text-[10pt] leading-[1.2] whitespace-nowrap">
        <span>{'от «'}</span>
        <span className="sp392-single-line inline-block min-w-[8mm] px-1 text-center italic">
          {dateParts.day || '\u00A0'}
        </span>
        <span>{'» '}</span>
        <span className="sp392-single-line inline-block min-w-[30mm] px-2 text-center italic">
          {dateParts.month || '\u00A0'}
        </span>
        <span>{' 20'}</span>
        <span className="sp392-single-line inline-block min-w-[7mm] px-0.5 text-center italic">
          {dateParts.year2 || '\u00A0'}
        </span>
        <span>{' г.'}</span>
      </div>

      {/* 7. Единый блок преамбулы строго по СП 392.1325800.2018 */}
      <div className="mt-[6pt] space-y-[3pt] text-[10pt]">
        <div className="leading-[13pt]">Составлен представителями:</div>

        <PreambleRepresentativeBlock
          roleLabel="субподрядной организации"
          member={slotByKey.get('subcontractor')?.member ?? null}
        />
        <PreambleRepresentativeBlock
          roleLabel="строительного контроля подрядчика"
          member={slotByKey.get('contractor_sk')?.member ?? null}
        />
        <PreambleRepresentativeBlock
          roleLabel={'строительного контроля застройщика или\u00A0технического заказчика'}
          member={slotByKey.get('developer_sk')?.member ?? null}
        />
        <PreambleRepresentativeBlock
          roleLabel={'застройщика или\u00A0технического заказчика'}
          member={slotByKey.get('developer')?.member ?? null}
        />

        {/* в том, что произведен ___ осмотр МТР и оборудования ___ (выравнивание по базовой линии) */}
        <div className="w-full break-inside-avoid pt-[1pt]">
          <div className="flex items-start gap-1.5 w-full">
            <span className="shrink-0 leading-[14pt]">
              {'в\u00A0том, что произведен'}
            </span>
            <div className="w-[30mm] shrink-0">
              <div className="sp392-single-line w-full px-1 text-center italic">
                {inspectionLabel}
              </div>
              <div className="text-center text-[7.5pt] italic leading-[1.05] pt-[1.5px] whitespace-nowrap">
                (сплошной, выборочный)
              </div>
            </div>
            <span className="shrink-0 leading-[14pt]">
              {'осмотр МТР и\u00A0оборудования'}
            </span>
            <div className="flex-1 min-w-0">
              <div className="sp392-ruled-block w-full px-1 italic">
                {productDisplay || '\u00A0'}
              </div>
              <div className="text-center text-[7.5pt] italic leading-[1.05] pt-[1.5px]">
                (наименование)
              </div>
            </div>
          </div>
        </div>

        {/* предназначенных проектной документацией ___ (естественный перенос на всю ширину) */}
        <FlowRuledField
          label="предназначенных проектной документацией"
          value={rdCodesJoined}
          caption="(шифр проектной, рабочей документации)"
        />

        {/* для строительства на участке ___ */}
        <FlowRuledField
          label={'для\u00A0строительства на\u00A0участке'}
          value={siteSectionText}
          caption="(участок линейной части (км/ПК), подобъект НПС/ЛПДС)"
        />
      </div>

      {/* 8. Констатирующая часть: СТРОГО 5 ПУНКТОВ по СП 392.1325800.2018 */}
      <div className="mt-[6pt] space-y-[3.5pt] text-[10pt]">
        {/* Пункт 1 */}
        <div className="space-y-[2.5pt]">
          <FlowRuledField
            label={'1 Осмотром геометрических размеров, маркировки МТР и\u00A0оборудования'}
            value={itemsWithSerials}
            caption="(наименование, заводской номер)"
          />
          <FlowRuledField
            label="сопроводительной документации"
            value={docsDisplay}
            caption="(паспорта, сертификаты)"
          />
          <FlowRuledField
            label={'установлено, что данный МТР и\u00A0оборудование по\u00A0своим техническим параметрам'}
            value={controlledParams}
            caption="(контролируемые параметры)"
          />
          <FlowRuledField
            label="номеру технических условий"
            value={ntdSummary}
            caption="(номер технических условий)"
          />
          <FlowRuledField
            label="техническим характеристикам"
            value={techCharacteristics}
            caption="(по данным сопроводительной документации, результатам испытаний)"
          />
          <div className="flex items-start gap-1.5 w-full break-inside-avoid">
            <div className="flex-1 min-w-0">
              <div className="sp392-single-line w-full px-1 text-center italic">
                {hasRejected ? 'не\u00A0соответствует' : 'соответствует'}
              </div>
              <div className="text-center text-[7.5pt] italic leading-[1.05] pt-[1.5px]">
                (соответствует/не соответствует)
              </div>
            </div>
            <span className="shrink-0 leading-[14pt]">
              проектной документации.
            </span>
          </div>
        </div>

        {/* Пункт 2 */}
        <FlowRuledField
          label={'2 Сопроводительная документация на\u00A0МТР и\u00A0оборудование'}
          value={docsDisplay}
          caption="(паспорта, сертификаты)"
          trailingText={'имеются в\u00A0полном комплекте.'}
        />

        {/* Пункт 3 */}
        <div className="flex items-start gap-1.5 w-full break-inside-avoid">
          <span className="shrink-0 leading-[14pt]">
            {'3 МТР и\u00A0оборудование'}
          </span>
          <div className="flex-1 min-w-0">
            <div className="sp392-single-line w-full px-1 text-center italic">
              находится
            </div>
            <div className="text-center text-[7.5pt] italic leading-[1.05] pt-[1.5px]">
              (находится/не находится)
            </div>
          </div>
          <span className="shrink-0 leading-[14pt]">
            {'в\u00A0Перечне основных видов МТР и\u00A0оборудования.'}
          </span>
        </div>

        {/* Пункт 4 */}
        <FlowRuledField
          label={'4 Техническая документация на\u00A0МТР и\u00A0оборудование'}
          value={registryRecordDisplay}
          caption="(номер учетной записи в Реестре/отсутствует в Реестре)"
        />

        {/* Пункт 5 */}
        <FlowRuledField
          label="5 Дополнительно отмечено следующее"
          value={extraNotesDisplay}
          caption="(заполняется при необходимости)"
        />
      </div>

      {/* 9. Блок подписей: единая сетка из 4 строк, перенос после организации и неразрывное ФИО */}
      <table className="w-full table-fixed border-collapse mt-[8pt] text-[9.5pt]">
        <colgroup>
          <col className="w-[33%]" />
          <col className="w-[31%]" />
          <col className="w-[14%]" />
          <col className="w-[14%]" />
          <col className="w-[8%]" />
        </colgroup>
        {orderedSlots.map((slot) => {
          const m = slot.member;
          const orgText = cleanPunctuationEdges(m?.organization);
          const fioNbsp = formatFioNonBreaking(m?.fullName);
          return (
            <tbody key={slot.roleKey} className="ic-sig-row">
              <tr>
                <td className="align-bottom p-0 pr-[2mm] pb-[12pt] leading-[1.15]">
                  {applyForm21Typography(slot.roleTitle)}
                </td>
                <td className="align-bottom p-0 px-[1.5mm] pb-[3pt]">
                  <div className="sp392-single-line px-1 italic leading-[12.5pt]">
                    {orgText ? (
                      <>
                        <div>{applyForm21Typography(orgText)}</div>
                        {fioNbsp ? (
                          <div className="whitespace-nowrap">{fioNbsp}</div>
                        ) : null}
                      </>
                    ) : fioNbsp ? (
                      <div className="whitespace-nowrap">{fioNbsp}</div>
                    ) : (
                      '\u00A0'
                    )}
                  </div>
                  <div className="text-center text-[7.5pt] italic leading-[1.05] pt-[1.5px]">
                    (организация, ФИО)
                  </div>
                </td>
                <td className="align-bottom p-0 px-[1.5mm] pb-[3pt]">
                  <div className="sp392-single-line">{'\u00A0'}</div>
                  <div className="text-center text-[7.5pt] italic leading-[1.05] pt-[1.5px]">
                    (подпись)
                  </div>
                </td>
                <td className="align-bottom p-0 px-[1.5mm] pb-[3pt]">
                  <div className="sp392-single-line px-1 text-center italic whitespace-nowrap">
                    {m ? formatDateShortRu(act.actDate) || '\u00A0' : '\u00A0'}
                  </div>
                  <div className="text-center text-[7.5pt] italic leading-[1.05] pt-[1.5px]">
                    (дата)
                  </div>
                </td>
                <td className="align-bottom p-0 pl-[1mm] pb-[12pt] text-right whitespace-nowrap">
                  М.П.
                </td>
              </tr>
            </tbody>
          );
        })}
      </table>
    </div>
  );
};
