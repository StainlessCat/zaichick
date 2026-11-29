import { ROSGIDROMET_STATIONS } from '../../data/rosgidrometStations';
import type { CustomWeatherStation, WeatherStationMetadata } from '../../types/welding';
import { zaychickApi } from '../../api';

export { ROSGIDROMET_STATIONS, ROSHIDROMET_STATIONS } from '../../data/rosgidrometStations';
export type { WeatherStationMetadata };

export type WeatherDataSourceType =
  | 'meteostat'
  | 'open-meteo-era5'
  | 'custom'
  | 'ugms-certificate';

export interface WeatherServiceHealth {
  source: WeatherDataSourceType;
  status: 'online' | 'offline';
  lastCheckedAt: string; // ISO
  responseTimeMs?: number;
  errorMessage?: string;
}

export type WeatherDataAvailability =
  | 'available' // Данные станции доступны за эту дату
  | 'not_found' // За дату данных нет (наблюдения на станции отсутствуют)
  | 'pending' // Данные ещё не поступили (задержка архива 1–7 дней или будущая дата)
  | 'error'; // Ошибка запроса

export interface DailyWeatherObservation {
  date: string; // YYYY-MM-DD
  tavg?: number; // Среднесуточная температура (°C)
  stationId: string;
  stationName: string;
  sourceType: WeatherDataSourceType;
  sourceDescription: string;
  status: WeatherDataAvailability;
  statusMessage: string;
  fetchedAt: string; // ISO
}

/**
 * Расчёт ортодромического расстояния между двумя географическими точками по формуле Haversine (в км).
 */
export function calculateHaversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Радиус Земли в км
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

/**
 * Каталог реальных метеостанций Росгидромета / WMO с точными координатами
 * для всех районов РФ и ключевых объектов ТЭК (Этап 1: Офлайн-реестр Росгидромета).
 */
export const VERIFIED_WMO_STATIONS: WeatherStationMetadata[] = ROSGIDROMET_STATIONS;

/**
 * Проверка покрытия и поиск ближайших метеостанций по координатам объекта строительства.
 * Возвращает список реальных станций с названиями, расстоянием в км и ID станции.
 */
export function findNearbyWeatherStations(
  latitude: number,
  longitude: number,
  limit = 8,
  externalStations?: WeatherStationMetadata[]
): WeatherStationMetadata[] {
  const pool = externalStations && externalStations.length > 0 ? externalStations : VERIFIED_WMO_STATIONS;

  const withDistances = pool.map((st) => ({
    ...st,
    distanceKm: calculateHaversineDistanceKm(latitude, longitude, st.latitude, st.longitude),
  }));

  // Сортировка по возрастанию расстояния до объекта
  withDistances.sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));

  return withDistances.slice(0, limit);
}

/**
 * Сквозной поиск по реестру верифицированных метеостанций WMO/Росгидромета
 * и зарегистрированных ведомственных метеопостов площадок.
 * Выполняет полнотекстовый поиск по наименованию, коду WMO, региону,
 * модели прибора и номеру свидетельства о поверке,
 * а также вычисляет ортодромическое расстояние (км) от объекта.
 */
export function searchWeatherStations(
  query: string,
  currentLat?: number,
  currentLon?: number,
  limit = 20,
  customStations?: (WeatherStationMetadata | CustomWeatherStation)[]
): WeatherStationMetadata[] {
  const cleanQ = query.trim().toLowerCase();

  const normalizedCustom: WeatherStationMetadata[] = (customStations || []).map((cs) => ({
    id: cs.id,
    name: cs.name,
    region: cs.region,
    country: 'RU',
    latitude: cs.latitude,
    longitude: cs.longitude,
    elevationM: cs.elevationM,
    source: ('source' in cs && typeof cs.source === 'string') ? cs.source : 'custom',
    deviceModel: cs.deviceModel,
    verificationCertNumber: cs.verificationCertNumber,
    verificationValidUntil: cs.verificationValidUntil,
    isVerified: cs.isVerified ?? true,
  }));

  const pool = [...normalizedCustom, ...VERIFIED_WMO_STATIONS];

  const withDistances = pool.map((st) => ({
    ...st,
    distanceKm:
      currentLat !== undefined && currentLon !== undefined
        ? calculateHaversineDistanceKm(currentLat, currentLon, st.latitude, st.longitude)
        : undefined,
  }));

  if (!cleanQ) {
    if (currentLat !== undefined && currentLon !== undefined) {
      withDistances.sort((a, b) => {
        // Приоритет ведомственных метеопостов площадки при равных условиях
        if (a.source === 'custom' && b.source !== 'custom') return -1;
        if (a.source !== 'custom' && b.source === 'custom') return 1;
        return (a.distanceKm ?? 0) - (b.distanceKm ?? 0);
      });
    }
    return withDistances.slice(0, limit);
  }

  const filtered = withDistances.filter((s) => {
    return (
      s.name.toLowerCase().includes(cleanQ) ||
      s.id.toLowerCase().includes(cleanQ) ||
      (s.wmoId && s.wmoId.toLowerCase().includes(cleanQ)) ||
      s.region.toLowerCase().includes(cleanQ) ||
      (s.deviceModel && s.deviceModel.toLowerCase().includes(cleanQ)) ||
      (s.verificationCertNumber && s.verificationCertNumber.toLowerCase().includes(cleanQ))
    );
  });

  filtered.sort((a, b) => {
    // Ведомственные станции объекта с совпадением идут первыми
    if (a.source === 'custom' && b.source !== 'custom') return -1;
    if (a.source !== 'custom' && b.source === 'custom') return 1;

    // Точные совпадения в начале
    const aNameMatch = a.name.toLowerCase().includes(cleanQ);
    const bNameMatch = b.name.toLowerCase().includes(cleanQ);
    if (aNameMatch && !bNameMatch) return -1;
    if (!aNameMatch && bNameMatch) return 1;

    if (a.distanceKm !== undefined && b.distanceKm !== undefined) {
      return a.distanceKm - b.distanceKm;
    }
    return a.name.localeCompare(b.name);
  });

  return filtered.slice(0, limit);
}

