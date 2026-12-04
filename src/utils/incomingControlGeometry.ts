import type { LRVItem } from '../types/welding';
import { resolveEffectiveLrvFields } from './materialControlLogic';

export interface ParsedGeometryDimensions {
  d1?: number;
  s1?: number;
  d2?: number;
  s2?: number;
}

export interface GeometryCheckResult {
  status: 'empty' | 'no_lrv' | 'match' | 'mismatch' | 'unparsed';
  message: string;
  expectedLabel?: string;
}

export function parseGeometryDimensions(
  raw?: string | null
): ParsedGeometryDimensions {
  const str = String(raw || '')
    .replace(/,/g, '.')
    .replace(/[Ø∅⌀]/g, ' ')
    .trim();
  if (!str) return {};

  const pairMatches = Array.from(
    str.matchAll(/(\d+(?:\.\d+)?)\s*[xх×*]\s*(\d+(?:\.\d+)?)/gi)
  );
  if (pairMatches.length >= 2) {
    return {
      d1: Number(pairMatches[0][1]),
      s1: Number(pairMatches[0][2]),
      d2: Number(pairMatches[1][1]),
      s2: Number(pairMatches[1][2]),
    };
  }
  if (pairMatches.length === 1) {
    return {
      d1: Number(pairMatches[0][1]),
      s1: Number(pairMatches[0][2]),
    };
  }

  const singleNum = str.match(/(\d+(?:\.\d+)?)/);
  if (singleNum) {
    return { d1: Number(singleNum[1]) };
  }
  return {};
}

export function formatExpectedLrvGeometry(item: LRVItem): string {
  const { effective } = resolveEffectiveLrvFields(item);
  const d1 = effective.diameterMm;
  const s1 = effective.wallThickness;
  const part1 =
    d1 > 0
      ? s1 > 0
        ? `Ø${d1}×${s1}`
        : `Ø${d1}`
      : item.dn1
      ? `DN${item.dn1}`
      : '';
  const part2 =
    item.diameterMm2 && item.diameterMm2 > 0
      ? item.wallThickness2 && item.wallThickness2 > 0
        ? `Ø${item.diameterMm2}×${item.wallThickness2}`
        : `Ø${item.diameterMm2}`
      : item.dn2
      ? `DN${item.dn2}`
      : '';
  return [part1, part2].filter(Boolean).join(' – ');
}

/**
 * Сверяет введённую в акте геометрию с фактическими/проектными размерами позиции ЛРВ.
 */
export function compareActGeometryWithLrv(
  geometryRaw: string | null | undefined,
  matchedLrv: LRVItem | undefined
): GeometryCheckResult {
  if (!matchedLrv) {
    return {
      status: 'no_lrv',
      message: 'Позиция ЛРВ не выбрана — проверка геометрии не выполнена',
    };
  }

  const { effective } = resolveEffectiveLrvFields(matchedLrv);
  const expectedLabel = formatExpectedLrvGeometry(matchedLrv) || 'не указана в ЛРВ';
  const trimmed = String(geometryRaw || '').trim();

  if (!trimmed) {
    return {
      status: 'empty',
      expectedLabel,
      message: `Ожидается по ЛРВ: ${expectedLabel}`,
    };
  }

  if (effective.diameterMm <= 0 && effective.wallThickness <= 0) {
    return {
      status: 'unparsed',
      expectedLabel,
      message: 'В выбранной позиции ЛРВ не заданы диаметр и толщина стенки',
    };
  }

  const parsed = parseGeometryDimensions(trimmed);
  if (parsed.d1 === undefined) {
    return {
      status: 'unparsed',
      expectedLabel,
      message: `Не удалось распознать размеры. По ЛРВ: ${expectedLabel}`,
    };
  }

  const diffs: string[] = [];
  if (effective.diameterMm > 0 && Math.abs(parsed.d1 - effective.diameterMm) > 0.1) {
    diffs.push(`Ø1: указано ${parsed.d1} мм, по ЛРВ ${effective.diameterMm} мм`);
  }
  if (
    parsed.s1 !== undefined &&
    effective.wallThickness > 0 &&
    Math.abs(parsed.s1 - effective.wallThickness) > 0.1
  ) {
    diffs.push(`S1: указано ${parsed.s1} мм, по ЛРВ ${effective.wallThickness} мм`);
  }
  if (
    parsed.d2 !== undefined &&
    matchedLrv.diameterMm2 &&
    matchedLrv.diameterMm2 > 0 &&
    Math.abs(parsed.d2 - matchedLrv.diameterMm2) > 0.1
  ) {
    diffs.push(`Ø2: указано ${parsed.d2} мм, по ЛРВ ${matchedLrv.diameterMm2} мм`);
  }
  if (
    parsed.s2 !== undefined &&
    matchedLrv.wallThickness2 &&
    matchedLrv.wallThickness2 > 0 &&
    Math.abs(parsed.s2 - matchedLrv.wallThickness2) > 0.1
  ) {
    diffs.push(`S2: указано ${parsed.s2} мм, по ЛРВ ${matchedLrv.wallThickness2} мм`);
  }

  if (diffs.length > 0) {
    return {
      status: 'mismatch',
      expectedLabel,
      message: `Несоответствие базе материалов: ${diffs.join('; ')}`,
    };
  }

  return {
    status: 'match',
    expectedLabel,
    message: `Соответствует базе материалов: ${expectedLabel}`,
  };
}
