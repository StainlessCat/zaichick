import type { IncomingControlAct } from '../types/incomingControl';

export const LS_QUALITY_DOC_TITLES_KEY = 'zaychick_ic_quality_doc_titles_v1';

export const DEFAULT_QUALITY_DOC_TITLES: readonly string[] = [
  'Паспорт',
  'Сертификат',
  'Сертификат качества',
  'Паспорт качества',
  'Сертификат соответствия',
];

const MAX_STORED_TITLES = 60;

function readStoredTitles(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LS_QUALITY_DOC_TITLES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === 'string')
      .map((s) => s.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

function writeStoredTitles(titles: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LS_QUALITY_DOC_TITLES_KEY, JSON.stringify(titles));
  } catch {
    // Ignore localStorage quota/availability errors
  }
}

function dedupeTitles(candidates: Array<string | undefined | null>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of candidates) {
    const trimmed = (raw || '').trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

export function loadSavedQualityDocTitles(): string[] {
  return dedupeTitles(readStoredTitles());
}

export function rememberQualityDocTitles(
  titles: Array<string | undefined | null>
): string[] {
  const existing = readStoredTitles();
  const merged = dedupeTitles([...titles, ...existing]).slice(0, MAX_STORED_TITLES);
  writeStoredTitles(merged);
  return merged;
}

export function collectQualityDocTitleSuggestions(
  acts: IncomingControlAct[],
  storedTitles: string[] = loadSavedQualityDocTitles()
): string[] {
  const fromActs: string[] = [];
  for (const act of acts) {
    for (const item of act.items || []) {
      if (item.certificateTitle?.trim()) {
        fromActs.push(item.certificateTitle.trim());
      }
    }
  }
  return dedupeTitles([...DEFAULT_QUALITY_DOC_TITLES, ...storedTitles, ...fromActs]);
}
