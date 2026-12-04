import {
  AdmissionSheetKssControl,
  NaksAttestationScopeColumn,
  NaksOpoGroupScope,
  WelderAdmissionSheet,
  WelderProfile,
} from '../types/welding';
import {
  formatAdmissionSheetScopeSummary,
  formatDateDDMMYY,
  formatDateDDMMYYYY,
  getCertScopeColumns,
  isRebarScopeColumn,
  sanitizeSafeHttpUrl,
} from './weldingLogic';
import { buildXlsxBinary, XlsxSheetInput } from './xlsxBuilder';
import { triggerBlobDownload } from './excel/commonExcel';

export interface WelderExportJsonEnvelope {
  format: 'zaychick-welders-v1';
  exportedAt: string;
  count: number;
  welders: WelderProfile[];
}

export const WELDERS_EXPORT_HEADERS = [
  'Клеймо',
  'Тип',
  'ФИО',
  'Состав бригады',
  'Дата рождения',
  'Разряд',
  'Стаж',
  'Способы сварки',
  'Группы сталей',
  'Ø от, мм',
  'Ø до, мм',
  'S от, мм',
  'S до, мм',
  '№ удостоверения НАКС',
  'Выдано',
  'Действует до',
  'Отметка о работе',
  'Область аттестации',
  'Мастер / прораб',
  'Удостоверений НАКС',
  'Допускных листов',
];

export const WELDERS_COLUMN_WIDTHS = [
  12, 10, 28, 18, 13, 12, 14, 18, 18, 10, 10, 10, 10, 20, 13, 13, 14, 34, 24, 12, 12,
];

export const NAKS_CERTS_EXPORT_HEADERS = [
  'Клеймо',
  'ФИО',
  '№ удостоверения НАКС',
  'Способ сварки',
  'Колонка области',
  'Выдано',
  'Действует до',
  'Отметка о работе',
  'ПАО Газпром',
  'Группы ТУ ОПО',
  'Вид деталей',
  'Типы швов',
  'Группы сталей',
  'S от, мм',
  'S до, мм',
  'Ø от, мм',
  'Ø до, мм',
  'Ø стержня от, мм',
  'Ø стержня до, мм',
  'Вид соединения',
  'Положения',
  'Покрытия электродов',
  'Сварочные материалы НАКС',
  'Положение осей стержней',
  'Типы соединений арматуры',
  '№ ДЛ',
  'Дата ДЛ',
  '№ протокола',
  'Дата протокола',
  'Вид аттестации',
  'Место проведения',
  'Спецподготовка',
  'Аттестат соответствия №',
  'Аттестат соответствия до',
  'Аттестационный центр',
  'Ссылка проверки НАКС',
];

export const NAKS_CERTS_COLUMN_WIDTHS = [
  12, 26, 20, 12, 18, 13, 13, 14, 12, 24, 14, 12, 18, 10, 10, 10, 10, 12, 12, 22, 20, 18, 28,
  14, 24, 12, 13, 18, 13, 14, 16, 22, 18, 14, 26, 28,
];

export const ADMISSION_SHEETS_EXPORT_HEADERS = [
  'Клеймо',
  'ФИО',
  '№ ДЛ',
  'Дата оформления',
  'Объект строительства',
  '№ удостоверения НАКС',
  'Способ сварки КСС',
  'НД по сварке и ТК',
  'Клейма КСС',
  'Сталь КСС',
  'Вид деталей КСС',
  'Тип шва КСС',
  'Слой шва КСС',
  'Диаметр КСС, мм',
  'Толщина КСС, мм',
  'Тип и вид соединения КСС',
  'Положение КСС',
  'Сварочное оборудование КСС',
  'Электроды КСС',
  'Присадочная проволока КСС',
  'Защитный газ и флюс КСС',
  'Примечания КСС',
  'НД по контролю',
  'Контроль КСС',
  'Способ в области',
  'Сочетания деталей',
  'Типы швов в области',
  'Слои шва в области',
  'Группы сталей в области',
  'Сварочные материалы в области',
  'Покрытия электродов в области',
  'S в области от, мм',
  'S в области до, мм',
  'Ø в области от, мм',
  'Ø в области до, мм',
  'Положения в области',
  'Вид соединения в области',
  'Оборудование в области',
  'Макс. разнотолщинность',
  'Подварка корня DN1000',
  'Утверждающий должность',
  'Утверждающий ФИО',
  'Подрядчик должность',
  'Подрядчик ФИО',
  'ПИЛ должность',
  'ПИЛ ФИО',
  'СК заказчика должность',
  'СК заказчика ФИО',
];

