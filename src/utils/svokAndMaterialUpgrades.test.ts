import { describe, expect, it } from 'vitest';
import type { IncomingControlDocumentMeta } from '../types/incomingControl';
import type { FacilityObject, LRVItem, ProjectLineItem } from '../types/welding';
import {
  findMatchingLibraryDocs,
  inferSupportingDocType,
  normalizeDocNumber,
} from './incomingControlDocMatching';
import { compareActGeometryWithLrv } from './incomingControlGeometry';
import { parseAndValidateJointsImport } from './jointImportUtils';
import { validateLineListImportPreview } from './linelistImportValidation';
import {
  applyNonProjectSubstitution,
  clearNonProjectSubstitution,
  resolveEffectiveLrvFields,
} from './materialControlLogic';
import { canManageSvokSection } from './rbac';
import { mergeSvokImportItems, parseSvokExcelRows } from './svokExcelImport';
import { getFacilitySvokCodeList, isRdCodeInSvok } from './svokValidation';

function makeLrvItem(overrides?: Partial<LRVItem>): LRVItem {
  return {
    id: 'lrv-1',
    facilityId: 'fac-1',
    objectName: 'УКПГ-2В',
    rdCode: '1422-ТХ-01',
    lrvCode: 'Т-101',
    shortName: 'Труба 219×18',
    fullName: 'Труба бесшовная Ø219×18 ст. 09Г2С',
    material: '09Г2С',
    ntd: 'ТУ 14-3Р-1128-2007',
    manufacturer: 'ЧТПЗ',
    diameterMm: 219,
    wallThickness: 18,
    specQty: 120,
    totalSpecQty: 120,
    unit: 'м',
    ...overrides,
  };
}

function makeDoc(
  overrides: Partial<IncomingControlDocumentMeta>
): IncomingControlDocumentMeta {
  return {
    id: 'doc-1',
    facilityId: 'fac-1',
    scope: 'LIBRARY',
    docType: 'FACTORY_CERT',
    originalFilename: 'cert.pdf',
    mimeType: 'application/pdf',
    fileSizeBytes: 120000,
    sha256Hash: 'abc',
    linkedActsCount: 0,
    createdAt: '2026-04-01T10:00:00.000Z',
    ...overrides,
  };
}

