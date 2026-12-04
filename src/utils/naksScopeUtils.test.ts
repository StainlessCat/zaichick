import { describe, it, expect } from 'vitest';
import {
  ProjectLineItem,
  WelderProfile,
  WeldingMaterialCertificate,
  WeldJoint,
} from '../types/welding';
import {
  addSixMonthsISO,
  buildAttestationAreaSummary,
  canonicalizeSteelGroupKey,
  checkWorkConfirmationStatus,
  deriveWelderAttestationFromCerts,
  doesSteelGroupMatchAllowed,
  extractCanonicalSteelGroups,
  formatDateDDMMYYYY,
  formatNumericBoundRange,
  formatOpoGroups,
  inferElectrodeCoatingFromBrand,
  inferSteelGroupFromGrade,
  isValidHttpUrlInput,
  jointKindToSeamCode,
  normalizeElectrodeCoatingCode,
  requiresGazpromAttestation,
  resolveCertBoundsForSteel,
  resolveJointSteelGroupKey,
  sanitizeSafeHttpUrl,
  selectBestWelderNaksCert,
} from './naksScopeUtils';
import { syncCertFlatFieldsFromScopeColumns } from './naksScopeColumns';
import { validateWelderNaksAttestation } from './normativeValidation';
import { validateWeldJointComprehensive } from './integrity/jointValidation';
import { normalizeWelderProfile } from './entityNormalizers';
import { mapWelderDto, mapWelderToPayload } from '../api/mappers/catalogMappers';

/**
 * Реальный сварщик из удостоверений НАКС I уровня (клеймо ATCF):
 * - № ТОР-5АЦ-I-13884 (ОПО: НГДО п. 4, ОХНВП п. 16, СК пп. 1, 3):
 *     М01: S от 3,0 и выше, Ø от 28,5 и выше
 *     М03: S от 5,0 и выше, Ø от 265,0 и выше
 *     М03+М01
 * - № ТОР-5АЦ-I-13883 (ПАО «Газпром»: НГДО пп. 3, 4):
 *     1(М01): S от 3,0 и выше, Ø от 28,5 и выше
 *     2(М03): S от 10,0 и выше, Ø от 265,0 и выше
 *     2(М03)+1(М01)
 */
const REAL_WELDER_ATCF: WelderProfile = {
  id: 'w-atcf',
  stamp: 'ATCF',
  fullName: 'Богданов Михаил Викторович',
  crewForeman: '',
  certNumber: 'ТОР-5АЦ-I-13884',
  certIssueDate: '2025-06-27',
  certExpiryDate: '2027-06-27',
  lastWorkConfirmationDate: '2025-12-20',
  allowedMethods: ['РД'],
  steelGroups: ['М01', 'М03', 'М03+М01'],
  naksCerts: [
    {
      weldingType: 'РД',
      certNumber: 'ТОР-5АЦ-I-13884',
      issueDate: '2025-06-27',
      expiryDate: '2027-06-27',
      isGazpromAttested: false,
      lastWorkConfirmationDate: '2025-12-20',
      opoGroups: [
        { group: 'НГДО', points: ['4'] },
        { group: 'ОХНВП', points: ['16'] },
        { group: 'СК', points: ['1', '3'] },
      ],
      steelGroups: ['М01', 'М03', 'М03+М01'],
      materialScopes: [
        { steelGroup: 'М01', minWallThicknessMm: 3.0, minDiameterMm: 28.5 },
        { steelGroup: 'М03', minWallThicknessMm: 5.0, minDiameterMm: 265.0 },
        { steelGroup: 'М03+М01' },
      ],
    },
    {
      weldingType: 'РД',
      certNumber: 'ТОР-5АЦ-I-13883',
      issueDate: '2025-06-27',
      expiryDate: '2027-06-27',
      isGazpromAttested: true,
      lastWorkConfirmationDate: '2025-12-20',
      opoGroups: [{ group: 'НГДО', points: ['3', '4'] }],
      steelGroups: ['1(М01)', '2(М03)', '2(М03)+1(М01)'],
      materialScopes: [
        { steelGroup: '1(М01)', minWallThicknessMm: 3.0, minDiameterMm: 28.5 },
        { steelGroup: '2(М03)', minWallThicknessMm: 10.0, minDiameterMm: 265.0 },
        { steelGroup: '2(М03)+1(М01)' },
      ],
      seamTypes: ['СШ', 'УШ'],
      detailTypes: ['Л+Т', 'Т'],
      jointRootTypes: ['ос (бп)', 'ос (сп)', 'дс (бз)', 'дс (зк)'],
      weldingPositions: ['В1', 'Г', 'Н1', 'Н2', 'Н45', 'П1', 'П2'],
      electrodeCoatingTypes: ['Б', 'А', 'Р', 'РА', 'РБ', 'РЦ'],
    },
  ],
};