/**
 * Динамический онлайн-поиск станций через Meteostat API (Этап 3: stations/nearby).
 * При наличии API-ключа запрашивает глобальную сеть Meteostat, при сбое или отсутствии сети
 * автоматически возвращает станции из локального офлайн-реестра Росгидромета.
 */
export async function fetchMeteostatNearbyStations(
  latitude: number,
  longitude: number,
  limit = 8,
  apiKey?: string,
  timeoutMs = 4000
): Promise<WeatherStationMetadata[]> {
  if (!apiKey) {
    return findNearbyWeatherStations(latitude, longitude, limit);
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const url = `https://meteostat.p.rapidapi.com/stations/nearby?lat=${latitude}&lon=${longitude}&limit=${limit}`;
    const res = await fetch(url, {
      headers: {
        'x-rapidapi-key': apiKey,
        'x-rapidapi-host': 'meteostat.p.rapidapi.com',
        'Accept': 'application/json',
      },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.data)) {
        interface MeteostatRawStation {
          id: string | number;
          name?: string | { ru?: string; en?: string };
          region?: string;
          country?: string;
          location?: { latitude?: number; longitude?: number; elevation?: number };
          distance?: number;
          identifiers?: { wmo?: string };
        }
        return (data.data as MeteostatRawStation[]).map((item) => {
          const rawName = typeof item.name === 'object' ? item.name?.ru || item.name?.en : item.name;
          return {
            id: String(item.id),
            name: rawName || `Станция ${item.id}`,
            region: item.region || item.country || 'RU',
            country: item.country || 'RU',
            latitude: Number(item.location?.latitude ?? latitude),
            longitude: Number(item.location?.longitude ?? longitude),
            elevationM: item.location?.elevation,
            distanceKm: item.distance ? Math.round(item.distance / 100) / 10 : undefined,
            wmoId: item.identifiers?.wmo,
            source: 'meteostat',
          };
        });
      }
    }
  } catch {
    // Fallback to offline registry on network error
  }

  return findNearbyWeatherStations(latitude, longitude, limit);
}

export interface UgmsImportOptions {
  docNumber?: string;
  docDate?: string;
  issuer?: string;
  stationName?: string;
}

export interface UgmsImportResult {
  weatherArchive: Record<string, string>;
  weatherObservations: Record<string, DailyWeatherObservation>;
  parsedCount: number;
  skippedCount: number;
  errors: string[];
  docDescription: string;
}

/**
 * Парсер официальных справок УГМС Росгидромета и журналов замеров актированной погоды (Этап 4: CSV/TSV).
 * Поддерживает форматы дат YYYY-MM-DD и DD.MM.YYYY, а также десятичные запятые и точки (+18,2 / +18.2).
 */
