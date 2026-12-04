import { zaychickApi } from '../../api';
import {
  ColumnDefinition,
  NdtLabRequest,
  TestCircuit,
  WeldJoint,
} from '../../types/welding';
import {
  ALL_COLUMNS,
  formatDateDDMMYY,
  getJointEquivDiaInch,
  getJointFieldValue,
  isDateColumnKey,
} from '../weldingLogic';
import { normalizeCorporateJointNumber } from '../../api/mappers';
import { buildXlsxBinary } from '../xlsxBuilder';

export function triggerBlobDownload(blob: Blob, filename: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 2500);
}

/**
 * Клиентский экспорт отфильтрованной выборки Реестра стыков по активным столбцам текущего шаблона в .xlsx.
 * Гарантирует точное совпадение с тем, что видит инженер в таблице, и не включает закрытые поля ЛНК.
 */
export function exportFilteredRegistryToXlsx(params: {
  joints: WeldJoint[];
  columns: ColumnDefinition[];
  labRequests?: NdtLabRequest[];
  testCircuits?: TestCircuit[];
  templateName?: string;
}): void {
  const { joints, columns, labRequests = [], testCircuits, templateName } = params;
  const exportCols = columns.length > 0 ? columns : ALL_COLUMNS;
  const headers = exportCols.map((c) => c.label);
  const columnWidths = exportCols.map((c) => Math.max(12, Math.round(c.minWidth / 7)));

  const rows: Array<Array<string | number>> = joints.map((joint) =>
    exportCols.map((col) => {
      if (col.key === 'jointNumber') {
        const corp = normalizeCorporateJointNumber(
          joint.jointNumber,
          joint.uniqueLineId,
          joint.isSupplementary
        );
        return corp.jointNumber;
      }
      const raw = getJointFieldValue(joint, col.key, labRequests, testCircuits);
      if (raw === '' || raw === null || raw === undefined) return '';
      if (isDateColumnKey(col.key)) {
        return formatDateDDMMYY(String(raw));
      }
      if (typeof raw === 'number' && Number.isFinite(raw)) {
        return raw;
      }
      return String(raw);
    })
  );

  const bytes = buildXlsxBinary([
    {
      name: templateName ? templateName.slice(0, 31) : 'Реестр стыков',
      headers,
      rows,
      columnWidths,
    },
  ]);

  const dateStamp = formatDateDDMMYY(new Date().toISOString().slice(0, 10));
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, `ZAYCHICK_Reestr_Stykov_${dateStamp}.xlsx`);
}

/**
 * Экспорт всех данных таблицы сварных стыков в формат .XLSX (серверный openpyxl) или .CSV
 */
export async function exportAllJointsToFile(
  joints: WeldJoint[],
  format: 'xlsx' | 'csv',
  options?: {
    isDraftUnsynced?: boolean;
    unsyncedCount?: number;
    isDraftIncomplete?: boolean;
    missingCount?: number;
    rdCode?: string;
    uniqueLineId?: string;
  }
): Promise<void> {
  const dateStamp = formatDateDDMMYY(new Date().toISOString().slice(0, 10));

  if (format === 'xlsx') {
    const { blob, filename } = await zaychickApi.downloadJointsXlsx({
      rdCode: options?.rdCode,
      uniqueLineId: options?.uniqueLineId,
    });
    const prefix = options?.isDraftUnsynced ? 'ЧЕРНОВИК_НЕ_СИНХРОНИЗИРОВАНО_' : '';
    triggerBlobDownload(blob, `${prefix}${filename}`);
    return;
  }

  const headers = ALL_COLUMNS.map((c) => c.label);
  const csvRows = joints.map((joint) =>
    ALL_COLUMNS.map((col) => {
      const raw =
        col.key === 'equivDiameterInch'
          ? getJointEquivDiaInch(joint)
          : joint[col.key];
      const strVal = String(raw ?? '');
      const formatted = isDateColumnKey(col.key) ? formatDateDDMMYY(strVal) : strVal;
      return `"${formatted.replace(/"/g, '""')}"`;
    }).join(';')
  );

  const csvContent = '\uFEFF' + [headers.join(';'), ...csvRows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const csvPrefix = options?.isDraftUnsynced ? 'ЧЕРНОВИК_НЕ_СИНХРОНИЗИРОВАНО_' : '';
  triggerBlobDownload(blob, `${csvPrefix}ZAYCHICK_Reestr_Stykov_${dateStamp}.csv`);
}


export function parseCsvTextToRows(text: string): Record<string, unknown>[] {
  const cleaned = text.replace(/^\uFEFF/, '');
  const lines = cleaned.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const delimiter = lines[0].includes(';') ? ';' : ',';
  const splitLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };
  const headers = splitLine(lines[0]);
  return lines.slice(1).map((line) => {
    const vals = splitLine(line);
    const rec: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      if (h) rec[h] = vals[idx] ?? '';
    });
    return rec;
  });
}

export async function parseSpreadsheetWorkbook(file: File): Promise<{
  filename: string;
  rows: Record<string, unknown>[];
  sheetNames: string[];
  sheets: Record<string, Record<string, unknown>[]>;
}> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.csv')) {
    try {
      return await zaychickApi.parseSpreadsheetWorkbook(file);
    } catch {
      const text = await file.text();
      const rows = parseCsvTextToRows(text);
      return {
        filename: file.name,
        rows,
        sheetNames: ['CSV'],
        sheets: { CSV: rows },
      };
    }
  }
  return zaychickApi.parseSpreadsheetWorkbook(file);
}

export async function parseSpreadsheetFile(file: File): Promise<Record<string, unknown>[]> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.csv')) {
    try {
      return await zaychickApi.parseSpreadsheet(file);
    } catch {
      const text = await file.text();
      return parseCsvTextToRows(text);
    }
  }
  return zaychickApi.parseSpreadsheet(file);
}

/**
 * Чтение и парсинг загруженного файла Excel (.xlsx, .csv) для раздела «Проект (лайнлист)»
 */