describe('naksScopeUtils — канонизация групп сталей и разнородных соединений', () => {
  it('нормализует индексы ПАО «Газпром» (1(М01), 2(М03), 2(М03)+1(М01)) и латиницу M01', () => {
    expect(extractCanonicalSteelGroups('1(М01)')).toEqual(['М01']);
    expect(extractCanonicalSteelGroups('2(М03)')).toEqual(['М03']);
    expect(extractCanonicalSteelGroups('2(М03)+1(М01)')).toEqual(['М01', 'М03']);
    expect(canonicalizeSteelGroupKey('2(М03)+1(М01)')).toBe('М01+М03');
    expect(canonicalizeSteelGroupKey('M03+M01')).toBe('М01+М03');
  });

  it('строго проверяет совпадение групп стали без ложного допуска М01 на разнородный стык М03+М01', () => {
    expect(doesSteelGroupMatchAllowed('М03+М01', '2(М03)+1(М01)')).toBe(true);
    expect(doesSteelGroupMatchAllowed('М03+М01', 'М01+М03')).toBe(true);
    expect(doesSteelGroupMatchAllowed('М03+М01', 'М01')).toBe(false);
    expect(doesSteelGroupMatchAllowed('М03+М01', 'М03')).toBe(false);
    expect(doesSteelGroupMatchAllowed('М01', '1(М01)')).toBe(true);
    expect(doesSteelGroupMatchAllowed('М01', '2(М03)+1(М01)')).toBe(false);
  });

  it('определяет разнородную группу М01+М03 из марок двух свариваемых элементов (09Г2С + К60)', () => {
    expect(
      resolveJointSteelGroupKey({
        steelGroup: 'М01',
        elem1Material: '09Г2С',
        elem2Material: 'К60',
      })
    ).toBe('М01+М03');

    expect(
      resolveJointSteelGroupKey({
        elem1Material: '09Г2С',
        elem2Material: '17Г1С',
      })
    ).toBe('М01');
  });

  it('распознаёт требование аттестации ПАО «Газпром» по НТД', () => {
    expect(requiresGazpromAttestation('СТО Газпром 15-1.1-002-2023')).toBe(true);
    expect(requiresGazpromAttestation('ГОСТ 32569-2013')).toBe(false);
    expect(requiresGazpromAttestation(undefined)).toBe(false);
  });
});

