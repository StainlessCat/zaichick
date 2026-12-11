import { describe, expect, it } from 'vitest';
import { WelderAdmissionSheet, WelderProfile } from '../types/welding';
import { buildAdmissionSheetXlsxBinary } from './excel/admissionSheetExcel';
import {
  buildWeldersTemplateWorkbookXlsxBinary,
  buildWeldersWorkbookSheets,
  mergeImportedWelder,
  normalizeImportDateToIso,
  parseWeldersImportJson,
  parseWeldersImportRows,
  parseWeldersImportWorkbook,
} from './welderImportExport';
import {
  createPipeScopeColumn,
  syncCertFlatFieldsFromScopeColumns,
} from './naksScopeColumns';
import {
  NAKS_OPO_GROUPS_CATALOG,
  parseWeldingExperienceYears,
  validateWeldingExperienceInput,
} from './naksScopeUtils';
import { createEmptyAdmissionSheet } from './admissionSheetUtils';
import {
  applyAdmissionSheetTemplate,
  applyWelderTemplate,
  collectAdmissionSheetSuggestions,
  collectWelderFieldSuggestions,
} from './welderSuggestions';

const SAMPLE_SHEET: WelderAdmissionSheet = {
  id: 'as-1',
  number: 'А-11',
  date: '2026-08-29',
  objectName: 'КС-9 «Дальнереченская»',
  naksCertNumber: 'ТОР-5АЦ-I-12934',
  weldingType: 'РД',
  ntdAndTechCards: 'СТО Газпром 15-1.1-002-2023 изм. 1; ЛГСС-РД-9373',
  kssStamps: 'ДС-13; ДС-14',
  kssMaterialGrade: '2 (М03), К60',
  kssDetailType: 'Т',
  kssSeamType: 'СШ',
  kssWeldLayers: 'К, Зп, О',
  kssDiameterMm: 1020,
  kssWallThicknessMm: 21,
  kssJointType: 'С; ос(бп)',
  kssPosition: 'В1',
  kssEquipment: 'СТИЛАРК EVOTIG 350 P DC',
  kssElectrodes: '(Б) Ligans SG 52 TP, Nittetsu L-60LT',
  controlNtd: 'СТО Газпром 15-1.3-004-2023 изм. 1',
  controlResults: [
    {
      kssStamp: 'ДС-13',
      vikResult: 'удовлетворительно, № ДС-13 от 28.08.2026',
      rkResult: 'удовлетворительно, № ДС-13 от 28.08.2026',
      uzkResult: 'удовлетворительно, № ДС-13 от 28.08.2026',
    },
    {
      kssStamp: 'ДС-14',
      vikResult: 'удовлетворительно, № ДС-14 от 28.08.2026',
      rkResult: 'удовлетворительно, № ДС-14 от 28.08.2026',
      uzkResult: 'удовлетворительно, № ДС-14 от 28.08.2026',
    },
  ],
  scopeWeldingType: 'РД',
  scopeElementCombinations: ['Т+Т', 'Т+СДТ'],
  scopeSeamTypes: ['СШ'],
  scopeWeldLayers: ['К', 'Зп', 'О'],
  scopeSteelGroups: ['1(М01)', '2(М03)'],
  scopeMaterialsText: '(Б) Ligans SG 52 TP и аналоги',
  scopeElectrodeCoatings: ['Б'],
  scopeMinWallThicknessMm: 10,
  scopeMinDiameterMm: 510,
  scopePositions: ['В1', 'Н1'],
  scopeJointRootTypes: ['ос (бп)', 'дс (зк)'],
  scopeEquipmentText: 'СТИЛАРК EVOTIG 350 P DC и аналоги',
  maxWallThicknessRatio: 2.0,
  requireInnerRootBackweldDn1000: true,
  approverTitle: 'Главный сварщик АО «Ленгазспецстрой»',
  approverName: 'Б.И. Небогатов',
  contractorRepTitle: 'Ведущий инженер-технолог ППС-21',
  contractorRepName: 'Фадеев А.И.',
  pilRepTitle: 'Прораб ПИЛ',
  pilRepName: 'Курочкин М.В.',
  customerSkRepTitle: 'Инженер СК заказчика',
  customerSkRepName: 'Владимиров Е.А.',
};

