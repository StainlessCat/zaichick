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

  it('builds full specification name from fields including marking without duplicates', () => {
    expect(
      buildLrvAutoFullName({
        shortName: 'Кран шаровой',
        connectionType: 'Приварной',
        marking: 'КШ-50-1-160-Г',
        dn1: 50,
        pnMpa: '16',
      })
    ).toBe('Кран шаровой приварной КШ-50-1-160-Г DN 50 PN 16,0 МПа');

    expect(
      resolveLrvDisplayFullName({
        fullName: '',
        shortName: 'Кран шаровой',
        marking: 'КШ-50-1-160-Г',
      })
    ).toBe('Кран шаровой КШ-50-1-160-Г');
  });
});
