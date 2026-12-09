import type { FacilityObject } from '../types/welding';

export function normalizeRdCodeForCompare(code?: string | null): string {
  return String(code || '').trim().toLowerCase();
}

export interface SvokRdEntry {
  objectName: string;
  code: string;
  title: string;
  subObjectName: string;
  actualRevision: string;
  contours: string[];
}

/**
 * Возвращает перечень комплектов РД строго из реестра СВОК выбранного объекта строительства
 * (или всех объектов при objectName === 'ALL' / пустом).
 */
export function getFacilitySvokRdEntries(
  facilities: FacilityObject[],
  objectName?: string
): SvokRdEntry[] {
  const cleanObj = String(objectName || '').trim();
  const targetFacilities =
    cleanObj && cleanObj !== 'ALL'
      ? facilities.filter((f) => f.name.trim() === cleanObj)
      : facilities;

  const entries: SvokRdEntry[] = [];
  const seen = new Set<string>();

  for (const fac of targetFacilities) {
    for (const rc of fac.rdCodes || []) {
      const code = String(rc.code || '').trim();
      if (!code) continue;
      const dedupKey = `${fac.name.trim().toLowerCase()}::${code.toLowerCase()}`;
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);
      entries.push({
        objectName: fac.name,
        code,
        title: String(rc.title || '').trim(),
        subObjectName: String(rc.subObjectName || '').trim(),
        actualRevision: String(rc.actualRevision || '').trim(),
        contours: Array.isArray(rc.contours) ? rc.contours : [],
      });
    }
  }
  return entries;
}

export function getFacilitySvokCodeList(
  facilities: FacilityObject[],
  objectName?: string
): string[] {
  return Array.from(
    new Set(
      getFacilitySvokRdEntries(facilities, objectName)
        .map((e) => e.code)
        .filter(Boolean)
    )
  );
}

/**
 * Проверяет наличие шифра РД в перечне СВОК.
 */
export function isRdCodeInSvok(
  rdCode: string | null | undefined,
  allowedRdCodes: string[]
): boolean {
  const normTarget = normalizeRdCodeForCompare(rdCode);
  if (!normTarget) return false;
  return allowedRdCodes.some(
    (allowed) => normalizeRdCodeForCompare(allowed) === normTarget
  );
}
