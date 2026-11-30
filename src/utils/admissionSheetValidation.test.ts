import { describe, expect, it } from 'vitest';
import {
  selectBestAdmissionSheet,
  toAdmissionElementComboCode,
  validateWelderAdmissionSheetScope,
} from './admissionSheetValidation';
import { validateWeldJointComprehensive } from './integrity/jointValidation';
import {
  TechCardItem,
  WelderAdmissionSheet,
  WelderProfile,
  WeldingMaterialCertificate,
  WeldJoint,
} from '../types/welding';

const SHEET_A11: WelderAdmissionSheet = {
  id: 'dl-a11',
  number: 'А-11',
  date: '2026-08-30',
  objectName: 'КС-9 «Дальнереченская»',
  naksCertNumber: 'ЦР-8АЦ-I-02387',
  weldingType: 'РД',
  kssStamps: 'ДС-13; ДС-14',
  kssMaterialGrade: '2 (М03), К60',
  kssDiameterMm: 1020,
  kssWallThicknessMm: 21,
  controlResults: [
    {
      kssStamp: 'ДС-13',
      vikResult: 'удовлетворительно',
      rkResult: 'удовлетворительно',
      uzkResult: 'удовлетворительно',
    },
  ],
  scopeWeldingType: 'РД',
  scopeElementCombinations: ['Т+Т', 'Т+СДТ', 'СДТ+СДТ', 'Т+ЗРА'],
  scopeSeamTypes: ['СШ'],
  scopeWeldLayers: ['К', 'П', 'Зп', 'О'],
  scopeSteelGroups: ['1(М01)', '2(М03)', '1(М01)+2(М03)'],
  scopeElectrodeCoatings: ['Б'],
  scopeMinWallThicknessMm: 10,
  scopeMinDiameterMm: 510,
  scopePositions: ['В1', 'Н1'],
  scopeJointRootTypes: ['ос (бп)', 'ос (сп)', 'дс (зк)'],
  maxWallThicknessRatio: 2.0,
  requireInnerRootBackweldDn1000: true,
};

const SHEET_A05_SMALL: WelderAdmissionSheet = {
  id: 'dl-a05',
  number: 'А-05',
  date: '2026-03-10',
  objectName: 'КС-9 «Дальнереченская»',
  naksCertNumber: 'ЦР-8АЦ-I-02387',
  weldingType: 'РД',
  kssDiameterMm: 219,
  kssWallThicknessMm: 8,
  controlResults: [],
  scopeWeldingType: 'РД',
  scopeElementCombinations: ['Т+Т', 'Т+СДТ'],
  scopeSeamTypes: ['СШ'],
  scopeSteelGroups: ['1(М01)'],
  scopeElectrodeCoatings: ['Б'],
  scopeMinWallThicknessMm: 4,
  scopeMaxWallThicknessMm: 16,
  scopeMinDiameterMm: 109.5,
  scopePositions: ['В1', 'Г', 'Н1', 'Н45'],
  maxWallThicknessRatio: 2.0,
  requireInnerRootBackweldDn1000: true,
};

const WELDER_EXN6: WelderProfile = {
  id: 'w-exn6',
  stamp: 'EXN6',
  fullName: 'Хазратов Н.И.',
  certNumber: 'ЦР-8АЦ-I-02387',
  certIssueDate: '2025-01-15',
  certExpiryDate: '2027-01-15',
  allowedMethods: ['РД'],
  steelGroups: ['М01', 'М03'],
  crewForeman: 'Петров П.П.',
  admissionSheetNumber: 'А-11',
  admissionSheetDate: '2026-08-30',
  admissionSheets: [SHEET_A11],
};

