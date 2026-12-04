import {
  AdmissionSheetKssControl,
  NaksAttestationScopeColumn,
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
  isRebarDetailTypes,
  sanitizeSafeHttpUrl,
  syncCertFlatFieldsFromScopeColumns,
  syncLegacyAdmissionSheetFields,
  syncWelderProfileWithCerts,
} from './weldingLogic';

export interface WelderImportParseResult {
  welders: WelderProfile[];
  errors: string[];
  warnings: string[];
}

export interface SpreadsheetWorkbookInput {
  sheetNames: string[];
  sheets: Record<string, Record<string, unknown>[]>;
  rows: Record<string, unknown>[];
}

const MAX_IMPORT_ROWS_PER_SHEET = 5000;
const MAX_IMPORT_WELDERS = 2000;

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

function parseSemicolonOrCommaList(raw: unknown): string[] {
  const str = String(raw ?? '').trim();
  if (!str || str === '-' || str === '—') return [];
  const splitter = str.includes(';') || str.includes('|') ? /[;|]+/ : /[,;|]+/;
  return Array.from(
    new Set(
      str
        .split(splitter)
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

function parseOptionalBoolean(raw: unknown): boolean | undefined {
  if (raw === null || raw === undefined || String(raw).trim() === '') return undefined;
  const s = String(raw).trim().toLowerCase();
  if (['нет', 'no', 'false', '0', '-'].includes(s)) return false;
  if (['да', 'yes', 'true', '1', '+'].includes(s)) return true;
  return undefined;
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

function normalizeHeaderKey(key: string): string {
  return key
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»"'().,№]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getField(row: Record<string, unknown>, candidates: string[]): unknown {
  const normalizedMap = new Map<string, unknown>();
  for (const [k, v] of Object.entries(row)) {
    normalizedMap.set(normalizeHeaderKey(k), v);
  }
  for (const cand of candidates) {
    const val = normalizedMap.get(normalizeHeaderKey(cand));
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return val;
    }
  }
  return undefined;
}

export function parseAdmissionControlResults(raw: unknown): AdmissionSheetKssControl[] {
  const str = String(raw ?? '').trim();
  if (!str || str === '-' || str === '—') return [];

  // Формат экспорта: ДС-13 [ВИК: ... || РК: ... || УЗК: ...]; ДС-14 [...]
  if (str.includes('[')) {
    const chunks = str
      .split(/;\s*(?=[^[\]]+\[)/)
      .map((c) => c.trim())
      .filter(Boolean);
    const out: AdmissionSheetKssControl[] = [];
    for (const chunk of chunks) {
      const m = chunk.match(/^([^\[]+?)\s*\[(.*)\]$/);
      if (!m) continue;
      const stamp = m[1].trim();
      const body = m[2].trim();
      if (!stamp) continue;
      const entry: AdmissionSheetKssControl = { kssStamp: stamp };
      for (const part of body.split('||').map((p) => p.trim())) {
        if (/^вик\s*:/i.test(part)) entry.vikResult = part.replace(/^вик\s*:/i, '').trim() || undefined;
        else if (/^рк\s*:/i.test(part)) entry.rkResult = part.replace(/^рк\s*:/i, '').trim() || undefined;
        else if (/^узк\s*:/i.test(part)) entry.uzkResult = part.replace(/^узк\s*:/i, '').trim() || undefined;
      }
      out.push(entry);
    }
    if (out.length > 0) return out;
  }

  // Наследуемый формат: ДС-13; ВИК: ...; РК: ... | ДС-14...
  const blocks = str
    .split('|')
    .map((b) => b.trim())
    .filter(Boolean);
  const parsed: AdmissionSheetKssControl[] = [];
  for (const block of blocks) {
    const segments = block
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean);
    if (segments.length === 0) continue;
    const stamp = segments[0].split(':')[0].trim();
    if (!stamp) continue;
    const entry: AdmissionSheetKssControl = { kssStamp: stamp };
    for (const seg of segments) {
      if (/^вик\s*:/i.test(seg)) entry.vikResult = seg.replace(/^вик\s*:/i, '').trim() || undefined;
      else if (/^рк\s*:/i.test(seg)) entry.rkResult = seg.replace(/^рк\s*:/i, '').trim() || undefined;
      else if (/^узк\s*:/i.test(seg)) entry.uzkResult = seg.replace(/^узк\s*:/i, '').trim() || undefined;
    }
    parsed.push(entry);
  }
  return parsed;
}

/**
 * Парсинг табличных строк из плоского листа Excel или CSV в профили сварщиков с группировкой по клейму.
 */
export function parseWeldersImportRows(
  rows: Record<string, unknown>[]
): WelderImportParseResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!Array.isArray(rows) || rows.length === 0) {
    return { welders: [], errors: ['Файл не содержит строк данных для импорта.'], warnings };
  }
  if (rows.length > MAX_IMPORT_ROWS_PER_SHEET) {
    return {
      welders: [],
      errors: [`Превышен лимит импорта: не более ${MAX_IMPORT_ROWS_PER_SHEET} строк на лист.`],
      warnings,
    };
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

    if (!rawStamp && !rawFullName) return;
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
    const steelGroupsFromCell = parseSemicolonOrCommaList(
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
    const lastWorkConfirmationDate = normalizeImportDateToIso(
      getField(row, ['отметка о работе', 'дата подтверждения работы', 'lastworkconfirmationdate'])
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
        lastWorkConfirmationDate,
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
      if (byStamp.size >= MAX_IMPORT_WELDERS) {
        errors.push(`Превышен лимит: не более ${MAX_IMPORT_WELDERS} сварщиков за один импорт.`);
        return;
      }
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
        lastWorkConfirmationDate,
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
      lastWorkConfirmationDate:
        w.lastWorkConfirmationDate || certs[0]?.lastWorkConfirmationDate,
      attestationArea: autoArea,
    };
  });

  return { welders, errors, warnings };
}

function parseNaksCertsSheet(
  rows: Record<string, unknown>[],
  warnings: string[],
  errors: string[]
): Map<string, { fullName?: string; certs: WelderNaksCert[] }> {
  const result = new Map<string, { fullName?: string; certs: WelderNaksCert[] }>();
  if (rows.length > MAX_IMPORT_ROWS_PER_SHEET) {
    errors.push(`Лист «Удостоверения НАКС» содержит более ${MAX_IMPORT_ROWS_PER_SHEET} строк.`);
    return result;
  }

  interface CertAccumulator {
    cert: WelderNaksCert;
    columns: NaksAttestationScopeColumn[];
  }
  const byStampAndCert = new Map<string, { fullName?: string; certs: Map<string, CertAccumulator> }>();

  rows.forEach((row, index) => {
    const rowNum = index + 2;
    const stamp = String(getField(row, ['клеймо', 'stamp']) ?? '').trim();
    const certNumber = String(
      getField(row, ['удостоверения накс', 'удостоверение накс', 'certnumber']) ?? ''
    ).trim();
    if (!stamp && !certNumber) return;
    if (!stamp || !certNumber) {
      errors.push(`Лист НАКС, строка ${rowNum}: обязательны клеймо и № удостоверения НАКС.`);
      return;
    }

    const stampKey = stamp.toLowerCase();
    const fullName = String(getField(row, ['фио', 'фио сварщика', 'fullname']) ?? '').trim();
    const method =
      normalizeWeldingMethod(
        String(getField(row, ['способ сварки', 'weldingtype']) ?? '')
      ) || 'РД';
    const certKey = `${certNumber.toLowerCase()}::${method}`;

    let stampBucket = byStampAndCert.get(stampKey);
    if (!stampBucket) {
      stampBucket = { fullName: fullName || undefined, certs: new Map() };
      byStampAndCert.set(stampKey, stampBucket);
    } else if (!stampBucket.fullName && fullName) {
      stampBucket.fullName = fullName;
    }

    const issueDate = normalizeImportDateToIso(getField(row, ['выдано', 'issuedate']));
    const expiryDate = normalizeImportDateToIso(getField(row, ['действует до', 'expirydate']));
    const lastWorkConfirmationDate = normalizeImportDateToIso(
      getField(row, ['отметка о работе', 'lastworkconfirmationdate'])
    );
    if (issueDate && expiryDate && expiryDate < issueDate) {
      warnings.push(`Лист НАКС, строка ${rowNum} (${stamp}): срок действия меньше даты выдачи.`);
    }

    const colLabel = String(getField(row, ['колонка области', 'label']) ?? '').trim();
    const detailTypes = parseSemicolonOrCommaList(getField(row, ['вид деталей', 'detailtypes']));
    const seamTypes = parseSemicolonOrCommaList(getField(row, ['типы швов', 'виды швов', 'seamtypes']));
    const steelGroups = parseSemicolonOrCommaList(
      getField(row, ['группы сталей', 'группы сталей и допуски', 'steelgroups'])
    );
    const minS = parseOptionalNumber(getField(row, ['s от мм', 's от']));
    const maxS = parseOptionalNumber(getField(row, ['s до мм', 's до']));
    const pipeMinD = parseOptionalNumber(getField(row, ['ø от мм', 'ø от']));
    const pipeMaxD = parseOptionalNumber(getField(row, ['ø до мм', 'ø до']));
    const rodMinD = parseOptionalNumber(getField(row, ['ø стержня от мм', 'ø стержня от']));
    const rodMaxD = parseOptionalNumber(getField(row, ['ø стержня до мм', 'ø стержня до']));
    const jointRootTypes = parseSemicolonOrCommaList(
      getField(row, ['вид соединения', 'корень шва', 'jointroottypes'])
    );
    const weldingPositions = parseSemicolonOrCommaList(
      getField(row, ['положения', 'weldingpositions'])
    );
    const electrodeCoatingTypes = parseSemicolonOrCommaList(
      getField(row, ['покрытия электродов', 'electrodecoatingtypes'])
    );
    const weldingMaterialsText = String(
      getField(row, ['сварочные материалы накс', 'weldingmaterialstext']) ?? ''
    ).trim();
    const rodAxisPositions = parseSemicolonOrCommaList(
      getField(row, ['положение осей стержней', 'rodaxispositions'])
    );
    const rebarJointTypes = parseSemicolonOrCommaList(
      getField(row, ['типы соединений арматуры', 'rebarjointtypes'])
    );

    const isRebarCol =
      rodMinD !== undefined ||
      rodMaxD !== undefined ||
      isRebarDetailTypes(detailTypes) ||
      rodAxisPositions.length > 0 ||
      rebarJointTypes.length > 0;

    const minD = isRebarCol ? rodMinD ?? pipeMinD : pipeMinD;
    const maxD = isRebarCol ? rodMaxD ?? pipeMaxD : pipeMaxD;

    const rawUrl = String(getField(row, ['ссылка проверки накс', 'nakscheckurl']) ?? '').trim();
    const safeUrl = sanitizeSafeHttpUrl(rawUrl);
    if (rawUrl && !safeUrl) {
      warnings.push(
        `Лист НАКС, строка ${rowNum} (${stamp}): небезопасная ссылка проверки отброшена.`
      );
    }

    const opoGroups = parseOpoGroupsString(getField(row, ['группы ту опо', 'опо']));
    const existingAcc = stampBucket.certs.get(certKey);
    if (!existingAcc) {
      const baseCert: WelderNaksCert = {
        weldingType: method,
        certNumber,
        issueDate,
        expiryDate,
        lastWorkConfirmationDate,
        isGazpromAttested: parseBooleanFlag(getField(row, ['пао газпром', 'газпром'])),
        opoGroups: opoGroups.length > 0 ? opoGroups : undefined,
        admissionSheetNumber:
          String(getField(row, ['дл', 'admissionsheetnumber']) ?? '').trim() || undefined,
        admissionSheetDate: normalizeImportDateToIso(getField(row, ['дата дл', 'admissionsheetdate'])),
        protocolNumber: String(getField(row, ['протокола', 'protocolnumber']) ?? '').trim() || undefined,
        protocolDate: normalizeImportDateToIso(getField(row, ['дата протокола', 'protocoldate'])),
        protocolKind: String(getField(row, ['вид аттестации', 'protocolkind']) ?? '').trim() || undefined,
        attestationPlace: String(getField(row, ['место проведения', 'attestationplace']) ?? '').trim() || undefined,
        specialPrepCert: String(getField(row, ['спецподготовка', 'specialprepcert']) ?? '').trim() || undefined,
        attestationComplianceNumber:
          String(getField(row, ['аттестат соответствия', 'attestationcompliancenumber']) ?? '').trim() || undefined,
        attestationComplianceExpiryDate: normalizeImportDateToIso(
          getField(row, ['аттестат соответствия до', 'attestationcomplianceexpirydate'])
        ),
        attestationCenter:
          String(getField(row, ['аттестационный центр', 'attestationcenter']) ?? '').trim() || undefined,
        naksCheckUrl: safeUrl,
      };
      stampBucket.certs.set(certKey, { cert: baseCert, columns: [] });
    }

    const hasScopeContent =
      Boolean(colLabel) ||
      detailTypes.length > 0 ||
      seamTypes.length > 0 ||
      steelGroups.length > 0 ||
      minS !== undefined ||
      maxS !== undefined ||
      minD !== undefined ||
      maxD !== undefined ||
      jointRootTypes.length > 0 ||
      weldingPositions.length > 0 ||
      electrodeCoatingTypes.length > 0 ||
      Boolean(weldingMaterialsText) ||
      rodAxisPositions.length > 0 ||
      rebarJointTypes.length > 0;

    if (hasScopeContent) {
      stampBucket.certs.get(certKey)!.columns.push({
        label: colLabel || undefined,
        weldingType: method,
        detailTypes: detailTypes.length > 0 ? detailTypes : undefined,
        seamTypes: seamTypes.length > 0 ? seamTypes : undefined,
        steelGroups: steelGroups.length > 0 ? steelGroups : undefined,
        electrodeCoatingTypes:
          electrodeCoatingTypes.length > 0 ? electrodeCoatingTypes : undefined,
        weldingMaterialsText: weldingMaterialsText || undefined,
        minWallThicknessMm: minS,
        maxWallThicknessMm: maxS,
        minDiameterMm: minD,
        maxDiameterMm: maxD,
        isRebarDiameter: isRebarCol,
        weldingPositions: weldingPositions.length > 0 ? weldingPositions : undefined,
        jointRootTypes: jointRootTypes.length > 0 ? jointRootTypes : undefined,
        rodAxisPositions: rodAxisPositions.length > 0 ? rodAxisPositions : undefined,
        rebarJointTypes: rebarJointTypes.length > 0 ? rebarJointTypes : undefined,
      });
    }
  });

  for (const [stampKey, bucket] of byStampAndCert.entries()) {
    const finalized: WelderNaksCert[] = [];
    for (const acc of bucket.certs.values()) {
      finalized.push(
        acc.columns.length > 0
          ? syncCertFlatFieldsFromScopeColumns(acc.cert, acc.columns)
          : acc.cert
      );
    }
    result.set(stampKey, { fullName: bucket.fullName, certs: finalized });
  }

  return result;
}

function parseAdmissionSheetsSheet(
  rows: Record<string, unknown>[],
  errors: string[]
): Map<string, { stamp: string; fullName?: string; sheets: WelderAdmissionSheet[] }> {
  const result = new Map<
    string,
    { stamp: string; fullName?: string; sheets: WelderAdmissionSheet[] }
  >();
  if (rows.length > MAX_IMPORT_ROWS_PER_SHEET) {
    errors.push(
      `Лист «Допускные листы КСС» содержит более ${MAX_IMPORT_ROWS_PER_SHEET} строк.`
    );
    return result;
  }

  rows.forEach((row, index) => {
    const rowNum = index + 2;
    const stamp = String(getField(row, ['клеймо', 'stamp']) ?? '').trim();
    const number = String(getField(row, ['дл', 'number']) ?? '').trim();
    if (!stamp && !number) return;
    if (!stamp || !number) {
      errors.push(`Лист ДЛ, строка ${rowNum}: обязательны клеймо сварщика и № ДЛ.`);
      return;
    }

    const fullName = String(getField(row, ['фио', 'фио сварщика', 'fullname']) ?? '').trim();
    const stampKey = stamp.toLowerCase();
    const kssMethod =
      normalizeWeldingMethod(
        String(getField(row, ['способ сварки ксс', 'способ сварки', 'weldingtype']) ?? '')
      ) || 'РД';
    const scopeMethod = normalizeWeldingMethod(
      String(getField(row, ['способ в области', 'scopeweldingtype']) ?? '')
    );

    const sheet: WelderAdmissionSheet = {
      id: `dl-imp-${Date.now()}-${index}`,
      number,
      date: normalizeImportDateToIso(getField(row, ['дата оформления', 'date'])),
      objectName: String(getField(row, ['объект строительства', 'objectname']) ?? '').trim() || undefined,
      naksCertNumber:
        String(getField(row, ['удостоверения накс', 'nakscertnumber']) ?? '').trim() || undefined,
      weldingType: kssMethod,
      ntdAndTechCards:
        String(getField(row, ['нд по сварке и тк', 'ntdandtechcards']) ?? '').trim() || undefined,
      kssStamps: String(getField(row, ['клейма ксс', 'kssstamps']) ?? '').trim() || undefined,
      kssMaterialGrade:
        String(
          getField(row, ['сталь ксс', 'группа и марка стали ксс', 'kssmaterialgrade']) ?? ''
        ).trim() || undefined,
      kssDetailType:
        String(getField(row, ['вид деталей ксс', 'kssdetailtype']) ?? '').trim() || undefined,
      kssSeamType:
        String(getField(row, ['тип шва ксс', 'kssseamtype']) ?? '').trim() || undefined,
      kssWeldLayers:
        String(getField(row, ['слой шва ксс', 'kssweldlayers']) ?? '').trim() || undefined,
      kssDiameterMm: parseOptionalNumber(getField(row, ['диаметр ксс мм', 'диаметр ксс'])),
      kssWallThicknessMm: parseOptionalNumber(getField(row, ['толщина ксс мм', 'толщина ксс'])),
      kssJointType:
        String(getField(row, ['тип и вид соединения ксс', 'kssjointtype']) ?? '').trim() || undefined,
      kssPosition:
        String(getField(row, ['положение ксс', 'kssposition']) ?? '').trim() || undefined,
      kssEquipment:
        String(
          getField(row, ['сварочное оборудование ксс', 'сварочное оборудование', 'kssequipment']) ??
            ''
        ).trim() || undefined,
      kssElectrodes:
        String(getField(row, ['электроды ксс', 'электроды см', 'ksselectrodes']) ?? '').trim() ||
        undefined,
      kssFillerWire:
        String(getField(row, ['присадочная проволока ксс', 'kssfillerwire']) ?? '').trim() ||
        undefined,
      kssShieldingGas:
        String(getField(row, ['защитный газ и флюс ксс', 'kssshieldinggas']) ?? '').trim() ||
        undefined,
      kssNotes: String(getField(row, ['примечания ксс', 'kssnotes']) ?? '').trim() || undefined,
      controlNtd: String(getField(row, ['нд по контролю', 'controlntd']) ?? '').trim() || undefined,
      controlResults: parseAdmissionControlResults(getField(row, ['контроль ксс', 'controlresults'])),
      scopeWeldingType: scopeMethod || undefined,
      scopeElementCombinations: parseSemicolonOrCommaList(
        getField(row, ['сочетания деталей', 'scopeelementcombinations'])
      ),
      scopeSeamTypes: parseSemicolonOrCommaList(
        getField(row, ['типы швов в области', 'scopeseamtypes'])
      ),
      scopeWeldLayers: parseSemicolonOrCommaList(
        getField(row, ['слои шва в области', 'scopeweldlayers'])
      ),
      scopeSteelGroups: parseSemicolonOrCommaList(
        getField(row, ['группы сталей в области', 'scopesteelgroups'])
      ),
      scopeMaterialsText:
        String(getField(row, ['сварочные материалы в области', 'scopematerialstext']) ?? '').trim() ||
        undefined,
      scopeElectrodeCoatings: parseSemicolonOrCommaList(
        getField(row, ['покрытия электродов в области', 'scopeelectrodecoatings'])
      ),
      scopeMinWallThicknessMm: parseOptionalNumber(
        getField(row, ['s в области от мм', 's в области от'])
      ),
      scopeMaxWallThicknessMm: parseOptionalNumber(
        getField(row, ['s в области до мм', 's в области до'])
      ),
      scopeMinDiameterMm: parseOptionalNumber(
        getField(row, ['ø в области от мм', 'ø в области от'])
      ),
      scopeMaxDiameterMm: parseOptionalNumber(
        getField(row, ['ø в области до мм', 'ø в области до'])
      ),
      scopePositions: parseSemicolonOrCommaList(
        getField(row, ['положения в области', 'scopepositions'])
      ),
      scopeJointRootTypes: parseSemicolonOrCommaList(
        getField(row, ['вид соединения в области', 'scopejointroottypes'])
      ),
      scopeEquipmentText:
        String(getField(row, ['оборудование в области', 'scopeequipmenttext']) ?? '').trim() ||
        undefined,
      maxWallThicknessRatio: parseOptionalNumber(
        getField(row, ['макс разнотолщинность', 'maxwallthicknessratio'])
      ),
      requireInnerRootBackweldDn1000: parseOptionalBoolean(
        getField(row, ['подварка корня dn1000', 'requireinnerrootbackwelddn1000'])
      ),
      approverTitle:
        String(getField(row, ['утверждающий должность', 'approvertitle']) ?? '').trim() || undefined,
      approverName:
        String(getField(row, ['утверждающий фио', 'approvername']) ?? '').trim() || undefined,
      contractorRepTitle:
        String(getField(row, ['подрядчик должность', 'contractorreptitle']) ?? '').trim() || undefined,
      contractorRepName:
        String(getField(row, ['подрядчик фио', 'contractorrepname']) ?? '').trim() || undefined,
      pilRepTitle:
        String(getField(row, ['пил должность', 'pilreptitle']) ?? '').trim() || undefined,
      pilRepName: String(getField(row, ['пил фио', 'pilrepname']) ?? '').trim() || undefined,
      customerSkRepTitle:
        String(getField(row, ['ск заказчика должность', 'customerskreptitle']) ?? '').trim() ||
        undefined,
      customerSkRepName:
        String(getField(row, ['ск заказчика фио', 'customerskrepname']) ?? '').trim() || undefined,
    };

    const bucket = result.get(stampKey) || {
      stamp,
      fullName: fullName || undefined,
      sheets: [],
    };
    if (!bucket.fullName && fullName) bucket.fullName = fullName;
    bucket.sheets.push(sheet);
    result.set(stampKey, bucket);
  });

  return result;
}

function classifySheetRole(
  sheetName: string,
  rows: Record<string, unknown>[]
): 'welders' | 'naks' | 'admission' | 'unknown' {
  const normName = sheetName.toLowerCase();
  if (normName.includes('накс') || normName.includes('удостоверен')) return 'naks';
  if (normName.includes('допуск')) return 'admission';
  if (normName.includes('сварщик')) return 'welders';

  const first = rows[0];
  if (!first) return 'unknown';
  const keys = Object.keys(first).map(normalizeHeaderKey);
  if (keys.includes('дл') && (keys.includes('способ сварки ксс') || keys.includes('клейма ксс'))) {
    return 'admission';
  }
  if (keys.includes('колонка области') || keys.includes('ø стержня от мм')) {
    return 'naks';
  }
  if (keys.includes('клеймо')) return 'welders';
  return 'unknown';
}

/**
 * Парсит многолистовую книгу Excel (.xlsx) с листами «Сварщики», «Удостоверения НАКС», «Допускные листы КСС»
 * или плоскую однолистовую таблицу.
 */
export function parseWeldersImportWorkbook(
  workbook: SpreadsheetWorkbookInput,
  existingWelders: WelderProfile[] = []
): WelderImportParseResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!workbook.sheetNames || workbook.sheetNames.length === 0) {
    return parseWeldersImportRows(workbook.rows);
  }

  let weldersSheetRows: Record<string, unknown>[] | null = null;
  let naksSheetRows: Record<string, unknown>[] | null = null;
  let admissionSheetRows: Record<string, unknown>[] | null = null;

  for (const name of workbook.sheetNames) {
    const rows = workbook.sheets[name] || [];
    const role = classifySheetRole(name, rows);
    if (role === 'welders' && !weldersSheetRows) weldersSheetRows = rows;
    else if (role === 'naks' && !naksSheetRows) naksSheetRows = rows;
    else if (role === 'admission' && !admissionSheetRows) admissionSheetRows = rows;
  }

  // Однолистовый классический шаблон / CSV
  if (!naksSheetRows && !admissionSheetRows) {
    return parseWeldersImportRows(weldersSheetRows || workbook.rows);
  }

  const existingByStamp = new Map<string, WelderProfile>();
  for (const w of existingWelders) {
    existingByStamp.set(w.stamp.trim().toLowerCase(), w);
  }

  const byStamp = new Map<string, WelderProfile>();
  if (weldersSheetRows && weldersSheetRows.length > 0) {
    const baseRes = parseWeldersImportRows(weldersSheetRows);
    errors.push(...baseRes.errors);
    warnings.push(...baseRes.warnings);
    for (const w of baseRes.welders) {
      byStamp.set(w.stamp.trim().toLowerCase(), w);
    }
  }

  if (naksSheetRows && naksSheetRows.length > 0) {
    const naksByStamp = parseNaksCertsSheet(naksSheetRows, warnings, errors);
    for (const [stampKey, bucket] of naksByStamp.entries()) {
      let target = byStamp.get(stampKey);
      if (!target) {
        const ref = existingByStamp.get(stampKey);
        const firstRow = naksSheetRows.find(
          (r) => String(getField(r, ['клеймо', 'stamp']) ?? '').trim().toLowerCase() === stampKey
        );
        const rawStamp = String(getField(firstRow || {}, ['клеймо', 'stamp']) ?? '').trim();
        const resolvedName = bucket.fullName || ref?.fullName || '';
        if (!resolvedName) {
          errors.push(
            `Лист НАКС (${rawStamp || stampKey}): не найдено ФИО сварщика ни в файле, ни в справочнике.`
          );
          continue;
        }
        target = {
          ...(ref || {}),
          id: ref?.id || `w-imp-naks-${Date.now()}-${byStamp.size}`,
          stamp: ref?.stamp || rawStamp,
          fullName: resolvedName,
          certNumber: '',
          allowedMethods: ref?.allowedMethods || [],
          steelGroups: ref?.steelGroups || [],
          naksCerts: [],
          admissionSheets: ref?.admissionSheets ? [...ref.admissionSheets] : [],
          crewForeman: ref?.crewForeman || '',
        };
        byStamp.set(stampKey, target);
      }
      target.naksCerts = bucket.certs;
      if (!target.isBrigade && bucket.certs.length > 0) {
        byStamp.set(stampKey, syncWelderProfileWithCerts(target));
      }
    }
  }

  if (admissionSheetRows && admissionSheetRows.length > 0) {
    const dlByStamp = parseAdmissionSheetsSheet(admissionSheetRows, errors);
    for (const [stampKey, bucket] of dlByStamp.entries()) {
      let target = byStamp.get(stampKey);
      if (!target) {
        const ref = existingByStamp.get(stampKey);
        const resolvedName = bucket.fullName || ref?.fullName || '';
        if (!resolvedName) {
          errors.push(
            `Лист ДЛ (${bucket.stamp}): не найдено ФИО сварщика ни в файле, ни в справочнике.`
          );
          continue;
        }
        target = {
          ...(ref || {}),
          id: ref?.id || `w-imp-dl-${Date.now()}-${byStamp.size}`,
          stamp: ref?.stamp || bucket.stamp,
          fullName: resolvedName,
          certNumber: ref?.certNumber || '',
          allowedMethods: ref?.allowedMethods || [],
          steelGroups: ref?.steelGroups || [],
          naksCerts: ref?.naksCerts ? [...ref.naksCerts] : [],
          admissionSheets: [],
          crewForeman: ref?.crewForeman || '',
        };
        byStamp.set(stampKey, target);
      }
      target.admissionSheets = bucket.sheets;
    }
  }

  const finalized = Array.from(byStamp.values()).map((w) =>
    syncLegacyAdmissionSheetFields(
      !w.isBrigade && (w.naksCerts?.length ?? 0) > 0 ? syncWelderProfileWithCerts(w) : w
    )
  );

  if (finalized.length === 0 && errors.length === 0) {
    errors.push('Книга Excel не содержит данных для импорта сварщиков или допускных листов.');
  }

  return { welders: finalized, errors, warnings };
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
    return { welders: [], errors: ['Некорректный формат JSON-файла.'], warnings };
  }

  const rawList = Array.isArray(parsed)
    ? parsed
    : parsed &&
        typeof parsed === 'object' &&
        Array.isArray((parsed as { welders?: unknown }).welders)
      ? (parsed as { welders: unknown[] }).welders
      : null;

  if (!rawList) {
    return { welders: [], errors: ['В JSON не найден массив записей сварщиков.'], warnings };
  }
  if (rawList.length === 0) {
    return { welders: [], errors: ['Файл JSON не содержит записей сварщиков.'], warnings };
  }
  if (rawList.length > MAX_IMPORT_WELDERS) {
    return {
      welders: [],
      errors: [`Превышен лимит импорта: не более ${MAX_IMPORT_WELDERS} записей за один файл.`],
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
          .map((c) => {
            const normalizedCert: WelderNaksCert = {
              ...c,
              weldingType: normalizeWeldingMethod(String(c.weldingType)) || 'РД',
              certNumber: String(c.certNumber).trim(),
              issueDate: normalizeImportDateToIso(c.issueDate) || c.issueDate,
              expiryDate: normalizeImportDateToIso(c.expiryDate) || c.expiryDate,
              lastWorkConfirmationDate:
                normalizeImportDateToIso(c.lastWorkConfirmationDate) ||
                c.lastWorkConfirmationDate,
              admissionSheetDate:
                normalizeImportDateToIso(c.admissionSheetDate) || c.admissionSheetDate,
              protocolDate: normalizeImportDateToIso(c.protocolDate) || c.protocolDate,
              attestationComplianceExpiryDate:
                normalizeImportDateToIso(c.attestationComplianceExpiryDate) ||
                c.attestationComplianceExpiryDate,
              naksCheckUrl: undefined,
            };
            return normalizedCert.scopeColumns && normalizedCert.scopeColumns.length > 0
              ? syncCertFlatFieldsFromScopeColumns(normalizedCert, normalizedCert.scopeColumns)
              : normalizedCert;
          })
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

    const baseProfile: WelderProfile = {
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
      lastWorkConfirmationDate:
        normalizeImportDateToIso(rec.lastWorkConfirmationDate) ||
        certs[0]?.lastWorkConfirmationDate,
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
    };

    const synced =
      !baseProfile.isBrigade && certs.length > 0
        ? syncWelderProfileWithCerts(baseProfile)
        : baseProfile;
    welders.push(syncLegacyAdmissionSheetFields(synced));
  });

  return { welders, errors, warnings };
}