export function parseUgmsWeatherCertificateCsv(
  csvText: string,
  options?: UgmsImportOptions
): UgmsImportResult {
  const archive: Record<string, string> = {};
  const observations: Record<string, DailyWeatherObservation> = {};
  const errors: string[] = [];
  let parsedCount = 0;
  let skippedCount = 0;

  const docDesc = options?.docNumber
    ? `Справка УГМС №${options.docNumber}${options.docDate ? ` от ${options.docDate}` : ''}${
        options.issuer ? ` (${options.issuer})` : ''
      }`
    : 'Ведомость фактических метеонаблюдений (официальная справка УГМС)';

  const lines = csvText.split(/\r?\n/);
  for (let idx = 0; idx < lines.length; idx++) {
    const rawLine = lines[idx].trim();
    if (!rawLine || rawLine.startsWith('#')) continue;

    // Пропуск заголовков
    if (
      rawLine.toLowerCase().includes('дата') &&
      (rawLine.toLowerCase().includes('темп') || rawLine.toLowerCase().includes('t'))
    ) {
      continue;
    }

    // Определение разделителя строки: точка с запятой, табуляция или запятая (если в строке нет точки с запятой / таба)
    let delimiter = ';';
    if (rawLine.includes(';')) {
      delimiter = ';';
    } else if (rawLine.includes('\t')) {
      delimiter = '\t';
    } else if (rawLine.includes(',')) {
      delimiter = ',';
    }

    const parts = rawLine.split(delimiter).map((p) => p.trim()).filter(Boolean);
    if (parts.length < 2) {
      skippedCount++;
      continue;
    }

    // Защита от коллизии: если разделителем выбрана запятая, а число содержит десятичную запятую (2026-06-15,+18,2)
    if (delimiter === ',' && parts.length > 2) {
      errors.push(
        `Строка ${idx + 1}: Неоднозначный формат («${rawLine}»): запятая использована одновременно как разделитель колонок и десятичный знак. Используйте точку с запятой (;) в качестве разделителя колонок.`
      );
      skippedCount++;
      continue;
    }

    const dateStr = parts[0];
    const tempStr = parts[1].replace(',', '.').replace(/[^\d.+-]/g, '');

    // Парсинг даты (YYYY-MM-DD или DD.MM.YYYY) со строгой проверкой календарной корректности (round-trip)
    let y = 0, m = 0, d = 0;
    const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
    const ruMatch = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(dateStr);

    if (isoMatch) {
      y = parseInt(isoMatch[1], 10);
      m = parseInt(isoMatch[2], 10);
      d = parseInt(isoMatch[3], 10);
    } else if (ruMatch) {
      d = parseInt(ruMatch[1], 10);
      m = parseInt(ruMatch[2], 10);
      y = parseInt(ruMatch[3], 10);
    } else {
      errors.push(`Строка ${idx + 1}: Некорректный формат даты «${dateStr}» (ожидается ГГГГ-ММ-ДД или ДД.ММ.ГГГГ)`);
      skippedCount++;
      continue;
    }

    // Проверка календарного существования даты (исключает 31 февраля, 31 апреля и т.д.)
    const checkDate = new Date(Date.UTC(y, m - 1, d));
    if (
      checkDate.getUTCFullYear() !== y ||
      checkDate.getUTCMonth() !== m - 1 ||
      checkDate.getUTCDate() !== d
    ) {
      errors.push(`Строка ${idx + 1}: Календарно невозможная дата «${dateStr}»`);
      skippedCount++;
      continue;
    }

    const isoDate = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

    const tempNum = parseFloat(tempStr);
    if (Number.isNaN(tempNum)) {
      errors.push(`Строка ${idx + 1}: Некорректное значение температуры «${parts[1]}»`);
      skippedCount++;
      continue;
    }

    // Физический диапазон температур для сварочно-монтажных работ в РФ (-65 °C ... +55 °C)
    if (tempNum < -65 || tempNum > 55) {
      errors.push(`Строка ${idx + 1}: Температура ${tempNum} °C выходит за пределы физически допустимого диапазона (-65 °C ... +55 °C)`);
      skippedCount++;
      continue;
    }

    const formattedTemp = formatObservationTemp(tempNum);
    archive[isoDate] = formattedTemp;
    observations[isoDate] = {
      date: isoDate,
      tavg: tempNum,
      stationId: options?.docNumber ? `УГМС-${options.docNumber}` : 'UGMS-CERT',
      stationName: options?.stationName || docDesc,
      sourceType: 'ugms-certificate',
      sourceDescription: docDesc,
      status: 'available',
      statusMessage: `Подтверждено: ${docDesc}`,
      fetchedAt: new Date().toISOString(),
    };
    parsedCount++;
  }

  return {
    weatherArchive: archive,
    weatherObservations: observations,
    parsedCount,
    skippedCount,
    errors,
    docDescription: docDesc,
  };
}

export interface FacilityDefaultLocationResolution {
  region: string;
  weatherStation: string;
  weatherStationId?: string;
  latitude: number;
  longitude: number;
  matched: boolean;
  station?: WeatherStationMetadata;
}

/**
 * Автоматическое сопоставление создаваемого объекта с реестром метеостанций.
 * КАТЕГОРИЧЕСКИЙ ЗАПРЕТ НА ВЫДУМАННЫЕ МЕТЕОПОСТЫ:
 * - Если город/объект распознан в реестре WMO (напр. «Курган» -> АМСГ Курган 28661) — привязывается реальная станция.
 * - Если объект неизвестен — станция остаётся непривязанной, пользователь выбирает реальную станцию в настройках.
 */
