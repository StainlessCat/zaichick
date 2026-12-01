import {
  NaksMaterialScope,
  NaksOpoGroupScope,
  WelderAdmissionSheet,
  WelderNaksCert,
  WelderProfile,
  WeldingType,
} from '../types/welding';
import {
  buildAttestationAreaSummary,
  extractCanonicalSteelGroups,
  formatAdmissionSheetScopeSummary,
  formatDateDDMMYY,
  formatDateDDMMYYYY,
  formatNumericBoundRange,
  syncLegacyAdmissionSheetFields,
} from './weldingLogic';
import { buildXlsxBinary } from './xlsxBuilder';
import { triggerBlobDownload } from './excel/commonExcel';

export interface WelderImportParseResult {
  welders: WelderProfile[];
  errors: string[];
  warnings: string[];
}

export interface WelderExportJsonEnvelope {
  format: 'zaychick-welders-v1';
  exportedAt: string;
  count: number;
  welders: WelderProfile[];
}

const VALID_WELDING_METHODS: WeldingType[] = [
  'РАД',
  'РД',
  'РАД+РД',
  'МП',
  'АФ',
  'АПГ',
];

const METHOD_ALIASES: Record<string, WeldingType> = {
  РАД: 'РАД',
  TIG: 'РАД',
  РД: 'РД',
  MMA: 'РД',
  'РАД+РД': 'РАД+РД',
  'РД+РАД': 'РАД+РД',
  МП: 'МП',
  MAG: 'МП',
  MIG: 'МП',
  АФ: 'АФ',
  SAW: 'АФ',
  АПГ: 'АПГ',
};

function normalizeWeldingMethod(raw?: string): WeldingType | null {
  if (!raw) return null;
  const key = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (METHOD_ALIASES[key]) return METHOD_ALIASES[key];
  if (VALID_WELDING_METHODS.includes(key as WeldingType)) {
    return key as WeldingType;
  }
  return null;
}

function parseMethodsList(raw: unknown): WeldingType[] {
  const str = String(raw ?? '').trim();
  if (!str) return [];
  const parts = str
    .split(/[,;/|]+/)
    .map((p) => normalizeWeldingMethod(p))
    .filter((m): m is WeldingType => Boolean(m));
  return Array.from(new Set(parts));
}

function parseStringList(raw: unknown): string[] {
  const str = String(raw ?? '').trim();
  if (!str || str === '-' || str === '—') return [];
  return Array.from(
    new Set(
      str
        .split(/[,;|]+/)
        .map((s) => s.trim())
        .filter((s) => s && s !== '-' && s !== '—')
    )
  );
}

function parseOptionalNumber(raw: unknown): number | undefined {
  if (raw === null || raw === undefined || raw === '') return undefined;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : undefined;
  const normalized = String(raw).trim().replace(',', '.').replace(/[^\d.-]/g, '');
  if (!normalized) return undefined;
  const num = parseFloat(normalized);
  return Number.isFinite(num) && num >= 0 ? num : undefined;
}

function parseBooleanFlag(raw: unknown): boolean {
  if (typeof raw === 'boolean') return raw;
  const s = String(raw ?? '').trim().toLowerCase();
  return ['да', 'yes', 'true', '1', '+', 'газпром', 'пао газпром'].includes(s);
}

/**
 * Нормализует дату в формат YYYY-MM-DD из ДД.ММ.ГГГГ, ДД.ММ.ГГ, YYYY-MM-DD или Excel serial.
 */
export function normalizeImportDateToIso(raw: unknown): string | undefined {
  if (raw === null || raw === undefined || raw === '') return undefined;

  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 15000 && raw < 80000) {
    const excelEpoch = Date.UTC(1899, 11, 30);
    const dt = new Date(excelEpoch + Math.round(raw) * 86_400_000);
    if (!Number.isNaN(dt.getTime())) {
      return dt.toISOString().slice(0, 10);
    }
  }

  const str = String(raw).trim();
  if (!str || str === '-' || str === '—') return undefined;

  const isoMatch = str.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (isoMatch) {
    const y = isoMatch[1];
    const m = isoMatch[2].padStart(2, '0');
    const d = isoMatch[3].padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  const ruMatch = str.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/);
  if (ruMatch) {
    const d = ruMatch[1].padStart(2, '0');
    const m = ruMatch[2].padStart(2, '0');
    let y = ruMatch[3];
    if (y.length === 2) {
      const yy = parseInt(y, 10);
      y = yy >= 50 ? `19${y}` : `20${y}`;
    }
    return `${y}-${m}-${d}`;
  }

  return undefined;
}

