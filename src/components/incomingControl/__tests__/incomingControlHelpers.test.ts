import { describe, expect, it } from 'vitest';
import type { IncomingControlAct, ResponsiblePerson } from '../../../types/incomingControl';
import type { FacilityObject, LRVItem } from '../../../types/welding';
import {
  buildResponsibleAutocompleteSources,
  filterLrvItemsByRdCode,
  formatBatchAndBundle,
  formatCombinedNtd,
  formatDateRu,
  formatLrvGeometry,
  formatLrvSuggestionDisplay,
  getIncomingControlActMissingFields,
  isIncomingControlActIncomplete,
  normalizeInspectionMode,
  parseSerialNumbersWithRanges,
  resolveLrvValidityForRdChange,
  validatePieceSerialNumbersSummary,
} from '../incomingControlHelpers';

function makeLrvItem(overrides: Partial<LRVItem> = {}): LRVItem {
  return {
    id: 'lrv-1',
    facilityId: 'fac-1',
    lrvCode: 'Т-10',
    rdCode: '0092.45.14-ТЗ',
    objectName: 'КС-9',
    shortName: 'Труба бесшовная',
    fullName: 'Труба бесшовная горячедеформированная',
    material: '09Г2С',
    ntd: 'ГОСТ 8732-78',
    diameterMm: 219,
    wallThickness: 18,
    specQty: 120,
    unit: 'м',
    ...overrides,
  };
}

function makeAct(overrides: Partial<IncomingControlAct> = {}): IncomingControlAct {
  return {
    id: 'act-1',
    facilityId: 'fac-1',
    objectName: 'КС-9',
    actNumber: '12',
    actDate: '2026-10-05',
    formType: 'FORM_2_1',
    inspectionType: 'Сплошной',
    rdCode: '0092.45.14-ТЗ',
    supportingDocs: [],
    commissionMembers: [
      {
        roleLabel: 'Представитель субподрядчика',
        organization: 'АО «СтройГаз»',
        position: 'Мастер СМР',
        fullName: 'Иванов И.И.',
      },
    ],
    recordStatus: 'DRAFT',
    version: 1,
    items: [
      {
        id: 'item-1',
        lrvItemId: 'lrv-1',
        lrvCode: 'Т-10',
        rdCode: '0092.45.14-ТЗ',
        productName: 'Труба бесшовная',
        geometry: 'Ø219×18',
        quantity: 12,
        unit: 'м',
        certificateNumber: '541-К',
        manufacturingNtd: 'ГОСТ 8732-78',
        serialNumbers: [],
        verdict: 'accepted',
        sortOrder: 0,
      },
    ],
    documents: [],
    ...overrides,
  };
}

