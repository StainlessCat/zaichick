import { describe, expect, it } from 'vitest';
import type { TechCardItem, WelderProfile, WeldJoint } from '../types/welding';
import { findMatchingTechCard } from './pipe/weldingNorms';
import { validatePreheatTemperature } from './pipe/pipeGeometry';
import {
  countActualJointWelders,
  evaluateJointTechCardCompliance,
  validateTechCardScanFileClient,
} from './techCardCompliance';

const baseCard: TechCardItem = {
  id: '11111111-1111-4111-8111-111111111111',
  number: 'ЛГСС-РД-9478',
  documentCode: 'ЛГСС-РД-9478',
  revision: '002',
  title: 'Сварка Т+СДТ и СДТ+СДТ Ø159×6-8 К42–К54',
  weldingType: 'РД',
  jointKind: 'Стыковое',
  elementCombination: 'Труба+СДТ',
  elementCombinations: ['Труба+СДТ', 'СДТ+СДТ'],
  steelGroup: 'М01 · 09Г2С',
  steelStrengthClass: 'К42–К54',
  maxCarbonEquivalent: 0.43,
  minDiameterMm: 159,
  maxDiameterMm: 159,
  minWallThicknessMm: 6,
  maxWallThicknessMm: 8,
  maxJoinedWallThicknessMm: 12,
  ntd: 'СТО Газпром 15-1.1-002-2023',
  recommendedMaterials: 'УОНИ-13/55 Ø3.0',
  isSpecialProcess: true,
  approvalStatus: 'Утверждена',
  requiredOpoGroups: [{ group: 'НГДО', points: ['3'] }],
  requiredSupervisorLevel: 'II–III уровень НАКС',
  thermalWeatherRegime: {
    interpassMinTempC: 50,
    interpassMaxTempC: 250,
    windShelterThresholdMs: 10,
    shelterOnPrecipitation: true,
    extremeColdThresholdC: -30,
    insulationBeltRequired: true,
    insulationCoolToAmbientDeltaC: 20,
  },
  interruptionPolicy: {
    mode: 'continuous_only',
    notes: 'Запрет перерыва сварки для Т+СДТ',
  },
  preheatRules: [
    {
      ambientMinC: -50,
      ambientMaxC: 50,
      minPreheatTempC: 50,
      maxPreheatTempC: 80,
      conditionLabel: 'При любой T возд.: +50…+80 °C',
    },
  ],
};

const sampleJoint: Pick<
  WeldJoint,
  | 'techCardNumber'
  | 'weldingType'
  | 'jointKind'
  | 'diameterMm'
  | 'wallThickness'
  | 'elem1Name'
  | 'elem2Name'
  | 'elem1WallThickness'
  | 'elem2WallThickness'
  | 'ambientTemp'
  | 'preheatTemp'
  | 'weldingDate'
  | 'welderStamp'
  | 'welderStampsList'
> = {
  techCardNumber: 'ЛГСС-РД-9478',
  weldingType: 'РД',
  jointKind: 'Стыковое',
  diameterMm: 159,
  wallThickness: 8,
  elem1Name: 'Труба 159×8',
  elem2Name: 'Отвод 90° 159×12',
  elem1WallThickness: 8,
  elem2WallThickness: 12,
  ambientTemp: '-15',
  preheatTemp: '65',
  weldingDate: '2026-02-10',
  welderStamp: 'А142',
  welderStampsList: ['А142'],
};

const welderWithNaks: WelderProfile = {
  stamp: 'А142',
  fullName: 'Иванов Иван Иванович',
  certNumber: 'АЦ-100',
  certExpiryDate: '2027-01-01',
  allowedMethods: ['РД'],
  crewForeman: 'Петров П.П.',
  naksCerts: [
    {
      certNumber: 'АЦ-100',
      weldingType: 'РД',
      expiryDate: '2027-01-01',
      opoGroups: [{ group: 'НГДО', points: ['3', '4'] }],
    },
  ],
};

