import { describe, expect, it } from 'vitest';
import {
  formatBatchAndBundle,
  formatCombinedNtd,
  formatDateRu,
  formatLrvGeometry,
  normalizeInspectionMode,
} from '../incomingControlHelpers';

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
});
