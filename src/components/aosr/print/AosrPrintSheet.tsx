import React, { useLayoutEffect, useRef, useState } from 'react';
import type { AosrDraft } from '../aosrTypes';
import { formatAosrDateParts, formatAosrWorkPoint1Text } from '../aosrBuilder';

interface AosrPrintSheetProps {
  draft: AosrDraft;
}

/**
 * Распределяет длинный текст реквизитов по заданному числу подчёркнутых строк
 * (по запятым/пробелам), чтобы заполнять строки равномерно, как в образце АОСР_.xlsx.
 */
function distributeTextAcrossLines(
  text: string,
  lineCount: number,
  maxCharsPerLine = 98
): string[] {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (!clean) {
    return Array.from({ length: lineCount }, () => '');
  }
  if (lineCount <= 1) {
    return [clean];
  }

  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine || !current || lines.length >= lineCount - 1) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) {
    lines.push(current);
  }

  while (lines.length < lineCount) {
    lines.push('');
  }
  return lines;
}

const MultiCaptionBlock: React.FC<{
  label: string;
  value?: string;
  captions: string[];
  align?: 'center' | 'left';
  maxCharsPerLine?: number;
}> = ({ label, value, captions, align = 'center', maxCharsPerLine = 96 }) => {
  const lineValues = distributeTextAcrossLines(value || '', captions.length, maxCharsPerLine);

  return (
    <div className="aosr-field-block">
      <div className="aosr-static-label">{label}</div>
      {captions.map((cap, idx) => (
        <div key={idx} className="aosr-subline-pair">
          <div
            className={`aosr-underlined-line ${
              align === 'center' ? 'aosr-val-center' : 'aosr-val-left'
            }`}
          >
            {lineValues[idx] || '\u00A0'}
          </div>
          <div className="aosr-caption">{cap}</div>
        </div>
      ))}
    </div>
  );
};

const FieldBlock: React.FC<{
  label?: string;
  value?: string;
  caption?: string;
  multilineLines?: string[];
  align?: 'center' | 'left';
  className?: string;
}> = ({ label, value, caption, multilineLines, align = 'left', className = '' }) => {
  const hasLines = Boolean(multilineLines && multilineLines.length > 0);
  const cleanVal = (value || '').trim();
  const alignClass = align === 'center' ? 'aosr-val-center' : 'aosr-val-left';

  return (
    <div className={`aosr-field-block ${className}`}>
      {label && <div className="aosr-static-label">{label}</div>}
      {hasLines ? (
        <div className="aosr-multiline-wrap">
          {multilineLines!.map((ln, idx) => (
            <div key={idx} className={`aosr-underlined-line ${alignClass}`}>
              {ln || '\u00A0'}
            </div>
          ))}
        </div>
      ) : (
        <div className={`aosr-underlined-line ${alignClass}`}>{cleanVal || '\u00A0'}</div>
      )}
      {caption && <div className="aosr-caption">({caption})</div>}
    </div>
  );
};

const PageFooter: React.FC<{
  actNumber: string;
  actDateDotted: string;
  page: number;
  total: number;
}> = ({ actNumber, actDateDotted, page, total }) => {
  const numPart = actNumber.trim() || '___';
  const datePart = actDateDotted || '__.__.20__';
  return (
    <div className="aosr-page-footer">
      Акт освидетельствования скрытых работ № {numPart} от {datePart}. Страница {page} из {total}{' '}
      страниц
    </div>
  );
};

function estimateWrappedLines(text: string, charsPerLine = 96): number {
  const clean = (text || '').trim();
  if (!clean) return 1;
  return Math.max(1, Math.ceil(clean.length / charsPerLine));
}

/**
 * Оценивает, помещаются ли пп. 1–7 + Доп. сведения + Экземпляры + Приложения + Подписи
 * на одну страницу A4 (стр. 2). В браузере уточняется точным измерением DOM в useLayoutEffect.
 */
