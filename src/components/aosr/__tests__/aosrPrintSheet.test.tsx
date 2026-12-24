import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AosrDraft } from '../aosrTypes';
import { AosrPrintSheet } from '../print/AosrPrintSheet';

const sampleDraft: AosrDraft = {
  actNumber: '000-ИК1-1-1.1',
  actDate: '2026-08-26',
  workMode: 'contractor',
  objectTitle: 'Обустройство Ковыктинского ГКМ. УКПГ-45',
  subObjectTitle: 'Инженерные коммуникации по эстакадам',
  objectAddress: 'РФ, Иркутская область, Казачинско-Ленский район',
  customerOrgText: 'ООО «Газпром Инвест», ОГРН 1077847507759, ИНН 7810483334',
  contractorOrgText: 'АО «Газстройпром», ОГРН 1187847178705, ИНН 7842155505',
  designerOrgText: 'ООО «Газпром проектирование», ОГРН 1027700234210, ИНН 0560022871',
  customerSkRep: {
    details: 'Зам. нач. службы ООО «Газпром добыча Иркутск» Ионов А.Н., приказ №503/ОД',
    shortName: 'Ионов А.Н.',
  },
  contractorRep: {
    details: 'Руководитель проекта АО «Газстройпром» Буянов А.А.',
    shortName: 'Буянов А.А.',
  },
  contractorSkRep: {
    details: 'Главный специалист Хафизов А.Р.',
    shortName: 'Хафизов А.Р.',
  },
  designerRep: {
    details: 'Инженер-проектировщик Миронова А.А.',
    shortName: 'Миронова А.А.',
  },
  subcontractorRep: {
    details: 'Начальник участка АО «Ленгазспецстрой» Павлов И.В.',
    shortName: 'Павлов И.В.',
  },
  otherReps: [],
  executorOrgName: 'АО «Ленгазспецстрой»',
  workIntroText: 'Монтаж технологического трубопровода линии 1.1',
  lengthRows: [],
  totalConstructionLengthM: '86,211',
  autoTotalConstructionLengthM: '86,211',
  rdDocText: '0092.049.000-ИК1-1 изм. 2',
  rdSheets: '1.1-1.29',
  gipName: 'А.Н. Ведров',
  materialsLines: ['Труба БШ 325×26 — 71,325 м'],
  registry1Title: 'Реестр № 1 применяемых материалов к АОСР № 000-ИК1-1-1.1 от 26.08.2026 г.',
  registry2Title: 'Реестр № 2 приложенных документов к АОСР № 000-ИК1-1-1.1 от 26.08.2026 г.',
  startDate: '07.10.2025',
  endDate: '2026-07-18',
  complianceText: 'СТО Газпром 15-1.1-002-2023',
  nextWorksText: 'Испытание трубопровода линии 1.1',
  additionalLetters: [],
  copiesCount: 3,
  attachmentsLines: [
    'Реестр № 1 применяемых материалов к АОСР № 000-ИК1-1-1.1 от 26.08.2026 г.',
    'Реестр № 2 приложенных документов к АОСР № 000-ИК1-1-1.1 от 26.08.2026 г.',
  ],
};

describe('AosrPrintSheet (Order 344/pr Form 3 layout)', () => {
  it('keeps compact act on 2 pages with all 5 representatives, 5 signature rows, and point 5 dates', () => {
    const html = renderToStaticMarkup(<AosrPrintSheet draft={sampleDraft} />);

    // Compact act fits on 2 pages
    expect(html.match(/<section class="aosr-page/g)?.length).toBe(2);
    expect(html).toContain(
      'Акт освидетельствования скрытых работ № 000-ИК1-1-1.1 от 26.08.2026. Страница 1 из 2 страниц'
    );
    expect(html).toContain(
      'Акт освидетельствования скрытых работ № 000-ИК1-1-1.1 от 26.08.2026. Страница 2 из 2 страниц'
    );

    // 5th representative and 5th signature row present even in contractor mode
    expect(html).toContain('Представитель лица, выполнившего работы, подлежащие освидетельствованию');
    expect(html.match(/class="aosr-sig-item"/g)?.length).toBe(5);
    expect(html).toContain('Павлов И.В.');

    // Designer SRO caption & executor full caption & clean orthography
    expect(html).toContain('в области архитектурно-строительного проектирования не требуется');
    expect(html).toContain(
      'полное и (или) сокращенное наименование или фамилия, имя, отчество (последнее - при наличии) лица, выполнившего работы, подлежащие освидетельствованию'
    );
    expect(html).toContain('1. К освидетельствованию предъявлены следующие работы:');
    expect(html).toContain('нахождения, фамилии');

    // Point 5 dates parsed from both DD.MM.YYYY and YYYY-MM-DD
    expect(html).toContain('октября');
    expect(html).toContain('июля');

    // Additional info underlined н/п
    expect(html).toContain('Дополнительные сведения');
    expect(html).toContain('>н/п<');
  });

  it('splits into 3 pages when materials/letters overflow page 2, moving Attachments and Signatures to page 3', () => {
    const longDraft: AosrDraft = {
      ...sampleDraft,
      materialsLines: Array.from(
        { length: 18 },
        (_, i) => `Труба БШ С-325,0х26,0-К48 поз. ${i + 1} — 10 м`
      ),
      additionalLetters: Array.from(
        { length: 6 },
        (_, i) => `Письмо о согласовании замены МТР № 31/1/6/024-${1000 + i} от 12.08.2026`
      ),
    };
    const html = renderToStaticMarkup(<AosrPrintSheet draft={longDraft} />);

    expect(html.match(/<section class="aosr-page/g)?.length).toBe(3);
    expect(html).toContain(
      'Акт освидетельствования скрытых работ № 000-ИК1-1-1.1 от 26.08.2026. Страница 1 из 3 страниц'
    );
    expect(html).toContain(
      'Акт освидетельствования скрытых работ № 000-ИК1-1-1.1 от 26.08.2026. Страница 2 из 3 страниц'
    );
    expect(html).toContain(
      'Акт освидетельствования скрытых работ № 000-ИК1-1-1.1 от 26.08.2026. Страница 3 из 3 страниц'
    );
  });
});