describe('СВОК RBAC и валидация шифров РД', () => {
  it('разрешает доступ к СВОК только суперадминистратору и администратору ПТО', () => {
    expect(canManageSvokSection({ login: 'admin', systemRole: 'SUPERADMIN', departmentCode: 'ALL', isActive: true })).toBe(true);
    expect(canManageSvokSection({ login: 'pto_adm', systemRole: 'DEPT_ADMIN', departmentCode: 'PTO', isActive: true })).toBe(true);

    expect(canManageSvokSection({ login: 'vk_adm', systemRole: 'DEPT_ADMIN', departmentCode: 'VK', isActive: true })).toBe(false);
    expect(canManageSvokSection({ login: 'omto_adm', systemRole: 'DEPT_ADMIN', departmentCode: 'OMTO', isActive: true })).toBe(false);
    expect(canManageSvokSection({ login: 'ogs_adm', systemRole: 'DEPT_ADMIN', departmentCode: 'OGS', isActive: true })).toBe(false);
    expect(canManageSvokSection({ login: 'pil_adm', systemRole: 'DEPT_ADMIN', departmentCode: 'PIL', isActive: true })).toBe(false);
    expect(canManageSvokSection({ login: 'pto_op', systemRole: 'OPERATOR', departmentCode: 'PTO', isActive: true })).toBe(false);
    expect(canManageSvokSection({ login: 'pto_view', systemRole: 'VIEWER', departmentCode: 'PTO', isActive: true })).toBe(false);
    expect(canManageSvokSection(null)).toBe(false);
  });

  it('проверяет шифры РД лайнлиста и стыков строго против перечня СВОК объекта', () => {
    const facility: FacilityObject = {
      id: 'fac-1',
      name: 'УКПГ-2В',
      shortName: 'УКПГ-2В',
      region: 'ЯНАО',
      latitude: 70.3,
      longitude: 68.4,
      rdCodes: [
        { code: '1422-ТХ-01', title: 'Технологические трубопроводы', actualRevision: 'Изм. 2', contours: ['К-1'] },
      ],
    };
    const allowed = getFacilitySvokCodeList([facility], 'УКПГ-2В');
    expect(allowed).toEqual(['1422-ТХ-01']);
    expect(isRdCodeInSvok('1422-tx-01', allowed)).toBe(false);
    expect(isRdCodeInSvok(' 1422-тх-01 ', allowed)).toBe(true);

    const makeLine = (overrides: Partial<ProjectLineItem>): ProjectLineItem => ({
      id: 'l-1',
      objectName: 'УКПГ-2В',
      rdCode: '1422-ТХ-01',
      lineNumber: '100-А',
      uniqueLineId: '1422-ТХ-01::100-А',
      lineName: 'Линия 100-А',
      product: 'Газ',
      testContour: 'К-1',
      weldingNtd: 'СП 392',
      controlNtd: 'СП 392',
      qualityLevel: 'А',
      pipelineCategory: 'В',
      workingPressure: '10 МПа',
      workingTemperature: '20',
      rkPercent: 100,
      uzkPercent: 0,
      pvkPercent: 0,
      testDate: '2026-04-01',
      ...overrides,
    });

    const lines: ProjectLineItem[] = [
      makeLine({ id: 'l-1' }),
      makeLine({
        id: 'l-2',
        rdCode: '9999-НЕВ-СВОК',
        lineNumber: '200-Б',
        uniqueLineId: '9999-НЕВ-СВОК::200-Б',
      }),
    ];
    const lineSummary = validateLineListImportPreview(lines, [], allowed);
    expect(lineSummary.newCount).toBe(1);
    expect(lineSummary.rdMismatchCount).toBe(1);
    expect(lineSummary.rows[1].rdMismatch).toBe(true);
    expect(lineSummary.rows[1].status).toBe('invalid');

    const jointSummary = parseAndValidateJointsImport(
      [
        {
          'Шифр РД': '1422-ТХ-01',
          'Линия': '100-А',
          '№ стыка': '010',
          'Диаметр': 219,
          'Толщина': 18,
          'ЛРВ 1': 'Т-101',
          'ЛРВ 2': 'Т-101',
        },
        {
          'Шифр РД': 'FAKE-RD',
          'Линия': '100-А',
          '№ стыка': '020',
          'Диаметр': 219,
          'Толщина': 18,
        },
      ],
      [lines[0]],
      [makeLrvItem()],
      [],
      [],
      'УКПГ-2В',
      '',
      allowed
    );
    expect(jointSummary.rows[0].rdMismatch).toBe(false);
    expect(jointSummary.rows[1].rdMismatch).toBe(true);
    expect(jointSummary.rows[1].status).toBe('error');
  });
});