function makeBaseJoint(overrides: Partial<WeldJoint> = {}): WeldJoint {
  return {
    id: 'j-1',
    objectName: 'КС-9 «Дальнереченская»',
    rdCode: 'РД-01',
    lineNumber: 'Л-100',
    uniqueLineId: 'РД-01__Л-100',
    contour: 'К-1',
    jointNumber: '010',
    diameterMm: 1020,
    diameterInch: '40"',
    wallThickness: 21,
    elem1Name: 'Труба 1020x21',
    elem1Material: 'К60',
    elem1Ntd: 'ТУ 1381-003',
    elem1DiameterMm: 1020,
    elem1WallThickness: 21,
    elem1FactoryNumber: 'Т-001',
    elem1Length: '11.5',
    lrv1Code: '',
    elem2Name: 'Отвод 90° 1020x21',
    elem2Material: 'К60',
    elem2Ntd: 'ТУ 1469-001',
    elem2DiameterMm: 1020,
    elem2WallThickness: 21,
    elem2FactoryNumber: 'О-001',
    elem2Length: '1.5',
    lrv2Code: '',
    weldingDate: '2026-09-05',
    welderStamp: 'EXN6',
    welderStampsList: ['EXN6'],
    welderFullName: 'Хазратов Н.И.',
    welderCertNumber: 'ЦР-8АЦ-I-02387',
    weldingType: 'РД',
    techCardNumber: 'ТК-1020',
    weldingMaterials: 'Ligans SG 52 TP Ø3.2',
    ambientTemp: '+15',
    preheatTemp: '120',
    responsiblePerson: 'Петров П.П.',
    jointType: 'Монтажный',
    jointKind: 'Стыковое',
    gostJointType: 'С17',
    weldingPosition: 'В1',
    vikResult: 'Годен',
    vikDate: '2026-09-06',
    vikInspector: 'Сидоров С.С.',
    ndtType: 'РК+УЗК',
    ndtResult: 'Годен',
    ndtDate: '2026-09-07',
    ndtInspector: 'Сидоров С.С.',
    dupNdtType: 'Не требуется',
    dupNdtDate: '',
    dupNdtResult: 'Не проводился',
    dupNdtInspector: '',
    updatedAt: '2026-09-07T00:00:00Z',
    updatedBy: 'test',
    ...overrides,
  };
}

