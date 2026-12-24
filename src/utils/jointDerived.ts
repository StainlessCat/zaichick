/**
 * ZAYCHICK — Вычисляемые свойства сварных стыков и производные структуры проекта.
 * Модуль объединяет расчет эквивалентных параметров стыка (EDI/дюймы),
 * вывод структуры объектов строительства/РД из лайнлиста и стыков,
 * и агрегации размерных характеристик.
 */

import type { FacilityObject, ProjectLineItem, WeldJoint } from '../types/welding';
import {
  calculateEquivalentDiaInch,
  inchStringToNumeric,
  mmToNumericInchDiameter,
} from './pipeCalc';

/**
 * Извлекает или рассчитывает эквивалентный дюйм-диаметр (EDI) стыка по Методу А (СТО Газпром / отраслевой стандарт)
 */
export function getJointEquivDiaInch(
  joint: Pick<WeldJoint, 'diameterMm' | 'diameterInch' | 'wallThickness'> & {
    equivDiameterInch?: number;
  }
): number {
  if (joint.equivDiameterInch !== undefined && !Number.isNaN(joint.equivDiameterInch)) {
    return joint.equivDiameterInch;
  }
  return calculateEquivalentDiaInch(
    joint.diameterInch || joint.diameterMm,
    joint.wallThickness
  );
}

/**
 * Извлекает или рассчитывает номинальный дюйм-диаметр стыка
 */
export function getJointNominalInch(
  joint: Pick<WeldJoint, 'diameterMm' | 'diameterInch'>
): number {
  if (joint.diameterInch) {
    const parsed = inchStringToNumeric(joint.diameterInch);
    if (parsed > 0) return parsed;
  }
  return mmToNumericInchDiameter(joint.diameterMm);
}

/**
 * Находит объект строительства по UUID, полному наименованию или краткому наименованию (без учёта регистра и пробелов).
 */
export function findMatchingFacility(
  facilities: FacilityObject[],
  objName?: string | null,
  facilityId?: string | null
): FacilityObject | undefined {
  if (facilityId) {
    const byId = facilities.find((f) => f.id === facilityId);
    if (byId) return byId;
  }
  const clean = String(objName ?? '').trim().toLowerCase();
  if (!clean) return undefined;
  return (
    facilities.find((f) => f.name.trim().toLowerCase() === clean) ||
    facilities.find(
      (f) => Boolean(f.shortName) && f.shortName.trim().toLowerCase() === clean
    )
  );
}

/**
 * Формирует структуру объектов строительства, шифров РД и контуров испытаний на основании лайнлиста.
 * Все данные по объектам, шифрам РД и названиям линий система изначально берёт из лайнлиста.
 */
