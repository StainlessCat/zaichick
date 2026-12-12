import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { IncomingControlAct } from '../../../types/incomingControl';
import { Form21Sp392Sheet } from '../print/Form21Sp392Sheet';

function makeForm21Act(overrides: Partial<IncomingControlAct> = {}): IncomingControlAct {
  return {
    id: 'act-21',
    facilityId: 'fac-1',
    objectName: 'КС Ярынская',
    actNumber: '17',
    actDate: '2026-08-14',
    formType: 'FORM_2_1',
    inspectionType: 'Сплошной',
    rdCode: '0092.45.14-ТЗ',
    orgMinistry: 'ПАО «Газпром»',
    orgTrust: 'ООО «СеверСтрой»',
    orgSmu: 'СМУ-4',
    orgSite: 'Участок № 2',
    constructionProject: 'Обустройство КС,',
    constructionObject: 'Площадка КС Ярынская',
    pipelineBinding: '',
    supplierName: 'АО «Трубная база»',
    contractOrWaybill: 'ТТН № 441 от 12.08.2026',
    conclusionText: '',
    recordStatus: 'DRAFT',
    version: 1,
    items: [
      {
        id: 'item-1',
        lrvCode: 'Т-1',
        rdCode: '0092.45.14-ТЗ',
        productName: 'Труба бесшовная 219×18, агрегат 16 МВт',
        geometry: 'Ø219×18',
        quantity: 152,
        unit: 'шт',
        certificateTitle: 'Паспорт',
        certificateNumber: '159-6-444',
        certificateDate: '2026-08-01',
        manufacturingNtd: 'ГОСТ 8732-78',
        serialNumbers: ['3014', '3015'],
        verdict: 'accepted',
        sortOrder: 0,
      },
    ],
    supportingDocs: [],
    commissionMembers: [
      {
        roleLabel: 'Представитель субподрядчика',
        organization: 'ООО «СеверСтрой»',
        position: 'Производитель работ',
        fullName: 'Петров П.П.',
      },
      {
        roleLabel: 'СК застройщика / тех. заказчика',
        organization: 'ООО «Газпром Стройконтроль»',
        position: '',
        fullName: 'Иванов И.И.',
      },
    ],
    documents: [],
    ...overrides,
  };
}

