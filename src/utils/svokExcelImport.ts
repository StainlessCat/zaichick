import { buildXlsxBinary } from './xlsxBuilder';
import { triggerBlobDownload } from './excel/commonExcel';
import { normalizeRdCodeForCompare } from './svokValidation';
import type { SvokSaveItemPayload } from '../components/svok/SvokView';

export interface SvokParsedImportRow {
  rowNumber: number;
  code: string;
  title: string;
  actualRevision: string;
  status: 'new' | 'update' | 'skip' | 'duplicate_in_file' | 'invalid';
  reason?: string;
}

export type SvokImportDuplicateMode = 'upsert' | 'add_only';

const CODE_HEADER_ALIASES = [
  'шифр рд',
  'шифр',
  'код рд',
  'комплект рд',
  'шифр документации',
  'обозначение',
  'rdcode',
  'rd_code',
  'code',
];

const TITLE_HEADER_ALIASES = [
  'наименование комплекта',
  'наименование',
  'название комплекта',
  'название',
  'комплект',
  'title',
  'name',
];

const REVISION_HEADER_ALIASES = [
  'актуальная ревизия',
  'ревизия',
  'изм',
  'изм.',
  'изменение',
  'номер изменения',
  'revision',
  'actualrevision',
  'actual_revision',
];

function normalizeHeader(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function pickColumnValue(
  row: Record<string, unknown>,
  aliases: string[],
  fallbackIndex?: number
): string {
  const entries = Object.entries(row);
  for (const [key, val] of entries) {
    const norm = normalizeHeader(key);
    if (aliases.includes(norm)) {
      return String(val ?? '').trim();
    }
  }
  for (const [key, val] of entries) {
    const norm = normalizeHeader(key);
    if (aliases.some((alias) => norm.includes(alias))) {
      return String(val ?? '').trim();
    }
  }
  if (typeof fallbackIndex === 'number' && entries[fallbackIndex]) {
    return String(entries[fallbackIndex][1] ?? '').trim();
  }
  return '';
}

export function parseSvokExcelRows(
  rawRows: Record<string, unknown>[],
  existingEntries: Array<{ code: string; title: string; actualRevision: string }>,
  mode: SvokImportDuplicateMode = 'upsert'
): SvokParsedImportRow[] {
  const existingMap = new Map<string, { code: string; title: string; actualRevision: string }>();
  for (const entry of existingEntries) {
    const norm = normalizeRdCodeForCompare(entry.code);
    if (norm) existingMap.set(norm, entry);
  }

  const seenInFile = new Set<string>();
  const parsed: SvokParsedImportRow[] = [];

  rawRows.forEach((rawRow, idx) => {
    const rowNumber = idx + 2;
    const keys = Object.keys(rawRow);
    const hasRecognizedHeader = keys.some((k) => {
      const nh = normalizeHeader(k);
      return (
        CODE_HEADER_ALIASES.some((a) => nh.includes(a)) ||
        TITLE_HEADER_ALIASES.some((a) => nh.includes(a)) ||
        REVISION_HEADER_ALIASES.some((a) => nh.includes(a))
      );
    });

    const code = pickColumnValue(
      rawRow,
      CODE_HEADER_ALIASES,
      hasRecognizedHeader ? undefined : 0
    );
    const title = pickColumnValue(
      rawRow,
      TITLE_HEADER_ALIASES,
      hasRecognizedHeader ? undefined : 1
    );
    const actualRevision = pickColumnValue(
      rawRow,
      REVISION_HEADER_ALIASES,
      hasRecognizedHeader ? undefined : 2
    );

    if (!code && !title && !actualRevision) {
      return;
    }

    if (!code) {
      parsed.push({
        rowNumber,
        code: '',
        title,
        actualRevision,
        status: 'invalid',
        reason: 'Не заполнен шифр РД',
      });
      return;
    }

    const norm = normalizeRdCodeForCompare(code);
    if (seenInFile.has(norm)) {
      parsed.push({
        rowNumber,
        code,
        title,
        actualRevision,
        status: 'duplicate_in_file',
        reason: 'Повтор шифра РД в загружаемом файле',
      });
      return;
    }
    seenInFile.add(norm);

    const existing = existingMap.get(norm);
    if (existing) {
      parsed.push({
        rowNumber,
        code,
        title,
        actualRevision,
        status: mode === 'upsert' ? 'update' : 'skip',
        reason:
          mode === 'upsert'
            ? 'Обновит наименование и ревизию'
            : 'Уже есть в СВОК, будет пропущен',
      });
      return;
    }

    parsed.push({
      rowNumber,
      code,
      title,
      actualRevision,
      status: 'new',
    });
  });

  return parsed;
}

export function mergeSvokImportItems(
  existingEntries: Array<{ code: string; title: string; actualRevision: string }>,
  parsedRows: SvokParsedImportRow[],
  mode: SvokImportDuplicateMode
): {
  nextItems: SvokSaveItemPayload[];
  addedCount: number;
  updatedCount: number;
  skippedCount: number;
} {
  const result: SvokSaveItemPayload[] = existingEntries.map((rc) => ({
    code: rc.code.trim(),
    title: (rc.title || '').trim(),
    actualRevision: (rc.actualRevision || '').trim(),
  }));

  const indexByNorm = new Map<string, number>();
  result.forEach((item, idx) => {
    const norm = normalizeRdCodeForCompare(item.code);
    if (norm) indexByNorm.set(norm, idx);
  });

  let addedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;

  for (const row of parsedRows) {
    if (row.status === 'invalid' || row.status === 'duplicate_in_file') {
      skippedCount += 1;
      continue;
    }
    const norm = normalizeRdCodeForCompare(row.code);
    const existingIdx = indexByNorm.get(norm);

    if (existingIdx !== undefined) {
      if (mode === 'upsert') {
        const cur = result[existingIdx];
        result[existingIdx] = {
          code: cur.code,
          title: row.title || cur.title,
          actualRevision: row.actualRevision || cur.actualRevision,
        };
        updatedCount += 1;
      } else {
        skippedCount += 1;
      }
      continue;
    }

    indexByNorm.set(norm, result.length);
    result.push({
      code: row.code.trim(),
      title: row.title.trim(),
      actualRevision: row.actualRevision.trim(),
    });
    addedCount += 1;
  }

  return {
    nextItems: result,
    addedCount,
    updatedCount,
    skippedCount,
  };
}

export function exportSvokToExcel(
  entries: Array<{ code: string; title: string; actualRevision: string }>,
  facilityName: string,
  isTemplate = false
): void {
  const headers = ['Шифр РД', 'Наименование комплекта', 'Актуальная ревизия'];
  const rows: Array<Array<string>> = isTemplate
    ? [
        [
          '0092.049.Р.13/1 0004 УКПГ.045.0077.001-ТХ3',
          'Технологические трубопроводы УКПГ',
          'Изм. 1',
        ],
      ]
    : entries.map((e) => [e.code, e.title || '', e.actualRevision || '']);

  const bytes = buildXlsxBinary([
    {
      name: 'СВОК',
      headers,
      rows,
      columnWidths: [42, 54, 22],
    },
  ]);

  const safeFacility = (facilityName || 'Obekt')
    .replace(/[^a-zA-Zа-яА-ЯёЁ0-9_-]+/g, '_')
    .slice(0, 32);
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(
    blob,
    isTemplate ? 'ZAYCHICK_Shablon_SVOK.xlsx' : `ZAYCHICK_SVOK_${safeFacility}.xlsx`
  );
}