const SAMPLE_WELDER: WelderProfile = {
  id: 'w-1',
  version: 3,
  stamp: 'А142',
  fullName: 'Иванов Иван Иванович',
  birthDate: '1988-04-15',
  qualificationGrade: '5 разряд',
  weldingExperience: '8 лет',
  certNumber: 'ТОР-5АЦ-I-12934',
  certIssueDate: '2025-02-10',
  certExpiryDate: '2027-02-10',
  attestationArea: 'РД · ПАО «Газпром» · НГДО пп. 3, 4',
  allowedMethods: ['РД', 'РАД'],
  steelGroups: ['М01', 'М03'],
  minDiameterMm: 28.5,
  minWallThicknessMm: 3,
  crewForeman: 'Мастер СМР Петров П.П.',
  naksCerts: [
    {
      weldingType: 'РД',
      certNumber: 'ТОР-5АЦ-I-12934',
      issueDate: '2025-02-10',
      expiryDate: '2027-02-10',
      isGazpromAttested: true,
      opoGroups: [{ group: 'НГДО', points: ['3', '4'] }],
      materialScopes: [{ steelGroup: 'М01', minDiameterMm: 28.5, minWallThicknessMm: 3 }],
      attestationCenter: 'ООО «АЦ-ТОР», ТОР-5АЦ',
    },
  ],
  admissionSheets: [SAMPLE_SHEET],
};

describe('welderImportExport', () => {
  it('normalizes dates from DD.MM.YYYY, DD.MM.YY, YYYY-MM-DD and Excel serials', () => {
    expect(normalizeImportDateToIso('15.04.2026')).toBe('2026-04-15');
    expect(normalizeImportDateToIso('15.04.26')).toBe('2026-04-15');
    expect(normalizeImportDateToIso('2026-04-15')).toBe('2026-04-15');
    expect(normalizeImportDateToIso(46127)).toBe('2026-04-15');
    expect(normalizeImportDateToIso('')).toBeUndefined();
  });

  it('groups multiple spreadsheet rows with the same stamp into naksCerts[]', () => {
    const res = parseWeldersImportRows([
      {
        Клеймо: 'А142',
        ФИО: 'Иванов Иван Иванович',
        'Способ сварки': 'РД',
        '№ удостоверения НАКС': 'ТОР-5АЦ-I-10001',
        Выдано: '10.02.2025',
        'Действует до': '10.02.2027',
        'ПАО Газпром': 'Да',
        'Группы ТУ ОПО': 'НГДО пп. 3, 4',
        'Группы сталей': 'М01, М03+М01',
        'Ø от, мм': 28.5,
        'S от, мм': 3,
        'Мастер / прораб': 'Петров П.П.',
      },
      {
        Клеймо: 'а142',
        ФИО: 'Иванов Иван Иванович',
        'Способ сварки': 'РАД',
        '№ удостоверения НАКС': 'ТОР-5АЦ-I-10002',
        Выдано: '12.02.2025',
        'Действует до': '12.02.2027',
        'ПАО Газпром': 'Нет',
        'Группы сталей': 'М11',
        'Ø от, мм': 25,
        'S от, мм': 2,
        'S до, мм': 16,
      },
    ]);

    expect(res.errors).toEqual([]);
    expect(res.welders).toHaveLength(1);
    const w = res.welders[0];
    expect(w.stamp).toBe('А142');
    expect(w.naksCerts).toHaveLength(2);
    expect(w.allowedMethods).toEqual(['РД', 'РАД']);
    expect(w.naksCerts?.[0].isGazpromAttested).toBe(true);
    expect(w.naksCerts?.[0].opoGroups).toEqual([{ group: 'НГДО', points: ['3', '4'] }]);
    // Двойная группа сталей не получает прямые границы Ø/S
    const combinedScope = w.naksCerts?.[0].materialScopes?.find(
      (ms) => ms.steelGroup === 'М03+М01'
    );
    expect(combinedScope?.minDiameterMm).toBeUndefined();
    expect(combinedScope?.minWallThicknessMm).toBeUndefined();
  });

  it('parses JSON export envelope and preserves admissionSheets while stripping naksCheckUrl', () => {
    const json = JSON.stringify({
      format: 'zaychick-welders-v1',
      welders: [
        {
          ...SAMPLE_WELDER,
          naksCerts: [
            {
              ...SAMPLE_WELDER.naksCerts![0],
              naksCheckUrl: 'https://naks.ru/example',
            },
          ],
        },
      ],
    });
    const res = parseWeldersImportJson(json);
    expect(res.errors).toEqual([]);
    expect(res.welders).toHaveLength(1);
    expect(res.welders[0].admissionSheets).toHaveLength(1);
    expect(res.welders[0].naksCerts?.[0].naksCheckUrl).toBeUndefined();
  });

  it('merges imported welder preserving existing id, version and admissionSheets when Excel import lacks sheets', () => {
    const importedFromExcel: WelderProfile = {
      id: 'w-imp-999',
      stamp: 'А142',
      fullName: 'Иванов Иван Иванович',
      certNumber: 'ТОР-5АЦ-I-99999',
      allowedMethods: ['РД'],
      steelGroups: ['М01'],
      naksCerts: [],
      admissionSheets: [],
      crewForeman: '',
    };
    const merged = mergeImportedWelder(SAMPLE_WELDER, importedFromExcel);
    expect(merged.id).toBe('w-1');
    expect(merged.version).toBe(3);
    expect(merged.admissionSheets).toHaveLength(1);
    expect(merged.crewForeman).toBe('Мастер СМР Петров П.П.');
    expect(merged.certNumber).toBe('ТОР-5АЦ-I-99999');
  });
});