describe('incomingControlHelpers', () => {
  it('formats single and dual diameter geometry from LRV dimensions', () => {
    expect(formatLrvGeometry({ diameterMm: 219, wallThickness: 18 })).toBe('Ø219×18');
    expect(
      formatLrvGeometry({
        diameterMm: 219,
        wallThickness: 18,
        diameterMm2: 159,
        wallThickness2: 12,
      })
    ).toBe('Ø219×18 / Ø159×12');
    expect(formatLrvGeometry({ dn1: 150 })).toBe('DN150');
    expect(formatLrvGeometry({ dn1: 150, dn2: 100 })).toBe('DN150 / DN100');
    expect(formatLrvGeometry({})).toBe('');
  });

  it('normalizes legacy and current inspection types into Сплошной or Выборочный', () => {
    expect(normalizeInspectionMode('Сплошной')).toBe('Сплошной');
    expect(normalizeInspectionMode('Выборочный')).toBe('Выборочный');
    expect(normalizeInspectionMode('Документарный и визуально-измерительный')).toBe('Сплошной');
    expect(normalizeInspectionMode(undefined)).toBe('Сплошной');
  });

  it('combines up to two manufacturing NTD values cleanly', () => {
    expect(
      formatCombinedNtd({
        manufacturingNtd: 'ГОСТ 8732-78',
        manufacturingNtd2: 'ТУ 14-3Р-55-2001',
      })
    ).toBe('ГОСТ 8732-78; ТУ 14-3Р-55-2001');
    expect(formatCombinedNtd({ manufacturingNtd: 'ГОСТ 8732-78', manufacturingNtd2: '' })).toBe(
      'ГОСТ 8732-78'
    );
  });

  it('formats batch/bundle and Russian dates', () => {
    expect(formatBatchAndBundle({ batchNumber: 'П-14', bundleNumber: 'Пак. 3' })).toBe(
      'П-14 / Пак. 3'
    );
    expect(formatDateRu('2026-12-03')).toBe('03.12.2026');
    expect(formatDateRu(undefined)).toBe('—');
  });

  it('cascade-filters LRV items by RD code and clears invalid/cleared LRV selection', () => {
    const lrvA = makeLrvItem({ id: 'lrv-a', lrvCode: 'Т-10', rdCode: 'RD-01' });
    const lrvB = makeLrvItem({ id: 'lrv-b', lrvCode: 'О-20', rdCode: 'RD-02' });
    const lrvC = makeLrvItem({ id: 'lrv-c', lrvCode: 'Т-10', rdCode: 'RD-02' });
    const catalog = [lrvA, lrvB, lrvC];

    expect(filterLrvItemsByRdCode(catalog, 'rd-01').map((i) => i.id)).toEqual(['lrv-a']);
    expect(filterLrvItemsByRdCode(catalog, '').map((i) => i.id)).toEqual([
      'lrv-a',
      'lrv-b',
      'lrv-c',
    ]);

    // Clearing RD clears current LRV selection
    expect(
      resolveLrvValidityForRdChange({
        nextRdCode: '',
        currentLrvCode: 'Т-10',
        currentLrvItemId: 'lrv-a',
        facilityLrvItems: catalog,
      })
    ).toEqual({ shouldClear: true, matchedValidItem: null });

    // Changing RD to one without О-20 clears Т-10? Wait: changing to RD-01 while О-20 is selected clears it
    expect(
      resolveLrvValidityForRdChange({
        nextRdCode: 'RD-01',
        currentLrvCode: 'О-20',
        currentLrvItemId: 'lrv-b',
        facilityLrvItems: catalog,
      })
    ).toEqual({ shouldClear: true, matchedValidItem: null });

    // Changing RD where same lrvCode exists resolves the item under the new RD
    expect(
      resolveLrvValidityForRdChange({
        nextRdCode: 'RD-02',
        currentLrvCode: 'Т-10',
        currentLrvItemId: 'lrv-a',
        facilityLrvItems: catalog,
      })
    ).toEqual({ shouldClear: false, matchedValidItem: lrvC });
  });

  it('formats LRV suggestion display with geometry and diameter while omitting rdCode', () => {
    const item = makeLrvItem({
      lrvCode: 'ПК-15',
      rdCode: 'SECRET-RD-999',
      diameterMm: 325,
      wallThickness: 12,
      diameterMm2: 219,
      wallThickness2: 10,
      fullName: 'Переход концентрический',
    });

    const display = formatLrvSuggestionDisplay(item);
    expect(display.lrvCode).toBe('ПК-15');
    expect(display.geometry).toBe('Ø325×12 – Ø219×10');
    expect(display.diameterLabel).toBe('Ø 325 / 219 мм');
    expect(display.name).toBe('Переход концентрический');
    expect(JSON.stringify(display)).not.toContain('SECRET-RD-999');
  });

  it('aggregates responsible autocomplete sources without duplicates', () => {
    const catalog: ResponsiblePerson[] = [
      {
        id: 'rp-1',
        facilityId: 'fac-1',
        organization: 'АО «СтройГаз»',
        position: 'Инженер СК',
        fullName: 'Петров П.П.',
        roleLabel: 'СК подрядчика',
      },
    ];
    const facility: FacilityObject = {
      id: 'fac-1',
      name: 'КС-9',
      shortName: 'КС-9',
      region: 'ДФО',
      latitude: 0,
      longitude: 0,
      rdCodes: [],
      organizations: {
        customer: {
          fullName: 'ООО «Заказчик»',
          shortName: 'ООО «Заказчик»',
          inn: '',
          kpp: '',
          ogrn: '',
          legalAddress: '',
          actualAddress: '',
          phone: '',
          email: '',
          directorPosition: '',
          directorName: '',
          authorityBasis: '',
          representativePosition: 'Представитель СК',
          representativeName: 'Сидоров С.С.',
          representativeOrder: '',
          sroName: '',
          sroOgrn: '',
          sroRegNumber: '',
          bankName: '',
          bik: '',
          settlementAccount: '',
          corrAccount: '',
        },
        contractor: {
          fullName: '',
          shortName: '',
          inn: '',
          kpp: '',
          ogrn: '',
          legalAddress: '',
          actualAddress: '',
          phone: '',
          email: '',
          directorPosition: '',
          directorName: '',
          authorityBasis: '',
          representativePosition: '',
          representativeName: '',
          representativeOrder: '',
          sroName: '',
          sroOgrn: '',
          sroRegNumber: '',
          bankName: '',
          bik: '',
          settlementAccount: '',
          corrAccount: '',
        },
        designer: {
          fullName: '',
          shortName: '',
          inn: '',
          kpp: '',
          ogrn: '',
          legalAddress: '',
          actualAddress: '',
          phone: '',
          email: '',
          directorPosition: '',
          directorName: '',
          authorityBasis: '',
          representativePosition: '',
          representativeName: '',
          representativeOrder: '',
          sroName: '',
          sroOgrn: '',
          sroRegNumber: '',
          bankName: '',
          bik: '',
          settlementAccount: '',
          corrAccount: '',
        },
        customerSk: {
          fullName: '',
          shortName: '',
          inn: '',
          kpp: '',
          ogrn: '',
          legalAddress: '',
          actualAddress: '',
          phone: '',
          email: '',
          directorPosition: '',
          directorName: '',
          authorityBasis: '',
          representativePosition: '',
          representativeName: '',
          representativeOrder: '',
          sroName: '',
          sroOgrn: '',
          sroRegNumber: '',
          bankName: '',
          bik: '',
          settlementAccount: '',
          corrAccount: '',
        },
      },
    };

    const sources = buildResponsibleAutocompleteSources({
      responsiblePersons: catalog,
      acts: [makeAct()],
      activeFacility: facility,
    });

    expect(sources.people.map((p) => p.fullName)).toEqual([
      'Петров П.П.',
      'Сидоров С.С.',
      'Иванов И.И.',
    ]);
    expect(sources.organizations).toContain('АО «СтройГаз»');
    expect(sources.organizations).toContain('ООО «Заказчик»');
    expect(sources.positions).toContain('Инженер СК');
    expect(sources.positions).toContain('Мастер СМР');
  });

  it('detects missing required fields on Incoming Control acts', () => {
    expect(getIncomingControlActMissingFields(makeAct())).toEqual([]);
    expect(isIncomingControlActIncomplete(makeAct())).toBe(false);

    const incomplete = makeAct({
      rdCode: '',
      commissionMembers: [],
      items: [
        {
          id: 'i-1',
          lrvCode: 'Т-10',
          rdCode: '',
          productName: 'Труба',
          quantity: 5,
          unit: 'шт',
          certificateNumber: '',
          manufacturingNtd: '',
          serialNumbers: [],
          verdict: 'accepted',
          sortOrder: 0,
        },
      ],
    });

    expect(getIncomingControlActMissingFields(incomplete)).toEqual([
      'Шифр РД',
      '№ документа качества',
      'Ответственные лица',
    ]);
    expect(isIncomingControlActIncomplete(incomplete)).toBe(true);
  });

  it('expands hyphenated serial ranges safely while preserving hyphenated single pipe serials', () => {
    expect(parseSerialNumbersWithRanges('101-104, 108')).toEqual([
      '101',
      '102',
      '103',
      '104',
      '108',
    ]);
    expect(parseSerialNumbersWithRanges('01-03')).toEqual(['01', '02', '03']);
    expect(parseSerialNumbersWithRanges('КП-01-КП-03')).toEqual([
      'КП-01',
      'КП-02',
      'КП-03',
    ]);
    expect(parseSerialNumbersWithRanges('Т-10-12')).toEqual([
      'Т-10',
      'Т-11',
      'Т-12',
    ]);
    // Одиночный номер трубы с дефисом не разворачивается в тысячный диапазон
    expect(parseSerialNumbersWithRanges('35-10168')).toEqual(['35-10168']);

    const okSummary = validatePieceSerialNumbersSummary([
      { unit: 'шт', quantity: '4', serialNumbersText: '101-103, 108' },
    ]);
    expect(okSummary.hasPieceItems).toBe(true);
    expect(okSummary.hasCountMismatch).toBe(false);

    const badSummary = validatePieceSerialNumbersSummary([
      { unit: 'шт', quantity: '5', serialNumbersText: '101-103' },
    ]);
    expect(badSummary.hasCountMismatch).toBe(true);
    expect(badSummary.totalPieceSerials).toBe(3);
    expect(badSummary.totalPieceQty).toBe(5);
  });
});