export const ADMISSION_SHEETS_COLUMN_WIDTHS = [
  12, 26, 12, 14, 28, 20, 14, 28, 16, 18, 12, 12, 12, 12, 12, 18, 12, 24, 24, 20, 18, 22, 24,
  36, 14, 18, 14, 14, 20, 28, 16, 12, 12, 12, 12, 18, 20, 26, 14, 14, 24, 20, 24, 20, 24, 20,
  24, 20,
];

export function formatOpoGroupsString(opoGroups?: NaksOpoGroupScope[]): string {
  if (!opoGroups || opoGroups.length === 0) return '';
  return opoGroups
    .map((g) => {
      const pts = (g.points || []).filter(Boolean);
      return pts.length > 0 ? `${g.group} пп. ${pts.join(', ')}` : g.group;
    })
    .join('; ');
}

export function serializeAdmissionControlResults(
  controlResults?: AdmissionSheetKssControl[]
): string {
  if (!controlResults || controlResults.length === 0) return '';
  return controlResults
    .filter((r) => Boolean(r.kssStamp && r.kssStamp.trim()))
    .map((r) => {
      const methods = [
        r.vikResult ? `ВИК: ${r.vikResult}` : '',
        r.rkResult ? `РК: ${r.rkResult}` : '',
        r.uzkResult ? `УЗК: ${r.uzkResult}` : '',
      ].filter(Boolean);
      return `${r.kssStamp.trim()} [${methods.join(' || ')}]`;
    })
    .join('; ');
}

export function buildAdmissionSheetsSheetData(
  items: Array<{ welder: WelderProfile; sheet: WelderAdmissionSheet }>
): XlsxSheetInput {
  const rows: Array<Array<string | number>> = items.map(({ welder, sheet }) => [
    welder.stamp || '',
    welder.fullName || '',
    sheet.number || '',
    formatDateDDMMYYYY(sheet.date) || '',
    sheet.objectName || '',
    sheet.naksCertNumber || welder.certNumber || '',
    sheet.weldingType || '',
    sheet.ntdAndTechCards || '',
    sheet.kssStamps || '',
    sheet.kssMaterialGrade || '',
    sheet.kssDetailType || '',
    sheet.kssSeamType || '',
    sheet.kssWeldLayers || '',
    sheet.kssDiameterMm ?? '',
    sheet.kssWallThicknessMm ?? '',
    sheet.kssJointType || '',
    sheet.kssPosition || '',
    sheet.kssEquipment || '',
    sheet.kssElectrodes || '',
    sheet.kssFillerWire || '',
    sheet.kssShieldingGas || '',
    sheet.kssNotes || '',
    sheet.controlNtd || '',
    serializeAdmissionControlResults(sheet.controlResults),
    sheet.scopeWeldingType || '',
    (sheet.scopeElementCombinations || []).join('; '),
    (sheet.scopeSeamTypes || []).join('; '),
    (sheet.scopeWeldLayers || []).join(', '),
    (sheet.scopeSteelGroups || []).join('; '),
    sheet.scopeMaterialsText || formatAdmissionSheetScopeSummary(sheet) || '',
    (sheet.scopeElectrodeCoatings || []).join(', '),
    sheet.scopeMinWallThicknessMm ?? '',
    sheet.scopeMaxWallThicknessMm ?? '',
    sheet.scopeMinDiameterMm ?? '',
    sheet.scopeMaxDiameterMm ?? '',
    (sheet.scopePositions || []).join(', '),
    (sheet.scopeJointRootTypes || []).join('; '),
    sheet.scopeEquipmentText || '',
    sheet.maxWallThicknessRatio ?? '',
    sheet.requireInnerRootBackweldDn1000 === false ? 'Нет' : 'Да',
    sheet.approverTitle || '',
    sheet.approverName || '',
    sheet.contractorRepTitle || '',
    sheet.contractorRepName || '',
    sheet.pilRepTitle || '',
    sheet.pilRepName || '',
    sheet.customerSkRepTitle || '',
    sheet.customerSkRepName || '',
  ]);

  return {
    name: 'Допускные листы КСС',
    headers: ADMISSION_SHEETS_EXPORT_HEADERS,
    rows,
    columnWidths: ADMISSION_SHEETS_COLUMN_WIDTHS,
  };
}