describe('Tech Card extended auto-matching, preheat corridors, and compliance', () => {
  it('matches multi-combination Tech Card and ranks asymmetric wall thickness Sn max accurately', () => {
    const matched = findMatchingTechCard([baseCard], {
      diameterMm: 159,
      wallThicknessMm: 8,
      wallThickness2Mm: 12,
      jointKind: 'Стыковое',
      elementCombination: 'СДТ+СДТ',
      weldingType: 'РД',
    });
    expect(matched?.number).toBe('ЛГСС-РД-9478');

    const thickerSnCard: TechCardItem = {
      ...baseCard,
      id: '44444444-4444-4444-8444-444444444444',
      number: 'ЛГСС-РД-9478-SN16',
      maxJoinedWallThicknessMm: 16,
    };
    const matchedThick = findMatchingTechCard([baseCard, thickerSnCard], {
      diameterMm: 159,
      wallThicknessMm: 8,
      wallThickness2Mm: 14,
      jointKind: 'Стыковое',
      elementCombination: 'Труба+СДТ',
      weldingType: 'РД',
    });
    expect(matchedThick?.number).toBe('ЛГСС-РД-9478-SN16');

    const overSnCompliance = evaluateJointTechCardCompliance({
      joint: { ...sampleJoint, elem1WallThickness: 8, elem2WallThickness: 14 },
      techCard: baseCard,
      welders: [welderWithNaks],
    });
    expect(overSnCompliance.warnings.some((w) => w.code === 'wall_thickness')).toBe(true);
  });

  it('prefers Утверждена Tech Card over Черновик and Архив', () => {
    const draftCard: TechCardItem = {
      ...baseCard,
      id: '22222222-2222-4222-8222-222222222222',
      number: 'ТК-ЧЕРНОВИК',
      approvalStatus: 'Черновик',
    };
    const archivedCard: TechCardItem = {
      ...baseCard,
      id: '33333333-3333-4333-8333-333333333333',
      number: 'ТК-АРХИВ',
      approvalStatus: 'Архив',
    };

    const matched = findMatchingTechCard([archivedCard, draftCard, baseCard], {
      diameterMm: 159,
      wallThicknessMm: 7,
      wallThickness2Mm: 10,
      jointKind: 'Стыковое',
      elementCombination: 'Труба+СДТ',
      weldingType: 'РД',
    });
    expect(matched?.number).toBe('ЛГСС-РД-9478');
  });

  it('rejects archived cards, wall-thickness mismatches, elementCombination mismatches, and steel-group mismatches in findMatchingTechCard', () => {
    const archivedOnly: TechCardItem = {
      ...baseCard,
      id: '33333333-3333-4333-8333-333333333333',
      number: 'ТК-АРХИВ',
      approvalStatus: 'Архив',
    };
    expect(
      findMatchingTechCard([archivedOnly], {
        diameterMm: 159,
        wallThicknessMm: 7,
        jointKind: 'Стыковое',
        elementCombination: 'Труба+СДТ',
        weldingType: 'РД',
      })
    ).toBeNull();

    // Wall thickness out of range (S1=16 > maxWall=8 and > Sn max=12)
    expect(
      findMatchingTechCard([baseCard], {
        diameterMm: 159,
        wallThicknessMm: 16,
        wallThickness2Mm: 16,
        jointKind: 'Стыковое',
        elementCombination: 'Труба+СДТ',
        weldingType: 'РД',
      })
    ).toBeNull();

    // Wrong element combination (baseCard only supports Труба+СДТ and СДТ+СДТ)
    expect(
      findMatchingTechCard([baseCard], {
        diameterMm: 159,
        wallThicknessMm: 7,
        jointKind: 'Стыковое',
        elementCombination: 'Труба+Труба',
        weldingType: 'РД',
      })
    ).toBeNull();

    // Steel mismatch (stainless M11 vs carbon M01)
    expect(
      findMatchingTechCard([baseCard], {
        diameterMm: 159,
        wallThicknessMm: 7,
        jointKind: 'Стыковое',
        elementCombination: 'Труба+СДТ',
        weldingType: 'РД',
        steelGrade: '12Х18Н10Т',
        steelGrade2: '12Х18Н10Т',
      })
    ).toBeNull();
  });

  it('validates preheat corridor min and max bounds', () => {
    const ok = validatePreheatTemperature('+65', '-10', baseCard);
    expect(ok.isValid).toBe(true);
    expect(ok.requiredMinC).toBe(50);
    expect(ok.requiredMaxC).toBe(80);
    expect(Boolean(ok.isOverheated)).toBe(false);

    const under = validatePreheatTemperature('+35', '-10', baseCard);
    expect(under.isValid).toBe(false);
    expect(Boolean(under.isOverheated)).toBe(false);

    const over = validatePreheatTemperature('+120', '-10', baseCard);
    expect(over.isValid).toBe(false);
    expect(over.isOverheated).toBe(true);
  });

  it('returns zero warnings for compliant joint and populates regime reminders', () => {
    const res = evaluateJointTechCardCompliance({
      joint: sampleJoint,
      techCard: baseCard,
      welders: [welderWithNaks],
    });
    expect(res.warnings).toHaveLength(0);
    expect(res.isExtremeColdTriggered).toBe(false);
    expect(res.reminders.some((r) => r.id === 'rem-interruption')).toBe(true);
    expect(res.reminders.some((r) => r.id === 'rem-interpass')).toBe(true);
    expect(res.reminders.some((r) => r.id === 'rem-insulation')).toBe(true);
  });

  it('triggers non-blocking warnings for extreme cold <= -30 °C, missing OPO NAKS, and draft card', () => {
    const welderWithoutOpo: WelderProfile = {
      ...welderWithNaks,
      stamp: 'К089',
      naksCerts: [
        {
          certNumber: 'АЦ-200',
          weldingType: 'РД',
          expiryDate: '2027-01-01',
          opoGroups: [{ group: 'СК', points: ['1'] }],
        },
      ],
    };

    const res = evaluateJointTechCardCompliance({
      joint: {
        ...sampleJoint,
        ambientTemp: '-34',
        preheatTemp: '110',
        welderStamp: 'К089',
        welderStampsList: ['К089'],
      },
      techCard: { ...baseCard, approvalStatus: 'Черновик' },
      welders: [welderWithoutOpo],
    });

    const codes = res.warnings.map((w) => w.code);
    expect(res.isExtremeColdTriggered).toBe(true);
    expect(codes).toContain('approval_status');
    expect(codes).toContain('preheat_corridor');
    expect(codes).toContain('extreme_cold');
    expect(codes).toContain('opo_naks');
  });

  it('validates PDF/image scan file size up to 25 MB and rejects unsupported extensions', () => {
    const okPdf = new File([new Uint8Array(1024)], 'otk-9477.pdf', {
      type: 'application/pdf',
    });
    expect(validateTechCardScanFileClient(okPdf)).toBeNull();

    const badExt = new File([new Uint8Array(64)], 'script.exe', {
      type: 'application/octet-stream',
    });
    expect(validateTechCardScanFileClient(badExt)).not.toBeNull();
  });

  it('counts distinct welders including brigade expansion without double-counting Cyrillic/Latin homoglyphs', () => {
    const brigade: WelderProfile = {
      id: 'w-br',
      stamp: 'БР-01',
      isBrigade: true,
      brigadeMembers: ['А142', 'К089'],
      fullName: 'Бригада 1',
      certNumber: 'АЦ-100',
      allowedMethods: ['РД'],
      crewForeman: 'Мастер',
    };

    // Single welder with duplicate Latin/Cyrillic stamp
    expect(
      countActualJointWelders(
        { welderStamp: 'А142', welderStampsList: ['A142'] },
        [welderWithNaks, brigade]
      ).count
    ).toBe(1);

    // Two distinct personal welders
    expect(
      countActualJointWelders(
        { welderStamp: 'А142, К089', welderStampsList: ['А142', 'К089'] },
        [welderWithNaks, brigade]
      ).count
    ).toBe(2);

    // Brigade expands to 2 members; overlapping personal stamp is not double-counted
    expect(
      countActualJointWelders(
        { welderStamp: 'БР-01', brigadeStamp: 'БР-01', welderStampsList: ['А142'] },
        [welderWithNaks, brigade]
      ).count
    ).toBe(2);
  });

  it('checks minWeldersCount after welding starts and emits layer/min-welder reminders', () => {
    const twoWelderCard: TechCardItem = {
      ...baseCard,
      minWeldersCount: 2,
      rootPassMaterials: 'Св-08Г2С Ø2.0',
      fillPassMaterials: 'УОНИ-13/55 Ø3.0',
      capPassMaterials: 'УОНИ-13/55 Ø4.0',
    };

    // Unwelded joint without stamps does not trigger min_welders warning yet
    const preWeld = evaluateJointTechCardCompliance({
      joint: {
        ...sampleJoint,
        weldingDate: '',
        welderStamp: '',
        welderStampsList: [],
      },
      techCard: twoWelderCard,
      welders: [welderWithNaks],
    });
    expect(preWeld.warnings.some((w) => w.code === 'min_welders')).toBe(false);
    expect(preWeld.reminders.some((r) => r.id === 'rem-min-welders')).toBe(true);
    expect(preWeld.reminders.some((r) => r.id === 'rem-layer-materials')).toBe(true);

    // Welded with 1 welder -> emits min_welders warning
    const oneWelder = evaluateJointTechCardCompliance({
      joint: sampleJoint,
      techCard: twoWelderCard,
      welders: [welderWithNaks],
    });
    expect(oneWelder.warnings.some((w) => w.code === 'min_welders')).toBe(true);

    // Welded with 2 welders -> clears min_welders warning
    const twoWelders = evaluateJointTechCardCompliance({
      joint: {
        ...sampleJoint,
        welderStamp: 'А142, К089',
        welderStampsList: ['А142', 'К089'],
      },
      techCard: twoWelderCard,
      welders: [welderWithNaks],
    });
    expect(twoWelders.warnings.some((w) => w.code === 'min_welders')).toBe(false);
  });

  it('matches open lower ambient preheat rule ("ниже -30") and emits electrode diameter reminder', () => {
    const openLowerCard: TechCardItem = {
      ...baseCard,
      minElectrodeDiameterMm: 2.5,
      maxElectrodeDiameterMm: 4.0,
      preheatRules: [
        {
          ambientMinC: null,
          ambientMaxC: -30,
          minPreheatTempC: 150,
          maxPreheatTempC: 200,
          conditionLabel: 'При T возд. ниже -30 °C: подогрев +150…+200 °C',
        },
        {
          ambientMinC: -29.9,
          ambientMaxC: 50,
          minPreheatTempC: 60,
          maxPreheatTempC: 100,
          conditionLabel: 'При T возд. от -29.9 °C до +50 °C: подогрев +60…+100 °C',
        },
      ],
    };

    const coldRes = validatePreheatTemperature('170', '-38', openLowerCard);
    expect(coldRes.isValid).toBe(true);
    expect(coldRes.requiredMinC).toBe(150);

    const coldUnder = validatePreheatTemperature('100', '-38', openLowerCard);
    expect(coldUnder.isValid).toBe(false);

    const complianceRes = evaluateJointTechCardCompliance({
      joint: sampleJoint,
      techCard: openLowerCard,
      welders: [welderWithNaks],
    });
    const electrodeRem = complianceRes.reminders.find(
      (r) => r.id === 'rem-electrode-diameter'
    );
    expect(electrodeRem?.value).toContain('2.5–4 мм');
  });
});