describe('naksScopeUtils — подбор удостоверения и погрупповые открытые границы (сварщик ATCF)', () => {
  it('автоматически подбирает ТОР-5АЦ-I-13883 для СТО Газпром и ТОР-5АЦ-I-13884 для ГОСТ 32569', () => {
    const gazpromCert = selectBestWelderNaksCert(REAL_WELDER_ATCF, 'РД', {
      ntd: 'СТО Газпром 15-1.1-002-2023',
      steelGroup: 'М03',
      diameterMm: 325,
      wallThickness: 12,
      weldingDate: '2026-03-10',
    });
    expect(gazpromCert?.certNumber).toBe('ТОР-5АЦ-I-13883');

    const opoCert = selectBestWelderNaksCert(REAL_WELDER_ATCF, 'РД', {
      ntd: 'ГОСТ 32569-2013',
      steelGroup: 'М03',
      diameterMm: 325,
      wallThickness: 8,
      weldingDate: '2026-03-10',
    });
    expect(opoCert?.certNumber).toBe('ТОР-5АЦ-I-13884');
  });

  it('проверяет погрупповые пороги S для М03: S=8 мм проходит по ОПО (≥5), но НЕ проходит по Газпром (≥10)', () => {
    const opoCheck = validateWelderNaksAttestation(REAL_WELDER_ATCF, {
      weldingType: 'РД',
      ntd: 'ГОСТ 32569-2013',
      steelGroup: 'М03',
      diameterMm: 325,
      wallThickness: 8,
      weldingDate: '2026-03-10',
    });
    expect(opoCheck.matchedCert?.certNumber).toBe('ТОР-5АЦ-I-13884');
    expect(opoCheck.isValid).toBe(true);
    expect(opoCheck.isThicknessValid).toBe(true);
    expect(opoCheck.isDiameterValid).toBe(true);

    const gazpromCheck = validateWelderNaksAttestation(REAL_WELDER_ATCF, {
      weldingType: 'РД',
      ntd: 'СТО Газпром 15-1.1-002-2023',
      steelGroup: 'М03',
      diameterMm: 325,
      wallThickness: 8,
      weldingDate: '2026-03-10',
    });
    expect(gazpromCheck.matchedCert?.certNumber).toBe('ТОР-5АЦ-I-13883');
    expect(gazpromCheck.isValid).toBe(false);
    expect(gazpromCheck.isThicknessValid).toBe(false);
    expect(gazpromCheck.isDiameterValid).toBe(true);
  });

  it('поддерживает открытую верхнюю границу («от X и выше») и ловит выход ниже минимума', () => {
    // Большие Ø1420 / S40 проходят при открытом верхе
    const largePipeCheck = validateWelderNaksAttestation(REAL_WELDER_ATCF, {
      weldingType: 'РД',
      ntd: 'СТО Газпром 15-1.1-002-2023',
      steelGroup: 'М01',
      diameterMm: 1420,
      wallThickness: 40,
      weldingDate: '2026-03-10',
    });
    expect(largePipeCheck.isValid).toBe(true);

    // S=2.5 мм < 3.0 мм на М01 должно блокироваться даже при пустом maxWallThicknessMm
    const thinPipeCheck = validateWelderNaksAttestation(REAL_WELDER_ATCF, {
      weldingType: 'РД',
      ntd: 'ГОСТ 32569-2013',
      steelGroup: 'М01',
      diameterMm: 57,
      wallThickness: 2.5,
      weldingDate: '2026-03-10',
    });
    expect(thinPipeCheck.isThicknessValid).toBe(false);
    expect(thinPipeCheck.isDiameterValid).toBe(true);
    expect(thinPipeCheck.isValid).toBe(false);

    // Ø=159 мм < 265 мм на М03 должно блокироваться
    const smallM03Check = validateWelderNaksAttestation(REAL_WELDER_ATCF, {
      weldingType: 'РД',
      ntd: 'ГОСТ 32569-2013',
      steelGroup: 'М03',
      diameterMm: 159,
      wallThickness: 12,
      weldingDate: '2026-03-10',
    });
    expect(smallM03Check.isDiameterValid).toBe(false);
    expect(smallM03Check.isThicknessValid).toBe(true);
    expect(smallM03Check.isValid).toBe(false);
  });

  it('для разнородного стыка М03+М01 применяет пересечение границ М01 и М03 и не допускает сварщика только с М01', () => {
    // У ATCF для 2(М03)+1(М01) по Газпрому границы берутся как max(min): Ø≥265, S≥10
    const bounds = resolveCertBoundsForSteel(
      REAL_WELDER_ATCF.naksCerts![1],
      REAL_WELDER_ATCF,
      'М01+М03'
    );
    expect(bounds.minDiameterMm).toBe(265);
    expect(bounds.minWallThicknessMm).toBe(10);
    expect(bounds.maxDiameterMm).toBeUndefined();

    const validDissimilar = validateWelderNaksAttestation(REAL_WELDER_ATCF, {
      weldingType: 'РД',
      ntd: 'СТО Газпром 15-1.1-002-2023',
      elem1Material: '09Г2С',
      elem2Material: 'К60',
      diameterMm: 325,
      wallThickness: 12,
      weldingDate: '2026-03-10',
    });
    expect(validDissimilar.isValid).toBe(true);
    expect(validDissimilar.isSteelGroupValid).toBe(true);

    const invalidDissimilarDiameter = validateWelderNaksAttestation(REAL_WELDER_ATCF, {
      weldingType: 'РД',
      ntd: 'СТО Газпром 15-1.1-002-2023',
      elem1Material: '09Г2С',
      elem2Material: 'К60',
      diameterMm: 159,
      wallThickness: 12,
      weldingDate: '2026-03-10',
    });
    expect(invalidDissimilarDiameter.isDiameterValid).toBe(false);
    expect(invalidDissimilarDiameter.isValid).toBe(false);

    // Сварщик с допуском только на М01 не допускается к стыку 09Г2С + К60 (М01+М03)
    const m01OnlyWelder: WelderProfile = {
      id: 'w-m01',
      stamp: 'M01W',
      fullName: 'Иванов И.И.',
      crewForeman: '',
      certNumber: 'НАКС-001',
      allowedMethods: ['РД'],
      steelGroups: ['М01'],
      naksCerts: [
        {
          weldingType: 'РД',
          certNumber: 'НАКС-001',
          issueDate: '2025-01-01',
          expiryDate: '2027-01-01',
          steelGroups: ['М01'],
          materialScopes: [{ steelGroup: 'М01', minDiameterMm: 25, minWallThicknessMm: 3 }],
        },
      ],
    };
    const m01Fail = validateWelderNaksAttestation(m01OnlyWelder, {
      weldingType: 'РД',
      elem1Material: '09Г2С',
      elem2Material: 'К60',
      diameterMm: 325,
      wallThickness: 12,
      weldingDate: '2026-03-10',
    });
    expect(m01Fail.isSteelGroupValid).toBe(false);
    expect(m01Fail.isValid).toBe(false);
  });

  it('предупреждает о несоответствии контуру ПАО «Газпром», если у сварщика только ОПО-удостоверение', () => {
    const opoOnlyWelder: WelderProfile = {
      ...REAL_WELDER_ATCF,
      id: 'w-opo-only',
      naksCerts: [REAL_WELDER_ATCF.naksCerts![0]],
    };

    const check = validateWelderNaksAttestation(opoOnlyWelder, {
      weldingType: 'РД',
      ntd: 'СТО Газпром 15-1.1-002-2023',
      steelGroup: 'М01',
      diameterMm: 159,
      wallThickness: 6,
      weldingDate: '2026-03-10',
    });
    expect(check.isContourValid).toBe(false);
    expect(check.isValid).toBe(false);
    expect(check.warnings.some((w) => w.includes('ПАО «Газпром»'))).toBe(true);
  });
});