export function resolveFacilityDefaultLocation(facilityName: string): FacilityDefaultLocationResolution {
  const clean = facilityName.trim();
  const lower = clean.toLowerCase();

  // Удаляем типовые префиксы ТЭК и объектов строительства
  const normalized = lower
    .replace(/^(кс|укпг|дкс|гкм|нгкм|гпс|нпс|узел|участок|объект|г\.|город|пос\.|п\.)\s+/i, '')
    .trim();

  // 1. Поиск точного или частичного совпадения по названию станции или города
  const matchedStation = VERIFIED_WMO_STATIONS.find((st) => {
    const stName = st.name.toLowerCase();
    const stReg = st.region.toLowerCase();
    return (
      stName.includes(normalized) ||
      stReg.includes(normalized) ||
      (normalized.length >= 4 && lower.includes(stName.replace(/амсг|метеостанция|г\./gi, '').trim()))
    );
  });

  if (matchedStation) {
    return {
      region: matchedStation.region,
      weatherStation: `${matchedStation.name} (ID: ${matchedStation.id})`,
      weatherStationId: matchedStation.id,
      latitude: matchedStation.latitude,
      longitude: matchedStation.longitude,
      matched: true,
      station: matchedStation,
    };
  }

  // Волхов как частый проектный случай
  if (lower.includes('волхов')) {
    const volkhov = VERIFIED_WMO_STATIONS.find((s) => s.id === '26078')!;
    return {
      region: volkhov.region,
      weatherStation: `${volkhov.name} (ID: ${volkhov.id})`,
      weatherStationId: volkhov.id,
      latitude: volkhov.latitude,
      longitude: volkhov.longitude,
      matched: true,
      station: volkhov,
    };
  }

  // Если объект не совпал с реестром:
  // ЗАПРЕЩЕНО создавать фиктивный «Метеопост X»! Станция помечается как требующая выбора!
  return {
    region: 'Регион не указан (требуется выбор станции)',
    weatherStation: 'Метеостанция не привязана (выберите в свойствах объекта)',
    weatherStationId: undefined,
    latitude: 55.75, // Координаты РФ по умолчанию
    longitude: 37.62,
    matched: false,
  };
}

export interface GeocodingSearchResult {
  id: string;
  name: string;
  region: string;
  country: string;
  latitude: number;
  longitude: number;
  elevationM?: number;
  nearestStation: WeatherStationMetadata;
  distanceKm: number;
}

/**
 * Открытый геокодинг населённых пунктов и промплощадок РФ с автоматическим
 * нахождением ближайшей реальной метеостанции WMO/Росгидромета.
 */
export async function searchLocationGeocoding(
  query: string,
  timeoutMs = 4000
): Promise<GeocodingSearchResult[]> {
  const cleanQ = query.trim();
  if (cleanQ.length < 2) return [];

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
      cleanQ
    )}&count=5&language=ru&format=json`;

    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (!res.ok) return [];

    const data = await res.json();
    if (!Array.isArray(data?.results)) return [];

    interface OpenMeteoRawGeo {
      id: string | number;
      name: string;
      latitude: number;
      longitude: number;
      elevation?: number;
      admin1?: string;
      country?: string;
      country_code?: string;
    }
    const results: GeocodingSearchResult[] = (data.results as OpenMeteoRawGeo[]).map((r) => {
      const lat = Math.round(r.latitude * 100) / 100;
      const lon = Math.round(r.longitude * 100) / 100;
      const regionStr = [r.admin1, r.country || 'Россия'].filter(Boolean).join(', ');

      // Находим ближайшую реальную WMO станцию
      const [nearest] = findNearbyWeatherStations(lat, lon, 1);

      return {
        id: `geo-${r.id}`,
        name: r.name,
        region: regionStr,
        country: r.country_code || 'RU',
        latitude: lat,
        longitude: lon,
        elevationM: r.elevation,
        nearestStation: nearest,
        distanceKm: nearest?.distanceKm ?? 0,
      };
    });

    return results;
  } catch {
    // В случае оффлайна или сбоя сети возвращается пустой список (работает локальный реестр WMO)
    return [];
  }
}

/**
 * Сигнализация доступности сервиса:
 * Проверяет сетевую доступность сервиса метеоданных, замеряет время отклика и возвращает точный статус.
 */

export function formatObservationTemp(temp?: number | null): string {
  if (temp === undefined || temp === null || Number.isNaN(temp)) return '';
  const rounded = Math.round(temp * 10) / 10;
  return rounded > 0 ? `+${rounded}` : `${rounded}`;
}

/**
 * Проверка связи с серверным модулем погоды (без браузерного CORS).
 */
