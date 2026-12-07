export interface ValidationIssueDto {
  id: string;
  category: string;
  severity: string;
  field?: string | null;
  title: string;
  message: string;
}

export interface OptimisticConflictDto {
  code?: string;
  message?: string;
  entity_type?: string;
  entity_id?: string;
  expected_version?: number;
  actual_server_version?: number;
  server_record?: Record<string, unknown>;
  field_diffs?: {
    field: string;
    client_value: unknown;
    server_value: unknown;
  }[];
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code?: string;
  public readonly detail: unknown;
  public readonly validationErrors: ValidationIssueDto[];
  public readonly conflict?: OptimisticConflictDto;
  public readonly retryAfterSeconds?: number;

  constructor(
    message: string,
    status: number,
    options?: {
      code?: string;
      detail?: unknown;
      validationErrors?: ValidationIssueDto[];
      conflict?: OptimisticConflictDto;
      retryAfterSeconds?: number;
    }
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = options?.code;
    this.detail = options?.detail;
    this.validationErrors = options?.validationErrors || [];
    this.conflict = options?.conflict;
    this.retryAfterSeconds = options?.retryAfterSeconds;
  }
}

export type UnauthorizedHandler = (info: {
  url: string;
  status: number;
  message: string;
}) => void;

let unauthorizedHandler: UnauthorizedHandler | null = null;

/**
 * Register a global callback invoked whenever an authenticated API endpoint
 * responds with 401 Unauthorized (e.g. session expired or revoked on server).
 */
export function registerUnauthorizedHandler(
  handler: UnauthorizedHandler | null
): () => void {
  unauthorizedHandler = handler;
  return () => {
    if (unauthorizedHandler === handler) {
      unauthorizedHandler = null;
    }
  };
}

const AUTH_EXEMPT_401_PREFIXES = [
  '/api/auth/login',
  '/api/auth/token',
  '/api/auth/session',
  '/api/auth/me',
  '/api/auth/logout',
];

function shouldNotifyUnauthorized(url: string, status: number): boolean {
  if (status !== 401) return false;
  const normalizedPath = url.split('?')[0];
  return !AUTH_EXEMPT_401_PREFIXES.some((prefix) => normalizedPath.endsWith(prefix));
}

export function parseRetryAfterHeader(value: string | null): number | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const numeric = Number(trimmed);
  if (Number.isFinite(numeric) && numeric > 0) {
    return Math.ceil(numeric);
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) {
    const diffSec = Math.ceil((dateMs - Date.now()) / 1000);
    return diffSec > 0 ? diffSec : undefined;
  }
  return undefined;
}

import {
  translateHttpStatusMessage,
  translateRawErrorText,
  translateValidationItem,
} from '../utils/apiErrorTranslator';

function parseErrorPayload(raw: unknown, status: number): {
  message: string;
  code?: string;
  detail: unknown;
  validationErrors?: ValidationIssueDto[];
  conflict?: OptimisticConflictDto;
} {
  if (!raw || typeof raw !== 'object') {
    const rawStr = typeof raw === 'string' ? raw : '';
    return {
      message: rawStr
        ? translateRawErrorText(rawStr, status, translateHttpStatusMessage(status))
        : translateHttpStatusMessage(status),
      detail: raw,
    };
  }
  const obj = raw as Record<string, unknown>;
  const detail = obj.detail !== undefined ? obj.detail : obj;

  if (typeof detail === 'string') {
    return {
      message: translateRawErrorText(detail, status, translateHttpStatusMessage(status)),
      code: typeof obj.code === 'string' ? obj.code : undefined,
      detail,
    };
  }

  if (Array.isArray(detail)) {
    const msgs = Array.from(new Set(detail.map(translateValidationItem)))
      .filter(Boolean)
      .join(' ');
    return {
      message: msgs || translateHttpStatusMessage(status),
      code: 'VALIDATION_ERROR',
      detail,
    };
  }

  if (detail && typeof detail === 'object') {
    const detObj = detail as Record<string, unknown>;
    const code = typeof detObj.code === 'string' ? detObj.code : undefined;
    const rawMsg =
      (typeof detObj.message === 'string' && detObj.message) ||
      (typeof obj.message === 'string' && obj.message) ||
      '';
    const msg = rawMsg
      ? translateRawErrorText(rawMsg, status, translateHttpStatusMessage(status))
      : translateHttpStatusMessage(status);
    const errors = Array.isArray(detObj.errors)
      ? (detObj.errors as ValidationIssueDto[])
      : undefined;
    const conflict =
      code === 'OPTIMISTIC_LOCK_CONFLICT'
        ? (detObj as unknown as OptimisticConflictDto)
        : undefined;
    return {
      message: msg,
      code,
      detail,
      validationErrors: errors,
      conflict,
    };
  }

  return {
    message: translateHttpStatusMessage(status),
    detail: raw,
  };
}