describe('welderSuggestions', () => {
  it('collects previously entered welder and admission sheet field suggestions without crewForeman', () => {
    const welderSug = collectWelderFieldSuggestions([SAMPLE_WELDER]);
    expect('foremen' in welderSug).toBe(false);
    expect(welderSug.attestationCenters).toContain('ООО «АЦ-ТОР», ТОР-5АЦ');
    expect(welderSug.opoPointsSuggestions).toContain('3, 4');

    const sheetSug = collectAdmissionSheetSuggestions([SAMPLE_WELDER], ['КС-10']);
    expect(sheetSug.objectNames).toEqual(['КС-10', 'КС-9 «Дальнереченская»']);
    expect(sheetSug.kssEquipment).toContain('СТИЛАРК EVOTIG 350 P DC');
    expect(sheetSug.approverNames).toContain('Б.И. Небогатов');
    expect(sheetSug.previousSheets).toHaveLength(1);
  });

  it('copies welder and admission sheet templates without overwriting personal identifiers or copying crewForeman', () => {
    const emptyWelder: WelderProfile = {
      id: 'w-new',
      stamp: 'Б205',
      fullName: 'Сидоров С.С.',
      birthDate: '1991-01-01',
      certNumber: '',
      allowedMethods: ['РД'],
      steelGroups: ['М01'],
      naksCerts: [],
      admissionSheets: [],
      crewForeman: '',
    };
    const templatedWelder = applyWelderTemplate(emptyWelder, SAMPLE_WELDER);
    expect(templatedWelder.stamp).toBe('Б205');
    expect(templatedWelder.fullName).toBe('Сидоров С.С.');
    expect(templatedWelder.crewForeman).toBe('');
    expect(templatedWelder.naksCerts).toHaveLength(1);
    expect(templatedWelder.naksCerts?.[0].certNumber).toBe('');
    expect(templatedWelder.naksCerts?.[0].attestationCenter).toBe('ООО «АЦ-ТОР», ТОР-5АЦ');

    const emptySheet: WelderAdmissionSheet = {
      id: 'as-new',
      number: 'А-12',
      date: '2026-09-01',
      naksCertNumber: 'NEW-CERT',
      weldingType: 'РАД',
      kssStamps: 'ДС-99',
      controlResults: [{ kssStamp: 'ДС-99' }],
    };
    const templatedSheet = applyAdmissionSheetTemplate(emptySheet, SAMPLE_SHEET);
    expect(templatedSheet.id).toBe('as-new');
    expect(templatedSheet.number).toBe('А-12');
    expect(templatedSheet.kssStamps).toBe('ДС-99');
    expect(templatedSheet.naksCertNumber).toBe('NEW-CERT');
    expect(templatedSheet.objectName).toBe('КС-9 «Дальнереченская»');
    expect(templatedSheet.kssEquipment).toBe('СТИЛАРК EVOTIG 350 P DC');
    expect(templatedSheet.approverName).toBe('Б.И. Небогатов');
    expect(templatedSheet.scopeMinDiameterMm).toBe(510);
  });
});