export function estimateAosrFitsOnTwoPages(params: {
  workPoint1: string;
  rdPoint2: string;
  materialsWithRegistry: string[];
  registry2Title: string;
  complianceText: string;
  nextWorksText: string;
  additionalLines: string[];
  attachmentLines: string[];
  signatories: Array<{ role: string; shortName: string }>;
}): boolean {
  const {
    workPoint1,
    rdPoint2,
    materialsWithRegistry,
    registry2Title,
    complianceText,
    nextWorksText,
    additionalLines,
    attachmentLines,
    signatories,
  } = params;

  const lineH = 12;
  const multiHeight = (lines: string[]) =>
    (lines.length > 0 ? lines : ['']).reduce(
      (sum, ln) => sum + estimateWrappedLines(ln, 96) * lineH + 1,
      0
    );

  // Высота блока пп. 1–7 + Доп. сведения + Экземпляры (в pt)
  const pointsPt =
    (18 + estimateWrappedLines(workPoint1) * lineH + 8) + // п. 1
    (18 + estimateWrappedLines(rdPoint2) * lineH + 15) + // п. 2
    (18 + multiHeight(materialsWithRegistry) + 15) + // п. 3
    (18 + estimateWrappedLines(registry2Title) * lineH + 15) + // п. 4
    34 + // п. 5 (даты)
    (18 + estimateWrappedLines(complianceText) * lineH + 15) + // п. 6
    (18 + estimateWrappedLines(nextWorksText) * lineH + 8) + // п. 7
    (18 + multiHeight(additionalLines)) + // Доп. сведения
    22; // Акт составлен в ... экземплярах

  // Высота блока Приложения + Подписи (в pt)
  const sigsPt =
    10 +
    signatories.reduce(
      (sum, s) => sum + estimateWrappedLines(s.role, 100) * 11 + 28,
      0
    );
  const tailPt = (18 + multiHeight(attachmentLines) + 8) + sigsPt;

  // Доступная высота контента на стр. 2 A4 (297мм - 14мм поля - 7мм колонтитул ≈ 782pt)
  return pointsPt + tailPt <= 775;
}

