import { describe, expect, it } from 'vitest';
import type { FacilityObject, ProjectLineItem, WeldJoint, WelderProfile } from '../../../types/welding';
import {
  buildGostForm5Rows,
  buildVsnForm23Rows,
  buildWelderListHeaderContext,
  detectWelderListFormType,
  formatSurnameWithInitials,
} from '../welderListBuilder';
import {
  buildGostForm5XlsxBinary,
  buildVsnForm23XlsxBinary,
} from '../print/welderListExcelExport';

const sampleFacility: FacilityObject = {
  id: 'fac-1',
  name: 'УКПГ-45',
  shortName: 'УКПГ-45',
  projectName: 'Обустройство Ковыктинского ГКМ',
  objectFullName: 'Установка комплексной подготовки газа (УКПГ-45)',
  subObjectName: 'Этап 13.1',
  region: 'РФ, Иркутская область',
  address: 'Казачинско-Ленский район',
  latitude: 56.1,
  longitude: 107.6,
  organizations: {
    customer: { shortName: 'АО «Газстройпром»', fullName: 'АО «Газстройпром»' } as never,
    contractor: { shortName: 'АО «Ленгазспецстрой»', fullName: 'АО «Ленгазспецстрой»' } as never,
    designer: { shortName: '', fullName: '' } as never,
    customerSk: { shortName: '', fullName: '' } as never,
  },
  rdCodes: [
    {
      code: '0092.049.Р.13/1.0004.УКПГ.045.0921.000-ИК3-2',
      title: 'Инженерные коммуникации в районе теплообменников',
      actualRevision: '1',
      contours: ['К-1'],
    },
  ],
};

const gostLine = {
  id: 'line-gost',
  objectName: 'УКПГ-45',
  rdCode: '0092.049.Р.13/1.0004.УКПГ.045.0921.000-ИК3-2',
  lineNumber: 'СО1.6/3',
  uniqueLineId: 'LINE-GOST-1',
  weldingNtd: 'ГОСТ 32569-2013',
  controlNtd: 'ГОСТ 32569-2013',
} as ProjectLineItem;

const vsnLine = {
  id: 'line-vsn',
  objectName: 'УКПГ-45',
  rdCode: '0092.049.Р.13/1.0004.УКПГ.045.0921.000-ИК3-2',
  lineNumber: '1.1',
  uniqueLineId: 'LINE-VSN-1',
  weldingNtd: 'СТО Газпром 15-1.1-002-2023',
  controlNtd: 'СТО Газпром 15-1.3-004-2023',
} as ProjectLineItem;

const welders: WelderProfile[] = [
  {
    stamp: 'ЕМЕВ',
    fullName: 'Хайдаров Отабек Толиб Угли',
    qualificationGrade: '6 разряд',
    certNumber: 'ТОР-5АЦ-I-11624',
    kssJournalNumber: 'Журнал КСС №1',
    stampOrderNumber: 'ПЗ/ОД/87',
    stampOrderDate: '2025-06-09',
    allowedMethods: ['РАД', 'РД'],
    naksCerts: [
      {
        weldingType: 'РАД',
        certNumber: 'ТОР-5АЦ-I-11624',
        issueDate: '2024-02-01',
        attestationCenter: 'ООО АЦ "НАКС-Хабаровск"',
        opoGroups: [{ group: 'НГДО', points: ['1'] }],
      },
      {
        weldingType: 'РД',
        certNumber: 'ТОР-5АЦ-I-99999',
        issueDate: '2024-03-10',
        protocolNumber: 'ПРОТ-55',
        attestationCenter: 'ООО АЦ "НАКС-Хабаровск"',
      },
    ],
  },
];