describe('Неразрушающая непроектная замена материала и сверка геометрии', () => {
  it('накладывает непроектную замену приоритетным слоем без затирания проектных данных', () => {
    const projectItem = makeLrvItem();
    const substituted = applyNonProjectSubstitution(projectItem, {
      letterNumber: 'П-45/1',
      letterDate: '2026-04-10',
      approvedBy: 'ГИП Иванов И.И.',
      reason: 'Замена сортамента по письму Заказчика',
      replacementShortName: 'Труба 219×20',
      replacementMaterial: '10Г2ФБЮ',
      replacementNtd: 'ТУ 14-162-55-99',
      replacementManufacturer: 'ВМЗ',
      replacementDiameterMm: 219,
      replacementWallThickness: 20,
    });

    // Базовые проектные поля самого LRVItem не перезаписаны
    expect(substituted.shortName).toBe('Труба 219×18');
    expect(substituted.material).toBe('09Г2С');
    expect(substituted.wallThickness).toBe(18);
    expect(substituted.manufacturer).toBe('ЧТПЗ');

    const resolved = resolveEffectiveLrvFields(substituted);
    expect(resolved.isSubstituted).toBe(true);
    expect(resolved.effective.shortName).toBe('Труба 219×20');
    expect(resolved.effective.material).toBe('10Г2ФБЮ');
    expect(resolved.effective.wallThickness).toBe(20);
    expect(resolved.effective.manufacturer).toBe('ВМЗ');
    expect(resolved.projectBaseline.shortName).toBe('Труба 219×18');
    expect(resolved.projectBaseline.wallThickness).toBe(18);

    // Откат замены возвращает исходную проектную позицию
    const reverted = clearNonProjectSubstitution(substituted);
    const resolvedAfterRevert = resolveEffectiveLrvFields(reverted);
    expect(resolvedAfterRevert.isSubstituted).toBe(false);
    expect(resolvedAfterRevert.effective.wallThickness).toBe(18);
    expect(resolvedAfterRevert.effective.material).toBe('09Г2С');
  });

  it('сверяет геометрию акта ВК с эффективными размерами позиции ЛРВ', () => {
    const projectItem = makeLrvItem();
    expect(compareActGeometryWithLrv('Ø219×18', projectItem).status).toBe('match');
    expect(compareActGeometryWithLrv('Ø219×20', projectItem).status).toBe('mismatch');
    expect(compareActGeometryWithLrv('', projectItem).status).toBe('empty');
    expect(compareActGeometryWithLrv('нестандарт', projectItem).status).toBe('unparsed');
    expect(compareActGeometryWithLrv('Ø219×18', undefined).status).toBe('no_lrv');

    const substituted = applyNonProjectSubstitution(projectItem, {
      letterNumber: 'П-45/1',
      letterDate: '2026-04-10',
      approvedBy: 'ГИП',
      reason: 'Замена стенки',
      replacementDiameterMm: 219,
      replacementWallThickness: 20,
    });
    expect(compareActGeometryWithLrv('Ø219×20', substituted).status).toBe('match');
    expect(compareActGeometryWithLrv('Ø219×18', substituted).status).toBe('mismatch');
  });
});

describe('Поиск сканов в библиотеке по реквизитам документа', () => {
  it('нормализует номера с префиксами №/# и находит подходящий скан с приоритетом типа и даты', () => {
    expect(normalizeDocNumber(' № 3421-А ')).toBe('3421-А');
    expect(normalizeDocNumber('#12/2026')).toBe('12/2026');

    const docs: IncomingControlDocumentMeta[] = [
      makeDoc({
        id: 'd-other',
        docType: 'LETTER',
        docNumber: '3421-А',
        docDate: '2026-03-01',
      }),
      makeDoc({
        id: 'd-cert-exact',
        docType: 'FACTORY_CERT',
        docNumber: '№ 3421-а',
        docDate: '2026-03-15',
      }),
    ];

    const matched = findMatchingLibraryDocs(docs, {
      docNumber: '3421-А',
      docDate: '2026-03-15',
      docType: 'FACTORY_CERT',
    });
    expect(matched.map((d) => d.id)).toEqual(['d-cert-exact', 'd-other']);

    expect(inferSupportingDocType('Письмо о согласовании замены')).toBe('LETTER');
    expect(inferSupportingDocType('Свидетельство НАКС')).toBe('NAKS_CERT');
    expect(inferSupportingDocType('Акт проверки СТС')).toBe('STS_ACT');
    expect(inferSupportingDocType('Паспорт изделия')).toBe('FACTORY_CERT');
  });
});

