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
  buildDeduplicatedConstructionLine,
  buildSp392CommissionEntries,
  cleanCommaFragments,
  cleanPunctuationEdges,
  collectForm21Block2Documents,
  collectUniqueNtdList,
  formatDatePartsSp392,
  formatDateShortRu,
  formatFioNonBreaking,
  formatForm21ItemsWithSerials,
  formatRdCodeWithSvokRevision,
  isDefaultLegacyConclusion,
  resolveSvokRdTitleForAct,
  splitTextToRuledLines,
} from './printFormatters';

interface Form21Sp392SheetProps {
  act: IncomingControlAct;
  facilities?: FacilityObject[];
  svokEntries?: SvokRdEntry[];
}

const FULL_LINE_MAX_CHARS = 96;

/**
 * Полноширинное подчёркнутое поле на чистых векторных границах (border-bottom):
 * без верхней линии, без растрирования градиентом, единый обычный курсив,
 * подстрочник строго по центру под последней строкой.
 */
const FullWidthRuledField: React.FC<{
  value: string;
  caption: string;
  align?: 'left' | 'center';
  className?: string;
}> = ({ value, caption, align = 'center', className = '' }) => {
  const lines = splitTextToRuledLines(value, FULL_LINE_MAX_CHARS, FULL_LINE_MAX_CHARS);
  return (
    <div className={`w-full ${className}`}>
      {lines.map((line, idx) => (
        <div
          key={idx}
          className={`sp392-single-line w-full px-1 font-normal italic ${
            align === 'center' ? 'text-center' : 'text-left'
          }`}
        >
          {line || '\u00A0'}
        </div>
      ))}
      <div className="text-center text-[7.5pt] font-normal italic leading-[1.05] pt-[1.5px]">
        {caption}
      </div>
    </div>
  );
};

/**
 * Поле со статической подписью слева (и опциональным статическим хвостом справа):
 * статический текст НИКОГДА не подчёркивается; при переносе значения на 2-ю и последующие
 * строки каждая строка подчёркивается на всю ширину страницы, а подстрочник
 * центрируется строго под последней подчёркнутой строкой.
 */
const FlowRuledField: React.FC<{
  label: string;
  value: string;
  caption: string;
  trailingText?: string;
}> = ({ label, value, caption, trailingText }) => {
  const labelChars = label.length + 2;
  const trailingChars = trailingText ? trailingText.length + 2 : 0;
  const firstLineNoTrail = Math.max(12, FULL_LINE_MAX_CHARS - labelChars);
  let lines = splitTextToRuledLines(value, firstLineNoTrail, FULL_LINE_MAX_CHARS);

  if (
    lines.length === 1 &&
    trailingText &&
    lines[0].length + labelChars + trailingChars > FULL_LINE_MAX_CHARS
  ) {
    const firstLineWithTrail = Math.max(12, FULL_LINE_MAX_CHARS - labelChars - trailingChars);
    lines = splitTextToRuledLines(value, firstLineWithTrail, FULL_LINE_MAX_CHARS);
  }

  if (lines.length === 1) {
    return (
      <div className="w-full break-inside-avoid">
        <div className="flex items-start gap-1.5 w-full">
          <span className="shrink-0 leading-[14pt] font-normal not-italic">{label}</span>
          <div className="flex-1 min-w-0">
            <div className="sp392-single-line w-full px-1 font-normal italic text-left">
              {lines[0] || '\u00A0'}
            </div>
            <div className="text-center text-[7.5pt] font-normal italic leading-[1.05] pt-[1.5px]">
              {caption}
            </div>
          </div>
          {trailingText ? (
            <span className="shrink-0 leading-[14pt] font-normal not-italic">
              {trailingText}
            </span>
          ) : null}
        </div>
      </div>
    );
  }

  const lastIdx = lines.length - 1;
  return (
    <div className="w-full break-inside-avoid">
      <div className="flex items-baseline gap-1.5 w-full">
        <span className="shrink-0 leading-[14pt] font-normal not-italic">{label}</span>
        <span className="sp392-single-line flex-1 min-w-0 px-1 font-normal italic text-left">
          {lines[0] || '\u00A0'}
        </span>
      </div>
      {lines.slice(1, lastIdx).map((line, idx) => (
        <div
          key={idx}
          className="sp392-single-line w-full px-1 font-normal italic text-left"
        >
          {line || '\u00A0'}
        </div>
      ))}
      {trailingText ? (
        <div className="flex items-start gap-1.5 w-full">
          <div className="flex-1 min-w-0">
            <div className="sp392-single-line w-full px-1 font-normal italic text-left">
              {lines[lastIdx] || '\u00A0'}
            </div>
            <div className="text-center text-[7.5pt] font-normal italic leading-[1.05] pt-[1.5px]">
              {caption}
            </div>
          </div>
          <span className="shrink-0 leading-[14pt] font-normal not-italic">
            {trailingText}
          </span>
        </div>
      ) : (
        <>
          <div className="sp392-single-line w-full px-1 font-normal italic text-left">
            {lines[lastIdx] || '\u00A0'}
          </div>
          <div className="text-center text-[7.5pt] font-normal italic leading-[1.05] pt-[1.5px]">
            {caption}
          </div>
        </>
      )}
    </div>
  );
};

