import { describe, expect, it } from 'vitest';
import type { LRVItem, WeldJoint } from '../types/welding';
import { createBlankJointForCreateMode } from './passportSmartInput';
import { validateWeldJointComprehensive } from './integrity/jointValidation';
import { findMatchingBatchForElement } from './jointMaterialValidator';
import {
  computeBasePipeSpoolUsage,
  getNextPipeSpoolNumber,
  parseSpoolFactoryNumber,
} from './pipe/pipeSpool';

function makeJoint(overrides: Partial<WeldJoint>): WeldJoint {
  return {
    ...createBlankJointForCreateMode({
      objectName: 'УКПГ-2В',
      rdCode: '0092-ТХ3',
      lineNumber: 'Л-1',
    }),
    jointNumber: '010',
    diameterMm: 530,
    wallThickness: 10,
    elem1DiameterMm: 530,
    elem1WallThickness: 10,
    elem2DiameterMm: 530,
    elem2WallThickness: 10,
    responsiblePerson: 'Прораб Иванов И.И.',
    ...overrides,
  };
}

describe('pipeSpool и проверки паспорта стыка', () => {
  it('разбирает номера катушек и подбирает следующий номер (/1, /2, ...)', () => {
    expect(parseSpoolFactoryNumber('35-10168')).toEqual({
      normalized: '35-10168',
      baseFactoryNumber: '35-10168',
      spoolIndex: null,
      isSpool: false,
    });
    expect(parseSpoolFactoryNumber('35-10168/2')).toEqual({
      normalized: '35-10168/2',
      baseFactoryNumber: '35-10168',
      spoolIndex: 2,
      isSpool: true,
    });

    const j1 = makeJoint({
      id: 'j-1',
      elem1Name: 'Труба БШ',
      elem1FactoryNumber: '35-10168/1',
      elem1Length: '4.5',
    });
    expect(getNextPipeSpoolNumber('35-10168', [j1])).toBe('35-10168/2');
    expect(getNextPipeSpoolNumber('35-10168/1', [j1])).toBe('35-10168/2');
  });

  it('суммирует длину катушек одного базового номера без двойного учёта одной и той же катушки', () => {
    const j1 = makeJoint({
      id: 'j-1',
      jointNumber: '010',
      elem1Name: 'Труба БШ',
      elem1FactoryNumber: '35-10168/1',
      elem1Length: '5.0',
    });
    // Та же самая катушка /1 с другого торца на стыке 020
    const j2 = makeJoint({
      id: 'j-2',
      jointNumber: '020',
      elem2Name: 'Труба БШ',
      elem2FactoryNumber: '35-10168/1',
      elem2Length: '5.0',
    });
    const draft = makeJoint({
      id: 'j-3',
      jointNumber: '030',
      elem1Name: 'Труба БШ',
      elem1FactoryNumber: '35-10168/2',
      elem1Length: '6.5',
    });

    const usageOk = computeBasePipeSpoolUsage('35-10168', draft, [j1, j2]);
    expect(usageOk.totalLengthM).toBeCloseTo(11.5, 2);
    expect(usageOk.remainingLengthM).toBeCloseTo(0.5, 2);
  });

  it('выдаёт предупреждения о длине трубы (> 12 м, < 2D), превышении 12 м по катушкам и пустом ответственном лице', () => {
    const baseArgs = {
      allJoints: [] as WeldJoint[],
      projectLineList: [],
      lrvCatalog: [],
      welders: [],
      techCards: [],
      weldingMaterials: [],
    };

    // Труба > 12 м
    const tooLong = validateWeldJointComprehensive({
      ...baseArgs,
      joint: makeJoint({
        elem1Name: 'Труба электросварная',
        elem1DiameterMm: 530,
        elem1Length: '12.5',
      }),
    });
    expect(
      tooLong.warnings.some((w) => w.id === 'tech-pipe-length-max-1')
    ).toBe(true);

    // Труба < 2D (для 530 мм минимум 1.06 м)
    const tooShort = validateWeldJointComprehensive({
      ...baseArgs,
      joint: makeJoint({
        elem1Name: 'Труба электросварная',
        elem1DiameterMm: 530,
        elem1Length: '0.9',
      }),
    });
    expect(
      tooShort.warnings.some((w) => w.id === 'tech-pipe-length-min-1')
    ).toBe(true);

    // Суммарная длина катушек > 12 м
    const existingSpool = makeJoint({
      id: 'j-prev',
      jointNumber: '005',
      elem1Name: 'Труба электросварная',
      elem1FactoryNumber: '35-10168/1',
      elem1Length: '7.5',
    });
    const overSpool = validateWeldJointComprehensive({
      ...baseArgs,
      allJoints: [existingSpool],
      joint: makeJoint({
        id: 'j-cur',
        elem1Name: 'Труба электросварная',
        elem1FactoryNumber: '35-10168/2',
        elem1Length: '5.5',
      }),
    });
    expect(
      overSpool.warnings.some((w) => w.id === 'tech-pipe-spool-length-1')
    ).toBe(true);

    // Пустое ответственное лицо
    const noResp = validateWeldJointComprehensive({
      ...baseArgs,
      joint: makeJoint({ responsiblePerson: '' }),
    });
    expect(
      noResp.warnings.some((w) => w.id === 'tech-responsible-person-empty')
    ).toBe(true);
  });

  it('сопоставляет катушку трубы 35-10168/1 с партией АВК базового номера 35-10168', () => {
    const lrv: LRVItem = {
      id: 'lrv-p1',
      lrvCode: 'Т-1',
      rdCode: '0092-ТХ3',
      objectName: 'УКПГ-2В',
      shortName: 'Труба',
      material: '09Г2С',
      ntd: 'ГОСТ 8732',
      diameterMm: 530,
      wallThickness: 10,
      specQty: 100,
      unit: 'м',
      batches: [
        {
          id: 'b-1',
          materialId: 'lrv-p1',
          actNumber: 'АВК-1',
          actDate: '2026-05-01',
          certificateNumber: 'С-1',
          serialNumbers: ['35-10168'],
          quantity: 12,
          unit: 'м',
          verdict: 'accepted',
        },
      ],
    };

    const matched = findMatchingBatchForElement('Т-1', '35-10168/1', [lrv]);
    expect(matched.batch?.actNumber).toBe('АВК-1');
  });
});