export const AosrPrintSheet: React.FC<AosrPrintSheetProps> = ({ draft }) => {
  const actDate = formatAosrDateParts(draft.actDate);
  const startDate = formatAosrDateParts(draft.startDate);
  const endDate = formatAosrDateParts(draft.endDate);

  const objectLines = [draft.objectTitle, draft.subObjectTitle, draft.objectAddress].filter(
    (s) => Boolean(s && s.trim())
  );
  const workPoint1 = formatAosrWorkPoint1Text(draft);
  const rdPoint2 = [
    draft.rdDocText,
    draft.rdSheets?.trim() ? `л. ${draft.rdSheets.trim()}` : '',
    draft.gipName?.trim() ? `ГИП ${draft.gipName.trim()}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  const materialsWithRegistry = [
    ...draft.materialsLines.filter((l) => l.trim()),
    ...(draft.registry1Title.trim() ? [draft.registry1Title.trim()] : []),
  ];

  const additionalLines =
    draft.additionalLetters.filter((l) => l.trim()).length > 0
      ? draft.additionalLetters.filter((l) => l.trim())
      : ['н/п'];

  const attachmentLines =
    draft.attachmentsLines.filter((l) => l.trim()).length > 0
      ? draft.attachmentsLines.filter((l) => l.trim())
      : [''];

  // Все 5 обязательных строк подписей по Приказу Минстроя России № 344/пр (как в АОСР_.xlsx)
  const signatories: Array<{ role: string; shortName: string }> = [
    {
      role: 'Представитель застройщика, технического заказчика, лица, ответственного за эксплуатацию здания, сооружения, или регионального оператора по вопросам строительного контроля',
      shortName: draft.customerSkRep.shortName,
    },
    {
      role: 'Представитель лица, осуществляющего строительство, реконструкцию, капитальный ремонт',
      shortName: draft.contractorRep.shortName,
    },
    {
      role: 'Представитель лица, осуществляющего строительство, реконструкцию, капитальный ремонт, по вопросам строительного контроля',
      shortName: draft.contractorSkRep.shortName,
    },
    {
      role: 'Представитель лица, осуществляющего подготовку проектной документации (в случае привлечения застройщиком лица, осуществляющего подготовку проектной документации, для проверки соответствия выполняемых работ проектной документации согласно части 2 статьи 53 Градостроительного кодекса Российской Федерации)',
      shortName: draft.designerRep.shortName,
    },
    {
      role: 'Представитель лица, выполнившего работы, подлежащие освидетельствованию (в случае выполнения работ по договорам о строительстве, реконструкции, капитальном ремонте объектов капитального строительства, заключенным с иными лицами)',
      shortName: draft.subcontractorRep.shortName,
    },
  ];

  for (const other of draft.otherReps) {
    if (other.details.trim() || other.shortName.trim()) {
      signatories.push({
        role: 'Представители иных лиц',
        shortName: other.shortName,
      });
    }
  }

  const initialFitsOnTwoPages = estimateAosrFitsOnTwoPages({
    workPoint1,
    rdPoint2,
    materialsWithRegistry,
    registry2Title: draft.registry2Title,
    complianceText: draft.complianceText,
    nextWorksText: draft.nextWorksText,
    additionalLines,
    attachmentLines,
    signatories,
  });

  const [useTwoPages, setUseTwoPages] = useState<boolean>(initialFitsOnTwoPages);
  const page2Ref = useRef<HTMLElement>(null);
  const pointsSectionRef = useRef<HTMLDivElement>(null);
  const tailSectionRef = useRef<HTMLDivElement>(null);
  const footerMeasureRef = useRef<HTMLDivElement>(null);

  // Точная проверка вместимости в реальном DOM браузера (до отрисовки, без мерцания):
  // если хотя бы 1 строка не помещается на 2-ю страницу — переносим «Приложения» и подписи на 3-ю.
  useLayoutEffect(() => {
    const page2El = page2Ref.current;
    const pointsEl = pointsSectionRef.current;
    const tailEl = tailSectionRef.current;
    if (!page2El || !pointsEl || !tailEl) return;

    const cs = window.getComputedStyle(page2El);
    const padTop = parseFloat(cs.paddingTop) || 0;
    const padBottom = parseFloat(cs.paddingBottom) || 0;
    // min-height: 297mm в вычисленных пикселях браузера
    const a4HeightPx = parseFloat(cs.minHeight) || page2El.clientHeight;
    if (!a4HeightPx) return;

    const footerHeightPx = footerMeasureRef.current?.offsetHeight ?? 20;
    const availablePx = a4HeightPx - padTop - padBottom - footerHeightPx - 4;
    const requiredPx = pointsEl.offsetHeight + tailEl.offsetHeight;
    const fits = requiredPx <= availablePx;

    if (fits !== useTwoPages) {
      setUseTwoPages(fits);
    }
  }, [
    useTwoPages,
    workPoint1,
    rdPoint2,
    materialsWithRegistry.length,
    draft.registry1Title,
    draft.registry2Title,
    draft.complianceText,
    draft.nextWorksText,
    additionalLines.length,
    attachmentLines.length,
    signatories.length,
  ]);

  const totalPages = useTwoPages ? 2 : 3;

  const pointsBlock = (
    <div ref={pointsSectionRef} className="aosr-flow-group">
      <FieldBlock
        label="1. К освидетельствованию предъявлены следующие работы:"
        value={workPoint1}
        align="left"
        caption="наименование скрытых работ"
      />

      <FieldBlock
        label="2. Работы выполнены по проектной документации"
        value={rdPoint2}
        align="left"
        caption="номер, другие реквизиты чертежа, наименование проектной и (или) рабочей документации, сведения о лицах, осуществляющих подготовку раздела проектной и (или) рабочей документации"
      />

      <FieldBlock
        label="3. При выполнении работ применены"
        multilineLines={materialsWithRegistry.length > 0 ? materialsWithRegistry : ['']}
        align="left"
        caption="наименования строительных материалов (изделий), реквизиты сертификатов и (или) других документов, подтверждающих их качество и безопасность; в случае если необходимо указывать более 5 документов, указывается ссылка на их реестр, который является неотъемлемой частью акта"
      />

      <FieldBlock
        label="4. Предъявлены документы, подтверждающие соответствие работ предъявляемым к ним требованиям"
        value={draft.registry2Title}
        align="left"
        caption="исполнительные схемы и чертежи, результаты экспертиз, обследований, лабораторных и иных испытаний выполненных работ, проведенных в процессе строительного контроля"
      />

      <div className="aosr-dates-point">
        <div className="aosr-dates-row">
          <span className="aosr-dates-label aosr-bold">5. Даты: начала работ</span>
          <span>
            «<span className="aosr-inline-val aosr-day-val">{startDate.day}</span>»{' '}
            <span className="aosr-inline-val aosr-month-val">{startDate.month}</span> 20
            <span className="aosr-inline-val aosr-year-val">{startDate.year2}</span> г.;
          </span>
        </div>
        <div className="aosr-dates-row">
          <span className="aosr-dates-label aosr-bold aosr-dates-indent">окончания работ</span>
          <span>
            «<span className="aosr-inline-val aosr-day-val">{endDate.day}</span>»{' '}
            <span className="aosr-inline-val aosr-month-val">{endDate.month}</span> 20
            <span className="aosr-inline-val aosr-year-val">{endDate.year2}</span> г.
          </span>
        </div>
      </div>

      <FieldBlock
        label="6. Работы выполнены в соответствии с"
        value={draft.complianceText}
        align="left"
        caption="наименования и структурные единицы технических регламентов, иных нормативных правовых актов, разделов проектной и (или) рабочей документации"
      />

      <FieldBlock
        label="7. Разрешается производство последующих работ"
        value={draft.nextWorksText}
        align="left"
        caption="наименования работ, строительных конструкций, участков сетей инженерно-технического обеспечения"
      />

      <FieldBlock
        label="Дополнительные сведения"
        multilineLines={additionalLines}
        align="left"
      />

      <div className="aosr-copies-row">
        <span className="aosr-bold">Акт составлен в </span>
        <span className="aosr-inline-val aosr-copies-val">{draft.copiesCount || 3}</span>
        <span className="aosr-bold">
          {' '}
          экземплярах (в случае заполнения акта на бумажном носителе).
        </span>
      </div>
    </div>
  );

  const attachmentsAndSignaturesBlock = (
    <div ref={tailSectionRef} className="aosr-flow-group">
      <FieldBlock
        label="Приложения"
        multilineLines={attachmentLines}
        align="left"
        caption="исполнительные схемы и чертежи, результаты экспертиз, обследований, лабораторных и иных испытаний"
      />

      <div className="aosr-signatures">
        {signatories.map((sig, idx) => (
          <div key={idx} className="aosr-sig-item">
            <div className="aosr-sig-role">{sig.role}</div>
            <div className="aosr-sig-grid">
              <div className="aosr-sig-name-col">
                <div className="aosr-underlined-line aosr-val-center">
                  {sig.shortName?.trim() || '\u00A0'}
                </div>
                <div className="aosr-caption">(фамилия, инициалы)</div>
              </div>
              <div className="aosr-sig-sign-col">
                <div className="aosr-underlined-line aosr-val-center">{'\u00A0'}</div>
                <div className="aosr-caption">(подпись)</div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="aosr-sheet">
      {/* ==================== СТРАНИЦА 1 ==================== */}
      <section className="aosr-page aosr-page--p1">
        <div className="aosr-page-body">
          <div className="aosr-appendix-stamp">
            <div>Приложение № 3</div>
            <div>к составу исполнительной документации при строительстве,</div>
            <div>реконструкции, капитальном ремонте объектов капитального строительства,</div>
            <div>утвержденному приказом Министерства строительства</div>
            <div>и жилищно-коммунального хозяйства Российской Федерации</div>
            <div>от 16 мая 2023 года № 344/пр</div>
          </div>

          <FieldBlock
            label="Объект капитального строительства"
            multilineLines={objectLines.length > 0 ? objectLines : ['']}
            align="center"
            caption="наименование объекта капитального строительства в соответствии с проектной документацией, почтовый или строительный адрес объекта капитального строительства"
          />

          <MultiCaptionBlock
            label="Застройщик, технический заказчик, лицо, ответственное за эксплуатацию здания, сооружения, или региональный оператор"
            value={draft.customerOrgText}
            align="center"
            captions={[
              '(фамилия, имя, отчество (последнее - при наличии), адрес места жительства, ОГРНИП, ИНН индивидуального предпринимателя,',
              'полное и (или) сокращенное наименование, ОГРН, ИНН, адрес юридического лица в пределах его места нахождения, телефон или факс,',
              'полное и (или) сокращенное наименование, ОГРН, ИНН саморегулируемой организации, членом которой является указанное юридическое лицо или индивидуальный предприниматель (за исключением случаев, когда членство в саморегулируемых организациях в области строительства, реконструкции, капитального ремонта объектов капитального строительства не требуется);',
              'фамилия, имя, отчество (последнее - при наличии), паспортные данные, адрес места жительства, телефон или факс - для физических лиц, не являющихся индивидуальными предпринимателями)',
            ]}
          />

          <MultiCaptionBlock
            label="Лицо, осуществляющее строительство, реконструкцию, капитальный ремонт"
            value={draft.contractorOrgText}
            align="center"
            captions={[
              '(фамилия, имя, отчество (последнее - при наличии), адрес места жительства, ОГРНИП, ИНН индивидуального предпринимателя,',
              'полное и (или) сокращенное наименование, ОГРН, ИНН, адрес юридического лица в пределах его места нахождения, телефон или факс,',
              'полное и (или) сокращенное наименование, ОГРН, ИНН саморегулируемой организации, членом которой является указанное юридическое лицо или индивидуальный предприниматель (за исключением случаев, когда членство в саморегулируемых организациях в области строительства, реконструкции, капитального ремонта объектов капитального строительства не требуется))',
            ]}
          />

          <MultiCaptionBlock
            label="Лицо, осуществляющее подготовку проектной документации"
            value={draft.designerOrgText}
            align="center"
            captions={[
              '(фамилия, имя, отчество (последнее - при наличии), адрес места жительства, ОГРНИП, ИНН индивидуального предпринимателя,',
              'полное и (или) сокращенное наименование, ОГРН, ИНН, адрес юридического лица в пределах его места нахождения, телефон или факс,',
              'полное и (или) сокращенное наименование, ОГРН, ИНН саморегулируемой организации, членом которой является указанное юридическое лицо или индивидуальный предприниматель (за исключением случаев, когда членство в саморегулируемых организациях в области архитектурно-строительного проектирования не требуется))',
            ]}
          />

          <div className="aosr-title-block">
            <div className="aosr-title-main">АКТ</div>
            <div className="aosr-title-sub">освидетельствования скрытых работ</div>
          </div>

          <div className="aosr-num-date-row">
            <div className="aosr-num-col">
              <span className="aosr-bold">№ </span>
              <span className="aosr-inline-val aosr-num-val">{draft.actNumber || '\u00A0'}</span>
            </div>
            <div className="aosr-date-col">
              <div className="aosr-date-line">
                «<span className="aosr-inline-val aosr-day-val">{actDate.day}</span>»{' '}
                <span className="aosr-inline-val aosr-month-val">{actDate.month}</span> 20
                <span className="aosr-inline-val aosr-year-val">{actDate.year2}</span> г.
              </div>
              <div className="aosr-caption">(дата составления акта)</div>
            </div>
          </div>

          <MultiCaptionBlock
            label="Представитель застройщика, технического заказчика, лица, ответственного за эксплуатацию здания, сооружения, или регионального оператора по вопросам строительного контроля"
            value={draft.customerSkRep.details}
            align="center"
            captions={[
              '(должность (при наличии), фамилия, инициалы, идентификационный номер в национальном реестре специалистов в области строительства (за исключением случаев, когда членство в саморегулируемых организациях в области строительства, реконструкции, капитального ремонта объектов капитального строительства не требуется),',
              'реквизиты распорядительного документа, подтверждающего полномочия,',
              'с указанием полного и (или) сокращенного наименования, ОГРН, ИНН, адреса юридического лица в пределах его места нахождения (в случае осуществления строительного контроля на основании договора с застройщиком или техническим заказчиком), фамилии, имени, отчества (последнее - при наличии), адреса места жительства, ОГРНИП, ИНН индивидуального предпринимателя (в случае осуществления строительного контроля на основании договора с застройщиком или техническим заказчиком))',
            ]}
          />

          <FieldBlock
            label="Представитель лица, осуществляющего строительство, реконструкцию, капитальный ремонт"
            value={draft.contractorRep.details}
            align="center"
            caption="должность (при наличии), фамилия, инициалы, реквизиты распорядительного документа, подтверждающего полномочия"
          />

          <MultiCaptionBlock
            label="Представитель лица, осуществляющего строительство, реконструкцию, капитальный ремонт, по вопросам строительного контроля"
            value={draft.contractorSkRep.details}
            align="center"
            captions={[
              '(должность (при наличии), фамилия, инициалы, идентификационный номер в национальном реестре специалистов в области строительства (за исключением случаев, когда членство в саморегулируемых организациях в области строительства, реконструкции, капитального ремонта объектов капитального строительства не требуется),',
              'реквизиты распорядительного документа, подтверждающего полномочия)',
            ]}
          />

          <MultiCaptionBlock
            label="Представитель лица, осуществляющего подготовку проектной документации (в случае привлечения застройщиком лица, осуществляющего подготовку проектной документации, для проверки соответствия выполняемых работ проектной документации согласно части 2 статьи 53 Градостроительного кодекса Российской Федерации)"
            value={draft.designerRep.details}
            align="center"
            captions={[
              '(должность (при наличии), фамилия, инициалы, реквизиты распорядительного документа, подтверждающего полномочия,',
              'с указанием полного и (или) сокращенного наименования, ОГРН, ИНН, адреса юридического лица в пределах его места нахождения,',
              'фамилии, имени, отчества (последнее - при наличии), адреса места жительства, ОГРНИП, ИНН индивидуального предпринимателя)',
            ]}
          />

          <MultiCaptionBlock
            label="Представитель лица, выполнившего работы, подлежащие освидетельствованию (в случае выполнения работ по договорам о строительстве, реконструкции, капитальном ремонте объектов капитального строительства, заключенным с иными лицами)"
            value={draft.subcontractorRep.details}
            align="center"
            captions={[
              '(должность (при наличии), фамилия, инициалы, реквизиты распорядительного документа, подтверждающего полномочия,',
              'с указанием полного и (или) сокращенного наименования, ОГРН, ИНН, адреса юридического лица в пределах его места нахождения, фамилии, имени, отчества (последнее - при наличии), адреса места жительства, ОГРНИП, ИНН индивидуального предпринимателя)',
            ]}
          />

          {draft.otherReps.some((r) => r.details.trim()) && (
            <FieldBlock
              label="а также иные представители лиц, участвующих в освидетельствовании"
              multilineLines={draft.otherReps.map((r) => r.details.trim()).filter(Boolean)}
              align="center"
              caption="должность с указанием наименования организации, фамилия, инициалы, реквизиты распорядительного документа, подтверждающего полномочия"
            />
          )}

          <FieldBlock
            label="произвели осмотр работ, выполненных"
            value={draft.executorOrgName}
            align="center"
            caption="полное и (или) сокращенное наименование или фамилия, имя, отчество (последнее - при наличии) лица, выполнившего работы, подлежащие освидетельствованию"
          />

          <div className="aosr-static-label aosr-below-heading">
            и составили настоящий акт о нижеследующем:
          </div>
        </div>

        <PageFooter
          actNumber={draft.actNumber}
          actDateDotted={actDate.dotted}
          page={1}
          total={totalPages}
        />
      </section>

      {/* ==================== СТРАНИЦА 2 ==================== */}
      <section ref={page2Ref} className="aosr-page">
        <div className="aosr-page-body">
          {pointsBlock}
          {useTwoPages && attachmentsAndSignaturesBlock}
        </div>

        <div ref={footerMeasureRef}>
          <PageFooter
            actNumber={draft.actNumber}
            actDateDotted={actDate.dotted}
            page={2}
            total={totalPages}
          />
        </div>
      </section>

      {/* ==================== СТРАНИЦА 3 (если не помещается на 2 стр.) ==================== */}
      {!useTwoPages && (
        <section className="aosr-page">
          <div className="aosr-page-body">{attachmentsAndSignaturesBlock}</div>

          <PageFooter
            actNumber={draft.actNumber}
            actDateDotted={actDate.dotted}
            page={3}
            total={totalPages}
          />
        </section>
      )}
    </div>
  );
};
