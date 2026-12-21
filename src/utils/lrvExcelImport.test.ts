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

    // Valve with DN 50 only: NO fabricated 159 / 8 / 09Г2С / ГОСТ 17375 / 10
    expect(items[0].lrvCode).toBe('003713241');
    expect(items[0].dn1).toBe(50);
    expect(items[0].diameterMm).toBe(0);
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
});
