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
  it('renders pure Cyrillic static labels, 7pt subcaptions, site object fallback, and full VSN 012-88 Form 3.3 wording', () => {
    const html = renderToStaticMarkup(<Form33Vsn012Sheet act={makeBaseAct()} />);

    expect(html).toContain('АКТ №');
    expect(html).not.toContain('AKT No');
    expect(html).not.toContain('\u039C');
    expect(html).toContain('>от<');
    expect(html).toContain('«20» июля 2026 г.');
    expect(html).toContain('text-[7pt] leading-[1.05]');

    // All 3 standard representatives have role headings and single row bottom border without ruled intermediate lines
    expect(html).toContain('строительной организации');
    expect(html).toContain('службы контроля качества');
    expect(html).toContain('заказчика');
    expect(html).toContain('(должность, организация, фамилия, инициалы)');

    // When pipelineBinding is empty, constructionObject / site fills "для строительства на участке трубопровода"
    const siteStart = html.indexOf('для строительства на участке трубопровода');
    const siteEnd = html.indexOf('(привязка, км/ПК)');
    expect(siteStart).toBeGreaterThan(-1);
    expect(siteEnd).toBeGreaterThan(siteStart);
    expect(html.slice(siteStart, siteEnd)).toContain(
      'Куст скважин <span class="whitespace-nowrap">№\u00A0201</span>'
    );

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

    // Signature block without duplication, bottom-aligned, uniform row height, no '|' artifacts
    const builderTitleMatches = html.match(/Представитель\nстроительной организации/g) || [];
    expect(builderTitleMatches).toHaveLength(1);
    expect(html).toContain('align-bottom');
    expect(html).toContain('min-h-[21pt]');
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

  it('outputs strictly only geometry in "по своим геометрическим размерам" and omits supplier and waybill', () => {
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
          serialNumbers: ['SN-901'],
          batchNumber: 'B-12',
          heatNumber: 'H-55',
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

    // "по своим геометрическим размерам" contains ONLY geometry value without product name, quantity, serial, batch, heat
    const geomStart = html.indexOf('по своим геометрическим размерам');
    const geomEnd = html.indexOf('(для труб указать диаметр');
    const geomSlice = html.slice(geomStart, geomEnd);
    expect(geomSlice).toContain('Ø159×12');
    expect(geomSlice).not.toContain('в кол-ве');
    expect(geomSlice).not.toContain('SN-901');
    expect(geomSlice).not.toContain('B-12');
    expect(geomSlice).not.toContain('H-55');
    expect(geomSlice).not.toContain('Задвижка');

    // Supplier and TTN/waybill are omitted in Form 3.3
    expect(html).not.toContain('ООО «Поставщик МТР»');
    expect(html).not.toContain('ТТН № 777');
    expect(html).not.toContain('поставщик');
  });

  it('omits manufacturer and rejectionReason while preserving serial numbers in item description and bound № spaces', () => {
    const act = makeBaseAct({
      rdCode: '120-004/УОР,000-TX',
      items: [
        {
          id: 'item-1',
          lrvCode: 'ЗК-1',
          rdCode: '120-004/УОР,000-TX',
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

    // RD code comma before 000-TX normalized to dot
    expect(html).toContain('120-004/УОР.000-TX');
    expect(html).not.toContain('120-004/УОР,000-TX');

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

  it('renders representative position/org without intermediate ruled lines and uses nominative 4th role title instead of "представителя"', () => {
    const act = makeBaseAct({
      commissionMembers: [
        {
          roleLabel: 'Представитель субподрядчика',
          position: 'Инженер ГСК ПИЛ ППС-21',
          organization: 'АО "Ленгазспецстрой"',
          fullName: 'Данилов И.С.',
        },
        {
          roleLabel: 'СК подрядчика',
          position: 'Инженер СК',
          organization: 'ООО "Подрядчик"',
          fullName: 'Петров П.П.',
        },
        {
          roleLabel: 'Застройщик / тех. заказчик',
          position: 'Представитель',
          organization: 'ООО "Заказчик"',
          fullName: 'Сидоров С.С.',
        },
        {
          roleLabel: '',
          position: 'Ведущий инженер',
          organization: 'АО "Генподрядчик"',
          fullName: 'Смирнов В.В.',
        },
      ],
    });

    const html = renderToStaticMarkup(<Form33Vsn012Sheet act={act} />);

    expect(html).toContain('mt-[16pt] text-center');
    expect(html).toContain('строительной организации');
    expect(html).toContain('w-2/3 max-w-[66.666%] text-left');
    expect(html).toContain('<div>Инженер ГСК ПИЛ ППС-21</div><div>АО &quot;Ленгазспецстрой&quot;</div>');
    expect(html).toContain('text-right whitespace-nowrap">Данилов\u00A0И.С.');

    // Commission member block uses container border-b rather than repeating ntd-ruled-lines
    const membersStart = html.indexOf('Составлен представителями:');
    const membersEnd = html.indexOf('в том, что');
    const membersSlice = html.slice(membersStart, membersEnd);
    expect(membersSlice).not.toContain('ntd-ruled-lines');
    expect(membersSlice).toContain('border-b border-black');
    expect(membersSlice).not.toContain('>представителя<');
    expect(membersSlice).toContain('Представитель генподрядчика');

    // Bottom signature block also uses the nominative title and same uniform height wrapper
    const sigStart = html.indexOf('<table class="w-full table-fixed border-collapse mt-[4pt]');
    const sigSlice = html.slice(sigStart);
    expect(sigSlice).toContain('Представитель генподрядчика');
    expect((sigSlice.match(/min-h-\[21pt\]/g) || []).length).toBe(4);
  });

  it('appends SVOK revision "изм. N" when > 0, omits when 0, and puts SVOK RD title into site binding', () => {
    const act = makeBaseAct({
      rdCode: 'АГР221-Р-2233-ТХ',
      orgSite: 'Участок № 1',
      pipelineBinding: 'ПК 10+00',
    });

    const htmlRev4 = renderToStaticMarkup(
      <Form33Vsn012Sheet
        act={{
          ...act,
          commissionMembers: [
            {
              roleLabel: 'технического заказчика',
              organization: 'ООО «Газпром инвест»',
              position: 'Начальник отдела',
              fullName: 'Заярный А.В.',
            },
          ],
        }}
        svokEntries={[
          {
            code: 'АГР221-Р-2233-ТХ',
            title: 'Обвязка узла подключения КС',
            actualRevision: '4',
            objectName: 'УКПГ-1С',
            subObjectName: '',
            contours: [],
          },
        ]}
      />
    );
    // Revision appears in preamble, Point 1, and Point 3 (3 occurrences)
    const revMatches = htmlRev4.match(/АГР221-Р-2233-ТХ, изм\.\u00A04/g) || [];
    expect(revMatches).toHaveLength(3);
    // Custom manually entered role is preserved in preamble
    expect(htmlRev4).toContain('технического заказчика');
    // Subcaption (сертификатами, паспортами) is centered under full-width ruled block
    expect(htmlRev4).toContain(
      '<span class="ntd-ruled-label pb-[1px]">совместно с проектом и сопроводительной документацией</span>'
    );
    const siteStart = htmlRev4.indexOf('для строительства на участке трубопровода');
    const siteEnd = htmlRev4.indexOf('(привязка, км/ПК)');
    expect(htmlRev4.slice(siteStart, siteEnd)).toContain('Обвязка узла подключения КС');

    const htmlRev0 = renderToStaticMarkup(
      <Form33Vsn012Sheet
        act={act}
        svokEntries={[
          {
            code: 'АГР221-Р-2233-ТХ',
            title: 'Обвязка узла подключения КС',
            actualRevision: '0',
            objectName: 'УКПГ-1С',
            subObjectName: '',
            contours: [],
          },
        ]}
      />
    );
    expect(htmlRev0).toContain('АГР221-Р-2233-ТХ');
    expect(htmlRev0).not.toContain('изм.');
  });
});

