import type {
  IncomingControlDocType,
  IncomingControlDocumentMeta,
} from '../types/incomingControl';

export function normalizeDocNumber(val?: string | null): string {
  const raw = String(val || '').trim().toUpperCase();
  if (!raw) return '';
  return raw
    .replace(/^(?:№|#|NO\.?|N(?=\s*[\dА-ЯA-Z]))\s*/g, '')
    .replace(/\s+/g, '');
}

export function normalizeDocDateIso(val?: string | null): string {
  const raw = String(val || '').trim();
  if (!raw) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const ddmmyy = raw.match(/^(\d{2})\.(\d{2})\.(\d{2,4})$/);
  if (ddmmyy) {
    const year = ddmmyy[3].length === 2 ? `20${ddmmyy[3]}` : ddmmyy[3];
    return `${year}-${ddmmyy[2]}-${ddmmyy[1]}`;
  }
  return raw;
}

export interface LibraryDocMatchQuery {
  docNumber?: string | null;
  docDate?: string | null;
  docType?: IncomingControlDocType;
}

/**
 * Ищет в библиотеке сканов документы с совпадающим номером (с нормализацией «№», пробелов и регистра).
 */
export function findMatchingLibraryDocs(
  libraryDocs: IncomingControlDocumentMeta[],
  query: LibraryDocMatchQuery
): IncomingControlDocumentMeta[] {
  const targetNum = normalizeDocNumber(query.docNumber);
  if (!targetNum) return [];
  const targetDate = normalizeDocDateIso(query.docDate);

  const candidates = libraryDocs.filter((doc) => {
    const docNum = normalizeDocNumber(doc.docNumber);
    return Boolean(docNum) && docNum === targetNum;
  });

  return [...candidates].sort((a, b) => {
    const score = (d: IncomingControlDocumentMeta): number => {
      let s = 0;
      if (query.docType && d.docType === query.docType) s += 4;
      if (targetDate && normalizeDocDateIso(d.docDate) === targetDate) s += 2;
      if (d.scope === 'LIBRARY') s += 1;
      return s;
    };
    const diff = score(b) - score(a);
    if (diff !== 0) return diff;
    return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  });
}

/**
 * Определяет тип документа по наименованию сопутствующего документа.
 */
export function inferSupportingDocType(
  title?: string | null
): IncomingControlDocType {
  const low = String(title || '').toLowerCase();
  if (
    low.includes('письм') ||
    low.includes('соглас') ||
    low.includes('разреш')
  ) {
    return 'LETTER';
  }
  if (low.includes('накс') || low.includes('аттест')) {
    return 'NAKS_CERT';
  }
  if (
    low.includes('стс') ||
    low.includes('свид') ||
    low.includes('техн')
  ) {
    return 'STS_ACT';
  }
  if (
    low.includes('выписк') ||
    low.includes('специф') ||
    low.includes('ведомост')
  ) {
    return 'SPEC_EXCERPT';
  }
  if (low.includes('паспорт') || low.includes('сертиф')) {
    return 'FACTORY_CERT';
  }
  return 'OTHER';
}
