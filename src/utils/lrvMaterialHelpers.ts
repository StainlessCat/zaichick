import type { LRVItem } from '../types/welding';

/**
 * Таблица соответствия условного прохода DN и стандартных наружных диаметров Ø (мм)
 * по ГОСТ 28338-89 / ГОСТ 10704-91 / ГОСТ 8732-78 (первое значение — основной стандарт РФ).
 */
export const DN_TO_STANDARD_OD_MM: Record<number, number[]> = {
  10: [14, 16, 17.2],
  15: [18, 20, 21.3, 22],
  20: [25, 26.9, 28],
  25: [32, 33.7],
  32: [38, 42.4, 45],
  40: [45, 48.3],
  50: [57, 60.3],
  65: [76, 73, 76.1],
  80: [89, 88.9],
  100: [108, 114, 114.3],
  125: [133, 140, 139.7],
  150: [159, 168, 168.3],
  175: [194],
  200: [219, 219.1],
  250: [273],
  300: [325, 323.9],
  350: [377, 355.6],
  400: [426, 406.4],
  450: [480, 457],
  500: [530, 508],
  600: [630, 610],
  700: [720, 711],
  800: [820, 813],
  900: [920, 914],
  1000: [1020, 1016],
  1200: [1220, 1219],
  1400: [1420],
};

