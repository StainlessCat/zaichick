import {
  WelderDocumentMeta,
  WelderDocumentType,
  WelderProfile,
} from '../types/welding';

export const MAX_SCAN_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 МБ
export const ACCEPTED_SCAN_EXTENSIONS = '.pdf,.jpg,.jpeg,.png,.webp';

const ALLOWED_SCAN_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const ALLOWED_SCAN_EXTS = ['.pdf', '.jpg', '.jpeg', '.png', '.webp'];

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const WELDER_DOC_TYPE_LABELS: Record<WelderDocumentType, string> = {
  NAKS_CERT: 'Удостоверение НАКС',
  ADMISSION_SHEET: 'Допускной лист',
  OTHER: 'Прочий документ',
};

export function isWelderPersistedUuid(id?: string | null): boolean {
  return Boolean(id && UUID_RE.test(id.trim()));
}

export function formatFileSizeBytes(bytes?: number | null): string {
  const value = Number(bytes || 0);
  if (!Number.isFinite(value) || value <= 0) return '0 Б';
  if (value < 1024) return `${Math.round(value)} Б`;
  if (value < 1024 * 1024) {
    return `${(value / 1024).toFixed(1).replace('.', ',')} КБ`;
  }
  return `${(value / (1024 * 1024)).toFixed(2).replace('.', ',')} МБ`;
}

export function validateScanFileClient(file: {
  name: string;
  size: number;
  type?: string;
}): string | null {
  if (!file || file.size <= 0) {
    return 'Выбранный файл пуст.';
  }
  if (file.size > MAX_SCAN_FILE_SIZE_BYTES) {
    return 'Размер файла превышает допустимый лимит 15 МБ.';
  }
  const lowerName = (file.name || '').trim().toLowerCase();
  const hasAllowedExt = ALLOWED_SCAN_EXTS.some((ext) => lowerName.endsWith(ext));
  const mime = (file.type || '').trim().toLowerCase();
  const hasAllowedMime = !mime || ALLOWED_SCAN_MIME_TYPES.has(mime);

  if (!hasAllowedExt || !hasAllowedMime) {
    return 'Поддерживаются только сканы в форматах PDF, JPG, PNG и WebP.';
  }
  return null;
}

function normalizeRefToken(value?: string | null): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function getWelderDocumentsForNaksCert(
  welder: WelderProfile,
  certNumber?: string
): WelderDocumentMeta[] {
  const docs = welder.documents || [];
  const target = normalizeRefToken(certNumber);
  if (!target) {
    return docs.filter((d) => d.docType === 'NAKS_CERT');
  }
  return docs.filter(
    (d) =>
      d.docType === 'NAKS_CERT' && normalizeRefToken(d.documentRef) === target
  );
}

export function getWelderDocumentsForAdmissionSheet(
  welder: WelderProfile,
  sheet: { id?: string; number?: string }
): WelderDocumentMeta[] {
  const docs = welder.documents || [];
  const idToken = normalizeRefToken(sheet.id);
  const numToken = normalizeRefToken(sheet.number);
  return docs.filter((d) => {
    if (d.docType !== 'ADMISSION_SHEET') return false;
    const refToken = normalizeRefToken(d.documentRef);
    if (!refToken) return false;
    return (
      (Boolean(numToken) && refToken === numToken) ||
      (Boolean(idToken) && refToken === idToken)
    );
  });
}

export function isPdfMimeType(mimeType?: string | null): boolean {
  return String(mimeType || '').toLowerCase() === 'application/pdf';
}

export function isImageMimeType(mimeType?: string | null): boolean {
  const m = String(mimeType || '').toLowerCase();
  return m === 'image/jpeg' || m === 'image/png' || m === 'image/webp';
}