function buildNaksCertColumnExportRow(
  welder: WelderProfile,
  cert: NonNullable<WelderProfile['naksCerts']>[number],
  col: NaksAttestationScopeColumn | undefined,
  colIndex: number
): Array<string | number> {
  const rebar = col ? isRebarScopeColumn(col) : false;
  const minD = col ? col.minDiameterMm : cert.minDiameterMm;
  const maxD = col ? col.maxDiameterMm : cert.maxDiameterMm;
  const minS = col ? col.minWallThicknessMm : cert.minWallThicknessMm;
  const maxS = col ? col.maxWallThicknessMm : cert.maxWallThicknessMm;

  const colLabel =
    col?.label?.trim() || (col ? (rebar ? 'Арматура и СК' : `Колонка ${colIndex + 1}`) : '');

  return [
    welder.stamp,
    welder.fullName,
    cert.certNumber,
    col?.weldingType || cert.weldingType,
    colLabel,
    formatDateDDMMYYYY(cert.issueDate) || '',
    formatDateDDMMYYYY(cert.expiryDate) || '',
    formatDateDDMMYYYY(cert.lastWorkConfirmationDate) || '',
    cert.isGazpromAttested ? 'Да' : 'Нет',
    formatOpoGroupsString(cert.opoGroups),
    (col?.detailTypes || cert.detailTypes || []).join('; '),
    (col?.seamTypes || cert.seamTypes || []).join('; '),
    (col?.steelGroups || cert.steelGroups || []).join('; '),
    minS ?? '',
    maxS ?? '',
    !rebar ? (minD ?? '') : '',
    !rebar ? (maxD ?? '') : '',
    rebar ? (minD ?? '') : '',
    rebar ? (maxD ?? '') : '',
    (col?.jointRootTypes || cert.jointRootTypes || []).join('; '),
    (col?.weldingPositions || cert.weldingPositions || []).join('; '),
    (col?.electrodeCoatingTypes || cert.electrodeCoatingTypes || []).join(', '),
    col?.weldingMaterialsText || cert.weldingMaterialsText || '',
    (col?.rodAxisPositions || cert.rodAxisPositions || []).join('; '),
    (col?.rebarJointTypes || cert.rebarJointTypes || []).join(', '),
    cert.admissionSheetNumber || '',
    formatDateDDMMYYYY(cert.admissionSheetDate) || '',
    cert.protocolNumber || '',
    formatDateDDMMYYYY(cert.protocolDate) || '',
    cert.protocolKind || '',
    cert.attestationPlace || '',
    cert.specialPrepCert || '',
    cert.attestationComplianceNumber || '',
    formatDateDDMMYYYY(cert.attestationComplianceExpiryDate) || '',
    cert.attestationCenter || '',
    sanitizeSafeHttpUrl(cert.naksCheckUrl) || '',
  ];
}