/**
 * Парсит строку ОПО вида "НГДО пп. 3, 4; ОХНВП п. 16" в структурированный массив.
 */
function parseOpoGroupsString(raw: unknown): NaksOpoGroupScope[] {
  const str = String(raw ?? '').trim();
  if (!str || str === '-' || str === '—') return [];
  const chunks = str
    .split(/[;\n]+/)
    .map((c) => c.trim())
    .filter(Boolean);
  const result: NaksOpoGroupScope[] = [];
  for (const chunk of chunks) {
    const match = chunk.match(/^([А-ЯA-ZЁ]{2,8})(?:\s*(?:пп\.?|п\.?|:)?\s*(.+))?$/i);
    if (!match) continue;
    const group = match[1].toUpperCase();
    const pts = (match[2] || '')
      .split(/[,;\s]+/)
      .map((p) => p.trim())
      .filter(Boolean);
    result.push({ group, points: pts });
  }
  return result;
}

function formatOpoGroupsString(opoGroups?: NaksOpoGroupScope[]): string {
  if (!opoGroups || opoGroups.length === 0) return '';
  return opoGroups
    .map((g) => {
      const pts = (g.points || []).filter(Boolean);
      return pts.length > 0 ? `${g.group} пп. ${pts.join(', ')}` : g.group;
    })
    .join('; ');
}

function formatMaterialScopesString(scopes?: NaksMaterialScope[]): string {
  if (!scopes || scopes.length === 0) return '';
  return scopes
    .map((s) => {
      const parts: string[] = [s.steelGroup];
      if (s.minDiameterMm != null || s.maxDiameterMm != null) {
        parts.push(`Ø ${formatNumericBoundRange(s.minDiameterMm, s.maxDiameterMm)}`);
      }
      if (s.minWallThicknessMm != null || s.maxWallThicknessMm != null) {
        parts.push(`S ${formatNumericBoundRange(s.minWallThicknessMm, s.maxWallThicknessMm)}`);
      }
      return parts.join(' ');
    })
    .join('; ');
}

/**
 * Экспорт справочника сварщиков в многолистовую книгу Excel (.xlsx):
 * Лист 1 «Сварщики», Лист 2 «Удостоверения НАКС», Лист 3 «Допускные листы КСС».
 */
