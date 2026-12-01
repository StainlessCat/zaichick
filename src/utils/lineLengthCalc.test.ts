import { describe, expect, it } from 'vitest';
import { LRVItem, WeldJoint } from '../types/welding';
import {
  calculateLineActualLength,
  extractParentPipeNumber,
  normalizeElementFactoryNumber,
  parseElementLengthMeters,
} from './lineLengthCalc';

function makeJoint(overrides: Partial<WeldJoint>): WeldJoint {
  return {
    id: `j-${overrides.jointNumber || '010'}`,
    objectName: 'УКПГ-1С',
    rdCode: '01-ГП',
    contour: 'К-1',
    lineNumber: '01-ГП-1.1',
    uniqueLineId: '01-ГП-01-ГП-1.1',
    jointNumber: '010',
    jointKind: 'Стыковое',
    jointType: 'Монтажный',
    diameterMm: 530,
    diameterInch: '20',
    wallThickness: 10,
    lrv1Code: '',
    elem1Name: 'Труба 530х10',
    elem1Material: '09Г2С',
    elem1Ntd: 'ГОСТ 20295',
    lrv2Code: '',
    elem2Name: 'Труба 530х10',
    elem2Material: '09Г2С',
    elem2Ntd: 'ГОСТ 20295',
    weldingType: 'РД',
    weldingDate: '2026-06-10',
    welderStamp: 'А01',
    weldingMaterials: 'ОК 53.70',
    ambientTemp: '+10',
    responsiblePerson: 'Иванов И.И.',
    welderFullName: 'Сидоров А.П.',
    welderCertNumber: 'НАКС-1',
    techCardNumber: 'ТК-1',
    vikResult: 'Годен',
    vikDate: '2026-06-10',
    vikInspector: 'Петров',
    ndtType: 'РК',
    ndtDate: '2026-06-11',
    ndtResult: 'Годен',
    ndtInspector: 'Петров',
    dupNdtType: 'Не требуется',
    dupNdtDate: '',
    dupNdtResult: 'Не проводился',
    dupNdtInspector: '',
    updatedAt: '2026-06-11T00:00:00Z',
    updatedBy: 'admin',
    ...overrides,
  };
}