function parsePositiveNum(val?: number | string | null): number | null {
  if (val === undefined || val === null || val === '') return null;
  const n = typeof val === 'number' ? val : parseFloat(String(val).replace(',', '.').trim());
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function getDefaultOdForDn(dn?: number | string | null): number | null {
  const num = parsePositiveNum(dn);
  if (num === null) return null;
  const list = DN_TO_STANDARD_OD_MM[Math.round(num)];
  return list && list.length > 0 ? list[0] : null;
}

export function findStandardDnForOd(od?: number | string | null): number | null {
  const num = parsePositiveNum(od);
  if (num === null) return null;
  for (const [dnKey, ods] of Object.entries(DN_TO_STANDARD_OD_MM)) {
    if (ods.some((candidate) => Math.abs(candidate - num) <= 0.6)) {
      return Number(dnKey);
    }
  }
  return null;
}

export interface DnOdMismatchResult {
  message: string;
  suggestedOd: number;
}

/**
 * Проверяет соответствие пары DN и наружного диаметра Ø (мм) по ГОСТ.
 * Возвращает null, если поля пустые, DN нестандартный или значения согласуются.
 */
export function checkDnOdMismatch(
  dn?: number | string | null,
  od?: number | string | null,
  labelPrefix = ''
): DnOdMismatchResult | null {
  const dnNum = parsePositiveNum(dn);
  const odNum = parsePositiveNum(od);
  if (dnNum === null || odNum === null) return null;

  const allowedOds = DN_TO_STANDARD_OD_MM[Math.round(dnNum)];
  if (!allowedOds || allowedOds.length === 0) return null;

  const matches = allowedOds.some((candidate) => Math.abs(candidate - odNum) <= 0.6);
  if (matches) return null;

  const expectedPrimary = allowedOds[0];
  const actualDn = findStandardDnForOd(odNum);
  const prefix = labelPrefix ? `${labelPrefix}: ` : '';
  const actualHint = actualDn !== null ? ` (Ø${odNum} мм соответствует DN ${actualDn})` : '';

  return {
    suggestedOd: expectedPrimary,
    message: `${prefix}для DN ${Math.round(dnNum)} стандартный наружный диаметр ${expectedPrimary} мм${actualHint}`,
  };
}

function formatCompactNumber(val: number | string | null | undefined): string {
  const num = parsePositiveNum(val);
  if (num === null) return '';
  return String(num).replace('.', ',');
}

/**
 * Собирает полное наименование по спецификации из заполненных реквизитов карточки материала
 * по единому инженерному шаблону (через пробел, без запятых и без пустых артефактов):
 * 1) Если задан DN:       <Краткое наименование> DN <DN>[ PN <PN> МПа][ <Маркировка>]
 * 2) Если задана маркировка (без DN): <Краткое наименование> <Маркировка>
 * 3) Иначе (без DN и маркировки):     <Краткое наименование>[ <Ø1>х<S1>[-<Ø2>х<S2>]][ <Материал>]
 */
export function buildLrvAutoFullName(fields: {
  shortName?: string | null;
  connectionType?: string | null;
  marking?: string | null;
  dn1?: number | string | null;
  dn2?: number | string | null;
  pnMpa?: string | null;
  diameterMm?: number | string | null;
  wallThickness?: number | string | null;
  diameterMm2?: number | string | null;
  wallThickness2?: number | string | null;
  material?: string | null;
}): string {
  const base = String(fields.shortName || '').trim();
  const marking = String(fields.marking || '').trim();
  const material = String(fields.material || '').trim();
  const d1 = parsePositiveNum(fields.dn1);
  const d2 = parsePositiveNum(fields.dn2);

  const parts: string[] = [];
  if (base) parts.push(base);
  const joinedLower = () => parts.join(' ').toLowerCase();

  // Ветка 1: элементы с DN (ЗРА, фланцы, оборудование, опоры с DN)
  if (d1 !== null) {
    if (!/\bdn\s*\d+/iu.test(joinedLower())) {
      const dnLabel = d2 !== null && d2 !== d1 ? `DN ${d1}×${d2}` : `DN ${d1}`;
      parts.push(dnLabel);
    }
    const pnRaw = String(fields.pnMpa || '').trim();
    if (pnRaw && !/\bpn\s*\d+/iu.test(joinedLower())) {
      const pnStr = formatCompactNumber(pnRaw) || pnRaw;
      parts.push(`PN ${pnStr} МПа`);
    }
    if (marking && !joinedLower().includes(marking.toLowerCase())) {
      parts.push(marking);
    }
    return parts.join(' ').trim();
  }

  // Ветка 2: элементы с маркировкой (трубы, отводы/тройники/переходы по ТУ, опоры, оборудование)
  if (marking) {
    if (!joinedLower().includes(marking.toLowerCase())) {
      parts.push(marking);
    }
    return parts.join(' ').trim();
  }

  // Ветка 3: элементы без DN и без маркировки (СДТ по ГОСТ, штуцеры)
  const od1 = formatCompactNumber(fields.diameterMm);
  const wt1 = formatCompactNumber(fields.wallThickness);
  const od2 = formatCompactNumber(fields.diameterMm2);
  const wt2 = formatCompactNumber(fields.wallThickness2);
  if (od1 && wt1) {
    const dimStr = od2 && wt2 ? `${od1}х${wt1}-${od2}х${wt2}` : `${od1}х${wt1}`;
    if (!joinedLower().includes(dimStr.toLowerCase())) {
      parts.push(dimStr);
    }
  }
  if (material && !joinedLower().includes(material.toLowerCase())) {
    parts.push(material);
  }

  return parts.join(' ').trim();
}

/**
 * Возвращает полное наименование для Спецификации (Форма 1 ГОСТ):
 * если fullName задано — возвращает его; иначе автоматически склеивает shortName + marking (без дублей).
 */
export function resolveLrvDisplayFullName(
  item: Pick<LRVItem, 'fullName' | 'shortName' | 'marking' | 'connectionType' | 'dn1' | 'dn2' | 'pnMpa'>
): string {
  const explicit = String(item.fullName || '').trim();
  if (explicit) return explicit;
  const shortName = String(item.shortName || '').trim();
  const marking = String(item.marking || '').trim();
  if (shortName && marking && !shortName.toLowerCase().includes(marking.toLowerCase())) {
    return `${shortName} ${marking}`;
  }
  return shortName || marking;
}
