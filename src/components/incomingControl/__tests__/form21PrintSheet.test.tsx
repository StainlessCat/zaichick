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
    expect(html).toContain('1 Осмотром геометрических размеров, маркировки МТР и\u00A0оборудования');
    expect(html).toContain('(наименование, заводской номер)');
    expect(html).toContain('(контролируемые параметры)');
    expect(html).toContain('(номер технических условий)');
    expect(html).toContain('(по данным сопроводительной документации, результатам испытаний)');
    expect(html).toContain('(соответствует/не соответствует)');
    expect(html).toContain('2 Сопроводительная документация на\u00A0МТР и\u00A0оборудование');
    expect(html).toContain('имеются в\u00A0полном комплекте.');
    expect(html).toContain('3 МТР и\u00A0оборудование');
    expect(html).toContain('(находится/не находится)');
    expect(html).toContain('4 Техническая документация на\u00A0МТР и\u00A0оборудование');
    expect(html).toContain('Реестр №\u00A01024-А');
    expect(html).toContain('(номер учетной записи в Реестре/отсутствует в Реестре)');
    expect(html).toContain('5 Дополнительно отмечено следующее');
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
    expect(decoded).toContain('5 Дополнительно отмечено следующее');
    expect(decoded).toContain('differentFirst="1"');
  });
});
