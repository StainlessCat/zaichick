import React from 'react';
import type { AosrDraft } from '../aosrTypes';
import { formatAosrDateParts, formatAosrWorkPoint1Text } from '../aosrBuilder';

interface AosrPrintSheetProps {
  draft: AosrDraft;
}

const FieldBlock: React.FC<{
  label?: string;
  value?: string;
  caption?: string;
  multilineLines?: string[];
  className?: string;
}> = ({ label, value, caption, multilineLines, className = '' }) => {
  const hasLines = Boolean(multilineLines && multilineLines.length > 0);
  const cleanVal = (value || '').trim();

  return (
    <div className={`aosr-field-block ${className}`}>
      {label && <div className="aosr-static-label">{label}</div>}
      {hasLines ? (
        <div className="aosr-multiline-wrap">
          {multilineLines!.map((ln, idx) => (
            <div key={idx} className="aosr-underlined-line">
              {ln || '\u00A0'}
            </div>
          ))}
        </div>
      ) : (
        <div className="aosr-underlined-line">{cleanVal || '\u00A0'}</div>
      )}
      {caption && <div className="aosr-caption">({caption})</div>}
    </div>
  );
};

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
  ];

  if (draft.workMode === 'subcontractor') {
    signatories.push({
      role: 'Представитель лица, выполнившего работы, подлежащие освидетельствованию (в случае выполнения работ по договорам о строительстве, реконструкции, капитальном ремонте объектов капитального строительства, заключённым с иными лицами)',
      shortName: draft.subcontractorRep.shortName,
    });
  }

  for (const other of draft.otherReps) {
    if (other.details.trim() || other.shortName.trim()) {
      signatories.push({
        role: 'Представители иных лиц',
        shortName: other.shortName,
      });
    }
  }

  return (
    <div className="aosr-sheet">
      <div className="aosr-appendix-stamp">
        <div>Приложение № 3</div>
        <div>к составу исполнительной документации при строительстве,</div>
        <div>реконструкции, капитальном ремонте объектов капитального строительства,</div>
        <div>утверждённому приказом Министерства строительства</div>
        <div>и жилищно-коммунального хозяйства Российской Федерации</div>
        <div>от 16 мая 2023 года № 344/пр</div>
      </div>

      <FieldBlock
        label="Объект капитального строительства"
        multilineLines={objectLines.length > 0 ? objectLines : ['']}
        caption="наименование объекта капитального строительства в соответствии с проектной документацией, почтовый или строительный адрес объекта капитального строительства"
      />

      <FieldBlock
        label="Застройщик, технический заказчик, лицо, ответственное за эксплуатацию здания, сооружения, или региональный оператор"
        value={draft.customerOrgText}
        caption="фамилия, имя, отчество (последнее — при наличии), адрес места жительства, ОГРНИП, ИНН индивидуального предпринимателя; полное и (или) сокращённое наименование, ОГРН, ИНН, адрес юридического лица в пределах его места нахождения, телефон или факс, полное и (или) сокращённое наименование, ОГРН, ИНН саморегулируемой организации, членом которой является указанное юридическое лицо или индивидуальный предприниматель (за исключением случаев, когда членство в СРО не требуется)"
      />

      <FieldBlock
        label="Лицо, осуществляющее строительство, реконструкцию, капитальный ремонт"
        value={draft.contractorOrgText}
        caption="фамилия, имя, отчество (последнее — при наличии), адрес места жительства, ОГРНИП, ИНН индивидуального предпринимателя; полное и (или) сокращённое наименование, ОГРН, ИНН, адрес юридического лица в пределах его места нахождения, телефон или факс, полное и (или) сокращённое наименование, ОГРН, ИНН саморегулируемой организации, членом которой является указанное юридическое лицо или индивидуальный предприниматель (за исключением случаев, когда членство в СРО не требуется)"
      />

      <FieldBlock
        label="Лицо, осуществляющее подготовку проектной документации"
        value={draft.designerOrgText}
        caption="фамилия, имя, отчество (последнее — при наличии), адрес места жительства, ОГРНИП, ИНН индивидуального предпринимателя; полное и (или) сокращённое наименование, ОГРН, ИНН, адрес юридического лица в пределах его места нахождения, телефон или факс, полное и (или) сокращённое наименование, ОГРН, ИНН саморегулируемой организации, членом которой является указанное юридическое лицо или индивидуальный предприниматель (за исключением случаев, когда членство в СРО не требуется)"
      />

      <div className="aosr-title-block">
        <div className="aosr-title-main">АКТ</div>
        <div className="aosr-title-sub">освидетельствования скрытых работ</div>
      </div>

      <div className="aosr-num-date-row">
        <div className="aosr-num-col">
          <span>№ </span>
          <span className="aosr-inline-val aosr-num-val">{draft.actNumber || '\u00A0'}</span>
        </div>
        <div className="aosr-date-col">
          <div>
            «<span className="aosr-inline-val">{actDate.day}</span>»{' '}
            <span className="aosr-inline-val">{actDate.month}</span> 20
            <span className="aosr-inline-val">{actDate.year2}</span> г.
          </div>
          <div className="aosr-caption">(дата составления акта)</div>
        </div>
      </div>

      <FieldBlock
        label="Представитель застройщика, технического заказчика, лица, ответственного за эксплуатацию здания, сооружения, или регионального оператора по вопросам строительного контроля"
        value={draft.customerSkRep.details}
        caption="должность (при наличии), фамилия, инициалы, идентификационный номер в национальном реестре специалистов в области строительства, реквизиты распорядительного документа, подтверждающего полномочия, с указанием наименования, ОГРН, ИНН, адреса юридического лица (в случае осуществления строительного контроля по договору)"
      />

      <FieldBlock
        label="Представитель лица, осуществляющего строительство, реконструкцию, капитальный ремонт"
        value={draft.contractorRep.details}
        caption="должность (при наличии), фамилия, инициалы, реквизиты распорядительного документа, подтверждающего полномочия"
      />

      <FieldBlock
        label="Представитель лица, осуществляющего строительство, реконструкцию, капитальный ремонт, по вопросам строительного контроля"
        value={draft.contractorSkRep.details}
        caption="должность (при наличии), фамилия, инициалы, идентификационный номер в национальном реестре специалистов в области строительства, реквизиты распорядительного документа, подтверждающего полномочия"
      />

      <FieldBlock
        label="Представитель лица, осуществляющего подготовку проектной документации (в случае привлечения застройщиком лица, осуществляющего подготовку проектной документации, для проверки соответствия выполняемых работ проектной документации согласно части 2 статьи 53 Градостроительного кодекса Российской Федерации)"
        value={draft.designerRep.details}
        caption="должность (при наличии), фамилия, инициалы, реквизиты распорядительного документа, подтверждающего полномочия, с указанием полного и (или) сокращённого наименования, ОГРН, ИНН, адреса юридического лица"
      />

      {draft.workMode === 'subcontractor' && (
        <FieldBlock
          label="Представитель лица, выполнившего работы, подлежащие освидетельствованию (в случае выполнения работ по договорам о строительстве, реконструкции, капитальном ремонте объектов капитального строительства, заключённым с иными лицами)"
          value={draft.subcontractorRep.details}
          caption="должность (при наличии), фамилия, инициалы, реквизиты распорядительного документа, подтверждающего полномочия, с указанием полного и (или) сокращённого наименования, ОГРН, ИНН, адреса юридического лица"
        />
      )}

      {draft.otherReps.some((r) => r.details.trim()) && (
        <FieldBlock
          label="а также иные представители лиц, участвующих в освидетельствовании"
          multilineLines={draft.otherReps.map((r) => r.details.trim()).filter(Boolean)}
          caption="должность с указанием наименования организации, фамилия, инициалы, реквизиты распорядительного документа, подтверждающего полномочия"
        />
      )}

      <FieldBlock
        label="произвели осмотр работ, выполненных"
        value={draft.executorOrgName}
        caption="полное и (или) сокращённое наименование лица, выполнившего работы, подлежащие освидетельствованию"
      />

      <div className="aosr-static-label" style={{ marginTop: '4pt', marginBottom: '4pt' }}>
        и составили настоящий акт о нижеследующем:
      </div>

      <FieldBlock
        label="1. К освидетельствованию предъявлены следующие работы:"
        value={workPoint1}
        caption="наименование скрытых работ"
      />

      <FieldBlock
        label="2. Работы выполнены по проектной документации"
        value={rdPoint2}
        caption="номер, другие реквизиты чертежа, наименование проектной и (или) рабочей документации, сведения о лицах, осуществляющих подготовку раздела проектной и (или) рабочей документации"
      />

      <FieldBlock
        label="3. При выполнении работ применены"
        multilineLines={materialsWithRegistry.length > 0 ? materialsWithRegistry : ['']}
        caption="наименования строительных материалов (изделий), реквизиты сертификатов и (или) других документов, подтверждающих их качество и безопасность; в случае если необходимо указывать более 5 документов, указывается ссылка на их реестр, который является неотъемлемой частью акта"
      />

      <FieldBlock
        label="4. Предъявлены документы, подтверждающие соответствие работ предъявляемым к ним требованиям"
        value={draft.registry2Title}
        caption="исполнительные схемы и чертежи, результаты экспертиз, обследований, лабораторных и иных испытаний выполненных работ, проведённых в процессе строительного контроля"
      />

      <div className="aosr-dates-point">
        <div className="aosr-dates-row">
          <span className="aosr-dates-label">5. Даты: начала работ</span>
          <span>
            «<span className="aosr-inline-val">{startDate.day}</span>»{' '}
            <span className="aosr-inline-val">{startDate.month}</span> 20
            <span className="aosr-inline-val">{startDate.year2}</span> г.;
          </span>
        </div>
        <div className="aosr-dates-row">
          <span className="aosr-dates-label" style={{ paddingLeft: '14mm' }}>
            окончания работ
          </span>
          <span>
            «<span className="aosr-inline-val">{endDate.day}</span>»{' '}
            <span className="aosr-inline-val">{endDate.month}</span> 20
            <span className="aosr-inline-val">{endDate.year2}</span> г.
          </span>
        </div>
      </div>

      <FieldBlock
        label="6. Работы выполнены в соответствии с"
        value={draft.complianceText}
        caption="наименования и структурные единицы технических регламентов, иных нормативных правовых актов, разделов проектной и (или) рабочей документации"
      />

      <FieldBlock
        label="7. Разрешается производство последующих работ"
        value={draft.nextWorksText}
        caption="наименования работ, строительных конструкций, участков сетей инженерно-технического обеспечения"
      />

      <FieldBlock
        label="Дополнительные сведения"
        multilineLines={
          draft.additionalLetters.filter((l) => l.trim()).length > 0
            ? draft.additionalLetters.filter((l) => l.trim())
            : ['н/п']
        }
      />

      <div className="aosr-copies-row">
        Акт составлен в{' '}
        <span className="aosr-inline-val" style={{ minWidth: '14mm', textAlign: 'center' }}>
          {draft.copiesCount || 3}
        </span>{' '}
        экземплярах (в случае заполнения акта на бумажном носителе).
      </div>

      <FieldBlock
        label="Приложения"
        multilineLines={
          draft.attachmentsLines.filter((l) => l.trim()).length > 0
            ? draft.attachmentsLines.filter((l) => l.trim())
            : ['']
        }
        caption="исполнительные схемы и чертежи, результаты экспертиз, обследований, лабораторных и иных испытаний"
      />

      <div className="aosr-signatures">
        {signatories.map((sig, idx) => (
          <div key={idx} className="aosr-sig-item">
            <div className="aosr-sig-role">{sig.role}</div>
            <div className="aosr-sig-grid">
              <div className="aosr-sig-name-col">
                <div className="aosr-underlined-line">{sig.shortName || '\u00A0'}</div>
                <div className="aosr-caption">(фамилия, инициалы)</div>
              </div>
              <div className="aosr-sig-sign-col">
                <div className="aosr-underlined-line">{'\u00A0'}</div>
                <div className="aosr-caption">(подпись)</div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
