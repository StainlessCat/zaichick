import { test, assert } from 'vitest';
import {
  deriveFacilitiesFromJoints,
  deriveFacilitiesFromLineList,
  findMatchingFacility,
  formatJointSummary,
  getJointEquivDiaInch,
  getJointNominalInch,
  isJointWelded,
  mergeServerFacilitiesWithDerived,
} from './jointDerived';
import type { FacilityObject, ProjectLineItem, WeldJoint } from '../types/welding';

test('jointDerived: getJointEquivDiaInch uses existing EDI or computes from diameter and wall thickness', () => {
  // Если equivDiameterInch уже задан, возвращает его без пересчета
  const precalculated = getJointEquivDiaInch({
    diameterMm: 219,
    diameterInch: '8"',
    wallThickness: 8,
    equivDiameterInch: 8.75,
  });
  assert.equal(precalculated, 8.75);

  // Если equivDiameterInch не задан, рассчитывает по диаметру и толщине стенки
  const calculated = getJointEquivDiaInch({
    diameterMm: 219,
    diameterInch: '8"',
    wallThickness: 8,
  });
  assert.equal(typeof calculated, 'number');
  assert.equal(calculated > 0, true);
  // Для 8" и толщины 8мм: dInch = 8, Ктолщ(8) = 1.0 -> EDI = 8.00
  assert.equal(calculated, 8);
});

test('jointDerived: getJointNominalInch resolves inch value from diameterInch or diameterMm', () => {
  const fromInchStr = getJointNominalInch({
    diameterMm: 219,
    diameterInch: '8"',
  });
  assert.equal(fromInchStr, 8);

  const fromMm = getJointNominalInch({
    diameterMm: 57,
    diameterInch: '',
  });
  assert.equal(fromMm, 2); // 57мм -> 2"
});

test('jointDerived: deriveFacilitiesFromLineList builds facility and RD hierarchy with contours', () => {
  const lineItems: ProjectLineItem[] = [
    {
      id: 'l1',
      objectName: 'ГСП-1',
      rdCode: '01-100',
      lineNumber: '1',
      lineName: 'Линия подачи сырья',
      testContour: 'К-1',
    } as ProjectLineItem,
    {
      id: 'l2',
      objectName: 'ГСП-1',
      rdCode: '01-100',
      lineNumber: '1',
      lineName: 'Линия подачи сырья',
      testContour: 'К-2',
    } as ProjectLineItem,
    {
      id: 'l3',
      objectName: 'Волхов КС',
      rdCode: '02-200',
      lineNumber: '2',
      lineName: 'Нагнетание газа',
      testContour: 'К-1',
    } as ProjectLineItem,
  ];

  const facilities = deriveFacilitiesFromLineList(lineItems);
  assert.equal(facilities.length, 2);

  const gsp1 = facilities.find((f) => f.name === 'ГСП-1');
  assert.equal(Boolean(gsp1), true);
  assert.equal(gsp1?.rdCodes.length, 1);
  assert.equal(gsp1?.rdCodes[0].code, '01-100');
  assert.deepEqual(gsp1?.rdCodes[0].contours.sort(), ['К-1', 'К-2']);

  const volkhov = facilities.find((f) => f.name === 'Волхов КС');
  assert.equal(Boolean(volkhov), true);
  assert.equal(volkhov?.region, 'Ленинградская область, г. Волхов');
  assert.equal(volkhov?.weatherStation, 'Метеостанция г. Волхов (№26078)');
});

test('jointDerived: deriveFacilitiesFromLineList handles empty list and fallbackMeta', () => {
  const fallback: FacilityObject[] = [
    {
      id: 'meta-1',
      name: 'Базовый объект',
      shortName: 'БО',
      region: 'ЯНАО',
      weatherStation: 'Метеостанция',
      latitude: 68.0,
      longitude: 72.0,
      rdCodes: [{ code: 'RD-01', title: 'РД-01', contours: [] }],
    },
  ];

  assert.deepEqual(deriveFacilitiesFromLineList([], fallback, false), fallback);
  assert.deepEqual(deriveFacilitiesFromLineList([], fallback, true), []);
});

