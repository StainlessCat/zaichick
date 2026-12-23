import { describe, expect, it } from 'vitest';
import type { FacilityObject, LRVItem, ProjectLineItem, WeldJoint } from '../../../types/welding';
import {
  buildDefaultAosrDraft,
  formatAosrDateParts,
  formatAosrWorkPoint1Text,
} from '../aosrBuilder';
import { buildAosrXlsxBinary } from '../print/aosrExcelExport';

const facility: FacilityObject = {
  id: 'fac-1',
  name: 'УКПГ-45',
  fullName: 'Обустройство Ковыктинского ГКМ. УКПГ-45',
  shortName: 'УКПГ-45',
  region: 'Иркутская область',
  address: 'РФ, Иркутская область, Казачинско-Ленский район',
  weatherStation: '',
  latitude: 0,
  longitude: 0,
  rdCodes: [
    {
      code: '0092.049.000-ИК1-1',
      title: 'Инженерные коммуникации',
      actualRevision: '2',
      subObjectName: 'Инженерные коммуникации по эстакадам',
      contours: [],
    },
  ],
  organizations: {
    customer: {
      fullName: 'ООО «Газпром Инвест»',
      shortName: 'ООО «Газпром Инвест»',
      inn: '7810483334',
      kpp: '',
      ogrn: '1077847507759',
      legalAddress: 'г. Санкт-Петербург',
      actualAddress: '',
      phone: '+7 (812) 455-17-00',
      email: '',
      directorPosition: '',
      directorName: '',
      authorityBasis: '',
      representativePosition: 'Зам. нач. службы',
      representativeName: 'Ионов А.Н.',
      representativeOrder: 'приказ №503/ОД от 12.08.2026 г.',
      sroName: 'СРО Союз строителей',
      sroInn: '7840018422',
      sroOgrn: '1097800002453',
      sroRegNumber: '',
      bankName: '',
      bik: '',
      settlementAccount: '',
      corrAccount: '',
    },
    contractor: {
      fullName: 'АО «Газстройпром»',
      shortName: 'АО «Газстройпром»',
      inn: '7842155505',
      kpp: '',
      ogrn: '1187847178705',
      legalAddress: 'г. Санкт-Петербург',
      actualAddress: '',
      phone: '+7 (812) 665-08-08',
      email: '',
      directorPosition: '',
      directorName: '',
      authorityBasis: '',
      representativePosition: 'Руководитель проекта',
      representativeName: 'Буянов А.А.',
      representativeOrder: 'доверенность № 991-25-ДВ',
      sroName: '',
      sroOgrn: '',
      sroRegNumber: '',
      bankName: '',
      bik: '',
      settlementAccount: '',
      corrAccount: '',
    },
    designer: {
      fullName: 'ООО «Газпром проектирование»',
      shortName: 'ООО «Газпром проектирование»',
      inn: '0560022871',
      kpp: '',
      ogrn: '1027700234210',
      legalAddress: 'г. Санкт-Петербург',
      actualAddress: '',
      phone: '',
      email: '',
      directorPosition: '',
      directorName: '',
      authorityBasis: '',
      representativePosition: 'Инженер-проектировщик',
      representativeName: 'Миронова А.А.',
      representativeOrder: 'приказ № 04-255',
      sroName: '',
      sroOgrn: '',
      sroRegNumber: '',
      bankName: '',
      bik: '',
      settlementAccount: '',
      corrAccount: '',
    },
    customerSk: {
      fullName: 'ООО «Газпром добыча Иркутск»',
      shortName: 'ООО «Газпром добыча Иркутск»',
      inn: '3812100646',
      kpp: '',
      ogrn: '1073812008731',
      legalAddress: 'г. Иркутск',
      actualAddress: '',
      phone: '',
      email: '',
      directorPosition: '',
      directorName: '',
      authorityBasis: '',
      representativePosition: 'Зам. начальника службы',
      representativeName: 'Ионов А.Н.',
      representativeOrder: 'приказ №503/ОД от 12.08.2026 г.',
      sroName: '',
      sroOgrn: '',
      sroRegNumber: '',
      bankName: '',
      bik: '',
      settlementAccount: '',
      corrAccount: '',
    },
  },
};

const line = {
  id: 'line-1',
  objectName: 'УКПГ-45',
  rdCode: '0092.049.000-ИК1-1',
  lineNumber: '1.1',
  uniqueLineId: '000-ИК1-1-1.1',
  lineName: 'Газ сырой',
  product: 'Газ природный сырой',
  weldingNtd: 'СТО Газпром 15-1.1-002-2023',
  controlNtd: 'СТО Газпром 15-1.3-004-2023',
} as ProjectLineItem;

