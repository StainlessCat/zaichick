import { describe, expect, it } from 'vitest';
import type { LRVItem, ProjectLineItem, WeldJoint } from '../../../types/welding';
import {
  buildInitialLineSpecificationItems,
  classifyLrvSection,
  formatPipeMetersRu,
  formatPnMpaWithKgf,
  renumberSpecificationItems,
} from '../specificationBuilder';
import { buildLineSpecificationXlsxBinary } from '../print/specificationExcelExport';

const line = {
  id: 'line-1',
  objectName: 'УКПГ-45',
  rdCode: '0092-ИК3-2',
  lineNumber: 'СО1.6/3',
  uniqueLineId: 'LINE-SPEC-1',
  lineName: 'Инженерные коммуникации',
} as ProjectLineItem;

const lrvCatalog: LRVItem[] = [
  {
    id: 'l1',
    lrvCode: 'Т-1',
    rdCode: '0092-ИК3-2',
    objectName: 'УКПГ-45',
    shortName: 'Труба БШ',
    fullName: 'Труба БШ С-57,0х6,0-К48-t60/60',
    masterSubcategory: 'tube',
    diameterMm: 57,
    wallThickness: 6,
    material: 'К48',
    ntd: 'ТУ 14-3Р-137-2015',
    specQty: 21.675,
    unit: 'м',
  },
  {
    id: 'l2',
    lrvCode: 'О-1',
    rdCode: '0092-ИК3-2',
    objectName: 'УКПГ-45',
    shortName: 'Отвод 90',
    fullName: 'Отвод ОК I 90-57(6К48)',
    masterSubcategory: 'sdt',
    dn1: 50,
    pnMpa: '12,5',
    diameterMm: 57,
    wallThickness: 6,
    material: '09Г2С',
    ntd: 'ТУ 1469-017-38948552-2015',
    specQty: 8,
    unit: 'шт',
  },
  {
    id: 'l3',
    lrvCode: 'ОП-1',
    rdCode: '0092-ИК3-2',
    objectName: 'УКПГ-45',
    shortName: 'Опора хомутовая ОХК',
    masterSubcategory: 'equip',
    diameterMm: 57,
    wallThickness: 0,
    material: '09Г2С',
    ntd: 'ТТП 9100-2024',
    specQty: 9,
    unit: 'шт',
  },
];

const joints: WeldJoint[] = [
  {
    id: 'j1',
    uniqueLineId: 'LINE-SPEC-1',
    rdCode: '0092-ИК3-2',
    lineNumber: 'СО1.6/3',
    diameterMm: 57,
    wallThickness: 6,
    lrv1Code: 'Т-1',
    elem1Name: 'Труба БШ',
    elem1Material: 'К48',
    elem1Ntd: 'ТУ 14-3Р-137-2015',
    elem1Length: '11.500',
    elem1FactoryNumber: '101',
    lrv2Code: 'О-1',
    elem2Name: 'Отвод 90',
    elem2Material: '09Г2С',
    elem2Ntd: 'ТУ 1469',
    elem2FactoryNumber: 'OTV-1',
  } as unknown as WeldJoint,
  {
    id: 'j2',
    uniqueLineId: 'LINE-SPEC-1',
    rdCode: '0092-ИК3-2',
    lineNumber: 'СО1.6/3',
    diameterMm: 57,
    wallThickness: 6,
    lrv1Code: 'О-1',
    elem1Name: 'Отвод 90',
    elem1Material: '09Г2С',
    elem1Ntd: 'ТУ 1469',
    elem1FactoryNumber: 'OTV-1',
    lrv2Code: 'Т-1',
    elem2Name: 'Труба БШ',
    elem2Material: 'К48',
    elem2Ntd: 'ТУ 14-3Р-137-2015',
    elem2Length: '10.175',
    elem2FactoryNumber: '102',
  } as unknown as WeldJoint,
];

describe('specificationBuilder & Excel export (GOST 32569-2013 Form 1)', () => {
  it('classifies LRV items into 3 blocks and formats PN and pipe meters accurately', () => {
    expect(classifyLrvSection(lrvCatalog[0])).toBe(1);
    expect(classifyLrvSection(lrvCatalog[1])).toBe(2);
    expect(classifyLrvSection(lrvCatalog[2])).toBe(3);
    // DB-loaded items have category='Труба' and masterSubcategory=undefined
    expect(
      classifyLrvSection({
        category: 'Труба',
        shortName: 'Труба',
        fullName: 'Труба ОШ-Е-1020х27,3-I-К60',
      })
    ).toBe(1);
    expect(
      classifyLrvSection({
        shortName: 'Труба БШ 108х6',
        fullName: '',
      })
    ).toBe(1);
    expect(
      classifyLrvSection({
        category: 'Отвод',
        shortName: 'Отвод П90',
        fullName: '',
      })
    ).toBe(2);
    expect(formatPnMpaWithKgf('12,5')).toBe('12,5 (125)');
    expect(formatPnMpaWithKgf('16')).toBe('16,0 (160)');
    expect(formatPipeMetersRu(21.675)).toBe('21,675 м');
    expect(formatPipeMetersRu(0.11)).toBe('0,110 м');
  });

  it('prevents double-counting fittings by unique factory number and sums pipe lengths cleanly', () => {
    const items = buildInitialLineSpecificationItems({ line, joints, lrvCatalog });
    expect(items).toHaveLength(2);
    // Block 1: pipe
    expect(items[0].sectionNo).toBe(1);
    expect(items[0].positionNumber).toBe('1');
    expect(items[0].sizeText).toBe('57×6');
    expect(items[0].quantityText).toBe('21,675 м');
    // Block 2: elbow appears in 2 joints with SAME factory number OTV-1 -> counted as 1 шт, not 2!
    expect(items[1].sectionNo).toBe(2);
    expect(items[1].positionNumber).toBe('2');
    expect(items[1].sizeText).toBe('50');
    expect(items[1].pnText).toBe('12,5 (125)');
    expect(items[1].quantityText).toBe('1 шт');

    // Renumbering preserves section order 1 -> 2 -> 3
    const withSec3 = renumberSpecificationItems([
      ...items,
      {
        id: 's3',
        sectionNo: 3,
        positionNumber: '99',
        name: 'Опора ОХК',
        sizeText: '',
        pnText: '',
        materialNtd: '09Г2С, ТТП 9100-2024',
        quantityText: '9 шт',
        sortOrder: 5,
      },
    ]);
    expect(withSec3.map((i) => i.positionNumber)).toEqual(['1', '2', '3']);

    // Valid OOXML XLSX export
    const bytes = buildLineSpecificationXlsxBinary({
      lineNumber: 'СО1.6/3',
      lineDesignation: '0092-ИК3-2 изм. 1 линии СО1.6/3',
      smuName: 'АО «Ленгазспецстрой»',
      mountingLeadName: 'Голобоков А.О.',
      items: withSec3,
    });
    const decoded = new TextDecoder().decode(bytes);
    expect(decoded).toContain('ГОСТ 32569-2013');
    expect(decoded).toContain('1. СВЕДЕНИЯ О ТРУБОПРОВОДАХ');
    expect(decoded).toContain('3. СВЕДЕНИЯ О КРЕПЁЖНЫХ ДЕТАЛЯХ И ПРОКЛАДКАХ');
    expect(decoded).toContain('left="0.79"');
    expect(decoded).toContain('orientation="portrait"');
  });
});
