import { describe, expect, it } from 'vitest';
import { parseLrvCatalogRecords } from './linelistUtils';
import {
  deriveFacilitiesFromLineList,
  mergeServerFacilitiesWithDerived,
} from './jointDerived';
import type { FacilityObject, ProjectLineItem } from '../types/welding';

describe('parseLrvCatalogRecords (no synthetic stubs)', () => {
  it('leaves empty fields empty without fabricating 159/8/09Г2С/ГОСТ/10/ЛРВ-XLS codes', () => {
    const items = parseLrvCatalogRecords(
      [
        {
          'Код ЛРВ': '003713241',
          'Шифр РД': '0471-ТХ',
          'Краткое наименование': 'Кран шаровой',
          'DN 1': '50',
          'Маркировка': 'КШ-50-1-160-Г',
          'Давление PN, МПа': '16',
        },
        {
          'Код ЛРВ': '',
          'Шифр РД': '0471-ТХ',
          'Краткое наименование': 'Опора хомутовая ОХК',
        },
      ],
      'КС-9',
      '0471-ТХ'
    );

    expect(items).toHaveLength(2);

    // Valve with DN 50 only: converts DN 50 -> standard OD 57 mm, NO fabricated 159 / 8 / 09Г2С / ГОСТ 17375 / 10
    expect(items[0].lrvCode).toBe('003713241');
    expect(items[0].dn1).toBe(50);
    expect(items[0].diameterMm).toBe(57);
    expect(items[0].wallThickness).toBe(0);
    expect(items[0].material).toBe('');
    expect(items[0].ntd).toBe('');
    expect(items[0].specQty).toBe(0);
    expect(items[0].connectionType).toBeUndefined();

    // Row with empty LRV code stays empty (NOT auto-generated ЛРВ-XLS-...)
    expect(items[1].lrvCode).toBe('');
    expect(items[1].diameterMm).toBe(0);
    expect(items[1].specQty).toBe(0);
  });

  it('normalizes Excel group categories (Оборудование, СДТ, Опоры, Бобышки/штуцеры, прочее) to DB-valid enum values', () => {
    const items = parseLrvCatalogRecords(
      [
        {
          'Код ЛРВ': '004116829',
          'Шифр РД': '0441-ТХ',
          'Краткое наименование': 'Агрегат',
          'Категория': 'Оборудование',
          'Кол-во': '2',
          'Ед. изм.': 'компл',
        },
        {
          'Код ЛРВ': '004123120',
          'Шифр РД': '0441-ТК',
          'Краткое наименование': 'Отвод ОК II 90°',
          'Категория': 'СДТ',
          'Ø1, мм': '1420',
          'S1, мм': '37.9',
          'Кол-во': '12',
          'Ед. изм.': 'шт',
        },
        {
          'Код ЛРВ': '004123123',
          'Шифр РД': '0441-ТК',
          'Краткое наименование': 'Кран шаровой',
          'Категория': 'ЗРА',
          'Тип подсоединения': 'резьбовой',
          'DN 1': '15',
          'Кол-во': '18',
          'Ед. изм.': 'компл',
        },
        {
          'Код ЛРВ': '004123125',
          'Шифр РД': '0441-ТК',
          'Краткое наименование': 'Прокладка',
          'Категория': 'прочее',
          'Завод-изготовитель': '0',
          'Кол-во': '6',
          'Ед. изм.': 'шт',
        },
        {
          'Код ЛРВ': '004123143',
          'Шифр РД': '0441-ТК',
          'Краткое наименование': 'Опора подвижная',
          'Категория': 'Опоры',
          'Кол-во': '33',
          'Ед. изм.': 'шт',
        },
        {
          'Код ЛРВ': '004123244',
          'Шифр РД': '0441-ТК',
          'Краткое наименование': 'Бобышка',
          'Категория': 'Бобышки/штуцеры',
          'Кол-во': '16',
          'Ед. изм.': 'шт',
        },
        {
          'Код ЛРВ': '004123246',
          'Шифр РД': '0441-ТК',
          'Краткое наименование': '',
          'Категория': 'прочее',
          'Кол-во': '16',
          'Ед. изм.': 'шт',
        },
      ],
      'ГРС "Тестовая"',
      '0441-ТК'
    );

    expect(items.map((i) => i.category)).toEqual([
      'Прочее',
      'Отвод',
      'ЗРА',
      'Прочее',
      'Прочее',
      'Бобышка',
      'Прочее',
    ]);
    expect(items[1].diameterMm).toBe(1420);
    expect(items[1].wallThickness).toBe(37.9);
    expect(items[2].dn1).toBe(15);
    expect(items[2].diameterMm).toBe(18);
    expect(items[2].connectionType).toBe('резьбовой');
    expect(items[3].manufacturer).toBeUndefined();
    expect(items[6].shortName).toBe('');
  });

  it('parses diameters without DN across template headers, Unicode diameter symbols, NBSP, and marking fallback', () => {
    const items = parseLrvCatalogRecords(
      [
        {
          'Код ЛРВ': '004123115',
          'Шифр РД': '0441-ТК',
          'Краткое наименование': 'Труба',
          'DN 1': '',
          'Ø1, мм': 1020,
          'S1, мм': 27.3,
          'Кол-во': 443,
          'Ед. изм.': 'м',
        },
        {
          'Код ЛРВ': '004123116',
          'Шифр РД': '0441-ТК',
          'Краткое наименование': 'Отвод',
          '⌀ 1 (мм)': 720,
          'S 1 (мм)': 19.3,
        },
        {
          'Код ЛРВ': '004123117',
          'Шифр РД': '0441-ТК',
          'Краткое наименование': 'Переход',
          '∅1,\u00A0мм': '1420',
          'S1,\u00A0мм': '37,9',
          'Ф2, мм': '1020',
          'S2, мм': '27,3',
        },
        {
          'Код ЛРВ': '004123118',
          'Шифр РД': '0441-ТК',
          'Краткое наименование': 'Труба',
          'Маркировка': 'ОШ-Е-530х12,0-I-К60',
          'Ø1, мм': '',
          'S1, мм': '',
        },
      ],
      'ГРС "Тестовая"',
      '0441-ТК'
    );

    expect(items).toHaveLength(4);
    expect(items[0].diameterMm).toBe(1020);
    expect(items[0].wallThickness).toBe(27.3);
    expect(items[1].diameterMm).toBe(720);
    expect(items[1].wallThickness).toBe(19.3);
    expect(items[2].diameterMm).toBe(1420);
    expect(items[2].wallThickness).toBe(37.9);
    expect(items[2].diameterMm2).toBe(1020);
    expect(items[2].wallThickness2).toBe(27.3);
    expect(items[3].diameterMm).toBe(530);
    expect(items[3].wallThickness).toBe(12);
  });
});