const lrvCatalog: LRVItem[] = [
  {
    id: 'lrv-1',
    lrvCode: 'Т-325',
    rdCode: '0092.049.000-ИК1-1',
    objectName: 'УКПГ-45',
    shortName: 'Труба БШ',
    category: 'Труба',
    diameterMm: 325,
    wallThickness: 26,
    material: 'К48',
    ntd: 'ТУ 14-3Р-137-2015',
    specQty: 75,
    unit: 'м',
    replacementLetter: '31/1/6/024-8102-ИК',
    replacementDate: '2025-06-27',
  },
  {
    id: 'lrv-2',
    lrvCode: 'ЗРА-300',
    rdCode: '0092.049.000-ИК1-1',
    objectName: 'УКПГ-45',
    shortName: 'Кран шаровой DN300',
    category: 'ЗРА',
    dn1: 300,
    diameterMm: 325,
    wallThickness: 26,
    material: '09Г2С',
    ntd: 'ТУ 3742',
    specQty: 1,
    unit: 'шт',
  },
];

const joints: WeldJoint[] = [
  {
    id: 'j-1',
    uniqueLineId: '000-ИК1-1-1.1',
    rdCode: '0092.049.000-ИК1-1',
    lineNumber: '1.1',
    jointNumber: '010',
    diameterMm: 325,
    wallThickness: 26,
    lrv1Code: 'Т-325',
    elem1Name: 'Труба БШ',
    elem1FactoryNumber: '101',
    elem1Length: '11.500',
    lrv2Code: 'ЗРА-300',
    elem2Name: 'Кран шаровой DN300',
    elem2FactoryNumber: '2799',
    elem2Length: '1.200',
    weldingDate: '2025-10-07',
    weldingMaterials: 'NITTETSU 16W Ø3,2; Аргон 100%',
  } as unknown as WeldJoint,
  {
    id: 'j-2',
    uniqueLineId: '000-ИК1-1-1.1',
    rdCode: '0092.049.000-ИК1-1',
    lineNumber: '1.1',
    jointNumber: '020',
    diameterMm: 325,
    wallThickness: 26,
    lrv1Code: 'ЗРА-300',
    elem1Name: 'Кран шаровой DN300',
    elem1FactoryNumber: '2799',
    elem1Length: '1.200',
    lrv2Code: 'Т-325',
    elem2Name: 'Труба БШ',
    elem2FactoryNumber: '102',
    elem2Length: '10.000',
    weldingDate: '2026-07-18',
    weldingMaterials: 'NITTETSU 16W Ø3,2',
  } as unknown as WeldJoint,
];

describe('aosrBuilder & Excel export (Order 344/pr Form 3)', () => {
  it('builds AOSR draft from line, joints, LRV, and facility passport', () => {
    const draft = buildDefaultAosrDraft({ facility, line, joints, lrvCatalog });

    expect(draft.workMode).toBe('contractor');
    expect(draft.executorOrgName).toBe('АО «Газстройпром»');
    expect(draft.startDate).toBe('2025-10-07');
    expect(draft.endDate).toBe('2026-07-18');
    expect(draft.lengthRows).toHaveLength(1);
    expect(draft.lengthRows[0].diameterLabel).toBe('325×26');
    expect(draft.lengthRows[0].pipesLengthM).toBe('21,5');
    expect(draft.lengthRows[0].constructionLengthM).toBe('22,7');
    expect(draft.totalConstructionLengthM).toBe('22,7');

    const p1 = formatAosrWorkPoint1Text(draft);
    expect(p1).toContain('Монтаж технологического трубопровода линии 1.1 «Газ природный сырой»');
    expect(p1).toContain('Ø325×26 — 21,5 м (Lстр — 22,7 м)');
    expect(p1).toContain('Общая строительная длина Lстр = 22,7 м.');

    // Point 3 includes pipe, ZRA with factory number 2799, and welding consumables
    expect(draft.materialsLines.some((l) => l.includes('Труба БШ'))).toBe(true);
    expect(draft.materialsLines.some((l) => l.includes('зав. № 2799'))).toBe(true);
    expect(draft.materialsLines).toContain('NITTETSU 16W Ø3,2');
    expect(draft.materialsLines).toContain('Аргон 100%');

    // Additional letters from LRV replacement
    expect(draft.additionalLetters[0]).toContain('31/1/6/024-8102-ИК');

    // Date formatting
    expect(formatAosrDateParts('2026-08-26').fullRu).toBe('«26» августа 2026 г.');

    // Valid OOXML XLSX export
    const bytes = buildAosrXlsxBinary(draft);
    const decoded = new TextDecoder().decode(bytes);
    expect(decoded).toContain('344/пр');
    expect(decoded).toContain('освидетельствования скрытых работ');
    expect(decoded).toContain('left="0.79"');
    expect(decoded).toContain('orientation="portrait"');
  });
});
