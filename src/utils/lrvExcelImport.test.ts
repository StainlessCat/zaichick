import { describe, expect, it } from 'vitest';
import { parseLrvCatalogRecords } from './linelistUtils';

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
});
