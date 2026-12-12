import { describe, expect, it } from 'vitest';
import type { LRVItem, TechCardItem, WeldJoint } from '../types/welding';
import { createBlankJointForCreateMode } from './passportSmartInput';
import { validateWeldJointComprehensive } from './integrity/jointValidation';
import { findMatchingBatchForElement } from './jointMaterialValidator';
import {
  computeBasePipeSpoolUsage,
  getNextPipeSpoolNumber,
  parseSpoolFactoryNumber,
  resolveEffectivePipeLengthLimitM,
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

  it('ограничивает длину трубы и катушек по минимуму из 12 м, базы материалов ЛРВ и акта входного контроля', () => {
    const lrvShorterSpec: LRVItem = {
      id: 'lrv-short-spec',
      lrvCode: 'Т-SPEC-9',
      rdCode: '0092-ТХ3',
      objectName: 'УКПГ-2В',
      shortName: 'Труба',
      material: '09Г2С',
      ntd: 'ГОСТ 8732',
      diameterMm: 530,
      wallThickness: 10,
      specQty: 9,
      unit: 'м',
    };
    expect(
      resolveEffectivePipeLengthLimitM({ lrvItem: lrvShorterSpec })
    ).toMatchObject({ maxLengthM: 9, limitSource: 'lrv_spec' });

    const lrvShorterAvk: LRVItem = {
      ...lrvShorterSpec,
      id: 'lrv-short-avk',
      lrvCode: 'Т-AVK-8',
      specQty: 100,
      batches: [
        {
          id: 'b-8',
          materialId: 'lrv-short-avk',
          actNumber: 'АВК-8',
          actDate: '2026-05-01',
          certificateNumber: 'С-8',
          serialNumbers: ['35-10168'],
          quantity: 8,
          unit: 'м',
          verdict: 'accepted',
        },
        {
          id: 'b-10',
          materialId: 'lrv-short-avk',
          actNumber: 'АВК-10',
          actDate: '2026-05-02',
          certificateNumber: 'С-10',
          serialNumbers: ['35-10169'],
          quantity: 10,
          unit: 'м',
          verdict: 'accepted',
        },
      ],
    };
    expect(
      resolveEffectivePipeLengthLimitM({
        lrvItem: lrvShorterAvk,
        baseFactoryNumber: '35-10168/2',
      })
    ).toMatchObject({ maxLengthM: 8, limitSource: 'avk_batch' });

    // Катушки 35-10168/1 (5.0 м) + 35-10168/2 (4.5 м) = 9.5 м <= 12 м, но > 8 м по партии АВК
    const prevSpool = makeJoint({
      id: 'j-avk-1',
      jointNumber: '010',
      lrv1Code: 'Т-AVK-8',
      elem1Name: 'Труба БШ',
      elem1FactoryNumber: '35-10168/1',
      elem1Length: '5.0',
    });
    const overAvkSpool = validateWeldJointComprehensive({
      allJoints: [prevSpool],
      projectLineList: [],
      lrvCatalog: [lrvShorterAvk],
      welders: [],
      techCards: [],
      weldingMaterials: [],
      joint: makeJoint({
        id: 'j-avk-2',
        jointNumber: '020',
        lrv1Code: 'Т-AVK-8',
        elem1Name: 'Труба БШ',
        elem1FactoryNumber: '35-10168/2',
        elem1Length: '4.5',
      }),
    });
    expect(
      overAvkSpool.warnings.some((w) => w.id === 'tech-pipe-spool-length-1')
    ).toBe(true);

    // Если суммарно принято по АВК 7 м (меньше нормы 12 м и меньше 9.5 м), также срабатывает tech-lrv-overuse-avk-m-1
    const lrvTotalAvk7: LRVItem = {
      ...lrvShorterAvk,
      batches: [{ ...lrvShorterAvk.batches![0], quantity: 7 }],
    };
    const overAvkTotal = validateWeldJointComprehensive({
      allJoints: [prevSpool],
      projectLineList: [],
      lrvCatalog: [lrvTotalAvk7],
      welders: [],
      techCards: [],
      weldingMaterials: [],
      joint: makeJoint({
        id: 'j-avk-2',
        jointNumber: '020',
        lrv1Code: 'Т-AVK-8',
        elem1Name: 'Труба БШ',
        elem1FactoryNumber: '35-10168/2',
        elem1Length: '4.5',
      }),
    });
    expect(
      overAvkTotal.warnings.some((w) => w.id === 'tech-pipe-spool-length-1')
    ).toBe(true);
    expect(
      overAvkTotal.warnings.some((w) => w.id === 'tech-lrv-overuse-avk-m-1')
    ).toBe(true);

    // Одиночная труба 10 м <= 12 м, но > 9 м по базе материалов ЛРВ
    const overLrvSpecPipe = validateWeldJointComprehensive({
      allJoints: [],
      projectLineList: [],
      lrvCatalog: [lrvShorterSpec],
      welders: [],
      techCards: [],
      weldingMaterials: [],
      joint: makeJoint({
        id: 'j-spec-1',
        lrv1Code: 'Т-SPEC-9',
        elem1Name: 'Труба БШ',
        elem1FactoryNumber: '99-1',
        elem1Length: '10',
      }),
    });
    expect(
      overLrvSpecPipe.warnings.some((w) => w.id === 'tech-pipe-length-max-1')
    ).toBe(true);
    expect(
      overLrvSpecPipe.warnings.some((w) => w.id === 'tech-lrv-overuse-m-1')
    ).toBe(true);
  });

  it('выдаёт предупреждение tech-no-matching-tc при отсутствии подходящей техкарты', () => {
    const narrowCard: TechCardItem = {
      id: 'tc-159',
      number: 'ТК-159',
      title: 'ТК Ø159',
      weldingType: 'РД',
      jointKind: 'Стыковое',
      elementCombination: 'Труба+Труба',
      steelGroup: 'М01',
      minDiameterMm: 159,
      maxDiameterMm: 159,
      minWallThicknessMm: 6,
      maxWallThicknessMm: 8,
      ntd: 'ГОСТ 16037-80',
      recommendedMaterials: 'УОНИ-13/55',
      approvalStatus: 'Утверждена',
      preheatRules: [],
    };

    const res = validateWeldJointComprehensive({
      allJoints: [],
      projectLineList: [],
      lrvCatalog: [],
      welders: [],
      techCards: [narrowCard],
      weldingMaterials: [],
      joint: makeJoint({
        techCardNumber: '',
        diameterMm: 530,
        wallThickness: 10,
        elem1Name: 'Труба БШ',
        elem2Name: 'Труба БШ',
        elem1DiameterMm: 530,
        elem2DiameterMm: 530,
        elem1WallThickness: 10,
        elem2WallThickness: 10,
        weldingType: 'РД',
      }),
    });

    expect(res.warnings.some((w) => w.id === 'tech-no-matching-tc')).toBe(true);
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
