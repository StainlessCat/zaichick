import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { IncomingControlAct } from '../../../types/incomingControl';
import { Form33Vsn012Sheet } from '../print/Form33Vsn012Sheet';

function makeBaseAct(overrides: Partial<IncomingControlAct> = {}): IncomingControlAct {
  return {
    id: 'act-1',
    facilityId: 'fac-1',
    objectName: 'УКПГ-1С',
    actNumber: '3',
    actDate: '2026-07-20',
    formType: 'FORM_3_3',
    inspectionType: 'Сплошной',
    rdCode: 'АГР221-Р-2233-ТХ',
    orgMinistry: 'Минэнерго РФ',
    orgTrust: '',
    orgSmu: '',
    orgSite: '',
    constructionProject: 'Обустройство участка',
    constructionObject: 'Куст скважин № 201',
    pipelineBinding: '',
    supplierName: '',
    contractOrWaybill: '',
    conclusionText: '',
    recordStatus: 'DRAFT',
    version: 1,
    items: [
      {
        id: 'item-1',
        lrvCode: 'ЗК-1',
        rdCode: 'АГР221-Р-2233-ТХ',
        productName: 'Задвижка клиновая 31лс551нж',
        geometry: 'DN 150 PN 25 МПа',
        quantity: 5,
        unit: 'шт',
        certificateTitle: 'Паспорт',
        certificateNumber: '379-02',
        certificateDate: '2025-12-07',
        manufacturingNtd: 'ТУ 1496-004-48151375-2004',
        serialNumbers: [],
        verdict: 'accepted',
        sortOrder: 0,
      },
    ],
    supportingDocs: [],
    commissionMembers: [],
    documents: [],
    ...overrides,
  };
}

