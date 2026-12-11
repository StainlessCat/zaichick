import { describe, expect, it } from 'vitest';
import {
  appendMaterialToRecommendedList,
  buildSummaryFromLayerMaterials,
  buildTechCardCopyDraft,
  collectEnteredTechCardPositionSuggestions,
  collectEnteredWeldingMaterialSuggestions,
  computeTechUsageCounts,
  createEmptyTechCardDraft,
  filterTechCardsByObject,
  formatPreheatConditionLabel,
  formatWeldingMaterialLabel,
  getTechCardElementBounds,
  resolveTechCardForJoint,
  suggestUniqueTechCardNumber,
  validateTechCardDraft,
} from './weldingTechUtils';
import {
  TechCardItem,
  WelderProfile,
  WeldingMaterialCertificate,
  WeldJoint,
} from '../types/welding';

const sampleTechCard: TechCardItem = {
  id: 'tc-1',
  version: 3,
  number: 'ТК-045-РАД/РД-01',
  title: 'Сварка стыковых соединений труб из стали 09Г2С',
  weldingType: 'РАД+РД',
  jointKind: 'Стыковое',
  elementCombination: 'Труба+Труба',
  ntd: 'СТО Газпром 15-1.1-002-2023',
  steelGroup: 'М01 (09Г2С)',
  minDiameterMm: 57,
  maxDiameterMm: 325,
  minWallThicknessMm: 4,
  maxWallThicknessMm: 16,
  recommendedMaterials: 'Св-08Г2С Ø2.0 / УОНИ-13/55 Ø3.0',
  preheatRules: [
    {
      ambientMinC: -60,
      ambientMaxC: -5,
      minPreheatTempC: 150,
      conditionLabel: 'При T возд. от -60 °C до -5 °C: подогрев ≥ +150 °C',
    },
  ],
};