describe('naksScopeUtils — контроль подтверждения непрерывности работы каждые 6 месяцев', () => {
  it('корректно прибавляет 6 календарных месяцев с учётом конца месяца', () => {
    expect(addSixMonthsISO('2025-06-27')).toBe('2025-12-27');
    expect(addSixMonthsISO('2025-08-31')).toBe('2026-02-28');
    expect(addSixMonthsISO('2025-12-20')).toBe('2026-06-20');
  });

  it('выявляет просроченное 6-месячное подтверждение работы на дату сварки', () => {
    const ok = checkWorkConfirmationStatus('2025-12-20', '2025-06-27', '2026-03-10');
    expect(ok.status).toBe('valid');

    const expiring = checkWorkConfirmationStatus('2025-12-20', '2025-06-27', '2026-06-05');
    expect(expiring.status).toBe('expiring');

    const expired = checkWorkConfirmationStatus('2025-12-20', '2025-06-27', '2026-07-01');
    expect(expired.status).toBe('expired');

    const validation = validateWelderNaksAttestation(REAL_WELDER_ATCF, {
      weldingType: 'РД',
      ntd: 'СТО Газпром 15-1.1-002-2023',
      steelGroup: 'М01',
      diameterMm: 159,
      wallThickness: 6,
      weldingDate: '2026-07-01',
    });
    expect(validation.isWorkConfirmationValid).toBe(false);
    expect(validation.isValid).toBe(false);
    expect(validation.warnings.some((w) => w.includes('6-месячное'))).toBe(true);
  });
});

describe('naksScopeUtils — форматирование диапазонов и сводки области аттестации', () => {
  it('форматирует открытые и закрытые диапазоны, группы ОПО и автосводку', () => {
    expect(formatNumericBoundRange(3, undefined)).toBe('от 3 мм и выше');
    expect(formatNumericBoundRange(3, 20)).toBe('3–20 мм');
    expect(formatNumericBoundRange(undefined, 20)).toBe('до 20 мм');

    expect(formatOpoGroups(REAL_WELDER_ATCF.naksCerts![0].opoGroups)).toBe(
      'НГДО п. 4; ОХНВП п. 16; СК пп. 1, 3'
    );

    const summary = buildAttestationAreaSummary(REAL_WELDER_ATCF.naksCerts);
    expect(summary).toContain('ПАО «Газпром»');
    expect(summary).toContain('НГДО пп. 3, 4');
    expect(summary).toContain('Ø≥265');
    expect(summary).toContain('S≥10');
    expect(summary).toContain('СШ, УШ');
    expect(summary).toContain('В1, Г, Н1, Н2, Н45, П1, П2');
    expect(summary).toContain('покрытие Б, А, Р, РА, РБ, РЦ');
  });
});