describe('Form33Vsn012Sheet', () => {
  it('renders pure Cyrillic static labels and full VSN 012-88 Form 3.3 wording', () => {
    const html = renderToStaticMarkup(<Form33Vsn012Sheet act={makeBaseAct()} />);

    expect(html).toContain('АКТ №');
    expect(html).not.toContain('AKT No');
    expect(html).toContain('>от<');
    expect(html).toContain('«20» июля 2026 г.');

    // All 3 standard representatives have role headings and ruled rows with left/right alignment
    expect(html).toContain('строительной организации');
    expect(html).toContain('службы контроля качества');
    expect(html).toContain('заказчика');
    expect(html).toContain('(должность, организация, фамилия, инициалы)');

    // Empty pipelineBinding still renders underlined slot before hint
    expect(html).toContain('для строительства на участке трубопровода');
    expect(html).toContain('(привязка, км/ПК)');

    // Point 1 exact structure, cases, and subcaptions
    expect(html).toContain('1. Осмотром геометрических размеров и маркировки');
    expect(html).toContain('сопроводительной документацией');
    expect(html).toContain('(сертификатами, паспортами)');
    expect(html).toContain('на изделия установлено, что');
    expect(html).toContain('по своим геометрическим размерам');
    expect(html).toContain(
      '(для труб указать диаметр, толщину стенки, мм, для отводов — угол изгиба, град. и т.д.)'
    );
    expect(html).toContain('и номеру технических условий, указанному на изделии,');
    expect(html).toContain('проекту,');
    expect(html).toContain('рабочим чертежам №');
    expect(html).toContain('и техническим условиям');
    expect(html).not.toContain('рабочие чертежи №');

    // Point 2 hint
    expect(html).toContain('2. Сопроводительная документация');
    expect(html).toContain('(перечислить паспорта, сертификаты, накладные и др.)');
    expect(html).toContain('имеется в полном комплекте.');

    // Point 3 conjunction "и"
    expect(html).toContain('3. Характеристики механических свойств');
    expect(html).toContain('соответствуют требованиям проекта');
    expect(html).toContain('и технических условий');

    // Signature block without duplication, bottom-aligned, monochrome
    const builderTitleMatches = html.match(/Представитель\nстроительной организации/g) || [];
    expect(builderTitleMatches).toHaveLength(1);
    expect(html).toContain('align-bottom');
    expect(html).toContain('(Фамилия И.О.)');
    expect(html).toContain('(подпись)');
    expect(html).toContain('(дата)');
    expect(html).not.toContain('|');
  });

  it('renders empty date placeholder in quotes when actDate is omitted', () => {
    const html = renderToStaticMarkup(
      <Form33Vsn012Sheet act={makeBaseAct({ actDate: '' })} />
    );
    expect(html).toContain('«___» ____________ 20__ г.');
  });

  it('does not concatenate productName with geometry and omits supplier and waybill', () => {
    const act = makeBaseAct({
      supplierName: 'ООО «Поставщик МТР»',
      contractOrWaybill: 'ТТН № 777 от 01.07.2026',
      items: [
        {
          id: 'item-1',
          lrvCode: 'ЗК-1',
          rdCode: 'АГР221-Р-2233-ТХ',
          productName: 'Задвижка клиновая 31лс551нж DN 150 PN 25 МПа',
          geometry: 'Ø159×12',
          quantity: 5,
          unit: 'шт',
          certificateTitle: 'Паспорт',
          certificateNumber: '379-02',
          certificateDate: '2025-12-07',
          manufacturingNtd: 'ТУ 1496-004-48151375-2004',
          serialNumbers: [],
          verdict: 'accepted',
          sortOrder: 0,
        },
      ],
    });
    const html = renderToStaticMarkup(<Form33Vsn012Sheet act={act} />);

    // Title uses productName + quantity without gluing geometry
    expect(html).toContain('Задвижка клиновая 31лс551нж DN 150 PN 25 МПа в кол-ве 5 шт');
    expect(html).not.toContain('Задвижка клиновая 31лс551нж DN 150 PN 25 МПа Ø159×12');
    expect(html).not.toContain('Задвижка клиновая 31лс551нж DN 150 PN 25 МПа, Ø159×12');

    // Geometry appears strictly in the "по своим геометрическим размерам" section
    expect(html).toContain('Ø159×12, в кол-ве 5 шт');

    // Supplier and TTN/waybill are omitted in Form 3.3
    expect(html).not.toContain('ООО «Поставщик МТР»');
    expect(html).not.toContain('ТТН № 777');
    expect(html).not.toContain('поставщик');
  });

  it('omits manufacturer and rejectionReason while preserving serial numbers and bound № spaces', () => {
    const act = makeBaseAct({
      items: [
        {
          id: 'item-1',
          lrvCode: 'ЗК-1',
          rdCode: 'АГР221-Р-2233-ТХ',
          productName: 'Задвижка клиновая DN 150',
          geometry: 'DN 150',
          quantity: 2,
          unit: 'шт',
          certificateTitle: 'Сертификат качества',
          certificateNumber: '36',
          certificateDate: '2026-06-15',
          manufacturingNtd: 'ТУ 1496-004-48151375-2004',
          manufacturer: 'АО «Тяжпромарматура»',
          serialNumbers: ['14/1', '14/2'],
          verdict: 'rejected',
          rejectionReason: 'Сколы ЛКП на фланце',
          sortOrder: 0,
        },
      ],
    });

    const html = renderToStaticMarkup(<Form33Vsn012Sheet act={act} />);

    // Manufacturer & nonconformity description omitted in Form 3.3
    expect(html).not.toContain('АО «Тяжпромарматура»');
    expect(html).not.toContain('изготовитель');
    expect(html).not.toContain('Сколы ЛКП на фланце');
    expect(html).not.toContain('несоответствие:');

    // Editable quality document name & bound non-breaking № + space
    expect(html).toContain('Сертификат качества');
    expect(html).toContain('<span class="whitespace-nowrap">№\u00A036</span>');

    // Serial numbers preserved and wrapped with bound Зав. №
    expect(html).toContain('<span class="whitespace-nowrap">Зав.\u00A0№\u00A014/1</span>');
    expect(html).toContain('14/2');
  });

  it('renders representative position/org left-aligned and FIO right-aligned below the role heading', () => {
    const act = makeBaseAct({
      commissionMembers: [
        {
          roleLabel: 'Представитель субподрядчика',
          position: 'Инженер ГСК ПИЛ ППС-21',
          organization: 'АО "Ленгазспецстрой"',
          fullName: 'Данилов И.С.',
        },
      ],
    });

    const html = renderToStaticMarkup(<Form33Vsn012Sheet act={act} />);

    expect(html).toContain('строительной организации');
    expect(html).toContain('Инженер ГСК ПИЛ ППС-21 АО &quot;Ленгазспецстрой&quot;');
    expect(html).toContain('text-left');
    expect(html).toContain('text-right whitespace-nowrap">Данилов И.С.');
    // Role heading appears before the position/org block
    expect(html.indexOf('строительной организации')).toBeLessThan(
      html.indexOf('Инженер ГСК ПИЛ ППС-21')
    );
  });
});
