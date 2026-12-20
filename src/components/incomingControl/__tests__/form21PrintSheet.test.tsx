import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { IncomingControlAct } from '../../../types/incomingControl';
import { Form21Sp392Sheet } from '../print/Form21Sp392Sheet';
import { buildForm21XlsxBinary } from '../print/form21ExcelExport';

function makeForm21Act(overrides: Partial<IncomingControlAct> = {}): IncomingControlAct {
  return {
    id: 'act-21',
    facilityId: 'fac-1',
    objectName: 'КС Ярынская',
    actNumber: '5',
    actDate: '2026-12-11',
    formType: 'FORM_2_1',
    inspectionType: 'Сплошной',
    rdCode: '0092.45.14-ТЗ, 0092.45.15-ТЗ',
    orgMinistry: 'ПАО «Газпром»',
    orgTrust: 'ООО «Трест-Не-Должен-Попасть»',
    orgSmu: 'ООО «СМУ-4»',
    orgSite: 'Участок № 2',
    constructionProject: 'Обустройство КС,',
    constructionObject: 'Площадка КС Ярынская',
    pipelineBinding: 'ПК 12+00',
    supplierName: 'АО «Трубная база»',
    contractOrWaybill: 'ТТН № 441 от 12.08.2026',
    rdSpecRef: 'Реестр № 1024-А',
    conclusionText: '',
    notes: 'Особых замечаний не выявлено',
    recordStatus: 'DRAFT',
    version: 1,
    items: [
      {
        id: 'item-1',
        lrvCode: 'Т-1',
        rdCode: '0092.45.14-ТЗ',
        productName: 'Отвод П90',
        geometry: 'Ø219×18',
        quantity: 12,
        unit: 'шт',
        certificateTitle: 'Паспорт',
        certificateNumber: '159-6-444',
        certificateDate: '2026-12-01',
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
        organization: 'ООО «СМУ-4»',
        position: 'Производитель работ',
        fullName: 'Петров П.П.',
      },
      {
        roleLabel: 'СК подрядчика',
        organization: 'ООО «Подрядчик СК»',
        position: 'Инженер СК',
        fullName: 'Сидоров С.С.',
      },
      {
        roleLabel: 'СК застройщика / тех. заказчика',
        organization: 'ООО «Газпром Стройконтроль»',
        position: 'Ведущий инженер СК',
        fullName: 'Иванов И.И.',
      },
      {
        roleLabel: 'Застройщик / тех. заказчик',
        organization: 'ООО «Заказчик»',
        position: 'Руководитель группы',
        fullName: 'Кузнецов К.К.',
      },
    ],
    documents: [],
    ...overrides,
  };
}