export function exportWeldersToXlsx(welders: WelderProfile[]): void {
  const weldersHeaders = [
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
    'Область аттестации',
    'Мастер / прораб',
    'Удостоверений НАКС',
    'Допускных листов',
  ];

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
    w.attestationArea || '',
    w.crewForeman || '',
    (w.naksCerts || []).length,
    (w.admissionSheets || []).length,
  ]);

  const certsHeaders = [
    'Клеймо',
    'ФИО',
    '№ удостоверения НАКС',
    'Способ сварки',
    'Выдано',
    'Действует до',
    'ПАО Газпром',
    'Группы ТУ ОПО',
    'Группы сталей и допуски',
    'Виды швов',
    'Виды деталей',
    'Корень шва',
    'Положения',
    'Покрытия электродов',
    '№ протокола',
    'Дата протокола',
    'Аттестационный центр',
  ];

  const certsRows: Array<Array<string | number>> = [];
  for (const w of welders) {
    for (const c of w.naksCerts || []) {
      certsRows.push([
        w.stamp,
        w.fullName,
        c.certNumber,
        c.weldingType,
        formatDateDDMMYYYY(c.issueDate) || '',
        formatDateDDMMYYYY(c.expiryDate) || '',
        c.isGazpromAttested ? 'Да' : 'Нет',
        formatOpoGroupsString(c.opoGroups),
        formatMaterialScopesString(c.materialScopes) || (c.steelGroups || []).join(', '),
        (c.seamTypes || []).join(', '),
        (c.detailTypes || []).join(', '),
        (c.jointRootTypes || []).join(', '),
        (c.weldingPositions || []).join(', '),
        (c.electrodeCoatingTypes || []).join(', '),
        c.protocolNumber || '',
        formatDateDDMMYYYY(c.protocolDate) || '',
        c.attestationCenter || '',
      ]);
    }
  }

  const sheetsHeaders = [
    'Клеймо',
    'ФИО',
    '№ ДЛ',
    'Дата оформления',
    'Объект строительства',
    '№ удостоверения НАКС',
    'Способ сварки',
    'Клейма КСС',
    'Сталь КСС',
    'Диаметр КСС, мм',
    'Толщина КСС, мм',
    'Область распространения',
  ];

  const sheetsRows: Array<Array<string | number>> = [];
  for (const w of welders) {
    for (const s of w.admissionSheets || []) {
      sheetsRows.push([
        w.stamp,
        w.fullName,
        s.number,
        formatDateDDMMYYYY(s.date) || '',
        s.objectName || '',
        s.naksCertNumber || '',
        s.weldingType,
        s.kssStamps || '',
        s.kssMaterialGrade || '',
        s.kssDiameterMm ?? '',
        s.kssWallThicknessMm ?? '',
        formatAdmissionSheetScopeSummary(s) || '',
      ]);
    }
  }

  const bytes = buildXlsxBinary([
    {
      name: 'Сварщики',
      headers: weldersHeaders,
      rows: weldersRows,
      columnWidths: [12, 10, 28, 18, 13, 12, 14, 18, 18, 10, 10, 10, 10, 20, 13, 13, 34, 24, 12, 12],
    },
    {
      name: 'Удостоверения НАКС',
      headers: certsHeaders,
      rows: certsRows,
      columnWidths: [12, 26, 20, 12, 13, 13, 12, 24, 34, 14, 14, 18, 18, 16, 18, 13, 26],
    },
    {
      name: 'Допускные листы КСС',
      headers: sheetsHeaders,
      rows: sheetsRows,
      columnWidths: [12, 26, 14, 14, 30, 20, 12, 16, 18, 14, 14, 38],
    },
  ]);

  const dateStamp = formatDateDDMMYY(new Date().toISOString().slice(0, 10));
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, `ZAYCHICK_Svarshchiki_${dateStamp}.xlsx`);
}

/**
 * Скачивание готового шаблона Excel для импорта сварщиков и их удостоверений НАКС.
 */