describe('Импорт СВОК из Excel', () => {
  it('распознаёт столбцы с синонимами, выявляет дубли в файле и пустые шифры, и объединяет в режимах upsert и add_only', () => {
    const existing = [
      { code: '1422-ТХ-01', title: 'Старое наименование', actualRevision: 'Изм. 1' },
    ];
    const rawRows = [
      { 'Шифр РД': '1422-ТХ-01', 'Наименование комплекта': 'Трубопроводы УКПГ', 'Ревизия': 'Изм. 2' },
      { 'Шифр РД': '1422-ТХ-02', 'Наименование': 'Факельное хозяйство', 'Актуальная ревизия': '0' },
      { 'Шифр РД': '1422-ТХ-02', 'Наименование': 'Дубль в файле', 'Актуальная ревизия': '1' },
      { 'Шифр РД': '', 'Наименование': 'Без шифра', 'Актуальная ревизия': '0' },
    ];

    const parsedUpsert = parseSvokExcelRows(rawRows, existing, 'upsert');
    expect(parsedUpsert.map((r) => r.status)).toEqual([
      'update',
      'new',
      'duplicate_in_file',
      'invalid',
    ]);

    const mergedUpsert = mergeSvokImportItems(existing, parsedUpsert, 'upsert');
    expect(mergedUpsert.addedCount).toBe(1);
    expect(mergedUpsert.updatedCount).toBe(1);
    expect(mergedUpsert.skippedCount).toBe(2);
    expect(mergedUpsert.nextItems).toEqual([
      { code: '1422-ТХ-01', title: 'Трубопроводы УКПГ', actualRevision: 'Изм. 2' },
      { code: '1422-ТХ-02', title: 'Факельное хозяйство', actualRevision: '0' },
    ]);

    const parsedAddOnly = parseSvokExcelRows(rawRows, existing, 'add_only');
    expect(parsedAddOnly[0].status).toBe('skip');
    const mergedAddOnly = mergeSvokImportItems(existing, parsedAddOnly, 'add_only');
    expect(mergedAddOnly.addedCount).toBe(1);
    expect(mergedAddOnly.updatedCount).toBe(0);
    expect(mergedAddOnly.nextItems[0]).toEqual({
      code: '1422-ТХ-01',
      title: 'Старое наименование',
      actualRevision: 'Изм. 1',
    });
  });

  it('импортирует необязательный 4-й столбец Подобъект и сохраняет существующий подобъект при его отсутствии в файле', () => {
    const existing = [
      {
        code: '1422-ТХ-01',
        title: 'Трубопроводы',
        actualRevision: 'Изм. 1',
        subObjectName: 'Текущий подобъект',
      },
      {
        code: '1422-ТХ-02',
        title: 'Сбросные линии',
        actualRevision: '0',
        subObjectName: 'Старый подобъект',
      },
    ];
    const rawRows = [
      {
        'Шифр РД': '1422-ТХ-01',
        'Наименование комплекта': 'Трубопроводы обновленные',
        'Актуальная ревизия': 'Изм. 2',
        'Подобъект': '',
      },
      {
        'Шифр РД': '1422-ТХ-02',
        'Наименование комплекта': 'Сбросные линии',
        'Актуальная ревизия': 'Изм. 1',
        'Подобъект': 'Внутриплощадочные сети технологического газа',
      },
      {
        'Шифр РД': '1422-ТХ-03',
        'Наименование комплекта': 'Узел подключения',
        'Актуальная ревизия': '0',
        'Подобъект': 'Узел замера газа',
      },
    ];

    const parsed = parseSvokExcelRows(rawRows, existing, 'upsert');
    const merged = mergeSvokImportItems(existing, parsed, 'upsert');

    expect(merged.updatedCount).toBe(2);
    expect(merged.addedCount).toBe(1);
    expect(merged.nextItems).toEqual([
      {
        code: '1422-ТХ-01',
        title: 'Трубопроводы обновленные',
        actualRevision: 'Изм. 2',
        subObjectName: 'Текущий подобъект',
      },
      {
        code: '1422-ТХ-02',
        title: 'Сбросные линии',
        actualRevision: 'Изм. 1',
        subObjectName: 'Внутриплощадочные сети технологического газа',
      },
      {
        code: '1422-ТХ-03',
        title: 'Узел подключения',
        actualRevision: '0',
        subObjectName: 'Узел замера газа',
      },
    ]);
  });
});