describe('weldingTechUtils', () => {
  it('suggestUniqueTechCardNumber increments numeric suffix with leading zeros and skips collisions', () => {
    const existing: TechCardItem[] = [
      sampleTechCard,
      { ...sampleTechCard, id: 'tc-2', number: 'ТК-045-РАД/РД-02' },
    ];
    expect(suggestUniqueTechCardNumber('ТК-045-РАД/РД-01', existing)).toBe(
      'ТК-045-РАД/РД-03'
    );
  });

  it('suggestUniqueTechCardNumber appends -копия for non-numeric suffixes', () => {
    const existing: TechCardItem[] = [
      { ...sampleTechCard, id: 'tc-a', number: 'ТК-СТЫК-А' },
      { ...sampleTechCard, id: 'tc-b', number: 'ТК-СТЫК-А-копия' },
    ];
    expect(suggestUniqueTechCardNumber('ТК-СТЫК-А', existing)).toBe(
      'ТК-СТЫК-А-копия-2'
    );
  });

  it('buildTechCardCopyDraft deep-copies technological fields and strips server metadata', () => {
    const draft = buildTechCardCopyDraft(sampleTechCard, [sampleTechCard]);
    expect(draft.id).not.toBe(sampleTechCard.id);
    expect(draft.version).toBeUndefined();
    expect(draft.number).toBe('ТК-045-РАД/РД-02');
    expect(draft.title).toBe(sampleTechCard.title);
    expect(draft.recommendedMaterials).toBe(sampleTechCard.recommendedMaterials);
    expect(draft.preheatRules).toEqual(sampleTechCard.preheatRules);
    expect(draft.preheatRules).not.toBe(sampleTechCard.preheatRules);
    expect(draft.preheatRules[0]).not.toBe(sampleTechCard.preheatRules[0]);
  });

  it('createEmptyTechCardDraft produces completely blank draft without pre-filled values', () => {
    const draft = createEmptyTechCardDraft();
    expect(draft.number).toBe('');
    expect(draft.title).toBe('');
    expect(draft.ntd).toBe('');
    expect(draft.weldingType).toBe('');
    expect(draft.jointKind).toBe('');
    expect(draft.approvalStatus).toBe('');
    expect(draft.elementCombination).toBe('');
    expect(draft.elementCombinations).toEqual([]);
    expect(draft.preheatRules).toEqual([]);
  });

  it('validateTechCardDraft validates duplicate numbers on create and edit, title, ntd, and preheat ranges', () => {
    const existing: TechCardItem[] = [
      sampleTechCard,
      { ...sampleTechCard, id: 'tc-2', number: 'ТК-045-РАД/РД-02' },
    ];

    expect(
      validateTechCardDraft({ ...sampleTechCard, number: '   ' }, existing, null)
    ).toContain('шифр');

    // Duplicate on create
    expect(validateTechCardDraft(sampleTechCard, existing, null)).toContain(
      'уже существует'
    );

    // Same number on self edit is allowed
    expect(validateTechCardDraft(sampleTechCard, existing, 'tc-1')).toBeNull();

    // Renaming to another card's number is rejected
    expect(
      validateTechCardDraft(
        { ...sampleTechCard, number: 'ТК-045-РАД/РД-02' },
        existing,
        'tc-1'
      )
    ).toContain('уже существует');

    // Empty title and ntd
    expect(
      validateTechCardDraft({ ...sampleTechCard, title: '' }, existing, 'tc-1')
    ).toContain('наименование');
    expect(
      validateTechCardDraft({ ...sampleTechCard, ntd: '' }, existing, 'tc-1')
    ).toContain('нормативный документ');

    // Invalid preheat ambient range
    expect(
      validateTechCardDraft(
        {
          ...sampleTechCard,
          preheatRules: [
            {
              ambientMinC: 10,
              ambientMaxC: -5,
              minPreheatTempC: 100,
              conditionLabel: '',
            },
          ],
        },
        existing,
        'tc-1'
      )
    ).toContain('нижний предел');
  });

  it('formatPreheatConditionLabel formats positive and negative temperatures accurately', () => {
    expect(
      formatPreheatConditionLabel({
        ambientMinC: -40,
        ambientMaxC: 5,
        minPreheatTempC: 120,
      })
    ).toBe('При T возд. от -40 °C до +5 °C: подогрев ≥ +120 °C');

    expect(
      formatPreheatConditionLabel({
        ambientMinC: 5.1,
        ambientMaxC: 40,
        minPreheatTempC: 0,
      })
    ).toBe('При T возд. от +5.1 °C до +40 °C: подогрев не требуется');
  });

  it('appendMaterialToRecommendedList appends cleanly and avoids duplicates', () => {
    expect(appendMaterialToRecommendedList('', 'Св-08Г2С Ø2.0')).toBe(
      'Св-08Г2С Ø2.0'
    );
    expect(
      appendMaterialToRecommendedList('Св-08Г2С Ø2.0', 'УОНИ-13/55 Ø3.0')
    ).toBe('Св-08Г2С Ø2.0 / УОНИ-13/55 Ø3.0');
    expect(
      appendMaterialToRecommendedList(
        'Св-08Г2С Ø2.0 / УОНИ-13/55 Ø3.0',
        'уони-13/55 ø3.0'
      )
    ).toBe('Св-08Г2С Ø2.0 / УОНИ-13/55 Ø3.0');
  });

  it('computeTechUsageCounts counts joints for tech cards, welders, and materials without double-counting', () => {
    const welders: WelderProfile[] = [
      {
        id: 'w-1',
        stamp: 'А142',
        fullName: 'Иванов И.И.',
        certNumber: 'НАКС-1',
        allowedMethods: ['РАД+РД'],
        crewForeman: 'Мастер',
      },
      {
        id: 'w-2',
        stamp: 'БР-01',
        isBrigade: true,
        brigadeMembers: ['А142'],
        fullName: 'Иванов И.И.',
        certNumber: 'НАКС-1',
        allowedMethods: ['РАД+РД'],
        crewForeman: 'Мастер',
      },
    ];

    const materials: WeldingMaterialCertificate[] = [
      {
        id: 'm-1',
        brandAndDiameter: 'Св-08Г2С Ø2.0',
        materialType: 'Проволока сварочная',
        weldingMethod: 'РАД',
        batchNumber: 'П1',
        certificateNumber: 'С1',
        incomingControlAct: 'А1',
        incomingControlDate: '2026-01-10',
        status: 'Допущен в производство',
      },
    ];

    const joints = [
      {
        id: 'j-1',
        techCardNumber: 'ТК-045-РАД/РД-01',
        repairTechCard: 'ТК-045-РАД/РД-01',
        welderStamp: 'А142',
        repairWelderStamp: 'А142',
        brigadeStamp: 'БР-01',
        weldingMaterials: 'Св-08Г2С Ø2.0 / УОНИ-13/55 Ø3.0',
      },
      {
        id: 'j-2',
        techCardNumber: 'ТК-045-РАД/РД-01',
        welderStamp: 'A142', // латинская A — должна совпасть через normalizeStampString
        weldingMaterials: 'УОНИ-13/55 Ø3.0',
      },
    ] as unknown as WeldJoint[];

    const counts = computeTechUsageCounts(joints, [sampleTechCard], welders, materials);
    expect(counts.techCardCounts.get('tc-1')).toBe(2);
    expect(counts.welderCounts.get('А142')).toBe(2);
    expect(counts.welderCounts.get('БР-01')).toBe(1);
    expect(counts.materialCounts.get('m-1')).toBe(1);
  });

  it('filterTechCardsByObject strictly isolates cards by facilityId/objectName and excludes unassigned cards', () => {
    const cards: TechCardItem[] = [
      { ...sampleTechCard, id: 'tc-a', number: 'ТК-А', facilityId: 'fac-a', objectName: 'Объект А' },
      { ...sampleTechCard, id: 'tc-b', number: 'ТК-Б', facilityId: 'fac-b', objectName: 'Объект Б' },
      { ...sampleTechCard, id: 'tc-none', number: 'ТК-ОБЩАЯ', facilityId: null, objectName: undefined },
    ];

    const resA = filterTechCardsByObject(cards, 'Объект А', 'fac-a');
    expect(resA.scopedTechCards.map((c) => c.id)).toEqual(['tc-a']);
    expect(resA.unassignedTechCards.map((c) => c.id)).toEqual(['tc-none']);

    // Historical passport joint reference may force-include its assigned card number
    const resWithInclude = filterTechCardsByObject(cards, 'Объект А', 'fac-a', [], ['ТК-ОБЩАЯ']);
    expect(resWithInclude.scopedTechCards.map((c) => c.id)).toEqual(['tc-a', 'tc-none']);

    // resolveTechCardForJoint avoids cross-object collision when card numbers match
    const colliding: TechCardItem[] = [
      { ...sampleTechCard, id: 'tc-1a', number: 'ТК-01', facilityId: 'fac-a', objectName: 'Объект А', minWeldersCount: 1 },
      { ...sampleTechCard, id: 'tc-1b', number: 'ТК-01', facilityId: 'fac-b', objectName: 'Объект Б', minWeldersCount: 3 },
    ];
    const resolved = resolveTechCardForJoint(colliding, {
      techCardNumber: 'ТК-01',
      objectName: 'Объект Б',
      facilityId: 'fac-b',
    });
    expect(resolved?.id).toBe('tc-1b');
  });

  it('buildTechCardCopyDraft preserves layer materials and minWeldersCount, and validateTechCardDraft checks minWeldersCount bounds', () => {
    const richCard: TechCardItem = {
      ...sampleTechCard,
      rootPassMaterials: 'Св-08Г2С Ø2.0',
      fillPassMaterials: 'УОНИ-13/55 Ø3.0',
      capPassMaterials: 'УОНИ-13/55 Ø4.0',
      minWeldersCount: 2,
    };

    const draft = buildTechCardCopyDraft(richCard, [richCard]);
    expect(draft.rootPassMaterials).toBe('Св-08Г2С Ø2.0');
    expect(draft.fillPassMaterials).toBe('УОНИ-13/55 Ø3.0');
    expect(draft.capPassMaterials).toBe('УОНИ-13/55 Ø4.0');
    expect(draft.minWeldersCount).toBe(2);

    expect(validateTechCardDraft({ ...richCard, minWeldersCount: 0 }, [], null)).toContain(
      'Минимальное количество сварщиков'
    );
    expect(validateTechCardDraft({ ...richCard, minWeldersCount: 21 }, [], null)).toContain(
      'Минимальное количество сварщиков'
    );
    expect(validateTechCardDraft({ ...richCard, minWeldersCount: 1.5 }, [], null)).toContain(
      'Минимальное количество сварщиков'
    );
    expect(validateTechCardDraft({ ...richCard, minWeldersCount: 2 }, [], null)).toBeNull();
  });

  it('buildSummaryFromLayerMaterials and formatWeldingMaterialLabel format layer lists and dimensions', () => {
    expect(
      buildSummaryFromLayerMaterials({
        rootPassMaterials: 'Св-08Г2С Ø2.0',
        fillPassMaterials: 'УОНИ-13/55 Ø3.0',
        capPassMaterials: 'УОНИ-13/55 Ø3.0',
      })
    ).toBe('Корень: Св-08Г2С Ø2.0; Заполнение: УОНИ-13/55 Ø3.0; Облицовка: УОНИ-13/55 Ø3.0');

    expect(
      formatWeldingMaterialLabel({
        brandAndDiameter: 'УОНИ-13/55',
        diameterMm: 3,
        electrodeLengthMm: 350,
      })
    ).toBe('УОНИ-13/55 · Ø3 мм · L=350 мм');
  });

  it('supports open lower ambient bound ("ниже -30") and signed negative preheat validation', () => {
    expect(
      formatPreheatConditionLabel({
        ambientMinC: null,
        ambientMaxC: -30,
        minPreheatTempC: 150,
      })
    ).toBe('При T возд. ниже -30 °C: подогрев ≥ +150 °C');

    // Open lower bound with valid ambientMaxC = -30 passes validation
    expect(
      validateTechCardDraft(
        {
          ...sampleTechCard,
          preheatRules: [
            {
              ambientMinC: null,
              ambientMaxC: -30,
              minPreheatTempC: 150,
              conditionLabel: '',
            },
          ],
        },
        [],
        null
      )
    ).toBeNull();

    // Negative signed interval -50 <= -30 is valid
    expect(
      validateTechCardDraft(
        {
          ...sampleTechCard,
          preheatRules: [
            {
              ambientMinC: -50,
              ambientMaxC: -30,
              minPreheatTempC: 150,
              conditionLabel: '',
            },
          ],
        },
        [],
        null
      )
    ).toBeNull();

    // Negative signed interval -20 > -30 is rejected
    expect(
      validateTechCardDraft(
        {
          ...sampleTechCard,
          preheatRules: [
            {
              ambientMinC: -20,
              ambientMaxC: -30,
              minPreheatTempC: 150,
              conditionLabel: '',
            },
          ],
        },
        [],
        null
      )
    ).toContain('нижний предел');
  });

  it('validates Element 1 / Element 2 dimensions (including Угловое) and electrode diameter range', () => {
    const angularOk: TechCardItem = {
      ...sampleTechCard,
      jointKind: 'Угловое',
      elem1MinDiameterMm: 219,
      elem1MaxDiameterMm: 325,
      elem1MinWallThicknessMm: 8,
      elem1MaxWallThicknessMm: 14,
      elem2MinDiameterMm: 57,
      elem2MaxDiameterMm: 108,
      elem2MinWallThicknessMm: 4,
      elem2MaxWallThicknessMm: 8,
      minElectrodeDiameterMm: 2.0,
      maxElectrodeDiameterMm: 4.0,
    };
    expect(validateTechCardDraft(angularOk, [], null)).toBeNull();
    expect(getTechCardElementBounds(angularOk).elem2MaxWallThicknessMm).toBe(8);

    // Invalid Element 2 wall thickness on Угловое
    expect(
      validateTechCardDraft(
        { ...angularOk, elem2MinWallThicknessMm: 12, elem2MaxWallThicknessMm: 8 },
        [],
        null
      )
    ).toContain('Элемент 2');

    // Invalid electrode diameter range (min > max)
    expect(
      validateTechCardDraft(
        { ...angularOk, minElectrodeDiameterMm: 4.0, maxElectrodeDiameterMm: 2.5 },
        [],
        null
      )
    ).toContain('диаметр электродов');
  });

  it('collectEnteredWeldingMaterialSuggestions aggregates unique material names across cards and history', () => {
    const suggestions = collectEnteredWeldingMaterialSuggestions(
      [
        {
          recommendedMaterials: 'Св-08Г2С Ø2.0 / УОНИ-13/55 Ø3.0',
          rootPassMaterials: 'LB-52U Ø2.6',
          fillPassMaterials: 'ОК 53.70 Ø3.2; УОНИ-13/55 Ø3.0',
          capPassMaterials: '',
        },
      ],
      ['Fox EV 50 Ø3.2', 'lb-52u ø2.6']
    );
    expect(suggestions).toContain('Св-08Г2С Ø2.0');
    expect(suggestions).toContain('УОНИ-13/55 Ø3.0');
    expect(suggestions).toContain('LB-52U Ø2.6');
    expect(suggestions).toContain('ОК 53.70 Ø3.2');
    expect(suggestions).toContain('Fox EV 50 Ø3.2');
    // Deduplicated case-insensitively
    expect(suggestions.filter((s) => s.toLowerCase() === 'lb-52u ø2.6')).toHaveLength(1);
  });

  it('validates and copies per-layer electrode diameters and aggregates unique signatory positions', () => {
    const withLayerDiams: TechCardItem = {
      ...sampleTechCard,
      rootPassMaterials: 'Св-08Г2С',
      rootPassElectrodeDiameterMm: 2.0,
      fillPassMaterials: 'УОНИ-13/55',
      fillPassElectrodeDiameterMm: 3.0,
      capPassMaterials: 'УОНИ-13/55',
      capPassElectrodeDiameterMm: 4.0,
      approvalSignatories: [
        { role: 'Разработал', organization: 'ПТО', position: 'Главный сварщик', fullName: 'Иванов И.И.' },
        { role: 'Согласовано', organization: 'СК', position: 'главный сварщик', fullName: 'Петров П.П.' },
      ],
    };
    expect(validateTechCardDraft(withLayerDiams, [], null)).toBeNull();
    expect(
      validateTechCardDraft({ ...withLayerDiams, rootPassElectrodeDiameterMm: 0 }, [], null)
    ).toContain('Диаметр электрода');
    expect(
      validateTechCardDraft({ ...withLayerDiams, capPassElectrodeDiameterMm: 60 }, [], null)
    ).toContain('Диаметр электрода');

    const copied = buildTechCardCopyDraft(withLayerDiams, [withLayerDiams]);
    expect(copied.rootPassElectrodeDiameterMm).toBe(2.0);
    expect(copied.fillPassElectrodeDiameterMm).toBe(3.0);
    expect(copied.capPassElectrodeDiameterMm).toBe(4.0);

    const positions = collectEnteredTechCardPositionSuggestions([withLayerDiams], [
      'Ведущий инженер ПТО',
      'Главный сварщик',
    ]);
    expect(positions).toContain('Главный сварщик');
    expect(positions).toContain('Ведущий инженер ПТО');
    expect(positions.filter((p) => p.toLowerCase() === 'главный сварщик')).toHaveLength(1);
  });
});