test('jointDerived: deriveFacilitiesFromJoints constructs facility map from joints', () => {
  const mockJoints: WeldJoint[] = [
    {
      id: 'j1',
      objectName: 'ГСП-1',
      rdCode: '01-100',
    } as unknown as WeldJoint,
    {
      id: 'j2',
      objectName: 'ГСП-1',
      rdCode: '01-200',
    } as unknown as WeldJoint,
  ];

  const derived = deriveFacilitiesFromJoints(mockJoints);
  assert.equal(derived.length, 1);
  assert.equal(derived[0].name, 'ГСП-1');
  assert.equal(derived[0].rdCodes.length, 2);
});

test('jointDerived: isJointWelded and formatJointSummary helpers work', () => {
  assert.equal(isJointWelded({ weldingDate: '2026-10-15' }), true);
  assert.equal(isJointWelded({ weldingDate: '' }), false);
  assert.equal(isJointWelded({ weldingDate: '   ' }), false);

  const summary = formatJointSummary({
    objectName: 'ГСП-1',
    rdCode: '01-100',
    jointNumber: '010',
    uniqueLineId: '01-100.01',
  });
  assert.equal(summary, 'ГСП-1 / 01-100 / Стык 010');
});

test('jointDerived: mergeServerFacilitiesWithDerived preserves SVOK rdCodes, actualRevision, UUID, and zero-line server facilities', () => {
  const facUuid = '11111111-1111-4111-8111-111111111111';
  const emptyFacUuid = '22222222-2222-4222-8222-222222222222';
  const serverFacilities: FacilityObject[] = [
    {
      id: facUuid,
      name: 'УКПГ-1С Харасавэйского ГКМ',
      shortName: 'УКПГ-1С',
      region: 'ЯНАО',
      weatherStation: 'Харасавэй',
      latitude: 71.09,
      longitude: 66.82,
      version: 3,
      rdCodes: [
        { code: '01-ГП', title: 'Газопровод', actualRevision: 'Изм. 2', contours: [] },
        { code: '04-НОВЫЙ-СВОК', title: 'Новый комплект РД', actualRevision: 'Изм. 1', contours: [] },
      ],
    },
    {
      id: emptyFacUuid,
      name: 'КС Бованенково',
      shortName: 'КС Бованенково',
      region: 'ЯНАО',
      weatherStation: 'Бованенково',
      latitude: 70.3,
      longitude: 68.4,
      version: 2,
      rdCodes: [
        { code: 'РД-01', title: 'Компрессорный цех', actualRevision: '0', contours: [] },
      ],
    },
  ];

  const lines: ProjectLineItem[] = [
    {
      id: 'l1',
      facilityId: facUuid,
      objectName: 'УКПГ-1С',
      rdCode: '01-ГП',
      lineNumber: '01-ГП-1.1',
      lineName: 'Газопровод',
      testContour: 'К-1',
    } as ProjectLineItem,
  ];

  const derived = deriveFacilitiesFromLineList(lines, serverFacilities, true);
  assert.equal(derived.length, 1);
  assert.equal(derived[0].id, facUuid);
  assert.equal(derived[0].version, 3);
  assert.equal(derived[0].rdCodes[0].actualRevision, 'Изм. 2');

  const merged = mergeServerFacilitiesWithDerived(derived, serverFacilities);
  assert.equal(merged.length, 2);

  const ukpg = findMatchingFacility(merged, 'УКПГ-1С');
  assert.equal(ukpg?.id, facUuid);
  assert.equal(ukpg?.version, 3);
  assert.deepEqual(
    ukpg?.rdCodes.map((r) => ({ code: r.code, rev: r.actualRevision })),
    [
      { code: '01-ГП', rev: 'Изм. 2' },
      { code: '04-НОВЫЙ-СВОК', rev: 'Изм. 1' },
    ]
  );

  const ks = findMatchingFacility(merged, 'КС Бованенково');
  assert.equal(ks?.id, emptyFacUuid);
  assert.equal(ks?.version, 2);
  assert.equal(ks?.rdCodes.length, 1);
  assert.equal(ks?.rdCodes[0].code, 'РД-01');
});

