import { WelderProfile } from '../types/welding';
import {
  selectBestWelderNaksCert,
  WelderCertSelectionContext,
} from './naksScopeUtils';

export interface WelderCertMethodInfo {
  certNumber: string;
  issueDate?: string;
  expiryDate?: string;
  admissionSheetNumber?: string;
  admissionSheetDate?: string;
  lastWorkConfirmationDate?: string;
  isGazpromAttested?: boolean;
}

/**
 * Нормализует строку клейма сварщика или бригады:
 * приводит к верхнему регистру и заменяет латинские буквы-двойники на кириллические (A->А, K->К, M->М, T->Т, P->Р и т.д.),
 * чтобы ввод с любой раскладки клавиатуры находил нужное клеймо.
 */
export function normalizeStampString(raw?: string | null): string {
  if (!raw) return '';
  const upper = String(raw).trim().toUpperCase();
  const latinToCyrillic: Record<string, string> = {
    A: 'А',
    B: 'В',
    C: 'С',
    E: 'Е',
    H: 'Н',
    K: 'К',
    M: 'М',
    O: 'О',
    P: 'Р',
    T: 'Т',
    X: 'Х',
    Y: 'У',
  };
  return upper
    .split('')
    .map((ch) => latinToCyrillic[ch] || ch)
    .join('');
}

/**
 * Находит профиль сварщика или бригады по номеру клейма (независимо от регистра и раскладки).
 */
export function findWelderByStamp(
  weldersDirectory: WelderProfile[],
  rawStamp?: string | null,
  brigadeFilter?: boolean
): WelderProfile | undefined {
  const norm = normalizeStampString(rawStamp);
  if (!norm) return undefined;
  return weldersDirectory.find((w) => {
    if (brigadeFilter === true && !w.isBrigade) return false;
    if (brigadeFilter === false && w.isBrigade) return false;
    return normalizeStampString(w.stamp) === norm;
  });
}

/**
 * Живой поиск сварщиков или бригад во время ввода номера клейма (с приоритетом совпадения по клейму, а также по ФИО и № удостоверения).
 */
export function searchWeldersByStampOrName(
  welders: WelderProfile[],
  query: string,
  excludeStamps: string[] = []
): WelderProfile[] {
  const excludedNorm = new Set(
    excludeStamps.map((s) => normalizeStampString(s)).filter(Boolean)
  );
  const baseList = welders.filter(
    (w) => !excludedNorm.has(normalizeStampString(w.stamp))
  );

  const cleanQuery = (query || '').trim();
  if (!cleanQuery) return baseList;

  const normQuery = normalizeStampString(cleanQuery);
  const lowerQuery = cleanQuery.toLowerCase();

  const matched = baseList.filter((w) => {
    const normStamp = normalizeStampString(w.stamp);
    if (normStamp.includes(normQuery)) return true;
    if (w.stamp.toLowerCase().includes(lowerQuery)) return true;
    if (w.fullName.toLowerCase().includes(lowerQuery)) return true;
    if (w.certNumber.toLowerCase().includes(lowerQuery)) return true;
    if (
      w.naksCerts &&
      w.naksCerts.some((c) => c.certNumber.toLowerCase().includes(lowerQuery))
    ) {
      return true;
    }
    if (
      w.brigadeMembers &&
      w.brigadeMembers.some(
        (m) =>
          normalizeStampString(m).includes(normQuery) ||
          m.toLowerCase().includes(lowerQuery)
      )
    ) {
      return true;
    }
    return false;
  });

  return matched.sort((a, b) => {
    const aNorm = normalizeStampString(a.stamp);
    const bNorm = normalizeStampString(b.stamp);

    const aExact = aNorm === normQuery ? 0 : 1;
    const bExact = bNorm === normQuery ? 0 : 1;
    if (aExact !== bExact) return aExact - bExact;

    const aStarts = aNorm.startsWith(normQuery) ? 0 : 1;
    const bStarts = bNorm.startsWith(normQuery) ? 0 : 1;
    if (aStarts !== bStarts) return aStarts - bStarts;

    const aInStamp = aNorm.includes(normQuery) ? 0 : 1;
    const bInStamp = bNorm.includes(normQuery) ? 0 : 1;
    if (aInStamp !== bInStamp) return aInStamp - bInStamp;

    return a.stamp.localeCompare(b.stamp, 'ru');
  });
}

/**
 * Получает реквизиты удостоверения НАКС сварщика для конкретного способа сварки и контекста стыка
 * (поддерживает несколько удостоверений на один способ: ОПО, ПАО «Газпром» и др.).
 */
