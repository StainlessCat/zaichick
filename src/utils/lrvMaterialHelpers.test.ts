import { describe, expect, it } from 'vitest';
import {
  buildLrvAutoFullName,
  checkDnOdMismatch,
  getDefaultOdForDn,
  resolveLrvDisplayFullName,
} from './lrvMaterialHelpers';

describe('lrvMaterialHelpers', () => {
  it('detects DN/OD mismatches and suggests standard GOST outer diameters', () => {
    expect(getDefaultOdForDn(50)).toBe(57);
    expect(getDefaultOdForDn(150)).toBe(159);

    const mismatch = checkDnOdMismatch(50, 159);
    expect(mismatch).not.toBeNull();
    expect(mismatch?.suggestedOd).toBe(57);
    expect(mismatch?.message).toContain('57 мм');
    expect(mismatch?.message).toContain('DN 150');

    expect(checkDnOdMismatch(50, 57)).toBeNull();
    expect(checkDnOdMismatch(50, 60.3)).toBeNull();
    expect(checkDnOdMismatch(150, 159)).toBeNull();
  });

  it('builds fullName by engineering template (DN+PN+marking, marking-only, or Ø×S+steel)', () => {
    expect(
      buildLrvAutoFullName({
        shortName: 'Кран шаровой',
        dn1: 1000,
        pnMpa: '12.5',
        marking: 'МВ 39183-1000-21 ЭГ',
      })
    ).toBe('Кран шаровой DN 1000 PN 12,5 МПа МВ 39183-1000-21 ЭГ');

    // Empty PN is omitted (no "PN  МПа")
    expect(
      buildLrvAutoFullName({
        shortName: 'Заглушка фланцевая',
        dn1: 50,
        marking: '4-50-16.0-09Г2С',
      })
    ).toBe('Заглушка фланцевая DN 50 4-50-16.0-09Г2С');

    // Marking without DN
    expect(
      buildLrvAutoFullName({
        shortName: 'Труба',
        marking: 'ОШ-Е-1020х27,3-I-К60-И4-Т60/60',
        diameterMm: 1020,
        wallThickness: 27.3,
        material: 'К60',
      })
    ).toBe('Труба ОШ-Е-1020х27,3-I-К60-И4-Т60/60');

    // No DN and no marking -> Ø×S + steel
    expect(
      buildLrvAutoFullName({
        shortName: 'Переход КП',
        diameterMm: 57,
        wallThickness: 5,
        diameterMm2: 45,
        wallThickness2: 4,
        material: '09Г2С',
      })
    ).toBe('Переход КП 57х5-45х4 09Г2С');

    expect(
      resolveLrvDisplayFullName({
        fullName: '',
        shortName: 'Кран шаровой',
        marking: 'КШ-50-1-160-Г',
      })
    ).toBe('Кран шаровой КШ-50-1-160-Г');
  });
});
