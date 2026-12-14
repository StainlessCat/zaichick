import {
  AdmissionSheetKssControl,
  NaksAttestationScopeColumn,
  NaksMaterialScope,
  NaksOpoGroupScope,
  WelderAdmissionSheet,
  WelderNaksCert,
  WelderProfile,
  WeldingType,
} from '../../types/welding';
import {
  buildAttestationAreaSummary,
  extractCanonicalSteelGroups,
  isRebarDetailTypes,
  sanitizeSafeHttpUrl,
  syncCertFlatFieldsFromScopeColumns,
  syncLegacyAdmissionSheetFields,
  syncWelderProfileWithCerts,
} from '../weldingLogic';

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

export const MAX_IMPORT_ROWS_PER_SHEET = 5000;
export const MAX_IMPORT_WELDERS = 2000;

export const VALID_WELDING_METHODS: WeldingType[] = [
  'РАД',
  'РД',
  'РАД+РД',
  'МП',
  'АФ',
  'АПГ',
];

export const METHOD_ALIASES: Record<string, WeldingType> = {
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

export function normalizeWeldingMethod(raw?: string): WeldingType | null {
  if (!raw) return null;
  const key = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (METHOD_ALIASES[key]) return METHOD_ALIASES[key];
  if (VALID_WELDING_METHODS.includes(key as WeldingType)) {
    return key as WeldingType;
  }
  return null;
}

export function parseMethodsList(raw: unknown): WeldingType[] {
  const str = String(raw ?? '').trim();
  if (!str) return [];
  const parts = str
    .split(/[,;/|]+/)
    .map((p) => normalizeWeldingMethod(p))
    .filter((m): m is WeldingType => Boolean(m));
  return Array.from(new Set(parts));
}

export function parseStringList(raw: unknown): string[] {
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

export function parseSemicolonOrCommaList(raw: unknown): string[] {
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

export function parseOptionalNumber(raw: unknown): number | undefined {
  if (raw === null || raw === undefined || raw === '') return undefined;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : undefined;
  const normalized = String(raw).trim().replace(',', '.').replace(/[^\d.-]/g, '');
  if (!normalized) return undefined;
  const num = parseFloat(normalized);
  return Number.isFinite(num) && num >= 0 ? num : undefined;
}

export function parseBooleanFlag(raw: unknown): boolean {
  if (typeof raw === 'boolean') return raw;
  const s = String(raw ?? '').trim().toLowerCase();
  return ['да', 'yes', 'true', '1', '+', 'газпром', 'пао газпром'].includes(s);
}

export function parseOptionalBoolean(raw: unknown): boolean | undefined {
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

export function parseOpoGroupsString(raw: unknown): NaksOpoGroupScope[] {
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

export function normalizeHeaderKey(key: string): string {
  return key
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»"'().,№]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getField(row: Record<string, unknown>, candidates: string[]): unknown {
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
