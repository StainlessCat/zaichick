import { describe, expect, it } from 'vitest';
import {
  extractCoatingCodesFromText,
  formatAdmissionSheetScopeSummary,
  suggestAdmissionSheetScopeFromKss,
  syncLegacyAdmissionSheetFields,
} from './admissionSheetUtils';
import { normalizeWelderProfile } from './entityNormalizers';
import { mapWelderDto, mapWelderToPayload } from '../api/mappers/catalogMappers';
import { WelderAdmissionSheet, WelderProfile } from '../types/welding';

describe('admissionSheetUtils — СТО Газпром 15-1.1-002-2023 Допускные листы КСС', () => {
  it('reproduces real Gazprom Admission Sheet № А-11 (EXN6, Ø1020×21, К60, РД, В1) scope propagation', () => {
    const scope = suggestAdmissionSheetScopeFromKss({
      weldingType: 'РД',
      kssMaterialGrade: '2 (М03), К60',
      kssDetailType: 'Т',
      kssSeamType: 'СШ',
      kssWeldLayers: 'К, Зп, О',
      kssDiameterMm: 1020,
      kssWallThicknessMm: 21,
      kssJointType: 'С; ос(бп)',
      kssPosition: 'В1',
      kssElectrodes: '(Б) Ligans SG 52 TP, Nittetsu L-60LT',
      kssEquipment: 'СТИЛАРК EVOTIG 350 P DC',
    });

    expect(scope.scopeWeldingType).toBe('РД');
    expect(scope.scopeMinDiameterMm).toBe(510);
    expect(scope.scopeMaxDiameterMm).toBeUndefined();
    expect(scope.scopeMinWallThicknessMm).toBe(10);
    expect(scope.scopeMaxWallThicknessMm).toBeUndefined();
    expect(scope.scopeSteelGroups).toEqual(['1(М01)', '2(М03)', '1(М01)+2(М03)']);
    expect(scope.scopePositions).toEqual(['В1', 'Н1']);
    expect(scope.scopeSeamTypes).toEqual(['СШ']);
    expect(scope.scopeElementCombinations).toEqual([
      'Т+Т',
      'Т+СДТ',
      'СДТ+СДТ',
      'Т+ЗРА',
    ]);
    expect(scope.scopeWeldLayers).toEqual(['К', 'П', 'Зп', 'О']);
    expect(scope.scopeJointRootTypes).toEqual(['ос (бп)', 'ос (сп)', 'дс (зк)']);
    expect(scope.scopeElectrodeCoatings).toEqual(['Б']);
    expect(scope.maxWallThicknessRatio).toBe(2.0);
    expect(scope.requireInnerRootBackweldDn1000).toBe(true);
    expect(scope.scopeMaterialsText).toContain('Ligans SG 52 TP');
    expect(scope.scopeEquipmentText).toContain('СТИЛАРК EVOTIG 350 P DC');
  });

  it('computes bounded wall thickness range for thin-wall KSS (S < 12 mm)', () => {
    const scope = suggestAdmissionSheetScopeFromKss({
      weldingType: 'РАД',
      kssMaterialGrade: 'ст.20 (М01)',
      kssDiameterMm: 159,
      kssWallThicknessMm: 8,
      kssPosition: 'Н45',
      kssJointType: 'С; ос(сп)',
    });

    expect(scope.scopeMinDiameterMm).toBe(79.5);
    expect(scope.scopeMaxDiameterMm).toBeUndefined();
    expect(scope.scopeMinWallThicknessMm).toBe(4);
    expect(scope.scopeMaxWallThicknessMm).toBe(16);
    expect(scope.scopeSteelGroups).toEqual(['1(М01)']);
    expect(scope.scopePositions).toEqual(['В1', 'Г', 'Н1', 'Н2', 'Н45', 'П1', 'П2']);
    expect(scope.scopeJointRootTypes).toEqual(['ос (сп)', 'дс (зк)']);
  });

  it('extracts electrode coating codes from parenthesized prefixes and brand names', () => {
    expect(
      extractCoatingCodesFromText('(Б) Ligans SG 52 TP, Nittetsu L-60LT')
    ).toEqual(['Б']);
    expect(extractCoatingCodesFromText('(Ц) Pipeliner 6P+, (Б) LB-52U')).toEqual([
      'Ц',
      'Б',
    ]);
    expect(extractCoatingCodesFromText('УОНИИ 13/55')).toEqual(['Б']);
  });

  it('syncLegacyAdmissionSheetFields picks the latest sheet by date and preserves legacy when empty', () => {
    const baseWelder: WelderProfile = {
      id: 'w-1',
      stamp: 'EXN6',
      fullName: 'Хазратов Н.И.',
      certNumber: 'ЦР-8АЦ-I-02387',
      allowedMethods: ['РД'],
      crewForeman: 'Мастер',
      admissionSheetNumber: 'OLD-1',
      admissionSheetDate: '2025-05-01',
      admissionSheets: [],
    };

    const unchanged = syncLegacyAdmissionSheetFields(baseWelder);
    expect(unchanged.admissionSheetNumber).toBe('OLD-1');
    expect(unchanged.admissionSheetDate).toBe('2025-05-01');

    const withSheets: WelderProfile = {
      ...baseWelder,
      admissionSheets: [
        {
          id: 'dl-1',
          number: 'А-05',
          date: '2026-03-10',
          weldingType: 'РД',
          controlResults: [],
        },
        {
          id: 'dl-2',
          number: 'А-11',
          date: '2026-08-30',
          weldingType: 'РД',
          controlResults: [],
        },
      ],
    };

    const synced = syncLegacyAdmissionSheetFields(withSheets);
    expect(synced.admissionSheetNumber).toBe('А-11');
    expect(synced.admissionSheetDate).toBe('2026-08-30');
  });

  it('formats a compact readable scope summary for table display', () => {
    const sheet: WelderAdmissionSheet = {
      id: 'dl-11',
      number: 'А-11',
      date: '2026-08-30',
      weldingType: 'РД',
      controlResults: [],
      scopeWeldingType: 'РД',
      scopeMinDiameterMm: 510,
      scopeMinWallThicknessMm: 10,
      scopeSteelGroups: ['1(М01)', '2(М03)'],
      scopePositions: ['В1', 'Н1'],
      scopeSeamTypes: ['СШ'],
    };
    const summary = formatAdmissionSheetScopeSummary(sheet);
    expect(summary).toContain('РД');
    expect(summary).toContain('510');
    expect(summary).toContain('10');
    expect(summary).toContain('1(М01), 2(М03)');
    expect(summary).toContain('В1, Н1');
    expect(summary).toContain('СШ');
  });

  it('round-trips weldingExperience and admissionSheets through normalizer and API mappers', () => {
    const sheet: WelderAdmissionSheet = {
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
      approverTitle: 'Руководитель проекта',
      approverName: 'Иванов И.И.',
    };

    const welder: WelderProfile = {
      id: 'w-exn6',
      stamp: 'EXN6',
      fullName: 'Хазратов Н.И.',
      birthDate: '1988-04-12',
      qualificationGrade: '6 разряд',
      weldingExperience: '18 месяцев',
      certNumber: 'ЦР-8АЦ-I-02387',
      allowedMethods: ['РД'],
      steelGroups: ['М03'],
      crewForeman: 'Петров П.П.',
      admissionSheetNumber: 'А-11',
      admissionSheetDate: '2026-08-30',
      admissionSheets: [sheet],
    };

    const normalized = normalizeWelderProfile(welder);
    expect(normalized.weldingExperience).toBe('18 месяцев');
    expect(normalized.admissionSheets).toHaveLength(1);
    expect(normalized.admissionSheets![0]).not.toBe(sheet);
    expect(normalized.admissionSheets![0].controlResults![0]).not.toBe(
      sheet.controlResults![0]
    );

    const payload = mapWelderToPayload(normalized);
    expect(payload.welding_experience).toBe('18 месяцев');
    const payloadSheets = payload.admission_sheets as Array<Record<string, unknown>>;
    expect(payloadSheets).toHaveLength(1);
    expect(payloadSheets[0].kss_diameter_mm).toBe(1020);
    expect(payloadSheets[0].scope_min_diameter_mm).toBe(510);
    expect(payloadSheets[0].require_inner_root_backweld_dn1000).toBe(true);

    const roundTripped = mapWelderDto({
      id: 'w-exn6',
      stamp: 'EXN6',
      full_name: 'Хазратов Н.И.',
      is_brigade: false,
      brigade_members: [],
      birth_date: '1988-04-12',
      qualification_grade: '6 разряд',
      welding_experience: payload.welding_experience,
      cert_number: 'ЦР-8АЦ-I-02387',
      allowed_methods: ['РД'],
      steel_groups: ['М03'],
      crew_foreman: 'Петров П.П.',
      admission_sheet_number: 'А-11',
      admission_sheet_date: '2026-08-30',
      admission_sheets: payload.admission_sheets,
      naks_certs: [],
    });

    expect(roundTripped.weldingExperience).toBe('18 месяцев');
    expect(roundTripped.admissionSheets).toHaveLength(1);
    const rtSheet = roundTripped.admissionSheets![0];
    expect(rtSheet.number).toBe('А-11');
    expect(rtSheet.kssDiameterMm).toBe(1020);
    expect(rtSheet.scopeMinDiameterMm).toBe(510);
    expect(rtSheet.scopeMinWallThicknessMm).toBe(10);
    expect(rtSheet.scopeSteelGroups).toEqual([
      '1(М01)',
      '2(М03)',
      '1(М01)+2(М03)',
    ]);
    expect(rtSheet.controlResults?.[0].kssStamp).toBe('ДС-13');
    expect(rtSheet.requireInnerRootBackweldDn1000).toBe(true);
    expect(rtSheet.approverName).toBe('Иванов И.И.');
  });
});