describe('admissionSheetExcel', () => {
  it('builds a valid ZIP/OOXML .xlsx binary containing blank sections and values', () => {
    const bytes = buildAdmissionSheetXlsxBinary(SAMPLE_WELDER, SAMPLE_SHEET);
    // ZIP magic bytes PK\x03\x04
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);

    // Декодируем несжатый STORE ZIP для проверки ключевых строк OOXML
    const decoded = new TextDecoder().decode(bytes);
    expect(decoded).toContain('xl/worksheets/sheet1.xml');
    expect(decoded).toContain('УТВЕРЖДАЮ');
    expect(decoded).toContain('ДОПУСКНОЙ ЛИСТ № А-11');
    expect(decoded).toContain('Иванов Иван Иванович');
    expect(decoded).toContain('ТОР-5АЦ-I-12934');
    expect(decoded).toContain('4 Область распространения КСС');
    expect(decoded).toContain('Б.И. Небогатов');
    expect(decoded).toContain('mergeCells');
  });

  it('round-trips multi-sheet NAKS scopeColumns and full Admission Sheets through workbook builder & parser', () => {
    const richCert = syncCertFlatFieldsFromScopeColumns(
      {
        weldingType: 'РД',
        certNumber: 'ТОР-5АЦ-I-12642',
        issueDate: '2024-11-10',
        expiryDate: '2026-11-10',
        isGazpromAttested: false,
        opoGroups: [
          { group: 'НГДО', points: ['4'] },
          { group: 'СК', points: ['1', '2', '3'] },
        ],
        protocolNumber: 'ТОР-5АЦ-I-22889',
        protocolDate: '2024-11-10',
        protocolKind: 'Периодическая',
        attestationPlace: 'ТОР-5АЦ, 8АП',
        specialPrepCert: 'ТОР-1ЦСП-I-22889 от 04.11.2024 г.',
        attestationCenter: 'ООО АЦ «НАКС-Хабаровск»',
        attestationComplianceNumber: 'АС-САСв-133',
        attestationComplianceExpiryDate: '2026-10-11',
        naksCheckUrl: 'https://naks.ru/check/',
      },
      [
        {
          label: 'Трубы и листы',
          weldingType: 'РД',
          detailTypes: ['Л+Т', 'Т', 'Л'],
          seamTypes: ['СШ', 'УШ'],
          steelGroups: ['М01'],
          electrodeCoatingTypes: ['Б', 'А', 'Р'],
          minWallThicknessMm: 3,
          maxWallThicknessMm: 24,
          minDiameterMm: 28.5,
          isRebarDiameter: false,
          weldingPositions: ['В1', 'Н45'],
          jointRootTypes: ['ос (бп)', 'дс (зк)'],
        },
        {
          label: 'Арматура и СК',
          weldingType: 'РД',
          detailTypes: ['Л+С', 'С'],
          seamTypes: ['СШ', 'УШ'],
          steelGroups: ['М07', 'М01+М07'],
          weldingMaterialsText: 'Сварочные материалы для групп 1(М01), (М07)',
          minWallThicknessMm: 4,
          minDiameterMm: 8,
          maxDiameterMm: 40,
          isRebarDiameter: true,
          weldingPositions: ['В1', 'Г'],
          jointRootTypes: ['ос', 'дс'],
          rodAxisPositions: ['В', 'Г'],
          rebarJointTypes: ['С21-Рн', 'С23-Рэ'],
        },
      ]
    );

    const richWelder: WelderProfile = {
      ...SAMPLE_WELDER,
      stamp: '8S4R',
      fullName: 'Аршевский Сергей Владимирович',
      naksCerts: [richCert],
      admissionSheets: [SAMPLE_SHEET],
    };

    const sheets = buildWeldersWorkbookSheets([richWelder]);
    expect(sheets.map((s) => s.name)).toEqual([
      'Сварщики',
      'Удостоверения НАКС',
      'Допускные листы КСС',
    ]);

    const workbookObj = {
      sheetNames: sheets.map((s) => s.name),
      sheets: Object.fromEntries(
        sheets.map((s) => [
          s.name,
          s.rows.map((row) =>
            Object.fromEntries(s.headers.map((h, i) => [h, row[i] ?? '']))
          ),
        ])
      ),
      rows: [],
    };

    const parsed = parseWeldersImportWorkbook(workbookObj);
    expect(parsed.errors).toEqual([]);
    expect(parsed.welders).toHaveLength(1);

    const imported = parsed.welders[0];
    expect(imported.stamp).toBe('8S4R');
    expect(imported.naksCerts).toHaveLength(1);
    expect(imported.naksCerts?.[0].scopeColumns).toHaveLength(2);
    expect(imported.naksCerts?.[0].scopeColumns?.[1].isRebarDiameter).toBe(true);
    expect(imported.naksCerts?.[0].scopeColumns?.[1].rebarJointTypes).toEqual(['С21-Рн', 'С23-Рэ']);
    expect(imported.naksCerts?.[0].protocolKind).toBe('Периодическая');
    expect(imported.naksCerts?.[0].naksCheckUrl).toBeUndefined();

    expect(imported.admissionSheets).toHaveLength(1);
    const dl = imported.admissionSheets![0];
    expect(dl.number).toBe('А-11');
    expect(dl.controlResults).toHaveLength(2);
    expect(dl.controlResults[0].rkResult).toBe('удовлетворительно, № ДС-13 от 28.08.2026');
    expect(dl.scopeElementCombinations).toEqual(['Т+Т', 'Т+СДТ']);
    expect(dl.approverName).toBe('Б.И. Небогатов');
    expect(dl.customerSkRepName).toBe('Владимиров Е.А.');
  });

  it('imports standalone Допускные листы КСС sheet and merges into existing welder without dropping NAKS certs', () => {
    const dlSheet = buildWeldersWorkbookSheets([SAMPLE_WELDER])[2];
    const dlRows = dlSheet.rows.map((row) =>
      Object.fromEntries(dlSheet.headers.map((h, i) => [h, row[i] ?? '']))
    );
    dlRows[0]['№ ДЛ'] = 'А-12';

    const parsed = parseWeldersImportWorkbook(
      {
        sheetNames: ['Допускные листы КСС'],
        sheets: { 'Допускные листы КСС': dlRows },
        rows: dlRows,
      },
      [SAMPLE_WELDER]
    );

    expect(parsed.errors).toEqual([]);
    expect(parsed.welders).toHaveLength(1);
    const merged = mergeImportedWelder(SAMPLE_WELDER, parsed.welders[0]);
    expect(merged.naksCerts).toHaveLength(1);
    expect(merged.admissionSheets?.map((s) => s.number)).toEqual(['А-11', 'А-12']);
  });

  it('builds a valid 3-sheet Excel import template binary', () => {
    const tplBytes = buildWeldersTemplateWorkbookXlsxBinary();
    const decoded = new TextDecoder().decode(tplBytes);
    expect(decoded).toContain('xl/worksheets/sheet3.xml');
    expect(decoded).toContain('ТОР-5АЦ-I-12642');
    expect(decoded).toContain('Арматура и СК');
  });

  it('provides NAKS OPO catalog descriptions, numeric experience validation, per-detail positions, and blank drafts', () => {
    const ngdoGroup = NAKS_OPO_GROUPS_CATALOG.find((g) => g.code === 'НГДО');
    const skGroup = NAKS_OPO_GROUPS_CATALOG.find((g) => g.code === 'СК');
    expect(ngdoGroup?.points.length).toBeGreaterThanOrEqual(5);
    expect(skGroup?.points.some((p) => p.description.length > 5)).toBe(true);

    expect(parseWeldingExperienceYears('8 лет')).toBe('8');
    expect(parseWeldingExperienceYears('18 месяцев')).toBe('1.5');
    expect(validateWeldingExperienceInput('12')).toBeNull();
    expect(validateWeldingExperienceInput('много лет')).not.toBeNull();
    expect(validateWeldingExperienceInput('95')).not.toBeNull();

    const emptyCol = createPipeScopeColumn();
    expect(emptyCol.weldingType).toBeUndefined();
    expect(emptyCol.detailTypes).toBeUndefined();
    expect(emptyCol.weldingPositions).toBeUndefined();

    const syncedCert = syncCertFlatFieldsFromScopeColumns(
      {
        weldingType: 'РД',
        certNumber: 'ТОР-1',
      },
      [
        {
          ...createPipeScopeColumn('РД'),
          detailTypes: ['Л', 'Л+Т', 'Т'],
          weldingPositionsByDetail: {
            Л: ['Н1', 'Г'],
            'Л+Т': ['Н2'],
            Т: ['В1', 'Н45'],
          },
        },
      ]
    );
    expect(syncedCert.weldingPositions).toEqual(['Н1', 'Г', 'Н2', 'В1', 'Н45']);
    expect(syncedCert.scopeColumns?.[0].weldingPositionsByDetail?.Т).toEqual(['В1', 'Н45']);

    const emptySheet = createEmptyAdmissionSheet();
    expect(emptySheet.weldingType).toBe('');
    expect(emptySheet.date).toBe('');
    expect(emptySheet.maxWallThicknessRatio).toBeUndefined();
    expect(emptySheet.requireInnerRootBackweldDn1000).toBe(false);
  });
});