describe('Шаг 2: виды швов, положения сварки, типы покрытий электродов и Реестр ПАО «Газпром»', () => {
  it('преобразует тип соединения в код шва НАКС и подсказывает тип покрытия по марке электрода', () => {
    expect(jointKindToSeamCode('Стыковое')).toBe('СШ');
    expect(jointKindToSeamCode('Угловое')).toBe('УШ');
    expect(normalizeElectrodeCoatingCode('b')).toBe('Б');
    expect(normalizeElectrodeCoatingCode('pц')).toBe('РЦ');

    expect(inferElectrodeCoatingFromBrand('УОНИ-13/55 Ø3.0')).toBe('Б');
    expect(inferElectrodeCoatingFromBrand('LB-52U Ø2.6')).toBe('Б');
    expect(inferElectrodeCoatingFromBrand('ОК 46.00 Ø3.0')).toBe('РЦ');
    expect(inferElectrodeCoatingFromBrand('Böhler FOX CEL Ø3.2')).toBe('Ц');
  });

  it('контролирует вид шва (СШ / УШ), положение сварки (В2 vs Н45) и тип покрытия электрода (Ц vs Б)', () => {
    // Для ATCF (13883): покрытие Б и положение Н45 допустимы
    const okCheck = validateWelderNaksAttestation(REAL_WELDER_ATCF, {
      weldingType: 'РД',
      ntd: 'СТО Газпром 15-1.1-002-2023',
      steelGroup: 'М01',
      diameterMm: 159,
      wallThickness: 6,
      weldingDate: '2026-03-10',
      jointKind: 'Стыковое',
      electrodeCoatingType: 'Б',
      weldingPosition: 'Н45',
    });
    expect(okCheck.isValid).toBe(true);
    expect(okCheck.isSeamTypeValid).toBe(true);
    expect(okCheck.isCoatingTypeValid).toBe(true);
    expect(okCheck.isPositionValid).toBe(true);

    // Целлюлозный электрод (Ц) и спуск В2 НЕ входят в удостоверение 13883
    const failCoatingAndPos = validateWelderNaksAttestation(REAL_WELDER_ATCF, {
      weldingType: 'РД',
      ntd: 'СТО Газпром 15-1.1-002-2023',
      steelGroup: 'М01',
      diameterMm: 159,
      wallThickness: 6,
      weldingDate: '2026-03-10',
      jointKind: 'Стыковое',
      electrodeCoatingType: 'Ц',
      weldingPosition: 'В2',
    });
    expect(failCoatingAndPos.isCoatingTypeValid).toBe(false);
    expect(failCoatingAndPos.isPositionValid).toBe(false);
    expect(failCoatingAndPos.isValid).toBe(false);

    // Сварщик с допуском только на СШ получает предупреждение на угловом шве (УШ)
    const buttOnlyWelder: WelderProfile = {
      ...REAL_WELDER_ATCF,
      id: 'w-butt-only',
      naksCerts: [
        {
          ...REAL_WELDER_ATCF.naksCerts![1],
          seamTypes: ['СШ'],
        },
      ],
    };
    const angularCheck = validateWelderNaksAttestation(buttOnlyWelder, {
      weldingType: 'РД',
      ntd: 'СТО Газпром 15-1.1-002-2023',
      steelGroup: 'М01',
      diameterMm: 159,
      wallThickness: 6,
      weldingDate: '2026-03-10',
      jointKind: 'Угловое',
    });
    expect(angularCheck.isSeamTypeValid).toBe(false);
    expect(angularCheck.isValid).toBe(false);
  });

  it('проверяет соответствие покрытия электрода и Реестр ПАО «Газпром» при комплексной валидации стыка', () => {
    const line: ProjectLineItem = {
      id: 'line-gp',
      uniqueLineId: 'GP-L1',
      lineNumber: 'L1',
      lineName: 'Газопровод',
      rdCode: 'РД-01',
      objectName: 'КС',
      product: 'Газ',
      testContour: 'К1',
      weldingNtd: 'СТО Газпром 15-1.1-002-2023',
      controlNtd: 'СТО Газпром 15-1.1-002-2023',
      qualityLevel: 'B',
      pipelineCategory: 'I',
      workingPressure: '7.5',
      workingTemperature: '20',
      rkPercent: 100,
      uzkPercent: 0,
      pvkPercent: 0,
      testDate: '',
    };

    const materials: WeldingMaterialCertificate[] = [
      {
        id: 'mat-gp-ok',
        brandAndDiameter: 'LB-52U Ø3.2',
        materialType: 'Электроды покрытые',
        weldingMethod: 'РД',
        batchNumber: 'П-01',
        certificateNumber: 'С-01',
        incomingControlAct: 'АВК-01',
        incomingControlDate: '2026-01-10',
        electrodeCoatingType: 'Б',
        isGazpromApproved: true,
        gazpromRegistryNumber: 'СГ-01234-2025',
        status: 'Допущен в производство',
      },
      {
        id: 'mat-no-gp-cel',
        brandAndDiameter: 'FOX CEL Ø3.2',
        materialType: 'Электроды покрытые',
        weldingMethod: 'РД',
        batchNumber: 'П-02',
        certificateNumber: 'С-02',
        incomingControlAct: 'АВК-02',
        incomingControlDate: '2026-01-10',
        electrodeCoatingType: 'Ц',
        isGazpromApproved: false,
        status: 'Допущен в производство',
      },
    ];

    const baseJoint: WeldJoint = {
      id: 'j-step2',
      jointNumber: '010',
      uniqueLineId: 'GP-L1',
      rdCode: 'РД-01',
      objectName: 'КС',
      contour: 'К1',
      lineNumber: 'L1',
      jointType: 'Монтажный',
      weldingType: 'РД',
      jointKind: 'Стыковое',
      diameterMm: 159,
      diameterInch: '6"',
      wallThickness: 6,
      lrv1Code: '',
      elem1Name: 'Труба',
      elem1Material: '09Г2С',
      elem1Ntd: 'ГОСТ 8732',
      lrv2Code: '',
      elem2Name: 'Труба',
      elem2Material: '09Г2С',
      elem2Ntd: 'ГОСТ 8732',
      welderStamp: 'ATCF',
      welderStampsList: ['ATCF'],
      weldingDate: '2026-03-10',
      weldingMaterials: 'FOX CEL Ø3.2',
      ambientTemp: '+5',
      responsiblePerson: 'Иванов И.И.',
      welderFullName: REAL_WELDER_ATCF.fullName,
      welderCertNumber: 'ТОР-5АЦ-I-13883',
      techCardNumber: '',
      vikDate: '',
      vikResult: 'Не проводился',
      vikInspector: '',
      ndtType: 'РК',
      ndtDate: '',
      ndtResult: 'Не проводился',
      ndtInspector: '',
      dupNdtType: 'Не требуется',
      dupNdtDate: '',
      dupNdtResult: 'Не проводился',
      dupNdtInspector: '',
      updatedAt: '2026-03-10T00:00:00Z',
      updatedBy: 'test',
    };

    const badRes = validateWeldJointComprehensive({
      joint: baseJoint,
      allJoints: [baseJoint],
      projectLineList: [line],
      lrvCatalog: [],
      welders: [REAL_WELDER_ATCF],
      techCards: [],
      weldingMaterials: materials,
    });
    expect(badRes.allIssues.some((i) => i.id === 'tech-mat-gazprom-registry')).toBe(true);
    expect(
      badRes.allIssues.some((i) => i.message.includes('Тип покрытия электрода «Ц»'))
    ).toBe(true);

    const goodJoint: WeldJoint = { ...baseJoint, weldingMaterials: 'LB-52U Ø3.2' };
    const goodRes = validateWeldJointComprehensive({
      joint: goodJoint,
      allJoints: [goodJoint],
      projectLineList: [line],
      lrvCatalog: [],
      welders: [REAL_WELDER_ATCF],
      techCards: [],
      weldingMaterials: materials,
    });
    expect(goodRes.allIssues.some((i) => i.id === 'tech-mat-gazprom-registry')).toBe(false);
    expect(
      goodRes.allIssues.some((i) => i.message.includes('Тип покрытия электрода'))
    ).toBe(false);
  });
});