function upsertAdmissionSheets(
  existingSheets: WelderAdmissionSheet[] = [],
  importedSheets: WelderAdmissionSheet[] = []
): WelderAdmissionSheet[] {
  if (importedSheets.length === 0) return existingSheets;
  const next = existingSheets.map((s) => ({ ...s }));
  for (const imp of importedSheets) {
    const key = imp.number.trim().toLowerCase();
    const idx = next.findIndex((s) => s.number.trim().toLowerCase() === key);
    if (idx >= 0) {
      next[idx] = { ...imp, id: next[idx].id || imp.id };
    } else {
      next.push(imp);
    }
  }
  return next;
}

/**
 * Объединяет импортируемого сварщика с существующей записью в БД,
 * сохраняя id, version, сканы и существующие допускные листы при дозагрузке.
 */
export function mergeImportedWelder(
  existing: WelderProfile | undefined,
  imported: WelderProfile
): WelderProfile {
  if (!existing) return imported;

  const isAdmissionOnlyImport =
    (imported.admissionSheets?.length ?? 0) > 0 &&
    (imported.naksCerts?.length ?? 0) === 0 &&
    !imported.certNumber;

  const mergedSheets = upsertAdmissionSheets(
    existing.admissionSheets || [],
    imported.admissionSheets || []
  );

  if (isAdmissionOnlyImport) {
    return syncLegacyAdmissionSheetFields({
      ...existing,
      admissionSheets: mergedSheets,
    });
  }

  return syncLegacyAdmissionSheetFields({
    ...existing,
    ...imported,
    id: existing.id,
    version: existing.version,
    documents: existing.documents,
    naksCerts:
      imported.naksCerts && imported.naksCerts.length > 0
        ? imported.naksCerts
        : existing.naksCerts || [],
    admissionSheets: mergedSheets,
    crewForeman: imported.crewForeman || existing.crewForeman,
    birthDate: imported.birthDate || existing.birthDate,
    qualificationGrade: imported.qualificationGrade || existing.qualificationGrade,
    weldingExperience: imported.weldingExperience || existing.weldingExperience,
  });
}