describe('Form21Sp392Sheet', () => {
  it('renders pure Cyrillic static labels, omits supplier/waybill and geometry, cleans punctuation, and formats typography', () => {
    const html = renderToStaticMarkup(<Form21Sp392Sheet act={makeForm21Act()} />);

    // 1. Cyrillic headers & labels with non-breaking № spaces, zero Latin/Greek homoglyphs
    expect(html).toContain('Форма №\u00A02.1');
    expect(html).toContain('СП\u00A0392.1325800.2018');
    expect(html).toContain('АКТ №\u00A0');
    expect(html).not.toContain('AKT No');
    expect(html).not.toContain('\u039C');
    expect(html).toContain('от\u00A0');
    expect(html).toContain('«14» августа 2026 г.');

    // 2. Supplier & TTN/waybill rows completely removed from Form 2.1 print sheet
    expect(html).not.toContain('Поставщик:');
    expect(html).not.toContain('(наименование поставщика)');
    expect(html).not.toContain('АО «Трубная база»');
    expect(html).not.toContain('ТТН / накладная:');
    expect(html).not.toContain('(номер и дата документа)');
    expect(html).not.toContain('ТТН № 441');

    // 3. Construction org & object without double commas and with full-width bottom-bordered fields
    const orgLabelPos = html.indexOf('(наименование строительной организации)');
    const objLabelPos = html.indexOf('(наименование объекта строительства)');
    expect(orgLabelPos).toBeGreaterThan(-1);
    expect(objLabelPos).toBeGreaterThan(orgLabelPos);
    expect(html).toContain('ООО «СеверСтрой», СМУ-4');
    expect(html).toContain('Обустройство КС, Площадка КС Ярынская');
    expect(html).not.toContain(',,');

    // 4. Product line excludes geometry ("Ø219×18") and binds number + unit ("16\u00A0МВт")
    const productSectionStart = html.indexOf('Наименование МТР и\u00A0оборудования:');
    const productSectionEnd = html.indexOf('Комиссия в\u00A0составе');
    const productSectionSlice = html.slice(productSectionStart, productSectionEnd);
    expect(productSectionSlice).toContain('Труба бесшовная 219×18, агрегат 16\u00A0МВт');
    expect(productSectionSlice).not.toContain('Ø219×18');

    // 5. Anchored subcaptions & ruled bordered fields
    expect(html).toContain('для\u00A0строительства на\u00A0участке');
    expect(html).toContain('(привязка, км/ПК)');
    expect(html).toContain('Количество предъявленных МТР:');
    expect(html).toContain('152\u00A0шт');
    expect(html).toContain('(количество, единица измерения)');
    expect(html).toContain('ntd-ruled-field border-b border-black');

    // 6. Passports list: no "; —", bound № and number+unit
    const docsListStart = html.indexOf('Документы о\u00A0качестве (паспорта, сертификаты):');
    const point1Start = html.indexOf('1.\u00A0');
    const docsListSlice = html.slice(docsListStart, point1Start);
    expect(docsListSlice).toContain('Паспорт №\u00A0159-6-444 от\u00A001.08.2026 — 152\u00A0шт');
    expect(docsListSlice).toContain('Зав.\u00A0№\u00A03014, 3015');
    expect(docsListSlice).not.toContain('; —');

    // 7. Point 1 substituted values (NTD, RD, verdict) have bottom underlines
    const point2Start = html.indexOf('2.\u00A0');
    const point1Slice = html.slice(point1Start, point2Start);
    expect(point1Slice).toContain('ntd-inline-underline border-b border-black px-1 italic">ГОСТ 8732-78');
    expect(point1Slice).toContain('ntd-inline-underline border-b border-black px-1 italic">0092.45.14-ТЗ');
    expect(point1Slice).toContain('border-b border-black px-1.5 text-center italic align-baseline whitespace-nowrap">соответствуют');

    // 8. Signatories: bottom-aligned cells, Cyrillic М.П., dash for empty position without trailing comma
    expect(html).toContain('align-bottom');
    expect(html).not.toContain('align-top');
    expect(html).toContain('(организация, должность)');
    expect(html).not.toContain('(организация, , должность)');
    expect(html).not.toContain('ООО «Газпром Стройконтроль», ');
    expect(html).toContain('ООО «Газпром Стройконтроль» —');
    expect(html).toContain('М.П.');
    expect(html).toContain('(подпись)');
    expect(html).toContain('(Ф.И.О.)');
    expect(html).toContain('(дата)');
    expect(html).toContain(
      'Представитель строительного контроля застройщика или\u00A0технического заказчика:'
    );

    const orgColPos = html.indexOf('(организация, должность)');
    const mpColPos = html.indexOf('М.П.');
    const sigColPos = html.indexOf('(подпись)');
    const fioColPos = html.indexOf('(Ф.И.О.)');
    const dateColPos = html.indexOf('(дата)');
    expect(mpColPos).toBeGreaterThan(orgColPos);
    expect(sigColPos).toBeGreaterThan(mpColPos);
    expect(fioColPos).toBeGreaterThan(sigColPos);
    expect(dateColPos).toBeGreaterThan(fioColPos);
  });

  it('substitutes SVOK RD title for site section, omits NTD prefix and item verdict, and lists documents in Block 2', () => {
    const actWithDocs = makeForm21Act({
      pipelineBinding: 'ПК 12+00',
      conclusionText: 'Оборудование осмотрено. В акте подтверждено соответствие.',
      supportingDocs: [
        {
          id: 'sd-1',
          title: 'Накладная ТТН',
          number: '441',
          date: '2026-08-12',
        },
      ],
      documents: [
        {
          id: 'doc-1',
          facilityId: 'fac-1',
          scope: 'ACT_LOCAL',
          docType: 'FACTORY_CERT',
          title: 'Паспорт качества завода',
          docNumber: 'ПК-99',
          docDate: '2026-07-30',
          originalFilename: 'passport.pdf',
          mimeType: 'application/pdf',
          fileSizeBytes: 1024,
          sha256Hash: 'abc123',
          linkedActsCount: 1,
        },
      ],
    });

    const html = renderToStaticMarkup(
      <Form21Sp392Sheet
        act={actWithDocs}
        facilities={[
          {
            id: 'fac-1',
            name: 'КС Ярынская',
            shortName: 'КС Ярынская',
            region: 'ЯНАО',
            latitude: 66.5,
            longitude: 66.6,
            rdCodes: [
              {
                code: '0092.45.14-ТЗ',
                title: 'Технологические трубопроводы площадки КС Ярынская',
                contours: [],
              },
            ],
          },
        ]}
      />
    );

    // 1. SVOK RD title substituted into "для строительства на участке" with "(привязка, км/ПК)" anchored strictly below it
    const sitePos = html.indexOf('Технологические трубопроводы площадки КС Ярынская');
    const siteHintPos = html.indexOf('(привязка, км/ПК)');
    expect(sitePos).toBeGreaterThan(-1);
    expect(siteHintPos).toBeGreaterThan(sitePos);

    // 2. NTD prefix "НТД:" removed and item verdict removed from passports list block
    const docsListStart = html.indexOf('Документы о\u00A0качестве (паспорта, сертификаты):');
    const point1Start = html.indexOf('1.\u00A0');
    const docsListSlice = html.slice(docsListStart, point1Start);
    expect(docsListSlice).toContain('ГОСТ 8732-78');
    expect(docsListSlice).not.toContain('НТД:');
    expect(docsListSlice).not.toContain('соответствует');
    expect(docsListSlice).not.toContain('не\u00A0соответствует');

    // 3. Block 2 enumerates names, numbers and dates of certificates and attached docs with underline
    const point2Start = html.indexOf('2.\u00A0');
    const point3Start = html.indexOf('3.\u00A0Заключение комиссии:');
    const point2Slice = html.slice(point2Start, point3Start);
    expect(point2Slice).toContain('159-6-444');
    expect(point2Slice).toContain('01.08.2026');
    expect(point2Slice).toContain('Накладная ТТН');
    expect(point2Slice).toContain('441');
    expect(point2Slice).toContain('12.08.2026');
    expect(point2Slice).toContain('Паспорт качества завода');
    expect(point2Slice).toContain('ПК-99');
    expect(point2Slice).toContain('30.07.2026');
    expect(point2Slice).toContain('ntd-inline-underline');

    // 4. Sentence-start typography binding in conclusion
    expect(html).toContain('Оборудование осмотрено. В\u00A0акте\u00A0подтверждено соответствие.');
  });
});