describe('admissionSheetValidation — Этап 2: валидация стыков по Допускному листу КСС', () => {
  it('classifies element pairs into canonical Admission Sheet codes', () => {
    expect(toAdmissionElementComboCode('Труба 1020x21', 'Труба 1020x21')).toBe('Т+Т');
    expect(toAdmissionElementComboCode('Труба 1020x21', 'Отвод 90°')).toBe('Т+СДТ');
    expect(toAdmissionElementComboCode('Отвод 90°', 'Тройник 1020')).toBe('СДТ+СДТ');
    expect(toAdmissionElementComboCode('Труба 1020x21', 'Кран шаровой DN1000')).toBe('Т+ЗРА');
    expect(toAdmissionElementComboCode('Отвод 90°', 'Кран шаровой DN1000')).toBe('СДТ+ЗРА');
    expect(toAdmissionElementComboCode('', 'Труба 1020x21')).toBeNull();
  });

  it('passes completely for a matching Gazprom Ø1020×21 К60 РД В1 joint (including dissimilar К60+09Г2С and position С)', () => {
    const ok1 = validateWelderAdmissionSheetScope(WELDER_EXN6, {
      weldingType: 'РД',
      weldingDate: '2026-09-05',
      objectName: 'КС-9 «Дальнереченская»',
      diameterMm: 1020,
      wallThickness: 21,
      elem1WallThickness: 21,
      elem2WallThickness: 21,
      elem1Material: 'К60',
      elem2Material: '09Г2С',
      elem1Name: 'Труба 1020x21',
      elem2Name: 'Отвод 90°',
      jointKind: 'Стыковое',
      weldingPosition: 'С',
      electrodeCoatingType: 'Б',
    });

    expect(ok1.hasStructuredSheets).toBe(true);
    expect(ok1.matchedSheet?.number).toBe('А-11');
    expect(ok1.errors).toHaveLength(0);
    expect(ok1.warnings).toHaveLength(0);
    expect(ok1.needsInnerRootBackweldDn1000).toBe(false);
  });

  it('flags narrower Admission Sheet scope violations (Ø < 510, S < 10, position Г, seam УШ, elements СДТ+ЗРА, steel М11, coating Ц, method РАД)', () => {
    const res = validateWelderAdmissionSheetScope(WELDER_EXN6, {
      weldingType: 'РАД',
      weldingDate: '2026-09-05',
      diameterMm: 325,
      wallThickness: 8,
      elem1WallThickness: 8,
      elem2WallThickness: 8,
      elem1Material: '12Х18Н10Т',
      elem2Material: '12Х18Н10Т',
      elem1Name: 'Отвод 90°',
      elem2Name: 'Кран шаровой',
      jointKind: 'Угловое',
      weldingPosition: 'Г',
      electrodeCoatingType: 'Ц',
    });

    expect(res.isMethodValid).toBe(false);
    expect(res.isDiameterValid).toBe(false);
    expect(res.isThicknessValid).toBe(false);
    expect(res.isSteelGroupValid).toBe(false);
    expect(res.isPositionValid).toBe(false);
    expect(res.isSeamTypeValid).toBe(false);
    expect(res.isElementCombinationValid).toBe(false);
    expect(res.isCoatingValid).toBe(false);
    expect(res.warnings.map((w) => w.code)).toEqual(
      expect.arrayContaining([
        'method',
        'diameter',
        'thickness',
        'steel',
        'position',
        'seam',
        'elements',
        'coating',
      ])
    );
  });

  it('blocks saving as chronology error when weldingDate precedes Admission Sheet date', () => {
    const res = validateWelderAdmissionSheetScope(WELDER_EXN6, {
      weldingType: 'РД',
      weldingDate: '2026-08-25',
      diameterMm: 1020,
      wallThickness: 21,
    });

    expect(res.isDateValid).toBe(false);
    expect(res.errors).toHaveLength(1);
    expect(res.errors[0].code).toBe('date');
  });

  it('selects the right Admission Sheet among multiple sheets by date and geometry', () => {
    const multiWelder: WelderProfile = {
      ...WELDER_EXN6,
      admissionSheets: [SHEET_A05_SMALL, SHEET_A11],
    };

    const mayJointSheet = selectBestAdmissionSheet(multiWelder, {
      weldingType: 'РД',
      weldingDate: '2026-05-15',
      diameterMm: 219,
      wallThickness: 8,
      elem1Material: '09Г2С',
      elem2Material: '09Г2С',
      weldingPosition: 'Г',
    });
    expect(mayJointSheet?.number).toBe('А-05');

    const sepJointSheet = selectBestAdmissionSheet(multiWelder, {
      weldingType: 'РД',
      weldingDate: '2026-09-10',
      diameterMm: 1020,
      wallThickness: 21,
      elem1Material: 'К60',
      elem2Material: 'К60',
      weldingPosition: 'В1',
    });
    expect(sepJointSheet?.number).toBe('А-11');
  });

  it('enforces STO Gazprom footnotes ** (wall thickness ratio > 2.0) and *** (unequal walls DN >= 1000 inner backweld)', () => {
    // 1. Ratio 25 / 12 = 2.08 > 2.0 on Ø1020 -> both ratio warning and DN>=1000 backweld warning
    const ratioAndDn1000 = validateWelderAdmissionSheetScope(WELDER_EXN6, {
      weldingType: 'РД',
      weldingDate: '2026-09-05',
      diameterMm: 1020,
      wallThickness: 12,
      elem1WallThickness: 25,
      elem2WallThickness: 12,
      elem1Material: 'К60',
      elem2Material: 'К60',
    });
    expect(ratioAndDn1000.isWallRatioValid).toBe(false);
    expect(ratioAndDn1000.needsInnerRootBackweldDn1000).toBe(true);
    expect(ratioAndDn1000.warnings.map((w) => w.code)).toContain('wall-ratio');
    expect(ratioAndDn1000.warnings.map((w) => w.code)).toContain('dn1000-backweld');

    // 2. Ratio 21 / 18 = 1.17 <= 2.0 on Ø1020 -> only DN>=1000 backweld warning
    const onlyDn1000 = validateWelderAdmissionSheetScope(WELDER_EXN6, {
      weldingType: 'РД',
      weldingDate: '2026-09-05',
      diameterMm: 1020,
      wallThickness: 18,
      elem1WallThickness: 21,
      elem2WallThickness: 18,
      elem1Material: 'К60',
      elem2Material: 'К60',
    });
    expect(onlyDn1000.isWallRatioValid).toBe(true);
    expect(onlyDn1000.needsInnerRootBackweldDn1000).toBe(true);
    expect(onlyDn1000.warnings.map((w) => w.code)).not.toContain('wall-ratio');
    expect(onlyDn1000.warnings.map((w) => w.code)).toContain('dn1000-backweld');

    // 3. Unequal walls 18 / 15 on Ø720 (DN < 1000) -> no DN>=1000 backweld warning
    const smallDn = validateWelderAdmissionSheetScope(WELDER_EXN6, {
      weldingType: 'РД',
      weldingDate: '2026-09-05',
      diameterMm: 720,
      wallThickness: 15,
      elem1WallThickness: 18,
      elem2WallThickness: 15,
      elem1Material: 'К60',
      elem2Material: 'К60',
    });
    expect(smallDn.isWallRatioValid).toBe(true);
    expect(smallDn.needsInnerRootBackweldDn1000).toBe(false);
    expect(smallDn.warnings).toHaveLength(0);
  });

  it('integrates cleanly with validateWeldJointComprehensive (errors block save, warnings surface in allIssues)', () => {
    const tc: TechCardItem = {
      id: 'tc-1',
      number: 'ТК-1020',
      title: 'Сварка магистрального трубопровода Ø1020',
      weldingType: 'РД',
      ntd: 'СТО Газпром 15-1.1-002-2023',
      steelGroup: 'М03',
      elementCombination: 'Труба+СДТ',
      recommendedMaterials: 'Ligans SG 52 TP Ø3.2',
      preheatRules: [],
      minDiameterMm: 500,
      maxDiameterMm: 1420,
      minWallThicknessMm: 10,
      maxWallThicknessMm: 32,
      jointKind: 'Стыковое',
    };
    const mat: WeldingMaterialCertificate = {
      id: 'm-1',
      brandAndDiameter: 'Ligans SG 52 TP Ø3.2',
      materialType: 'Электроды покрытые',
      weldingMethod: 'РД',
      batchNumber: 'П-100',
      certificateNumber: 'С-100',
      incomingControlAct: 'АВК-1',
      incomingControlDate: '2026-08-01',
      status: 'Допущен в производство',
      electrodeCoatingType: 'Б',
      isGazpromApproved: true,
    };

    // Valid joint -> no errors, no admission sheet warnings
    const goodJoint = makeBaseJoint();
    const goodRes = validateWeldJointComprehensive({
      joint: goodJoint,
      allJoints: [goodJoint],
      projectLineList: [],
      lrvCatalog: [],
      welders: [WELDER_EXN6],
      techCards: [tc],
      weldingMaterials: [mat],
    });
    expect(goodRes.isValidToSave).toBe(true);
    expect(goodRes.allIssues.filter((i) => i.id.includes('adm'))).toHaveLength(0);

    // Joint welded before Admission Sheet date + unequal walls DN1000 + wrong position Г
    const badJoint = makeBaseJoint({
      weldingDate: '2026-08-20',
      weldingPosition: 'Г',
      elem1WallThickness: 24,
      elem2WallThickness: 11,
      wallThickness: 11,
    });
    const badRes = validateWeldJointComprehensive({
      joint: badJoint,
      allJoints: [badJoint],
      projectLineList: [],
      lrvCatalog: [],
      welders: [WELDER_EXN6],
      techCards: [tc],
      weldingMaterials: [mat],
    });
    expect(badRes.isValidToSave).toBe(false);
    expect(badRes.errors.some((e) => e.id === 'chr-admission-sheet-date-EXN6')).toBe(true);
    expect(badRes.warnings.some((w) => w.id === 'tech-adm-position-EXN6')).toBe(true);
    expect(badRes.warnings.some((w) => w.id === 'tech-adm-wall-ratio-EXN6')).toBe(true);
    expect(badRes.warnings.some((w) => w.id === 'tech-adm-dn1000-backweld-EXN6')).toBe(true);
  });
});