export async function apiRequest<T>(
  url: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers || {});
  if (!headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'XMLHttpRequest');
  }
  if (
    init.body !== undefined &&
    !(init.body instanceof FormData) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...init,
    headers,
    credentials: 'include',
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const parsedBody = isJson
    ? await res.json().catch(() => null)
    : await res.text().catch(() => '');

  if (!res.ok) {
    const errInfo = parseErrorPayload(parsedBody, res.status);
    const retryAfterSeconds = parseRetryAfterHeader(res.headers.get('retry-after'));
    if (shouldNotifyUnauthorized(url, res.status) && unauthorizedHandler) {
      unauthorizedHandler({ url, status: res.status, message: errInfo.message });
    }
    throw new ApiError(errInfo.message, res.status, {
      code: errInfo.code,
      detail: errInfo.detail,
      validationErrors: errInfo.validationErrors,
      conflict: errInfo.conflict,
      retryAfterSeconds,
    });
  }

  return parsedBody as T;
}

export function extractFilenameFromDisposition(
  headerValue: string | null,
  fallback: string
): string {
  if (!headerValue) return fallback;
  const utfMatch = headerValue.match(/filename\*=UTF-8''([^;]+)/i);
  if (utfMatch && utfMatch[1]) {
    try {
      return decodeURIComponent(utfMatch[1].trim());
    } catch {
      // fall through
    }
  }
  const plainMatch = headerValue.match(/filename="?([^";]+)"?/i);
  if (plainMatch && plainMatch[1]) {
    return plainMatch[1].trim();
  }
  return fallback;
}

export async function apiDownloadBlob(
  url: string,
  fallbackFilename: string
): Promise<{ blob: Blob; filename: string; headers: Headers }> {
  const res = await fetch(url, {
    method: 'GET',
    credentials: 'include',
    headers: { 'X-Requested-With': 'XMLHttpRequest' },
  });

  if (!res.ok) {
    const contentType = res.headers.get('content-type') || '';
    const parsedBody = contentType.includes('application/json')
      ? await res.json().catch(() => null)
      : await res.text().catch(() => '');
    const errInfo = parseErrorPayload(parsedBody, res.status);
    const retryAfterSeconds = parseRetryAfterHeader(res.headers.get('retry-after'));
    if (shouldNotifyUnauthorized(url, res.status) && unauthorizedHandler) {
      unauthorizedHandler({ url, status: res.status, message: errInfo.message });
    }
    throw new ApiError(errInfo.message, res.status, {
      code: errInfo.code,
      detail: errInfo.detail,
      validationErrors: errInfo.validationErrors,
      retryAfterSeconds,
    });
  }

  const blob = await res.blob();
  const filename = extractFilenameFromDisposition(
    res.headers.get('content-disposition'),
    fallbackFilename
  );
  return { blob, filename, headers: res.headers };
}

export interface ParsedSpreadsheetWorkbook {
  filename: string;
  rows: Record<string, unknown>[];
  sheetNames: string[];
  sheets: Record<string, Record<string, unknown>[]>;
}

export async function apiUploadSpreadsheetWorkbook(
  file: File
): Promise<ParsedSpreadsheetWorkbook> {
  const form = new FormData();
  form.append('file', file);
  const res = await apiRequest<{
    filename: string;
    rows: Record<string, unknown>[];
    count: number;
    sheet_names?: string[];
    sheets?: Record<string, Record<string, unknown>[]>;
  }>('/api/imports/parse-spreadsheet', {
    method: 'POST',
    body: form,
  });
  const rows = Array.isArray(res?.rows) ? res.rows : [];
  const sheets =
    res?.sheets && typeof res.sheets === 'object' ? res.sheets : { Лист1: rows };
  const sheetNames =
    Array.isArray(res?.sheet_names) && res.sheet_names.length > 0
      ? res.sheet_names
      : Object.keys(sheets);
  return {
    filename: res?.filename || file.name,
    rows,
    sheetNames,
    sheets,
  };
}

export async function apiUploadSpreadsheet(file: File): Promise<Record<string, unknown>[]> {
  const wb = await apiUploadSpreadsheetWorkbook(file);
  return wb.rows;
}