/**
 * Блок представителя в преамбуле СП 392.1325800.2018:
 * 1) Роль представителя без подчёркивания
 * 2) Должность (курсив, без подчёркивания, слева, max-width 2/3) — выводится только если заполнена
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
      <div className="leading-[13pt]">{applyForm21Typography(roleLabel)}</div>
      {position ? (
        <div className="w-2/3 max-w-[66.666%] text-left font-normal italic leading-[13pt]">
          {applyForm21Typography(position)}
        </div>
      ) : null}
      <div className="sp392-single-line w-full flex items-baseline justify-between gap-2 px-0.5">
        <span className="font-normal italic text-left min-w-0">
          {organization ? applyForm21Typography(organization) : '\u00A0'}
        </span>
        <span className="font-normal italic text-right whitespace-nowrap shrink-0">
          {fioNbsp || '\u00A0'}
        </span>
      </div>
      <div className="text-center text-[7.5pt] font-normal italic leading-[1.05] pt-[1.5px]">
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
  const rdCodesWithRevision = formatRdCodeWithSvokRevision(
    rdCodesJoined,
    act,
    facilities,
    svokEntries
  );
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
    buildDeduplicatedConstructionLine(act.constructionProject, constructionObjectText)
  );

  // Участники комиссии с поддержкой 4 регламентных ролей СП 392, ручных и дополнительных ролей:
  const commissionEntries = buildSp392CommissionEntries(act.commissionMembers || []);

  const actNoClean = (act.actNumber || '').trim().replace(/^№[ \t\u00A0]*/u, '');
  const dateParts = formatDatePartsSp392(act.actDate);
  const block2Docs = collectForm21Block2Documents(act, IC_DOC_TYPE_LABELS);
  const docsDisplay = applyForm21Typography(block2Docs.join(', '));

  const itemsWithSerials = applyForm21Typography(
    formatForm21ItemsWithSerials(act.items || [])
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

  // Пункт 4: номер учётной записи в Реестре (из поля rdSpecRef), при пустом — остаётся пустым
  const registryRecordDisplay = applyForm21Typography(
    cleanPunctuationEdges(act.rdSpecRef)
  );

  // Пункт 5: дополнительно отмечено следующее (если ничего не введено — «н/п»)
  const cleanedConclusion = cleanPunctuationEdges(act.conclusionText);
  const customConclusion =
    cleanedConclusion && !isDefaultLegacyConclusion(cleanedConclusion)
      ? cleanedConclusion
      : '';
  const extraNotesRaw = cleanCommaFragments([customConclusion, act.notes]);
  const extraNotesDisplay = extraNotesRaw
    ? applyForm21Typography(extraNotesRaw)
    : 'н/п';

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

        {commissionEntries.map((entry) => (
          <PreambleRepresentativeBlock
            key={entry.key}
            roleLabel={entry.preambleRoleLabel}
            member={entry.member}
          />
        ))}

        {/* в том, что произведен ___ осмотр МТР и оборудования ___ (выравнивание по базовой линии) */}
        <div className="w-full break-inside-avoid pt-[1pt]">
          <div className="flex items-start gap-1.5 w-full">
            <span className="shrink-0 leading-[14pt]">
              {'в\u00A0том, что произведен'}
            </span>
            <div className="w-[30mm] shrink-0">
              <div className="sp392-single-line w-full px-1 text-center font-normal italic">
                {inspectionLabel}
              </div>
              <div className="text-center text-[7.5pt] font-normal italic leading-[1.05] pt-[1.5px] whitespace-nowrap">
                (сплошной, выборочный)
              </div>
            </div>
            <span className="shrink-0 leading-[14pt]">
              {'осмотр МТР и\u00A0оборудования'}
            </span>
            <div className="flex-1 min-w-0">
              <div className="sp392-single-line w-full px-1 font-normal italic">
                {productDisplay || '\u00A0'}
              </div>
              <div className="text-center text-[7.5pt] font-normal italic leading-[1.05] pt-[1.5px]">
                (наименование)
              </div>
            </div>
          </div>
        </div>

        {/* предназначенных проектной документацией ___ (с ревизией изм. из СВОК) */}
        <FlowRuledField
          label="предназначенных проектной документацией"
          value={rdCodesWithRevision}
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
            label={'1.\u00A0Осмотром геометрических размеров, маркировки МТР и\u00A0оборудования'}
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
          label={'2.\u00A0Сопроводительная документация на\u00A0МТР и\u00A0оборудование'}
          value={docsDisplay}
          caption="(паспорта, сертификаты)"
          trailingText={'имеются в\u00A0полном комплекте.'}
        />

        {/* Пункт 3 */}
        <div className="flex items-start gap-1.5 w-full break-inside-avoid">
          <span className="shrink-0 leading-[14pt]">
            {'3.\u00A0МТР и\u00A0оборудование'}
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
          label={'4.\u00A0Техническая документация на\u00A0МТР и\u00A0оборудование'}
          value={registryRecordDisplay}
          caption="(номер учетной записи в Реестре/отсутствует в Реестре)"
        />

        {/* Пункт 5 */}
        <FlowRuledField
          label={'5.\u00A0Дополнительно отмечено следующее'}
          value={extraNotesDisplay}
          caption="(заполняется при необходимости)"
        />
      </div>

      {/* 9. Блок подписей: расширенная колонка (организация, ФИО) 40% и единая базовая линия */}
      <table className="w-full table-fixed border-collapse mt-[8pt] text-[9.5pt]">
        <colgroup>
          <col className="w-[27%]" />
          <col className="w-[40%]" />
          <col className="w-[13%]" />
          <col className="w-[13%]" />
          <col className="w-[7%]" />
        </colgroup>
        {commissionEntries.map((entry) => {
          const m = entry.member;
          const orgText = cleanPunctuationEdges(m?.organization);
          const fioNbsp = formatFioNonBreaking(m?.fullName);
          return (
            <tbody key={entry.key} className="ic-sig-row">
              <tr>
                <td className="align-bottom p-0 pr-[2mm] pb-[11.5pt] leading-[1.15]">
                  {applyForm21Typography(entry.signatureRoleTitle)}
                </td>
                <td className="align-bottom p-0 px-[1.5mm] pb-[3pt]">
                  <div className="sp392-single-line px-1 font-normal italic leading-[12.5pt]">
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
                  <div className="text-center text-[7.5pt] font-normal italic leading-[1.05] pt-[1.5px]">
                    (организация, ФИО)
                  </div>
                </td>
                <td className="align-bottom p-0 px-[1.5mm] pb-[3pt]">
                  <div className="sp392-single-line">{'\u00A0'}</div>
                  <div className="text-center text-[7.5pt] font-normal italic leading-[1.05] pt-[1.5px]">
                    (подпись)
                  </div>
                </td>
                <td className="align-bottom p-0 px-[1.5mm] pb-[3pt]">
                  <div className="sp392-single-line px-1 text-center font-normal italic whitespace-nowrap">
                    {m ? formatDateShortRu(act.actDate) || '\u00A0' : '\u00A0'}
                  </div>
                  <div className="text-center text-[7.5pt] font-normal italic leading-[1.05] pt-[1.5px]">
                    (дата)
                  </div>
                </td>
                <td className="align-bottom p-0 pl-[1mm] pb-[11.5pt] text-right whitespace-nowrap">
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