export function downloadWeldersImportTemplateXlsx(): void {
  const headers = [
    'Клеймо',
    'ФИО',
    'Дата рождения',
    'Разряд',
    'Стаж',
    'Способ сварки',
    '№ удостоверения НАКС',
    'Выдано',
    'Действует до',
    'ПАО Газпром',
    'Группы ТУ ОПО',
    'Группы сталей',
    'Ø от, мм',
    'Ø до, мм',
    'S от, мм',
    'S до, мм',
    '№ протокола',
    'Дата протокола',
    'Аттестационный центр',
    'Мастер / прораб',
    'Область аттестации',
  ];

  const rows: Array<Array<string | number>> = [
    [
      'А142',
      'Иванов Иван Иванович',
      '15.04.1988',
      '5 разряд',
      '8 лет',
      'РД',
      'ТОР-5АЦ-I-13883',
      '10.02.2025',
      '10.02.2027',
      'Да',
      'НГДО пп. 3, 4; ОХНВП п. 16',
      'М01, М03',
      28.5,
      '',
      3.0,
      '',
      'ТОР-5АЦ-I-13883',
      '10.02.2025',
      'ООО «АЦ-ТОР», ТОР-5АЦ',
      'Мастер СМР Петров П.П.',
      '',
    ],
    [
      'А142',
      'Иванов Иван Иванович',
      '15.04.1988',
      '5 разряд',
      '8 лет',
      'РАД',
      'ТОР-5АЦ-I-13884',
      '12.02.2025',
      '12.02.2027',
      'Нет',
      'ОХНВП п. 16',
      'М01, М11',
      25,
      '',
      2.0,
      16.0,
      'ТОР-5АЦ-I-13884',
      '12.02.2025',
      'ООО «АЦ-ТОР», ТОР-5АЦ',
      'Мастер СМР Петров П.П.',
      '',
    ],
  ];

  const bytes = buildXlsxBinary([
    {
      name: 'Шаблон импорта',
      headers,
      rows,
      columnWidths: [12, 26, 13, 12, 12, 13, 20, 13, 13, 12, 24, 18, 10, 10, 10, 10, 18, 13, 24, 24, 28],
    },
  ]);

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

function getField(row: Record<string, unknown>, candidates: string[]): unknown {
  const normalizedMap = new Map<string, unknown>();
  for (const [k, v] of Object.entries(row)) {
    const norm = k
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/[«»"'().,№]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    normalizedMap.set(norm, v);
  }
  for (const cand of candidates) {
    const normCand = cand
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/[«»"'().,№]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const val = normalizedMap.get(normCand);
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return val;
    }
  }
  return undefined;
}

/**
 * Парсинг табличных строк из Excel или CSV в профили сварщиков с группировкой по клейму.
 * Несколько строк с одинаковым клеймом объединяются в массив naksCerts одного сварщика.
 */
export function parseWeldersImportRows(
  rows: Record<string, unknown>[]
): WelderImportParseResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!Array.isArray(rows) || rows.length === 0) {
    return { welders: [], errors: ['Файл не содержит строк данных для импорта.'], warnings };
  }

  const byStamp = new Map<string, WelderProfile>();

  rows.forEach((row, index) => {
    const rowNum = index + 2;
    const rawStamp = String(
      getField(row, ['клеймо', 'личное клеймо', 'клеймо сварщика', 'stamp']) ?? ''
    ).trim();
    const rawFullName = String(
      getField(row, ['фио', 'фио сварщика', 'ф и о', 'состав бригады', 'fullname', 'full_name']) ?? ''
    ).trim();

    if (!rawStamp && !rawFullName) {
      return; // пустая строка
    }
    if (!rawStamp) {
      errors.push(`Строка ${rowNum}: не указано клеймо сварщика.`);
      return;
    }

    const stampKey = rawStamp.toLowerCase();
    const existing = byStamp.get(stampKey);

    if (!rawFullName && !existing) {
      errors.push(`Строка ${rowNum} (${rawStamp}): не указаны ФИО сварщика.`);
      return;
    }

    const typeRaw = String(getField(row, ['тип', 'type']) ?? '').trim().toLowerCase();
    const isBrigade =
      typeRaw.includes('бригад') || parseBooleanFlag(getField(row, ['isbrigade', 'is_brigade']));
    const brigadeMembers = parseStringList(
      getField(row, ['состав бригады', 'члены бригады', 'brigademembers'])
    );

    const birthDate = normalizeImportDateToIso(
      getField(row, ['дата рождения', 'год рождения', 'birthdate', 'birth_date'])
    );
    const qualificationGrade = String(
      getField(row, ['разряд', 'квалификационный разряд', 'qualificationgrade']) ?? ''
    ).trim();
    const weldingExperience = String(
      getField(row, ['стаж', 'стаж работы', 'стаж работы по сварке', 'weldingexperience']) ?? ''
    ).trim();
    const crewForeman = String(
      getField(row, ['мастер / прораб', 'мастер', 'ответственный мастер / прораб', 'прораб', 'crewforeman']) ?? ''
    ).trim();
    const attestationArea = String(
      getField(row, ['область аттестации', 'attestationarea']) ?? ''
    ).trim();

    const methodsFromCell = parseMethodsList(
      getField(row, ['способы сварки', 'способ сварки', 'способ', 'allowedmethods', 'weldingtype'])
    );
    const steelGroupsFromCell = parseStringList(
      getField(row, ['группы сталей', 'группы свариваемых сталей', 'группа стали', 'steelgroups'])
    );

    const minD = parseOptionalNumber(
      getField(row, ['ø от мм', 'ø от', 'диаметр от', 'мин диаметр', 'mindiametermm'])
    );
    const maxD = parseOptionalNumber(
      getField(row, ['ø до мм', 'ø до', 'диаметр до', 'макс диаметр', 'maxdiametermm'])
    );
    const minS = parseOptionalNumber(
      getField(row, ['s от мм', 's от', 'толщина от', 'мин толщина', 'minwallthicknessmm'])
    );
    const maxS = parseOptionalNumber(
      getField(row, ['s до мм', 's до', 'толщина до', 'макс толщина', 'maxwallthicknessmm'])
    );

    const certNumber = String(
      getField(row, [
        'удостоверения накс',
        'основного удостоверения накс',
        'удостоверение накс',
        'накс',
        'certnumber',
      ]) ?? ''
    ).trim();
    const issueDate = normalizeImportDateToIso(
      getField(row, ['выдано', 'дата выдачи', 'issuedate', 'certissuedate'])
    );
    const expiryDate = normalizeImportDateToIso(
      getField(row, ['действует до', 'срок действия', 'срок действия до', 'expirydate', 'certexpirydate'])
    );
    const isGazprom = parseBooleanFlag(
      getField(row, ['пао газпром', 'газпром', 'допуск пао газпром', 'isgazpromattested'])
    );
    const opoGroups = parseOpoGroupsString(
      getField(row, ['группы ту опо', 'опо', 'ту опо', 'opogroups'])
    );
    const protocolNumber = String(
      getField(row, ['протокола', 'протокола аттестации', 'protocolnumber']) ?? ''
    ).trim();
    const protocolDate = normalizeImportDateToIso(
      getField(row, ['дата протокола', 'protocoldate'])
    );
    const attestationCenter = String(
      getField(row, ['аттестационный центр', 'ац', 'ац накс', 'attestationcenter']) ?? ''
    ).trim();

    if (issueDate && expiryDate && expiryDate < issueDate) {
      warnings.push(
        `Строка ${rowNum} (${rawStamp}): дата окончания НАКС раньше даты выдачи.`
      );
    }

    let certEntry: WelderNaksCert | null = null;
    if (certNumber) {
      const certMethod: WeldingType = methodsFromCell[0] || 'РД';
      const materialScopes: NaksMaterialScope[] | undefined =
        steelGroupsFromCell.length > 0
          ? steelGroupsFromCell.map((sg) => {
              const isCombined =
                sg.includes('+') || extractCanonicalSteelGroups(sg).length >= 2;
              return isCombined
                ? { steelGroup: sg }
                : {
                    steelGroup: sg,
                    minDiameterMm: minD,
                    maxDiameterMm: maxD,
                    minWallThicknessMm: minS,
                    maxWallThicknessMm: maxS,
                  };
            })
          : undefined;

      certEntry = {
        weldingType: certMethod,
        certNumber,
        issueDate,
        expiryDate,
        isGazpromAttested: isGazprom,
        opoGroups: opoGroups.length > 0 ? opoGroups : undefined,
        steelGroups: steelGroupsFromCell.length > 0 ? steelGroupsFromCell : undefined,
        materialScopes,
        minDiameterMm: materialScopes ? undefined : minD,
        maxDiameterMm: materialScopes ? undefined : maxD,
        minWallThicknessMm: materialScopes ? undefined : minS,
        maxWallThicknessMm: materialScopes ? undefined : maxS,
        protocolNumber: protocolNumber || undefined,
        protocolDate,
        attestationCenter: attestationCenter || undefined,
      };
    }

    if (!existing) {
      const profile: WelderProfile = {
        id: `w-imp-${Date.now()}-${index}`,
        stamp: rawStamp,
        isBrigade,
        brigadeMembers: isBrigade ? brigadeMembers : [],
        fullName: rawFullName,
        birthDate: isBrigade ? undefined : birthDate,
        qualificationGrade: isBrigade ? undefined : qualificationGrade || undefined,
        weldingExperience: isBrigade ? undefined : weldingExperience || undefined,
        certNumber: certNumber || '',
        certIssueDate: issueDate,
        certExpiryDate: expiryDate,
        attestationArea: attestationArea || undefined,
        allowedMethods:
          methodsFromCell.length > 0 ? methodsFromCell : ['РАД', 'РД', 'РАД+РД'],
        steelGroups: steelGroupsFromCell.length > 0 ? steelGroupsFromCell : ['М01'],
        minDiameterMm: minD,
        maxDiameterMm: maxD,
        minWallThicknessMm: minS,
        maxWallThicknessMm: maxS,
        naksCerts: certEntry ? [certEntry] : [],
        admissionSheets: [],
        crewForeman,
      };
      byStamp.set(stampKey, profile);
    } else {
      // Объединяем дополнительные удостоверения НАКС и допуски по тому же клейму
      if (certEntry) {
        const currentCerts = existing.naksCerts || [];
        const dupIdx = currentCerts.findIndex(
          (c) =>
            c.certNumber.trim().toLowerCase() === certEntry!.certNumber.trim().toLowerCase() &&
            c.weldingType === certEntry!.weldingType
        );
        if (dupIdx >= 0) {
          currentCerts[dupIdx] = certEntry;
        } else {
          currentCerts.push(certEntry);
        }
        existing.naksCerts = currentCerts;
      }
      if (methodsFromCell.length > 0) {
        existing.allowedMethods = Array.from(
          new Set([...existing.allowedMethods, ...methodsFromCell])
        );
      }
      if (steelGroupsFromCell.length > 0) {
        existing.steelGroups = Array.from(
          new Set([...(existing.steelGroups || []), ...steelGroupsFromCell])
        );
      }
      if (!existing.crewForeman && crewForeman) existing.crewForeman = crewForeman;
      if (!existing.qualificationGrade && qualificationGrade) {
        existing.qualificationGrade = qualificationGrade;
      }
      if (!existing.weldingExperience && weldingExperience) {
        existing.weldingExperience = weldingExperience;
      }
      if (!existing.birthDate && birthDate) existing.birthDate = birthDate;
      if (!existing.attestationArea && attestationArea) {
        existing.attestationArea = attestationArea;
      }
    }
  });

  const welders = Array.from(byStamp.values()).map((w) => {
    const certs = w.naksCerts || [];
    const autoArea =
      w.attestationArea || (certs.length > 0 ? buildAttestationAreaSummary(certs) : undefined);
    return {
      ...w,
      certNumber: w.certNumber || certs[0]?.certNumber || '',
      certIssueDate: w.certIssueDate || certs[0]?.issueDate,
      certExpiryDate: w.certExpiryDate || certs[0]?.expiryDate,
      attestationArea: autoArea,
    };
  });

  return { welders, errors, warnings };
}