describe('Шаг 3: реквизиты бланка НАКС (дата рождения, разряд, протокол, АЦ, ссылка реестра)', () => {
  it('валидирует и санитизирует ссылку проверки в реестре НАКС и форматирует дату ДД.ММ.ГГГГ', () => {
    expect(sanitizeSafeHttpUrl('https://naks.ru/assp/reestrperson/13883')).toBe(
      'https://naks.ru/assp/reestrperson/13883'
    );
    expect(sanitizeSafeHttpUrl('http://naks.ru/check')).toBe('http://naks.ru/check');
    expect(sanitizeSafeHttpUrl('javascript:alert(1)')).toBeUndefined();
    expect(sanitizeSafeHttpUrl('data:text/html,<script>alert(1)</script>')).toBeUndefined();
    expect(sanitizeSafeHttpUrl('not-a-url')).toBeUndefined();

    expect(isValidHttpUrlInput('')).toBe(true);
    expect(isValidHttpUrlInput('https://naks.ru/assp/reestrperson/13883')).toBe(true);
    expect(isValidHttpUrlInput('javascript:void(0)')).toBe(false);

    expect(formatDateDDMMYYYY('1988-05-14')).toBe('14.05.1988');
    expect(formatDateDDMMYYYY('')).toBe('');
  });

  it('сохраняет реквизиты бланка НАКС при нормализации и маппинге клиент ↔ сервер', () => {
    const enriched: WelderProfile = {
      ...REAL_WELDER_ATCF,
      birthDate: '1988-05-14',
      qualificationGrade: '5 разряд',
      naksCerts: [
        {
          ...REAL_WELDER_ATCF.naksCerts![1],
          protocolNumber: 'ТОР-5АЦ-I-13883',
          protocolDate: '2025-06-25',
          attestationCenter: 'ООО «АЦ-ТОР», ТОР-5АЦ',
          naksCheckUrl: 'https://naks.ru/assp/reestrperson/13883',
        },
      ],
    };

    const normalized = normalizeWelderProfile(enriched);
    expect(normalized.birthDate).toBe('1988-05-14');
    expect(normalized.qualificationGrade).toBe('5 разряд');
    expect(normalized.naksCerts?.[0].protocolNumber).toBe('ТОР-5АЦ-I-13883');
    expect(normalized.naksCerts?.[0].attestationCenter).toBe('ООО «АЦ-ТОР», ТОР-5АЦ');

    const payload = mapWelderToPayload(normalized, false);
    expect(payload.birth_date).toBe('1988-05-14');
    expect(payload.qualification_grade).toBe('5 разряд');
    const certPayload = (payload.naks_certs as Array<Record<string, unknown>>)[0];
    expect(certPayload.protocol_number).toBe('ТОР-5АЦ-I-13883');
    expect(certPayload.protocol_date).toBe('2025-06-25');
    expect(certPayload.attestation_center).toBe('ООО «АЦ-ТОР», ТОР-5АЦ');
    expect(certPayload.naks_check_url).toBe('https://naks.ru/assp/reestrperson/13883');

    const roundTrip = mapWelderDto({
      id: 'w-uuid-1',
      version: 2,
      ...payload,
    });
    expect(roundTrip.birthDate).toBe('1988-05-14');
    expect(roundTrip.qualificationGrade).toBe('5 разряд');
    expect(roundTrip.naksCerts?.[0].protocolNumber).toBe('ТОР-5АЦ-I-13883');
    expect(roundTrip.naksCerts?.[0].protocolDate).toBe('2025-06-25');
    expect(roundTrip.naksCerts?.[0].attestationCenter).toBe('ООО «АЦ-ТОР», ТОР-5АЦ');
    expect(roundTrip.naksCerts?.[0].naksCheckUrl).toBe(
      'https://naks.ru/assp/reestrperson/13883'
    );
  });
});