describe('Form21Sp392Sheet (СП 392.1325800.2018)', () => {
  it('renders exact SP 392 header, orgSmu-only mapping, centered Form 2.1, date format, preamble, 5 points, and 4-role signature grid', () => {
    const html = renderToStaticMarkup(<Form21Sp392Sheet act={makeForm21Act()} />);

    // 1. Top-right SP 392.1325800.2018 BEFORE centered Form № 2.1
    const spPos = html.indexOf('СП\u00A0392.1325800.2018');
    const formPos = html.indexOf('Форма №\u00A02.1');
    expect(spPos).toBeGreaterThan(-1);
    expect(formPos).toBeGreaterThan(spPos);

    // 2. No left labels "Строительная организация:" / "Объект строительства:"
    expect(html).not.toContain('Строительная организация:');
    expect(html).not.toContain('Объект строительства:');
    expect(html).toContain('(наименование строительной организации)');
    expect(html).toContain('(наименование объекта)');

    // 3. Construction organization mapped STRICTLY from orgSmu (not orgTrust)
    expect(html).toContain('ООО «СМУ-4»');
    expect(html).not.toContain('ООО «Трест-Не-Должен-Попасть»');

    // 4. Title + product name + split underlined date от «11» декабря 2026 г.
    expect(html).toContain('АКТ №\u00A0');
    expect(html).toContain('результатов входного контроля МТР и\u00A0оборудования');
    expect(html).toContain('(наименование МТР)');
    expect(html).toContain('от «');
    expect(html).toContain('>11<');
    expect(html).toContain('>декабря<');
    expect(html).toContain('>26<');

    // 5. Preamble strictly by SP 392, legacy blocks removed
    expect(html).toContain('Составлен представителями:');
    expect(html).toContain('субподрядной организации');
    expect(html).toContain('строительного контроля подрядчика');
    expect(html).toContain('строительного контроля застройщика или\u00A0технического заказчика');
    expect(html).toContain('застройщика или\u00A0технического заказчика');
    expect(html).toContain('(должность, организация, ФИО)');
    expect(html).toContain('0092.45.14-ТЗ, 0092.45.15-ТЗ');
    expect(html).toContain('(шифр проектной, рабочей документации)');
    expect(html).toContain('(участок линейной части (км/ПК), подобъект НПС/ЛПДС)');
    expect(html).not.toContain('Комиссия в\u00A0составе представителей, указанных ниже');
    expect(html).not.toContain('Количество предъявленных МТР:');
    expect(html).not.toContain('Заключение комиссии');

    // 6. Strictly 5 normative points
    expect(html).toContain('1.\u00A0Осмотром геометрических размеров, маркировки МТР и\u00A0оборудования');
    expect(html).toContain('(наименование, заводской номер)');
    expect(html).toContain('(контролируемые параметры)');
    expect(html).toContain('(номер технических условий)');
    expect(html).toContain('(по данным сопроводительной документации, результатам испытаний)');
    expect(html).toContain('(соответствует/не соответствует)');
    expect(html).toContain('2.\u00A0Сопроводительная документация на\u00A0МТР и\u00A0оборудование');
    expect(html).toContain('имеются в\u00A0полном комплекте.');
    expect(html).toContain('3.\u00A0МТР и\u00A0оборудование');
    expect(html).toContain('(находится/не находится)');
    expect(html).toContain('4.\u00A0Техническая документация на\u00A0МТР и\u00A0оборудование');
    expect(html).toContain('Реестр №\u00A01024-А');
    expect(html).toContain('(номер учетной записи в Реестре/отсутствует в Реестре)');
    expect(html).toContain('5.\u00A0Дополнительно отмечено следующее');
    expect(html).toContain('(заполняется при необходимости)');
    expect(html).toContain('Особых замечаний не\u00A0выявлено');

    // 6b. 3-step preamble representative layout: role -> position (w-2/3) -> org left + FIO\u00A0right
    expect(html).toContain('w-2/3 max-w-[66.666%]');
    expect(html).toContain('Петров\u00A0П.П.');
    expect(html).toContain('Сидоров\u00A0С.С.');
    expect(html).toContain('Иванов\u00A0И.И.');
    expect(html).toContain('Кузнецов\u00A0К.К.');

    // 7. Signatories in strict order with unified grid (организация, ФИО | подпись | дата | М.П.)
    const r1 = html.indexOf('Представитель субподрядной строительной организации');
    const r2 = html.indexOf('Представитель службы строительного контроля подрядчика');
    const r3 = html.indexOf(
      'Представитель службы строительного контроля застройщика или\u00A0технического заказчика'
    );
    const r4 = html.indexOf('Представитель застройщика или\u00A0технического заказчика');
    expect(r1).toBeGreaterThan(-1);
    expect(r2).toBeGreaterThan(r1);
    expect(r3).toBeGreaterThan(r2);
    expect(r4).toBeGreaterThan(r3);

    expect(html).toContain('(организация, ФИО)');
    expect(html).not.toContain('(организация, должность)');
    expect(html).not.toContain('(Ф.И.О.)');
    const sigSection = html.slice(r1);
    const orgFioPos = sigSection.indexOf('(организация, ФИО)');
    const signPos = sigSection.indexOf('(подпись)');
    const datePos = sigSection.indexOf('(дата)');
    const mpPos = sigSection.indexOf('М.П.');
    expect(signPos).toBeGreaterThan(orgFioPos);
    expect(datePos).toBeGreaterThan(signPos);
    expect(mpPos).toBeGreaterThan(datePos);
  });

  it('wraps long multi-RD list onto multiple underlined lines with caption only under the last line and exports valid XLSX', () => {
    const longRd = [
      '0092.45.14-ТЗ-001',
      '0092.45.15-ТЗ-002',
      '0092.45.16-ТЗ-003',
      '0092.45.17-ТЗ-004',
      '0092.45.18-ТЗ-005',
    ].join(', ');
    const act = makeForm21Act({ rdCode: longRd });
    const html = renderToStaticMarkup(<Form21Sp392Sheet act={act} />);

    // Subcaption appears exactly once (under the last wrapped line)
    const captionOccurrences = html.split('(шифр проектной, рабочей документации)').length - 1;
    expect(captionOccurrences).toBe(1);
    expect(html).toContain('0092.45.14-ТЗ-001');
    expect(html).toContain('0092.45.18-ТЗ-005');

    // Excel export produces valid OOXML ZIP with package.relationships+xml, cellStyles, Point 4, and page-2 header
    const bytes = buildForm21XlsxBinary(act);
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    const decoded = new TextDecoder().decode(bytes);
    expect(decoded).toContain('application/vnd.openxmlformats-package.relationships+xml');
    expect(decoded).not.toContain('spreadsheetml.relationships+xml');
    expect(decoded).toContain('<cellStyles count="1">');
    expect(decoded).toContain('Times New Roman');
    expect(decoded).toContain('СП 392.1325800.2018');
    expect(decoded).toContain('Форма № 2.1');
    expect(decoded).toContain('ООО «СМУ-4»');
    expect(decoded).not.toContain('ООО «Трест-Не-Должен-Попасть»');
    expect(decoded).toContain('Реестр № 1024-А');
    expect(decoded).toContain('ООО «СМУ-4»\nПетров\u00A0П.П.');
    expect(decoded).toContain('5. Дополнительно отмечено следующее');
    expect(decoded).not.toContain('differentFirst="1"');
  });

  it('deduplicates object/project, excludes .pdf scans, adds SVOK revision, groups repeated product names, defaults Point 5 to н/п, collapses empty position, and supports custom/extra roles', () => {
    const act = makeForm21Act({
      constructionProject: 'Магистральный Газопровод "Сахалин-Хабаровск-Владивосток"',
      constructionObject:
        'Магистральный Газопровод "Сахалин-Хабаровск-Владивосток", Этап 12.1. КС-9',
      rdCode: '0471.042.Р.12/1.0003.КС.009.31617.000-ТХ',
      conclusionText:
        'Предъявленные материалы и изделия соответствуют требованиям проектной и нормативной документации, допускаются в монтаж.',
      notes: '',
      items: [
        {
          id: 'i-1',
          lrvCode: 'Т-1',
          rdCode: '0471.042.Р.12/1.0003.КС.009.31617.000-ТХ',
          productName: 'Труба',
          geometry: 'Ø1420×32',
          quantity: 1,
          unit: 'шт',
          certificateTitle: 'Паспорт',
          certificateNumber: '20-216-10722-25',
          certificateDate: '2025-11-01',
          manufacturingNtd: 'ТУ 1381-012-05757848-2015',
          serialNumbers: ['235412'],
          batchNumber: '26081',
          heatNumber: '2554457',
          verdict: 'accepted',
          sortOrder: 0,
        },
        {
          id: 'i-2',
          lrvCode: 'Т-2',
          rdCode: '0471.042.Р.12/1.0003.КС.009.31617.000-ТХ',
          productName: 'Труба',
          geometry: 'Ø1420×32',
          quantity: 2,
          unit: 'шт',
          certificateTitle: 'Паспорт качества',
          certificateNumber: '65656565',
          certificateDate: '2021-08-09',
          manufacturingNtd: 'ТУ 1381-012-05757848-2015',
          serialNumbers: ['154', '155'],
          verdict: 'accepted',
          sortOrder: 1,
        },
      ],
      documents: [
        {
          id: 'doc-1',
          facilityId: 'fac-1',
          scope: 'ACT_LOCAL',
          docType: 'SIGNED_ACT',
          title: 'АВК № 20-ТХ от 30.07.2026.pdf',
          originalFilename: 'АВК № 20-ТХ от 30.07.2026.pdf',
          mimeType: 'application/pdf',
          fileSizeBytes: 1024,
          sha256Hash: 'abc',
          linkedActsCount: 1,
        },
        {
          id: 'doc-2',
          facilityId: 'fac-1',
          scope: 'LIBRARY',
          docType: 'FACTORY_CERT',
          title: 'сертификат.pdf',
          originalFilename: 'сертификат.pdf',
          mimeType: 'application/pdf',
          fileSizeBytes: 2048,
          sha256Hash: 'def',
          linkedActsCount: 1,
        },
      ],
      commissionMembers: [
        {
          roleLabel: 'Представитель субподрядчика',
          organization: 'АО "Ленгазспецстрой"',
          position: 'Инженер ГСК',
          fullName: 'Данилов И.С.',
        },
        {
          roleLabel: 'СК подрядчика',
          organization: 'АО "Газстройпром" филиал "Томск"',
          position: '',
          fullName: 'Татуйко К.С.',
        },
        {
          roleLabel: 'СК застройщика / тех. заказчика',
          organization: 'ООО "Газпром трансгаз Томск"',
          position: '',
          fullName: 'Романов К.М.',
        },
        {
          roleLabel: 'Застройщик / тех. заказчик',
          organization: 'ООО "Газпром инвест" филиал "Томск"',
          position: '',
          fullName: 'Кокорин П.Н.',
        },
        {
          roleLabel: 'Представитель авторского надзора',
          organization: 'АО "Гипрогазцентр"',
          position: 'ГИП',
          fullName: 'Смирнов А.В.',
        },
      ],
    });

    const svokEntries = [
      {
        code: '0471.042.Р.12/1.0003.КС.009.31617.000-ТХ',
        title: 'Внутриплощадочные сети технологического газа',
        actualRevision: '2',
        objectName: 'КС-9',
        subObjectName: 'Этап 12.1',
        contours: [],
      },
    ];

    const html = renderToStaticMarkup(
      <Form21Sp392Sheet act={act} svokEntries={svokEntries} />
    );

    // 1. Project name NOT duplicated
    const projectMatches = html.split('Сахалин-Хабаровск-Владивосток').length - 1;
    expect(projectMatches).toBe(1);

    // 2. Uploaded .pdf scans excluded from Point 1 / Point 2 docs
    expect(html).not.toContain('АВК № 20-ТХ от 30.07.2026.pdf');
    expect(html).not.toContain('сертификат.pdf');
    expect(html).toContain('Паспорт №\u00A020-216-10722-25');

    // 3. SVOK revision izм. 2 added
    expect(html).toContain('0471.042.Р.12/1.0003.КС.009.31617.000-ТХ, изм.\u00A02');

    // 4. Product name in Point 1 not repeated for same product
    expect(html).not.toContain('Труба, Зав.\u00A0№\u00A0154');
    expect(html).toContain('Зав.\u00A0№\u00A0154, 155');

    // 5. Point 5 defaults to "н/п" when legacy conclusion is filtered out and notes empty
    expect(html).not.toContain('допускаются в\u00A0монтаж');
    expect(html).toContain('>н/п<');

    // 6. Custom 5th role rendered in both preamble and signature table
    expect(html).toContain('авторского надзора');
    expect(html).toContain('Представитель авторского надзора');
    expect(html).toContain('Смирнов\u00A0А.В.');

    // 7. No repeating-linear-gradient ruled-block class used
    expect(html).not.toContain('sp392-ruled-block');

    // 8. Excel export matches
    const decoded = new TextDecoder().decode(
      buildForm21XlsxBinary(act, [], svokEntries, { fitToOnePage: true })
    );
    expect(decoded.split('Сахалин-Хабаровск-Владивосток').length - 1).toBe(1);
    expect(decoded).not.toContain('сертификат.pdf');
    expect(decoded).toContain('изм.\u00A02');
    expect(decoded).toContain('>н/п<');
    expect(decoded).toContain('Представитель авторского надзора');
    expect(decoded).toContain('fitToHeight="1"');
  });
});