describe('Facility passport address preservation in derivedFacilities', () => {
  it('preserves address, coordinates, and region when merging server facility with line list', () => {
    const serverFac: FacilityObject = {
      id: '11111111-1111-1111-1111-111111111111',
      version: 3,
      name: 'КС "Дальнереченская"',
      shortName: 'КС-Дальн',
      region: 'Приморский край',
      address: 'Приморский край, г. Дальнереченск, км 412 МГ СХВ',
      latitude: 45.93,
      longitude: 133.72,
      rdCodes: [{ code: '0441-ТК', title: 'ТК', contours: [] }],
    };

    const lines: ProjectLineItem[] = [
      {
        id: 'line-1',
        facilityId: serverFac.id,
        objectName: serverFac.name,
        rdCode: '0441-ТК',
        lineNumber: 'Г1',
        uniqueLineId: '0441-ТК-Г1',
        lineName: 'Газопровод',
        product: 'Газ',
        testContour: 'К1',
        weldingNtd: 'СТО Газпром 15-1.3-004-2023',
        controlNtd: 'СТО Газпром 15-1.3-004-2023',
        qualityLevel: 'B',
        pipelineCategory: 'I',
        workingPressure: '9,8',
        workingTemperature: '+40',
        rkPercent: 100,
        uzkPercent: 100,
        pvkPercent: 10,
        testDate: '',
      },
    ];

    const derived = deriveFacilitiesFromLineList(lines, [serverFac], true);
    const merged = mergeServerFacilitiesWithDerived(derived, [serverFac]);

    expect(merged).toHaveLength(1);
    expect(merged[0].address).toBe('Приморский край, г. Дальнереченск, км 412 МГ СХВ');
    expect(merged[0].latitude).toBe(45.93);
    expect(merged[0].longitude).toBe(133.72);
    expect(merged[0].region).toBe('Приморский край');
    expect(merged[0].version).toBe(3);
  });
});