/**
 * Парсинг и валидация JSON-файла экспорта сварщиков.
 */
export function parseWeldersImportJson(text: string): WelderImportParseResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return {
      welders: [],
      errors: ['Некорректный формат JSON-файла.'],
      warnings,
    };
  }

  const rawList = Array.isArray(parsed)
    ? parsed
    : parsed &&
        typeof parsed === 'object' &&
        Array.isArray((parsed as { welders?: unknown }).welders)
      ? (parsed as { welders: unknown[] }).welders
      : null;

  if (!rawList) {
    return {
      welders: [],
      errors: ['В JSON не найден массив записей сварщиков.'],
      warnings,
    };
  }

  if (rawList.length === 0) {
    return {
      welders: [],
      errors: ['Файл JSON не содержит записей сварщиков.'],
      warnings,
    };
  }

  if (rawList.length > 2000) {
    return {
      welders: [],
      errors: ['Превышен лимит импорта: не более 2000 записей за один файл.'],
      warnings,
    };
  }

  const welders: WelderProfile[] = [];
  const seenStamps = new Set<string>();

  rawList.forEach((item, idx) => {
    if (!item || typeof item !== 'object') {
      errors.push(`Запись №${idx + 1}: некорректная структура объекта.`);
      return;
    }
    const rec = item as Partial<WelderProfile>;
    const stamp = String(rec.stamp || '').trim();
    const fullName = String(rec.fullName || '').trim();
    if (!stamp || !fullName) {
      errors.push(`Запись №${idx + 1}: обязательны клеймо и ФИО сварщика.`);
      return;
    }
    const stampKey = stamp.toLowerCase();
    if (seenStamps.has(stampKey)) {
      warnings.push(`Клеймо «${stamp}» дублируется в файле — оставлена первая запись.`);
      return;
    }
    seenStamps.add(stampKey);

    const methods = Array.isArray(rec.allowedMethods)
      ? rec.allowedMethods
          .map((m) => normalizeWeldingMethod(String(m)))
          .filter((m): m is WeldingType => Boolean(m))
      : [];

    const certs: WelderNaksCert[] = Array.isArray(rec.naksCerts)
      ? rec.naksCerts
          .filter((c): c is WelderNaksCert => Boolean(c && typeof c === 'object' && c.certNumber))
          .map((c) => ({
            ...c,
            weldingType: normalizeWeldingMethod(String(c.weldingType)) || 'РД',
            certNumber: String(c.certNumber).trim(),
            issueDate: normalizeImportDateToIso(c.issueDate) || c.issueDate,
            expiryDate: normalizeImportDateToIso(c.expiryDate) || c.expiryDate,
            protocolDate: normalizeImportDateToIso(c.protocolDate) || c.protocolDate,
            naksCheckUrl: undefined,
          }))
      : [];

    const sheets: WelderAdmissionSheet[] = Array.isArray(rec.admissionSheets)
      ? rec.admissionSheets
          .filter(
            (s): s is WelderAdmissionSheet =>
              Boolean(s && typeof s === 'object' && s.number)
          )
          .map((s, sIdx) => ({
            ...s,
            id: s.id || `as-imp-${Date.now()}-${idx}-${sIdx}`,
            number: String(s.number).trim(),
            date: normalizeImportDateToIso(s.date) || s.date,
            weldingType: normalizeWeldingMethod(String(s.weldingType)) || 'РД',
            controlResults: Array.isArray(s.controlResults) ? s.controlResults : [],
          }))
      : [];

    const normalized: WelderProfile = syncLegacyAdmissionSheetFields({
      id: `w-json-${Date.now()}-${idx}`,
      stamp,
      isBrigade: Boolean(rec.isBrigade),
      brigadeMembers: Array.isArray(rec.brigadeMembers)
        ? rec.brigadeMembers.map((m) => String(m).trim()).filter(Boolean)
        : [],
      fullName,
      birthDate: normalizeImportDateToIso(rec.birthDate) || rec.birthDate || undefined,
      qualificationGrade: rec.qualificationGrade?.trim() || undefined,
      weldingExperience: rec.weldingExperience?.trim() || undefined,
      certNumber: String(rec.certNumber || certs[0]?.certNumber || '').trim(),
      certIssueDate: normalizeImportDateToIso(rec.certIssueDate) || certs[0]?.issueDate,
      certExpiryDate: normalizeImportDateToIso(rec.certExpiryDate) || certs[0]?.expiryDate,
      attestationArea:
        rec.attestationArea?.trim() ||
        (certs.length > 0 ? buildAttestationAreaSummary(certs) : undefined),
      allowedMethods: methods.length > 0 ? methods : ['РАД', 'РД', 'РАД+РД'],
      steelGroups: Array.isArray(rec.steelGroups)
        ? rec.steelGroups.map((s) => String(s).trim()).filter(Boolean)
        : ['М01'],
      minDiameterMm: parseOptionalNumber(rec.minDiameterMm),
      maxDiameterMm: parseOptionalNumber(rec.maxDiameterMm),
      minWallThicknessMm: parseOptionalNumber(rec.minWallThicknessMm),
      maxWallThicknessMm: parseOptionalNumber(rec.maxWallThicknessMm),
      naksCerts: certs,
      admissionSheets: sheets,
      crewForeman: String(rec.crewForeman || '').trim(),
    });

    welders.push(normalized);
  });

  return { welders, errors, warnings };
}

/**
 * Аккуратно объединяет импортируемого сварщика с существующей записью в БД,
 * сохраняя id, version, сканы и существующие допускные листы (если импорт пришёл из Excel без ДЛ).
 */
export function mergeImportedWelder(
  existing: WelderProfile | undefined,
  imported: WelderProfile
): WelderProfile {
  if (!existing) return imported;

  const keepSheets =
    imported.admissionSheets && imported.admissionSheets.length > 0
      ? imported.admissionSheets
      : existing.admissionSheets || [];

  return syncLegacyAdmissionSheetFields({
    ...existing,
    ...imported,
    id: existing.id,
    version: existing.version,
    documents: existing.documents,
    admissionSheets: keepSheets,
    crewForeman: imported.crewForeman || existing.crewForeman,
    birthDate: imported.birthDate || existing.birthDate,
    qualificationGrade: imported.qualificationGrade || existing.qualificationGrade,
    weldingExperience: imported.weldingExperience || existing.weldingExperience,
  });
}
