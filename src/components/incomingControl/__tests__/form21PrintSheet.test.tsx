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
    constructionProject: 'Обустройство КС',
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
        productName: 'Труба бесшовная 219×18',
        geometry: 'Ø219×18',
        quantity: 24,
        unit: 'м',
        certificateNumber: '881-К',
        certificateDate: '2026-08-01',
        manufacturingNtd: 'ГОСТ 8732-78',
        serialNumbers: [],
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
  it('renders Cyrillic static labels, construction org header, separated fields, and 4th signatory standard wording', () => {
    const html = renderToStaticMarkup(<Form21Sp392Sheet act={makeForm21Act()} />);

    // Cyrillic headers & labels
    expect(html).toContain('Форма № 2.1');
    expect(html).toContain('СП 392.1325800.2018');
    expect(html).toContain('АКТ №');
    expect(html).not.toContain('AKT No');
    expect(html).toContain('результатов входного контроля МТР и оборудования');
    expect(html).toContain('>от<');
    expect(html).toContain('«14» августа 2026 г.');

    // Construction organization line before Construction Object
    const orgLabelPos = html.indexOf('(наименование строительной организации)');
    const objLabelPos = html.indexOf('(наименование объекта строительства)');
    expect(orgLabelPos).toBeGreaterThan(-1);
    expect(objLabelPos).toBeGreaterThan(orgLabelPos);
    expect(html).toContain('ООО «СеверСтрой», СМУ-4');

    // RD code follows "предназначенных проектной документацией" with subcaption
    const rdPhrasePos = html.indexOf(
      'МТР и оборудования, предназначенных проектной документацией'
    );
    const rdValPos = html.indexOf('0092.45.14-ТЗ', rdPhrasePos);
    const rdHintPos = html.indexOf('(шифр проектной, рабочей документации)', rdValPos);
    expect(rdPhrasePos).toBeGreaterThan(-1);
    expect(rdValPos).toBeGreaterThan(rdPhrasePos);
    expect(rdHintPos).toBeGreaterThan(rdValPos);

    // Pipeline binding hint renders cleanly even when value is empty
    expect(html).toContain('для строительства на участке');
    expect(html).toContain('(привязка, км/ПК)');

    // Separated TTN & Quantity rows
    expect(html).toContain('ТТН / накладная:');
    expect(html).toContain('(номер и дата документа)');
    expect(html).toContain('Количество предъявленных МТР:');
    expect(html).toContain('(количество, единица измерения)');

    // Signature block: clean "(организация, должность)" without double comma, M.P. in Cyrillic, and 4th side wording
    expect(html).toContain('(организация, должность)');
    expect(html).not.toContain('(организация, , должность)');
    expect(html).not.toContain('ООО «Газпром Стройконтроль», ');
    expect(html).toContain('М.П.');
    expect(html).toContain('(подпись)');
    expect(html).toContain('(Ф.И.О.)');
    expect(html).toContain('(дата)');
    expect(html).toContain(
      'Представитель строительного контроля застройщика или технического заказчика:'
    );

    // Order of columns inside signatory row: (организация, должность) -> М.П. -> (подпись) -> (Ф.И.О.) -> (дата)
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

    // 1. SVOK RD title substituted into "для строительства на участке" while keeping "(привязка, км/ПК)"
    expect(html).toContain('Технологические трубопроводы площадки КС Ярынская');
    expect(html).toContain('(привязка, км/ПК)');

    // 2. NTD prefix "НТД:" removed and item verdict removed from passports list block
    const docsListStart = html.indexOf('Документы о качестве (паспорта, сертификаты):');
    const point1Start = html.indexOf('1. Осмотром геометрических размеров');
    const docsListSlice = html.slice(docsListStart, point1Start);
    expect(docsListSlice).toContain('ГОСТ 8732-78');
    expect(docsListSlice).not.toContain('НТД:');
    expect(docsListSlice).not.toContain('соответствует');
    expect(docsListSlice).not.toContain('не соответствует');

    // 3. Block 2 enumerates names, numbers and dates of certificates and attached docs
    const point2Start = html.indexOf('2. Сопроводительная документация');
    const point3Start = html.indexOf('3. Заключение комиссии:');
    const point2Slice = html.slice(point2Start, point3Start);
    expect(point2Slice).toContain('881-К');
    expect(point2Slice).toContain('01.08.2026');
    expect(point2Slice).toContain('Накладная ТТН');
    expect(point2Slice).toContain('441');
    expect(point2Slice).toContain('12.08.2026');
    expect(point2Slice).toContain('Паспорт качества завода');
    expect(point2Slice).toContain('ПК-99');
    expect(point2Slice).toContain('30.07.2026');
  });
});