const joints: WeldJoint[] = [
  {
    id: 'j-1',
    uniqueLineId: 'LINE-GOST-1',
    rdCode: gostLine.rdCode,
    lineNumber: gostLine.lineNumber,
    weldingType: 'РАД+РД',
    welderStamp: 'ЕМЕВ',
    brigadeStamp: 'БР-07',
    labConclusions: {
      ВИК: {
        reportNumber: 'ВИК-1',
        date: '2026-01-10',
        result: 'Годен',
        inspector: 'Нестеренко Максим Сергеевич',
      },
    },
  } as unknown as WeldJoint,
  {
    id: 'j-2',
    uniqueLineId: 'LINE-VSN-1',
    rdCode: vsnLine.rdCode,
    lineNumber: vsnLine.lineNumber,
    weldingType: 'РАД',
    welderStamp: 'ЕМЕВ',
  } as unknown as WeldJoint,
];

describe('welderListBuilder & Excel export', () => {
  it('auto-detects GOST vs VSN form type from line NTD and abbreviates multi-word patronymics', () => {
    expect(detectWelderListFormType(gostLine)).toBe('GOST_32569_FORM_5');
    expect(detectWelderListFormType(vsnLine)).toBe('VSN_012_FORM_2_3');
    expect(formatSurnameWithInitials('Хайдаров Отабек Толиб Угли')).toBe('Хайдаров О.Т.У.');
  });

  it('builds Form 5 GOST with 2 rows for 2 methods, personal vs brigade stamp, and auto defectoscopists', () => {
    const rows = buildGostForm5Rows({
      line: gostLine,
      facility: sampleFacility,
      joints,
      welders,
    });
    expect(rows).toHaveLength(3); // РАД + РД + дефектоскопист
    expect(rows[0].shortName).toBe('Хайдаров О.Т.У.');
    expect(rows[0].specialty).toBe('Сварщик РАД');
    expect(rows[0].personalStamp).toBe('ЕМЕВ');
    expect(rows[0].stampNumber).toBe('БР-07');
    expect(rows[1].specialty).toBe('Сварщик РД');
    expect(rows[2].kind).toBe('defectoscopist');
    expect(rows[2].shortName).toBe('Нестеренко М.С.');
    expect(rows[2].personalStamp).toBe('-');

    const header = buildWelderListHeaderContext(gostLine, sampleFacility);
    expect(header.rdCodeWithRevision).toContain('изм.\u00A01');

    const xlsx = buildGostForm5XlsxBinary({
      header,
      rows,
      weldingLeadName: 'Голобоков А.О.',
      mountingLeadName: 'Голобоков А.О.',
    });
    const text = new TextDecoder().decode(xlsx);
    expect(text).toContain('ГОСТ 32569-2013');
    expect(text).toContain('left="0.79"');
    expect(text).toContain('orientation="portrait"');
  });

  it('builds Form 2.3 VSN with ONLY certs matching methods used on line and protocol fallback to certNumber', () => {
    const rows = buildVsnForm23Rows({
      line: vsnLine,
      facility: sampleFacility,
      joints,
      welders,
    });
    // Only РАД was used on vsnLine, so РД cert ТОР-5АЦ-I-99999 must NOT be included!
    expect(rows).toHaveLength(1);
    expect(rows[0].admissionMethod).toBe('РАД');
    expect(rows[0].protocolNumber).toBe('ТОР-5АЦ-I-11624');
    expect(rows[0].stampAndOrder).toContain('приказ №\u00A0ПЗ/ОД/87 от 09.06.25');

    const header = buildWelderListHeaderContext(vsnLine, sampleFacility);
    const xlsx = buildVsnForm23XlsxBinary({
      header,
      rows,
      documentDate: '2026-12-21',
      weldingLeadName: 'Голобоков А.О.',
      mountingLeadName: 'Голобоков А.О.',
    });
    const text = new TextDecoder().decode(xlsx);
    expect(text).toContain('Форма № 2.3');
    expect(text).toContain('ВСН 012-88');
    expect(text).toContain('left="0.79"');
    expect(text).toContain('orientation="portrait"');
  });
});