export function buildWeldersWorkbookSheets(welders: WelderProfile[]): XlsxSheetInput[] {
  const weldersRows = welders.map((w) => [
    w.stamp,
    w.isBrigade ? 'Бригада' : 'Личное',
    w.fullName,
    w.isBrigade ? (w.brigadeMembers || []).join(', ') : '',
    formatDateDDMMYYYY(w.birthDate) || '',
    w.qualificationGrade || '',
    w.weldingExperience || '',
    (w.allowedMethods || []).join(', '),
    (w.steelGroups || []).join(', '),
    w.minDiameterMm ?? '',
    w.maxDiameterMm ?? '',
    w.minWallThicknessMm ?? '',
    w.maxWallThicknessMm ?? '',
    w.certNumber || '',
    formatDateDDMMYYYY(w.certIssueDate) || '',
    formatDateDDMMYYYY(w.certExpiryDate) || '',
    formatDateDDMMYYYY(w.lastWorkConfirmationDate) || '',
    w.attestationArea || '',
    w.crewForeman || '',
    (w.naksCerts || []).length,
    (w.admissionSheets || []).length,
  ]);

  const certsRows: Array<Array<string | number>> = [];
  const admissionItems: Array<{ welder: WelderProfile; sheet: WelderAdmissionSheet }> = [];

  for (const w of welders) {
    for (const c of w.naksCerts || []) {
      const cols = getCertScopeColumns(c);
      if (cols.length > 0) {
        cols.forEach((col, idx) => {
          certsRows.push(buildNaksCertColumnExportRow(w, c, col, idx));
        });
      } else {
        certsRows.push(buildNaksCertColumnExportRow(w, c, undefined, 0));
      }
    }
    for (const s of w.admissionSheets || []) {
      admissionItems.push({ welder: w, sheet: s });
    }
  }

  return [
    {
      name: 'Сварщики',
      headers: WELDERS_EXPORT_HEADERS,
      rows: weldersRows,
      columnWidths: WELDERS_COLUMN_WIDTHS,
    },
    {
      name: 'Удостоверения НАКС',
      headers: NAKS_CERTS_EXPORT_HEADERS,
      rows: certsRows,
      columnWidths: NAKS_CERTS_COLUMN_WIDTHS,
    },
    buildAdmissionSheetsSheetData(admissionItems),
  ];
}

export function buildWeldersWorkbookXlsxBinary(welders: WelderProfile[]): Uint8Array {
  return buildXlsxBinary(buildWeldersWorkbookSheets(welders));
}

/**
 * Экспорт справочника сварщиков в многолистовую книгу Excel:
 * «Сварщики», «Удостоверения НАКС» с разбивкой по колонкам области и «Допускные листы КСС».
 */
export function exportWeldersToXlsx(welders: WelderProfile[]): void {
  const bytes = buildWeldersWorkbookXlsxBinary(welders);
  const dateStamp = formatDateDDMMYY(new Date().toISOString().slice(0, 10));
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, `ZAYCHICK_Svarshchiki_${dateStamp}.xlsx`);
}