describe('Шаг 4: многоколоночная область аттестации НАКС и СК/арматура (ТОР-5АЦ-I-12642)', () => {
  it('распознаёт К48 как М01 и А500С как М07, а также корректно сводит трубную и арматурную колонки', () => {
    expect(inferSteelGroupFromGrade('К48')).toBe('М01');
    expect(inferSteelGroupFromGrade('А500С')).toBe('М07');

    const rawCert = syncCertFlatFieldsFromScopeColumns(
      {
        weldingType: 'РД',
        certNumber: 'ТОР-5АЦ-I-12642',
        issueDate: '2024-11-10',
        expiryDate: '2026-11-10',
        opoGroups: [
          { group: 'НГДО', points: ['4'] },
          { group: 'ОХНВП', points: ['16'] },
          { group: 'СК', points: ['1', '2', '3'] },
        ],
        protocolNumber: 'ТОР-5АЦ-I-22889',
        protocolDate: '2024-11-10',
        protocolKind: 'Периодическая',
        attestationPlace: 'ТОР-5АЦ, 8АП',
        specialPrepCert: 'ТОР-1ЦСП-I-22889 от 04.11.2024 г.',
        attestationCenter: 'ООО АЦ «НАКС-Хабаровск»',
        attestationComplianceNumber: 'АС-САСв-133',
        attestationComplianceExpiryDate: '2026-10-11',
      },
      [
        {
          label: 'Трубы и листы',
          weldingType: 'РД',
          detailTypes: ['Л+Т', 'Т', 'Л'],
          seamTypes: ['СШ', 'УШ'],
          steelGroups: ['М01'],
          electrodeCoatingTypes: ['Б', 'А', 'Р', 'РА', 'РБ', 'РЦ'],
          minWallThicknessMm: 3.0,
          maxWallThicknessMm: 24.0,
          minDiameterMm: 28.5,
          isRebarDiameter: false,
          weldingPositions: ['В1', 'Г', 'Н1', 'Н2', 'Н45', 'П1', 'П2'],
          jointRootTypes: ['ос (бп)', 'ос (сп)', 'дс (бз)', 'дс (зк)'],
        },
        {
          label: 'Арматура и СК',
          weldingType: 'РД',
          detailTypes: ['Л+С', 'С'],
          seamTypes: ['СШ', 'УШ'],
          steelGroups: ['М07', 'М01+М07'],
          weldingMaterialsText: 'Сварочные материалы для групп 1(М01), (М07)',
          minWallThicknessMm: 4.0,
          minDiameterMm: 8.0,
          maxDiameterMm: 40.0,
          isRebarDiameter: true,
          weldingPositions: ['В1', 'Г', 'Н1', 'Н2', 'П1', 'П2'],
          jointRootTypes: ['ос', 'дс'],
          rodAxisPositions: ['В', 'Г'],
          rebarJointTypes: ['С21-Рн', 'С23-Рэ', 'Н1-Рш', 'К3-Рп', 'Т12-Рз'],
        },
      ]
    );

    // Стержневой Ø 8..40 не должен занижать трубный порог Ø >= 28.5 в сводной аттестации
    const derived = deriveWelderAttestationFromCerts([rawCert]);
    expect(derived.allowedMethods).toEqual(['РД']);
    expect(derived.steelGroups).toEqual(['М01', 'М07', 'М01+М07']);
    expect(derived.minDiameterMm).toBe(28.5);
    expect(derived.maxDiameterMm).toBeUndefined();
    expect(derived.minWallThicknessMm).toBe(3.0);
    expect(derived.maxWallThicknessMm).toBeUndefined();

    // Проверка допусков по группам сталей в колонках
    const m01Bounds = resolveCertBoundsForSteel(rawCert, undefined, 'М01');
    expect(m01Bounds.minDiameterMm).toBe(28.5);
    expect(m01Bounds.maxDiameterMm).toBeUndefined();
    expect(m01Bounds.minWallThicknessMm).toBe(3.0);
    expect(m01Bounds.maxWallThicknessMm).toBe(24.0);

    const m07Bounds = resolveCertBoundsForSteel(rawCert, undefined, 'М07');
    expect(m07Bounds.minDiameterMm).toBe(8.0);
    expect(m07Bounds.maxDiameterMm).toBe(40.0);
    expect(m07Bounds.minWallThicknessMm).toBe(4.0);
    expect(m07Bounds.maxWallThicknessMm).toBeUndefined();

    const comboBounds = resolveCertBoundsForSteel(rawCert, undefined, 'М01+М07');
    expect(comboBounds.minDiameterMm).toBe(8.0);
    expect(comboBounds.maxDiameterMm).toBe(40.0);

    // Проверка нормализации и маппинга scopeColumns клиент <-> сервер
    const profile: WelderProfile = normalizeWelderProfile({
      stamp: '8S4R',
      fullName: 'Аршевский Сергей Владимирович',
      birthDate: '1972-09-23',
      qualificationGrade: '5 разряд',
      weldingExperience: 'с 2017 года, 7 лет',
      certNumber: 'ТОР-5АЦ-I-12642',
      allowedMethods: ['РД'],
      steelGroups: ['М01', 'М07', 'М01+М07'],
      naksCerts: [rawCert],
      crewForeman: '',
    });

    const payload = mapWelderToPayload(profile, false);
    const roundTrip = mapWelderDto({ id: 'w-8s4r', version: 1, ...payload });
    expect(roundTrip.naksCerts?.[0].scopeColumns).toHaveLength(2);
    expect(roundTrip.naksCerts?.[0].scopeColumns?.[1].rebarJointTypes).toContain('С21-Рн');
    expect(roundTrip.naksCerts?.[0].protocolKind).toBe('Периодическая');
    expect(roundTrip.naksCerts?.[0].attestationComplianceNumber).toBe('АС-САСв-133');
    expect(roundTrip.naksCerts?.[0].specialPrepCert).toBe('ТОР-1ЦСП-I-22889 от 04.11.2024 г.');
  });
});