export function deriveFacilitiesFromLineList(
  lineList: ProjectLineItem[],
  fallbackMeta: FacilityObject[] = [],
  allowEmpty = false
): FacilityObject[] {
  const objMap = new Map<
    string,
    {
      facilityId?: string;
      rdMap: Map<string, { contours: Set<string>; title: string }>;
    }
  >();

  for (const item of lineList || []) {
    if (!item || typeof item !== 'object') continue;
    const objName = String(item.objectName ?? '').trim();
    const rd = String(item.rdCode ?? '').trim();
    const rawContour =
      item.testContour ??
      (item as unknown as Record<string, unknown>).contour ??
      '';
    const contour = String(rawContour).trim();
    if (!objName || !rd) continue;

    let objEntry = objMap.get(objName);
    if (!objEntry) {
      objEntry = {
        facilityId: item.facilityId || undefined,
        rdMap: new Map(),
      };
      objMap.set(objName, objEntry);
    } else if (!objEntry.facilityId && item.facilityId) {
      objEntry.facilityId = item.facilityId;
    }

    let rdEntry = objEntry.rdMap.get(rd);
    if (!rdEntry) {
      const metaFacility = findMatchingFacility(
        fallbackMeta,
        objName,
        objEntry.facilityId
      );
      const rdLower = rd.toLowerCase();
      const metaRd = metaFacility?.rdCodes.find(
        (r) => r.code.trim().toLowerCase() === rdLower
      );
      const lineNum = String(item.lineNumber ?? '').trim();
      const lineTitle = String(item.lineName ?? '').trim();
      rdEntry = {
        contours: new Set<string>(),
        title:
          metaRd?.title ||
          (lineTitle ? `Линия ${lineNum} (${lineTitle})` : `Линия ${lineNum}`),
      };
      objEntry.rdMap.set(rd, rdEntry);
    }

    if (contour) {
      rdEntry.contours.add(contour);
    }
  }

  const result: FacilityObject[] = [];
  let idx = 1;
  for (const [objName, objEntry] of objMap.entries()) {
    const metaFacility = findMatchingFacility(
      fallbackMeta,
      objName,
      objEntry.facilityId
    );
    const isVolkhov = objName.toLowerCase().includes('волхов');
    const rdCodes = Array.from(objEntry.rdMap.entries()).map(([code, data]) => {
      const codeLower = code.trim().toLowerCase();
      const metaRd = metaFacility?.rdCodes.find(
        (r) => r.code.trim().toLowerCase() === codeLower
      );
      return {
        code,
        title: metaRd?.title || data.title,
        actualRevision: metaRd?.actualRevision || '',
        subObjectName: metaRd?.subObjectName || '',
        contours: Array.from(data.contours),
      };
    });

    result.push({
      id: metaFacility?.id || objEntry.facilityId || `obj-ll-${idx++}`,
      name: objName,
      shortName: metaFacility?.shortName || objName,
      fullName: metaFacility?.fullName,
      projectName: metaFacility?.projectName,
      objectFullName: metaFacility?.objectFullName,
      subObjectName: metaFacility?.subObjectName,
      organizations: metaFacility?.organizations,
      region:
        metaFacility?.region ||
        (isVolkhov ? 'Ленинградская область, г. Волхов' : 'Промышленная площадка'),
      address: metaFacility?.address || '',
      weatherStation:
        metaFacility?.weatherStation ||
        (isVolkhov
          ? 'Метеостанция г. Волхов (№26078)'
          : objName.toLowerCase().includes('бованенк')
          ? 'Метеопункт Бованенково'
          : objName.toLowerCase().includes('заполярн')
          ? 'Метеопункт Тазовский (Заполярное)'
          : `Метеопункт ${metaFacility?.shortName || objName}`),
      weatherStationId: metaFacility?.weatherStationId,
      weatherStationDistanceKm: metaFacility?.weatherStationDistanceKm,
      weatherStationSource: metaFacility?.weatherStationSource,
      weatherLastCheckStatus: metaFacility?.weatherLastCheckStatus,
      weatherLastCheckedAt: metaFacility?.weatherLastCheckedAt,
      weatherLastErrorMessage: metaFacility?.weatherLastErrorMessage,
      latitude: metaFacility?.latitude ?? (isVolkhov ? 59.93 : 68.5),
      longitude: metaFacility?.longitude ?? (isVolkhov ? 32.34 : 72.0),
      weatherArchive: metaFacility?.weatherArchive,
      weatherObservations: metaFacility?.weatherObservations,
      customWeatherStations: metaFacility?.customWeatherStations,
      version: metaFacility?.version,
      rdCodes,
    });
  }

  if (allowEmpty) {
    return result;
  }
  return result.length > 0 ? result : fallbackMeta;
}

/**
 * Дополняет производный список объектов данными из серверного реестра:
 * - сохраняет все шифры РД СВОК (в т.ч. ещё не использованные в лайнлисте) и их ревизии;
 * - включает серверные объекты без строк в лайнлисте с их реальными UUID, версиями и СВОК.
 */