describe('lineLengthCalc — расчёт фактической длины линии по паспортам стыков', () => {
  it('парсит длины в метрах и нормализует заводские номера с сохранением дроби катушек', () => {
    expect(parseElementLengthMeters('11,45')).toBe(11.45);
    expect(parseElementLengthMeters('0.45 м')).toBe(0.45);
    expect(parseElementLengthMeters('—')).toBeNull();
    expect(parseElementLengthMeters('0')).toBeNull();

    expect(normalizeElementFactoryNumber('4812 / 1')).toBe('4812/1');
    expect(normalizeElementFactoryNumber('№ 4812/2')).toBe('4812/2');
    expect(normalizeElementFactoryNumber('б/н')).toBeNull();
    expect(normalizeElementFactoryNumber('—')).toBeNull();
    expect(normalizeElementFactoryNumber('Нет')).toBeNull();

    expect(extractParentPipeNumber('4812/1')).toBe('4812');
    expect(extractParentPipeNumber('4812/3')).toBe('4812');
    expect(extractParentPipeNumber('4812')).toBeNull();
  });

  it('учитывает целую трубу 1 раз, а катушки через дробь (4812/1, 4812/2, 4812/3) — как отдельные отрезки', () => {
    const joints: WeldJoint[] = [
      // Стык 010: Фланец б/н (k=1) + Труба 4812/1 (3.20 м)
      makeJoint({
        jointNumber: '010',
        elem1Name: 'Фланец воротниковый Ø530',
        elem1FactoryNumber: 'б/н',
        elem1Length: '0.15',
        elem2Name: 'Труба 530х10',
        elem2FactoryNumber: '4812/1',
        elem2Length: '3.20',
      }),
      // Стык 020: перепутаны местами Э1/Э2 — Отвод б/н (k=2) + Труба 4812/1 (3.20 м)
      makeJoint({
        jointNumber: '020',
        elem1Name: 'Отвод 90° Ø530',
        elem1FactoryNumber: '',
        elem1Length: '0.80',
        elem2Name: 'Труба 530х10',
        elem2FactoryNumber: '4812 / 1',
        elem2Length: '3,20',
      }),
      // Стык 030: Отвод б/н (k=2) + Катушка 4812/2 (4.50 м)
      makeJoint({
        jointNumber: '030',
        elem1Name: 'Отвод 90° Ø530',
        elem1FactoryNumber: '-',
        elem1Length: '0.80',
        elem2Name: 'Труба 530х10',
        elem2FactoryNumber: '4812/2',
        elem2Length: '4.50',
      }),
      // Стык 040: Катушка 4812/2 (4.50 м) + Катушка 4812/3 (3.70 м)
      makeJoint({
        jointNumber: '040',
        elem1Name: 'Труба 530х10',
        elem1FactoryNumber: '4812/2',
        elem1Length: '4.50',
        elem2Name: 'Труба 530х10',
        elem2FactoryNumber: '4812/3',
        elem2Length: '3.70',
      }),
    ];

    const summary = calculateLineActualLength(joints);
    // Трубы (точные зав.№): 3.20 + 4.50 + 3.70 = 11.40 м
    // Фланец (k=1): 0.15 м; Отвод (2 упоминания / 2): 0.80 м -> СДТ = 0.95 м
    expect(summary.pipesLengthM).toBe(11.4);
    expect(summary.fittingsValvesLengthM).toBe(0.95);
    expect(summary.totalLengthM).toBe(12.35);
    expect(summary.exactLengthM).toBe(11.4);
    expect(summary.estimatedLengthM).toBe(0.95);
    expect(summary.numberedElementsCount).toBe(3);
    expect(summary.warnings).toHaveLength(0);
  });

  it('правильно делит длину по диаметрам, учитывает тройники (k=3) и исключает вырезанные/угловые стыки и штуцеры', () => {
    const lrvMap = new Map<string, LRVItem>([
      [
        'LRV-TEE',
        {
          id: 'lrv-1',
          lrvCode: 'LRV-TEE',
          rdCode: '01-ГП',
          objectName: 'УКПГ-1С',
          shortName: 'Тройник 530х219',
          category: 'Тройник',
          material: '09Г2С',
          ntd: 'ГОСТ 17376',
          diameterMm: 530,
          wallThickness: 10,
          specQty: 1,
          unit: 'шт',
        },
      ],
    ]);

    const joints: WeldJoint[] = [
      // Магистраль Ø530: Труба №101 (10.0 м) + Тройник б/н (0.90 м)
      makeJoint({
        jointNumber: '010',
        diameterMm: 530,
        elem1Name: 'Труба 530х10',
        elem1FactoryNumber: '101',
        elem1Length: '10.0',
        lrv2Code: 'LRV-TEE',
        elem2Name: 'Тройник 530х219',
        elem2DiameterMm: 530,
        elem2FactoryNumber: 'б/н',
        elem2Length: '0.90',
      }),
      // Магистраль Ø530: Тройник б/н (0.90 м) + Труба №102 (8.0 м)
      makeJoint({
        jointNumber: '020',
        diameterMm: 530,
        lrv1Code: 'LRV-TEE',
        elem1Name: 'Тройник 530х219',
        elem1DiameterMm: 530,
        elem1FactoryNumber: 'б/н',
        elem1Length: '0.90',
        elem2Name: 'Труба 530х10',
        elem2FactoryNumber: '102',
        elem2Length: '8.0',
      }),
      // Ответвление Ø219: Тройник б/н (0.90 м, Ø530) + Труба №201 (4.20 м, Ø219)
      makeJoint({
        jointNumber: '030',
        diameterMm: 219,
        lrv1Code: 'LRV-TEE',
        elem1Name: 'Тройник 530х219',
        elem1DiameterMm: 530,
        elem1FactoryNumber: 'б/н',
        elem1Length: '0.90',
        elem2Name: 'Труба 219х8',
        elem2DiameterMm: 219,
        elem2FactoryNumber: '201',
        elem2Length: '4.20',
      }),
      // Угловая врезка бобышки — исключается полностью
      makeJoint({
        jointNumber: '040',
        jointKind: 'Угловое',
        diameterMm: 57,
        elem1Name: 'Труба 530х10',
        elem1FactoryNumber: '101',
        elem1Length: '10.0',
        elem2Name: 'Бобышка',
        elem2Length: '0.10',
      }),
      // Вырезанный стык — исключается полностью
      makeJoint({
        jointNumber: '011',
        diameterMm: 530,
        repairAction: 'Вырезано',
        elem1Name: 'Труба 530х10',
        elem1FactoryNumber: '999',
        elem1Length: '11.5',
        elem2Name: 'Труба 530х10',
        elem2FactoryNumber: '998',
        elem2Length: '11.5',
      }),
    ];

    const summary = calculateLineActualLength(joints, lrvMap);
    expect(summary.excludedAngularJointsCount).toBe(1);
    expect(summary.excludedCutOutJointsCount).toBe(1);
    expect(summary.byDiameter).toHaveLength(2);
    // Ø530: 10.0 + 8.0 (трубы) + 0.90 (тройник 3*0.90/3) = 18.90 м
    expect(summary.byDiameter[0].diameterMm).toBe(530);
    expect(summary.byDiameter[0].pipesLengthM).toBe(18);
    expect(summary.byDiameter[0].fittingsValvesLengthM).toBe(0.9);
    expect(summary.byDiameter[0].totalLengthM).toBe(18.9);
    // Ø219: 4.20 м
    expect(summary.byDiameter[1].diameterMm).toBe(219);
    expect(summary.byDiameter[1].pipesLengthM).toBe(4.2);
    expect(summary.byDiameter[1].totalLengthM).toBe(4.2);
    expect(summary.totalLengthM).toBe(23.1);
  });

  it('выявляет конфликт длин, превышение числа стыков, смешение целой трубы с катушкой и пропуски длин', () => {
    const joints: WeldJoint[] = [
      makeJoint({
        jointNumber: '010',
        elem1Name: 'Труба 530х10',
        elem1FactoryNumber: '4812',
        elem1Length: '11.40',
        elem2Name: 'Труба 530х10',
        elem2FactoryNumber: '4812/1',
        elem2Length: '3.20',
      }),
      makeJoint({
        jointNumber: '020',
        elem1Name: 'Труба 530х10',
        elem1FactoryNumber: '4812',
        elem1Length: '11.04', // опечатка vs 11.40
        elem2Name: 'Труба 530х10',
        elem2FactoryNumber: '5001',
        elem2Length: '', // не заполнена длина
      }),
      makeJoint({
        jointNumber: '030',
        elem1Name: 'Труба 530х10',
        elem1FactoryNumber: '4812',
        elem1Length: '11.40', // 3-й стык для одной трубы
        elem2Name: 'Фланец Ø530',
        elem2FactoryNumber: 'б/н',
        elem2Length: '0.12',
      }),
    ];

    const summary = calculateLineActualLength(joints);
    const kinds = summary.warnings.map((w) => w.kind);
    expect(kinds).toContain('length_conflict');
    expect(kinds).toContain('excess_mentions');
    expect(kinds).toContain('parent_and_spool_mix');
    expect(kinds).toContain('missing_lengths');
    expect(summary.missingLengthJointNumbers).toEqual(['020']);
    // Каноническая длина 4812 = 11.40 (встретилась 2 раза против 1 раза 11.04)
    const pipe4812 = summary.numberedElements.find((e) => e.factoryNumber === '4812');
    expect(pipe4812?.lengthM).toBe(11.4);
    expect(pipe4812?.hasLengthConflict).toBe(true);
    expect(pipe4812?.hasExcessMentions).toBe(true);
  });
});
