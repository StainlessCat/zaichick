import { describe, expect, it } from 'vitest';
import type { CommissionMember, IncomingControlActItem } from '../../../types/incomingControl';
import {
  applyForm21Typography,
  buildActExportBaseName,
  cleanCommaFragments,
  collectUniqueNtdList,
  formatDateLongRu,
  formatDateLongRuPlain,
  formatDateShortRu,
  formatItemIdentParts,
  formatNoValue,
  formatSignatoryOrgPosition,
  formatVsn012ExtraRoleTitle,
  mapCommissionToSp392Slots,
  mapCommissionToVsn012Slots,
  normalizeNoSignSpaces,
  normalizeRdCodeForPrint,
  preventSingleWordAfterSentence,
  summarizeActQuantities,
} from '../print/printFormatters';
import { buildForm33XlsxBinary } from '../print/form33ExcelExport';

describe('printFormatters', () => {
  it('always returns all 4 standard SP 392 signatory slots even when commission is empty', () => {
    const slots = mapCommissionToSp392Slots([]);
    expect(slots).toHaveLength(4);
    expect(slots.map((s) => s.roleKey)).toEqual([
      'subcontractor',
      'contractor_sk',
      'developer_sk',
      'developer',
    ]);
    expect(slots.every((s) => s.member === null)).toBe(true);
  });

  it('maps explicit SP 392 roleLabel values strictly to matching slots and leaves unfilled slots null', () => {
    const members: CommissionMember[] = [
      {
        roleLabel: 'СК застройщика / тех. заказчика',
        organization: 'ООО «ТехНадзор»',
        position: 'Инженер СК',
        fullName: 'Петров П.П.',
      },
      {
        roleLabel: 'Представитель субподрядчика',
        organization: 'ООО «МонтажСтрой»',
        position: 'Производитель работ',
        fullName: 'Иванов И.И.',
      },
    ];

    const slots = mapCommissionToSp392Slots(members);
    expect(slots[0].member?.fullName).toBe('Иванов И.И.');
    expect(slots[1].member).toBeNull();
    expect(slots[2].member?.fullName).toBe('Петров П.П.');
    expect(slots[3].member).toBeNull();
  });

  it('infers roles from position/organization when roleLabel is omitted', () => {
    const members: CommissionMember[] = [
      {
        roleLabel: '',
        organization: 'АО «Заказчик»',
        position: 'Ведущий инженер строительного контроля заказчика',
        fullName: 'Сидоров С.С.',
      },
      {
        roleLabel: '',
        organization: 'ООО «Генподрядчик»',
        position: 'Инженер СК',
        fullName: 'Кузнецов К.К.',
      },
    ];

    const slots = mapCommissionToSp392Slots(members);
    expect(slots[1].member?.fullName).toBe('Кузнецов К.К.');
    expect(slots[2].member?.fullName).toBe('Сидоров С.С.');
    expect(slots[0].member).toBeNull();
    expect(slots[3].member).toBeNull();
  });

  it('maps commission members onto the 3 standard VSN 012-88 Form 3.3 roles and preserves extra members', () => {
    const empty = mapCommissionToVsn012Slots([]);
    expect(empty.slots).toHaveLength(3);
    expect(empty.slots.every((s) => s.member === null)).toBe(true);
    expect(empty.extraMembers).toHaveLength(0);

    const mapped = mapCommissionToVsn012Slots([
      {
        roleLabel: 'Представитель субподрядчика',
        organization: 'ООО «Строй»',
        position: 'Начальник участка',
        fullName: 'Иванов А.С.',
      },
      {
        roleLabel: 'СК подрядчика',
        organization: 'ООО «Строй»',
        position: 'Инженер ОМТС',
        fullName: 'Карпов Д.В.',
      },
      {
        roleLabel: 'Застройщик / тех. заказчик',
        organization: 'ООО «Заказчик»',
        position: 'Главный специалист по СК',
        fullName: 'Кононов М.А.',
      },
      {
        roleLabel: 'СК застройщика / тех. заказчик',
        organization: 'ООО «СК Заказчика»',
        position: 'Инженер СК',
        fullName: 'Смирнов В.В.',
      },
    ]);

    expect(mapped.slots[0].member?.fullName).toBe('Иванов А.С.');
    expect(mapped.slots[1].member?.fullName).toBe('Карпов Д.В.');
    expect(mapped.slots[2].member?.fullName).toBe('Кононов М.А.');
    expect(mapped.extraMembers).toHaveLength(1);
    expect(mapped.extraMembers[0].fullName).toBe('Смирнов В.В.');
  });

  it('formats long and short Russian dates cleanly', () => {
    expect(formatDateLongRu('2026-12-05')).toBe('«05» декабря 2026 г.');
    expect(formatDateLongRuPlain('2023-07-20')).toBe('20 июля 2023 г.');
    expect(formatDateLongRu('')).toBe('«___» ____________ 20__ г.');
    expect(formatDateShortRu('2026-12-05')).toBe('05.12.2026');
  });

  it('aggregates quantities, unique NTDs, and identification strings with non-breaking №', () => {
    const items: IncomingControlActItem[] = [
      {
        id: '1',
        lrvCode: 'Т-10',
        rdCode: '123-ТХ',
        productName: 'Труба 219×18',
        quantity: 48,
        unit: 'м',
        secondaryQtyNote: '4 шт',
        certificateNumber: '101',
        manufacturingNtd: 'ГОСТ 8732-78',
        manufacturingNtd2: 'ТУ 14-3Р-55-2001',
        serialNumbers: ['01', '02'],
        batchNumber: 'П-7',
        heatNumber: '88412',
        verdict: 'accepted',
        sortOrder: 0,
      },
      {
        id: '2',
        lrvCode: 'Т-10',
        rdCode: '123-ТХ',
        productName: 'Труба 219×18',
        quantity: 12,
        unit: 'м',
        certificateNumber: '102',
        manufacturingNtd: 'ГОСТ 8732-78',
        serialNumbers: [],
        verdict: 'accepted',
        sortOrder: 1,
      },
    ];

    expect(summarizeActQuantities(items)).toBe('60 м (4 шт)');
    expect(collectUniqueNtdList(items)).toBe('ГОСТ 8732-78; ТУ 14-3Р-55-2001; ГОСТ 8732-78');
    expect(formatItemIdentParts(items[0])).toBe(
      'Зав.\u00A0№\u00A001, 02; партия/пакет П-7; плавка 88412'
    );
    expect(formatItemIdentParts(items[1])).toBe('');
  });

  it('enforces non-breaking spaces after № and binds first two words after sentence period', () => {
    expect(formatNoValue('36')).toBe('№\u00A036');
    expect(formatNoValue('№14/1')).toBe('№\u00A014/1');
    expect(formatNoValue('   ')).toBe('');

    expect(normalizeNoSignSpaces('Куст №201, Паспорт № 36')).toBe(
      'Куст №\u00A0201, Паспорт №\u00A036'
    );

    expect(
      preventSingleWordAfterSentence(
        'Куст скважин №201. Нефтегазосборные сети К201'
      )
    ).toBe('Куст скважин №\u00A0201. Нефтегазосборные\u00A0сети К201');

    // Abbreviations and initials must not bind prematurely
    expect(preventSingleWordAfterSentence('г. Уфа. Обустройство ДКС-2')).toBe(
      'г. Уфа. Обустройство\u00A0ДКС-2'
    );
  });

  it('cleans comma fragments, applies Form 2.1 typography, and formats signatory org/position without dangling commas', () => {
    expect(
      cleanCommaFragments(['Обустройство КС,', ' , Площадка КС,,', 'Площадка КС'])
    ).toBe('Обустройство КС, Площадка КС');

    expect(
      applyForm21Typography(
        'Паспорт № 159-6-444; — 152 шт, агрегат 16 МВт. В акте и в паспорте.'
      )
    ).toBe(
      'Паспорт №\u00A0159-6-444 — 152\u00A0шт, агрегат 16\u00A0МВт. В\u00A0акте\u00A0и\u00A0в\u00A0паспорте.'
    );

    expect(
      formatSignatoryOrgPosition({
        roleLabel: 'СК застройщика',
        organization: 'ООО «Газпром Стройконтроль»,',
        position: '',
        fullName: 'Иванов И.И.',
      })
    ).toBe('ООО «Газпром Стройконтроль» —');
  });

  it('builds sanitized PDF/Excel filename, normalizes RD code commas before 000-TX, formats nominative 4th role, and exports A4 Form 3.3 XLSX', () => {
    expect(
      buildActExportBaseName({
        actNumber: '120-004/УОР/001-TX',
        actDate: '2026-03-24',
        items: [
          {
            id: '1',
            lrvCode: 'Т-1',
            rdCode: '120-004/УОР.000-TX',
            productName: 'Труба ОШ-D-1020x22,0-K60-140/60',
            quantity: 12,
            unit: 'м',
            certificateNumber: '1',
            manufacturingNtd: 'ТУ',
            serialNumbers: [],
            verdict: 'accepted',
            sortOrder: 0,
          },
        ],
      })
    ).toBe('Акт № 120-004_УОР_001-TX Труба ОШ-D-1020x22,0-K60-140_60 от 24.03.2026');

    expect(normalizeRdCodeForPrint('120-004/УОР,000-TX')).toBe('120-004/УОР.000-TX');

    expect(
      formatVsn012ExtraRoleTitle({
        roleLabel: '',
        organization: 'АО «Генподрядчик»',
        position: 'Инженер ПТО',
        fullName: 'Смирнов В.В.',
      })
    ).toBe('Представитель генподрядчика');

    expect(
      formatVsn012ExtraRoleTitle({
        roleLabel: 'Застройщик / тех. заказчик',
        organization: 'ООО «Застройщик»',
        position: 'Главный инженер',
        fullName: 'Кононов М.А.',
      })
    ).toBe('Представитель застройщика');

    const bytes = buildForm33XlsxBinary({
      id: 'act-33-xls',
      facilityId: 'fac-1',
      objectName: 'УКПГ-1С',
      actNumber: '120-004/УОР/001-TX',
      actDate: '2026-03-24',
      formType: 'FORM_3_3',
      inspectionType: 'Сплошной',
      rdCode: '120-004/УОР,000-TX',
      orgMinistry: 'ПАО «Газпром»',
      orgTrust: 'Трест-1',
      orgSmu: 'СМУ-2',
      orgSite: 'Участок № 3',
      constructionProject: 'Обустройство',
      constructionObject: 'УКПГ-1С',
      pipelineBinding: 'ПК 10+00',
      recordStatus: 'DRAFT',
      version: 1,
      items: [
        {
          id: 'item-1',
          lrvCode: 'Т-1',
          rdCode: '120-004/УОР,000-TX',
          productName: 'Труба ОШ-D-1020x22,0-K60-140/60',
          geometry: 'Ø 1020×22',
          quantity: 12,
          unit: 'м',
          certificateNumber: '44',
          manufacturingNtd: 'ТУ 14-3Р-55-2001',
          serialNumbers: ['77'],
          verdict: 'accepted',
          sortOrder: 0,
        },
      ],
      supportingDocs: [],
      commissionMembers: [],
      documents: [],
    });

    // Verify ZIP signature PK\x03\x04 and XML contents inside STORE ZIP
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    const decoded = new TextDecoder().decode(bytes);
    expect(decoded).toContain('Times New Roman');
    expect(decoded).toContain('fitToPage="1"');
    expect(decoded).toContain('fitToWidth="1" fitToHeight="1"');
    expect(decoded).toContain('120-004/УОР.000-TX');
    expect(decoded).toContain('Ø 1020×22');
    expect(decoded).toContain('АКТ №\u00A0120-004/УОР/001-TX');
  });
});