export function getWelderCertForMethod(
  welder: WelderProfile,
  weldingType?: string,
  context?: WelderCertSelectionContext
): WelderCertMethodInfo {
  const method = (weldingType || '').trim();

  if (welder.naksCerts && welder.naksCerts.length > 0) {
    if (method) {
      // 1. Комбинированный способ (РАД+РД), когда у сварщика отдельные удостоверения на РАД и РД (и нет единого РАД+РД)
      const exactBest = selectBestWelderNaksCert(welder, method, context);
      if (
        exactBest &&
        exactBest.certNumber &&
        exactBest.weldingType.toLowerCase() === method.toLowerCase()
      ) {
        return {
          certNumber: exactBest.certNumber,
          issueDate: exactBest.issueDate || welder.certIssueDate,
          expiryDate: exactBest.expiryDate || welder.certExpiryDate,
          admissionSheetNumber:
            exactBest.admissionSheetNumber || welder.admissionSheetNumber,
          admissionSheetDate:
            exactBest.admissionSheetDate || welder.admissionSheetDate,
          lastWorkConfirmationDate:
            exactBest.lastWorkConfirmationDate || welder.lastWorkConfirmationDate,
          isGazpromAttested: Boolean(exactBest.isGazpromAttested),
        };
      }

      if (method.includes('+')) {
        const parts = method.split('+').map((p) => p.trim());
        const matchedPerPart = parts
          .map((part) => selectBestWelderNaksCert(welder, part, context))
          .filter((c): c is NonNullable<typeof c> => Boolean(c && c.certNumber));
        // Дедуплицируем по номеру удостоверения
        const uniqueMatched = matchedPerPart.filter(
          (c, idx, arr) => arr.findIndex((x) => x.certNumber === c.certNumber) === idx
        );
        if (uniqueMatched.length > 0) {
          return {
            certNumber: uniqueMatched
              .map((m) => `${m.weldingType}: ${m.certNumber}`)
              .join('; '),
            issueDate: uniqueMatched[0].issueDate || welder.certIssueDate,
            expiryDate: uniqueMatched[0].expiryDate || welder.certExpiryDate,
            admissionSheetNumber:
              uniqueMatched
                .map((m) => m.admissionSheetNumber)
                .filter(Boolean)
                .join('; ') || welder.admissionSheetNumber,
            admissionSheetDate:
              uniqueMatched[0].admissionSheetDate || welder.admissionSheetDate,
            lastWorkConfirmationDate:
              uniqueMatched[0].lastWorkConfirmationDate ||
              welder.lastWorkConfirmationDate,
            isGazpromAttested: uniqueMatched.every((m) => Boolean(m.isGazpromAttested)),
          };
        }
      }

      if (exactBest && exactBest.certNumber) {
        return {
          certNumber: exactBest.certNumber,
          issueDate: exactBest.issueDate || welder.certIssueDate,
          expiryDate: exactBest.expiryDate || welder.certExpiryDate,
          admissionSheetNumber:
            exactBest.admissionSheetNumber || welder.admissionSheetNumber,
          admissionSheetDate:
            exactBest.admissionSheetDate || welder.admissionSheetDate,
          lastWorkConfirmationDate:
            exactBest.lastWorkConfirmationDate || welder.lastWorkConfirmationDate,
          isGazpromAttested: Boolean(exactBest.isGazpromAttested),
        };
      }
    }

    // 2. Если способ не совпал или не передан — берём наиболее подходящее (или первое) удостоверение
    const fallbackBest = selectBestWelderNaksCert(welder, undefined, context) || welder.naksCerts[0];
    if (fallbackBest && fallbackBest.certNumber) {
      return {
        certNumber: fallbackBest.certNumber,
        issueDate: fallbackBest.issueDate || welder.certIssueDate,
        expiryDate: fallbackBest.expiryDate || welder.certExpiryDate,
        admissionSheetNumber:
          fallbackBest.admissionSheetNumber || welder.admissionSheetNumber,
        admissionSheetDate:
          fallbackBest.admissionSheetDate || welder.admissionSheetDate,
        lastWorkConfirmationDate:
          fallbackBest.lastWorkConfirmationDate || welder.lastWorkConfirmationDate,
        isGazpromAttested: Boolean(fallbackBest.isGazpromAttested),
      };
    }
  }

  // Fallback: основное удостоверение профиля
  return {
    certNumber: welder.certNumber || '',
    issueDate: welder.certIssueDate,
    expiryDate: welder.certExpiryDate,
    admissionSheetNumber: welder.admissionSheetNumber,
    admissionSheetDate: welder.admissionSheetDate,
    lastWorkConfirmationDate: welder.lastWorkConfirmationDate,
  };
}