export function mergeServerFacilitiesWithDerived(
  derived: FacilityObject[],
  serverFacilities: FacilityObject[]
): FacilityObject[] {
  const matchedServerIds = new Set<string>();
  const merged = derived.map((fac) => {
    const srv = findMatchingFacility(serverFacilities, fac.name, fac.id);
    if (!srv) return fac;
    matchedServerIds.add(srv.id);

    const existingCodes = new Set(
      (fac.rdCodes || []).map((r) => r.code.trim().toLowerCase())
    );
    const enrichedRdCodes = (fac.rdCodes || []).map((rc) => {
      const codeLower = rc.code.trim().toLowerCase();
      const srvRd = (srv.rdCodes || []).find(
        (r) => r.code.trim().toLowerCase() === codeLower
      );
      return {
        ...rc,
        title: srvRd?.title || rc.title,
        actualRevision: srvRd?.actualRevision ?? rc.actualRevision ?? '',
        subObjectName: srvRd?.subObjectName ?? rc.subObjectName ?? '',
        contours:
          rc.contours && rc.contours.length > 0
            ? rc.contours
            : srvRd?.contours || [],
      };
    });

    for (const srvRd of srv.rdCodes || []) {
      const codeLower = srvRd.code.trim().toLowerCase();
      if (!codeLower || existingCodes.has(codeLower)) continue;
      existingCodes.add(codeLower);
      enrichedRdCodes.push({
        code: srvRd.code,
        title: srvRd.title || '',
        actualRevision: srvRd.actualRevision || '',
        subObjectName: srvRd.subObjectName || '',
        contours: Array.isArray(srvRd.contours) ? [...srvRd.contours] : [],
      });
    }

    return {
      ...fac,
      id: srv.id || fac.id,
      name: srv.name || fac.name,
      shortName: srv.shortName || fac.shortName,
      fullName: srv.fullName ?? fac.fullName,
      projectName: srv.projectName ?? fac.projectName,
      objectFullName: srv.objectFullName ?? fac.objectFullName,
      subObjectName: srv.subObjectName ?? fac.subObjectName,
      organizations: srv.organizations ?? fac.organizations,
      region: srv.region || fac.region,
      address: srv.address ?? fac.address ?? '',
      latitude: srv.latitude ?? fac.latitude,
      longitude: srv.longitude ?? fac.longitude,
      weatherStation: srv.weatherStation || fac.weatherStation,
      weatherStationId: srv.weatherStationId ?? fac.weatherStationId,
      weatherStationDistanceKm:
        srv.weatherStationDistanceKm ?? fac.weatherStationDistanceKm,
      weatherStationSource: srv.weatherStationSource ?? fac.weatherStationSource,
      weatherLastCheckStatus:
        srv.weatherLastCheckStatus ?? fac.weatherLastCheckStatus,
      weatherLastCheckedAt: srv.weatherLastCheckedAt ?? fac.weatherLastCheckedAt,
      weatherLastErrorMessage:
        srv.weatherLastErrorMessage ?? fac.weatherLastErrorMessage,
      customWeatherStations:
        srv.customWeatherStations ?? fac.customWeatherStations,
      version: srv.version ?? fac.version,
      rdCodes: enrichedRdCodes,
    };
  });

  for (const srv of serverFacilities) {
    if (matchedServerIds.has(srv.id)) continue;
    const alreadyPresent = merged.some(
      (m) =>
        m.id === srv.id ||
        m.name.trim().toLowerCase() === srv.name.trim().toLowerCase() ||
        (Boolean(srv.shortName) &&
          m.name.trim().toLowerCase() === srv.shortName.trim().toLowerCase())
    );
    if (alreadyPresent) continue;
    merged.push({
      ...srv,
      rdCodes: (srv.rdCodes || []).map((rc) => ({
        code: rc.code,
        title: rc.title || '',
        actualRevision: rc.actualRevision || '',
        subObjectName: rc.subObjectName || '',
        contours: Array.isArray(rc.contours) ? [...rc.contours] : [],
      })),
    });
  }

  return merged;
}

/**
 * Формирует уникальный перечень объектов и кодов РД на основе массива стыков (fallback при пустом лайнлисте)
 */
export function deriveFacilitiesFromJoints(
  joints: WeldJoint[],
  fallbackMeta: FacilityObject[] = []
): FacilityObject[] {
  const objMap = new Map<string, Set<string>>();

  for (const j of joints) {
    const objName = String(j.objectName ?? '').trim();
    const rd = String(j.rdCode ?? '').trim();
    if (!objName || !rd) continue;

    let rds = objMap.get(objName);
    if (!rds) {
      rds = new Set();
      objMap.set(objName, rds);
    }
    rds.add(rd);
  }

  const result: FacilityObject[] = [];
  let idx = 1;
  for (const [objName, rds] of objMap.entries()) {
    const metaFacility = fallbackMeta.find((f) => f.name === objName);
    result.push({
      id: metaFacility?.id || `obj-j-${idx++}`,
      name: objName,
      shortName: metaFacility?.shortName || objName,
      fullName: metaFacility?.fullName,
      projectName: metaFacility?.projectName,
      objectFullName: metaFacility?.objectFullName,
      subObjectName: metaFacility?.subObjectName,
      organizations: metaFacility?.organizations,
      region: metaFacility?.region || 'Промышленная площадка',
      address: metaFacility?.address || '',
      weatherStation: metaFacility?.weatherStation || `Метеопункт ${objName}`,
      latitude: metaFacility?.latitude ?? 68.5,
      longitude: metaFacility?.longitude ?? 72.0,
      weatherArchive: metaFacility?.weatherArchive,
      version: metaFacility?.version,
      rdCodes: Array.from(rds).map((code) => {
        const metaRd = metaFacility?.rdCodes.find((r) => r.code === code);
        return {
          code,
          title: metaRd?.title || `РД ${code}`,
          contours: metaRd?.contours || [],
        };
      }),
    });
  }

  return result.length > 0 ? result : fallbackMeta;
}

/**
 * Проверяет, зафиксирована ли сварка стыка (наличие даты сварки)
 */
export function isJointWelded(
  joint: Pick<WeldJoint, 'weldingDate'>
): boolean {
  return Boolean(joint.weldingDate && joint.weldingDate.trim().length > 0);
}

/**
 * Формирует полное наименование стыка для отчётов и списков (например, "ГСП-1 / 01-100 / Стык 010")
 */
export function formatJointSummary(
  joint: Pick<WeldJoint, 'objectName' | 'rdCode' | 'jointNumber' | 'uniqueLineId'>
): string {
  const parts = [joint.objectName, joint.rdCode, `Стык ${joint.jointNumber}`].filter(Boolean);
  return parts.join(' / ');
}