export function buildWeldersTemplateWorkbookXlsxBinary(): Uint8Array {
  const sampleWelders: WelderProfile[] = [
    {
      id: 'tpl-1',
      stamp: '8S4R',
      isBrigade: false,
      fullName: 'Аршевский Сергей Владимирович',
      birthDate: '1972-09-23',
      qualificationGrade: '5 разряд',
      weldingExperience: 'с 2017 года, 7 лет',
      certNumber: 'ТОР-5АЦ-I-12642',
      certIssueDate: '2024-11-10',
      certExpiryDate: '2026-11-10',
      allowedMethods: ['РД'],
      steelGroups: ['М01', 'М07', 'М01+М07'],
      minDiameterMm: 28.5,
      minWallThicknessMm: 3.0,
      crewForeman: 'Мастер СМР Петров П.П.',
      naksCerts: [
        {
          weldingType: 'РД',
          certNumber: 'ТОР-5АЦ-I-12642',
          issueDate: '2024-11-10',
          expiryDate: '2026-11-10',
          isGazpromAttested: false,
          opoGroups: [
            { group: 'НГДО', points: ['4'] },
            { group: 'ОХНВП', points: ['16'] },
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
          scopeColumns: [
            {
              label: 'Трубы и листы',
              weldingType: 'РД',
              detailTypes: ['Л+Т', 'Т', 'Л'],
              seamTypes: ['СШ', 'УШ'],
              steelGroups: ['М01'],
              electrodeCoatingTypes: ['Б', 'А', 'Р', 'РА', 'РБ', 'РЦ'],
              minWallThicknessMm: 3.0,
              maxWallThicknessMm: 24.0,
              minDiameterMm: 28.5,
              isRebarDiameter: false,
              weldingPositions: ['В1', 'Г', 'Н1', 'Н2', 'Н45', 'П1', 'П2'],
              jointRootTypes: ['ос (бп)', 'ос (сп)', 'дс (бз)', 'дс (зк)'],
            },
            {
              label: 'Арматура и СК',
              weldingType: 'РД',
              detailTypes: ['Л+С', 'С'],
              seamTypes: ['СШ', 'УШ'],
              steelGroups: ['М07', 'М01+М07'],
              weldingMaterialsText: 'Сварочные материалы для групп 1(М01), (М07)',
              minWallThicknessMm: 4.0,
              minDiameterMm: 8.0,
              maxDiameterMm: 40.0,
              isRebarDiameter: true,
              weldingPositions: ['В1', 'Г', 'Н1', 'Н2', 'П1', 'П2'],
              jointRootTypes: ['ос', 'дс'],
              rodAxisPositions: ['В', 'Г'],
              rebarJointTypes: ['С21-Рн', 'С23-Рэ', 'Н1-Рш', 'К3-Рп', 'Т12-Рз'],
            },
          ],
        },
      ],
      admissionSheets: [
        {
          id: 'tpl-dl-1',
          number: 'А-11',
          date: '2026-08-29',
          objectName: 'КС-9 «Дальнереченская»',
          naksCertNumber: 'ТОР-5АЦ-I-12642',
          weldingType: 'РД',
          ntdAndTechCards: 'СТО Газпром 15-1.1-002-2023 изм. 1; ЛГСС-РД-9373',
          kssStamps: 'ДС-13; ДС-14',
          kssMaterialGrade: '1 (М01), К48',
          kssDetailType: 'Т',
          kssSeamType: 'СШ',
          kssWeldLayers: 'К, Зп, О',
          kssDiameterMm: 219,
          kssWallThicknessMm: 12,
          kssJointType: 'С; ос(бп)',
          kssPosition: 'Н45',
          kssEquipment: 'СТИЛАРК EVOTIG 350 P DC',
          kssElectrodes: '(Б) OK 53.70',
          controlNtd: 'СТО Газпром 15-1.3-004-2023 изм. 1',
          controlResults: [
            {
              kssStamp: 'ДС-13',
              vikResult: 'удовлетворительно, № 7032/ВИК от 07.11.2024',
              uzkResult: 'удовлетворительно, № 674 от 07.11.2024',
            },
          ],
          scopeWeldingType: 'РД',
          scopeElementCombinations: ['Т+Т', 'Т+СДТ'],
          scopeSeamTypes: ['СШ'],
          scopeWeldLayers: ['К', 'П', 'Зп', 'О'],
          scopeSteelGroups: ['1(М01)'],
          scopeElectrodeCoatings: ['Б'],
          scopeMinWallThicknessMm: 6,
          scopeMinDiameterMm: 109.5,
          scopePositions: ['В1', 'Г', 'Н1', 'Н2', 'Н45', 'П1', 'П2'],
          scopeJointRootTypes: ['ос (бп)', 'ос (сп)', 'дс (зк)'],
          maxWallThicknessRatio: 2.0,
          requireInnerRootBackweldDn1000: true,
          approverTitle: 'Главный сварщик',
          approverName: 'Небогатов Б.И.',
        },
      ],
    },
  ];

  return buildWeldersWorkbookXlsxBinary(sampleWelders);
}

/**
 * Скачивание трёхлистового шаблона Excel для импорта сварщиков, удостоверений НАКС и допускных листов КСС.
 */
export function downloadWeldersImportTemplateXlsx(): void {
  const bytes = buildWeldersTemplateWorkbookXlsxBinary();
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, 'ZAYCHICK_Shablon_Importa_Svarshchikov.xlsx');
}

/**
 * Экспорт справочника сварщиков в переносимый JSON без потери вложенных допусков и допускных листов.
 */
export function exportWeldersToJson(welders: WelderProfile[]): void {
  const sanitized: WelderProfile[] = welders.map((w) => {
    const { documents: _docs, version: _ver, createdById: _cb, ...rest } = w;
    return {
      ...rest,
      naksCerts: (rest.naksCerts || []).map((c) => ({
        ...c,
        naksCheckUrl: undefined,
      })),
    };
  });

  const payload: WelderExportJsonEnvelope = {
    format: 'zaychick-welders-v1',
    exportedAt: new Date().toISOString(),
    count: sanitized.length,
    welders: sanitized,
  };

  const jsonText = JSON.stringify(payload, null, 2);
  const dateStamp = formatDateDDMMYY(new Date().toISOString().slice(0, 10));
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  triggerBlobDownload(blob, `ZAYCHICK_Svarshchiki_${dateStamp}.json`);
}
