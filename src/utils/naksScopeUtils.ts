import {
  NaksMaterialScope,
  NaksOpoGroupScope,
  WelderNaksCert,
  WelderProfile,
  WeldingType,
} from '../types/welding';
import { formatDateDDMMYY, normalizeDateToISO } from './dates';
export * from './naksOpoCatalog';

/**
 * Справочник групп технических устройств ОПО (РД 03-495-02 / НАКС).
 */
export const NAKS_OPO_GROUPS: ReadonlyArray<{ code: string; label: string }> = [
  { code: 'НГДО', label: 'Нефтегазодобывающее оборудование' },
  { code: 'ОХНВП', label: 'Оборудование химических и нефтеперерабатывающих производств' },
  { code: 'СК', label: 'Строительные конструкции' },
  { code: 'ГО', label: 'Газовое оборудование' },
  { code: 'КО', label: 'Котельное оборудование' },
  { code: 'ПТО', label: 'Подъёмно-транспортное оборудование' },
  { code: 'МО', label: 'Металлургическое оборудование' },
  { code: 'ГДО', label: 'Горнодобывающее оборудование' },
  { code: 'ОТОГ', label: 'Оборудование для транспортировки опасных грузов' },
];

export const STANDARD_NAKS_STEEL_GROUPS: readonly string[] = [
  'М01',
  'М02',
  'М03',
  'М03+М01',
  'М04',
  'М05',
  'М07',
  'М01+М07',
  'М11',
  'М11+М01',
];

export const NAKS_SEAM_TYPES: ReadonlyArray<{ code: string; label: string }> = [
  { code: 'СШ', label: 'Стыковой шов' },
  { code: 'УШ', label: 'Угловой шов' },
];

export const NAKS_DETAIL_TYPES: ReadonlyArray<{ code: string; label: string }> = [
  { code: 'Т', label: 'Трубы' },
  { code: 'Л', label: 'Листы' },
  { code: 'Л+Т', label: 'Лист и труба' },
  { code: 'С', label: 'Стержни' },
  { code: 'Л+С', label: 'Лист и стержень' },
  { code: 'С+С', label: 'Стержень и стержень' },
  { code: 'П', label: 'Прокат / профили' },
];

export const NAKS_JOINT_ROOT_TYPES: ReadonlyArray<{ code: string; label: string }> = [
  { code: 'ос (бп)', label: 'Односторонний без подкладки' },
  { code: 'ос (сп)', label: 'Односторонний на съёмной подкладке' },
  { code: 'ос (оп)', label: 'Односторонний на остающейся подкладке' },
  { code: 'дс (бз)', label: 'Двусторонний без зачистки корня' },
  { code: 'дс (зк)', label: 'Двусторонний с зачисткой корня' },
  { code: 'ос', label: 'Односторонний шов' },
  { code: 'дс', label: 'Двусторонний шов' },
];

export const NAKS_CERT_WELDING_POSITIONS: ReadonlyArray<{ code: string; label: string }> = [
  { code: 'Н1', label: 'Нижнее стыковое' },
  { code: 'Н2', label: 'Нижнее угловое' },
  { code: 'Г', label: 'Горизонтальное' },
  { code: 'В1', label: 'Вертикальное снизу вверх' },
  { code: 'В2', label: 'Вертикальное сверху вниз' },
  { code: 'Н45', label: 'Наклонное неповоротное 45°' },
  { code: 'П1', label: 'Потолочное стыковое' },
  { code: 'П2', label: 'Потолочное угловое' },
];

export const NAKS_ELECTRODE_COATINGS: ReadonlyArray<{ code: string; label: string }> = [
  { code: 'Б', label: 'Основное' },
  { code: 'Р', label: 'Рутиловое' },
  { code: 'РЦ', label: 'Рутилово-целлюлозное' },
  { code: 'Ц', label: 'Целлюлозное' },
  { code: 'А', label: 'Кислое' },
  { code: 'РА', label: 'Рутилово-кислое' },
  { code: 'РБ', label: 'Рутилово-основное' },
];

export interface WelderCertSelectionContext {
  ntd?: string | null;
  steelGroup?: string | null;
  elem1Material?: string | null;
  elem2Material?: string | null;
  diameterMm?: number;
  wallThickness?: number;
  weldingDate?: string | null;
  jointKind?: string | null;
  electrodeCoatingType?: string | null;
  weldingPosition?: string | null;
}

export interface WorkConfirmationStatusInfo {
  status: 'valid' | 'expiring' | 'expired' | 'unknown';
  referenceDateIso?: string;
  dueDateIso?: string;
  daysRemaining?: number;
  message: string;
  badgeVariant: 'valid' | 'expiring' | 'expired' | 'unknown';
}

export const WELDER_QUALIFICATION_GRADES: readonly string[] = [
  '3 разряд',
  '4 разряд',
  '5 разряд',
  '6 разряд',
];

/**
 * Извлекает числовое значение стажа (в годах) для числового поля ввода.
 */
export function parseWeldingExperienceYears(raw?: string | number | null): string {
  if (raw === null || raw === undefined) return '';
  const text = String(raw).trim().replace(',', '.');
  if (!text) return '';
  if (/^\d+(?:\.\d+)?$/.test(text)) return text;
  const yearsMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:год|года|лет)(?=$|[\s.,;()])/i);
  if (yearsMatch) return yearsMatch[1];
  const monthsMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:мес\.?|месяц|месяца|месяцев)(?=$|[\s.,;()])/i);
  if (monthsMatch) {
    const years = Math.round((Number(monthsMatch[1]) / 12) * 10) / 10;
    return years > 0 ? String(years) : '';
  }
  return '';
}

/**
 * Проверяет корректность значения стажа работы по сварке (только число лет от 0 до 70).
 */
export function validateWeldingExperienceInput(raw?: string | null): string | null {
  const clean = String(raw ?? '').trim().replace(',', '.');
  if (!clean) return null;
  if (!/^\d+(?:\.\d+)?$/.test(clean)) {
    return 'Стаж работы по сварке должен быть числом в годах, например 5 или 1.5.';
  }
  const num = Number(clean);
  if (!Number.isFinite(num) || num < 0 || num > 70) {
    return 'Стаж работы по сварке должен находиться в диапазоне от 0 до 70 лет.';
  }
  return null;
}

/**
 * Проверяет и нормализует URL проверки в реестре НАКС (разрешены только схемы http:// и https://).
 */
export function sanitizeSafeHttpUrl(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = String(raw).trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return undefined;
    }
    return parsed.toString();
  } catch {
    return undefined;
  }
}

/**
 * Возвращает true, если поле пустое или содержит корректный http/https URL.
 */
export function isValidHttpUrlInput(raw?: string | null): boolean {
  if (!raw || !String(raw).trim()) return true;
  return Boolean(sanitizeSafeHttpUrl(raw));
}

/**
 * Форматирует дату в полном формате ДД.ММ.ГГГГ (удобно для даты рождения и протоколов).
 */
export function formatDateDDMMYYYY(raw?: string | null): string {
  const iso = normalizeDateToISO(raw || '');
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return '';
  return `${d}.${m}.${y}`;
}

/**
 * Проверяет, требует ли НТД объекта/линии/техкарты аттестацию с учётом требований ПАО «Газпром».
 */
export function requiresGazpromAttestation(ntd?: string | null): boolean {
  if (!ntd) return false;
  const lower = String(ntd).toLowerCase();
  return lower.includes('газпром') || lower.includes('gazprom');
}

/**
 * Преобразует тип соединения стыка/ТК («Стыковое» / «Угловое») в код вида шва НАКС («СШ» / «УШ»).
 */
export function jointKindToSeamCode(jointKind?: string | null): 'СШ' | 'УШ' | null {
  if (!jointKind) return null;
  const upper = String(jointKind).trim().toUpperCase();
  if (upper === 'СШ' || upper === 'УШ') return upper;
  if (upper.includes('СТЫК')) return 'СШ';
  if (upper.includes('УГЛОВ') || upper.includes('ТАВР') || upper.includes('НАХЛЕСТ')) return 'УШ';
  return null;
}

/**
 * Нормализует обозначение типа покрытия электрода (приводит латиницу A/B/P/C к кириллице А/Б/Р/С).
 */
export function normalizeElectrodeCoatingCode(raw?: string | null): string {
  if (!raw) return '';
  return String(raw)
    .trim()
    .toUpperCase()
    .replace(/A/g, 'А')
    .replace(/B/g, 'Б')
    .replace(/P/g, 'Р')
    .replace(/C/g, 'С');
}

/**
 * Подсказывает наиболее вероятный тип покрытия электрода по марке (для автоподсказки в форме СМ).
 */
export function inferElectrodeCoatingFromBrand(brand?: string | null): string | undefined {
  if (!brand) return undefined;
  const upper = String(brand).toUpperCase();
  // Основные электроды (Б): УОНИ-13/55, ЛБ-52У (LB-52U), ОК 53.70, ОК 74.70, МТГ-01К, ТМУ-21У, ЦУ-5, ЦЛ-11, ОЗЛ-8, ЭА-400
  if (
    /УОНИ|LB-?52|ЛБ-?52|53\.70|74\.70|48\.00|МТГ-?0[12]|ТМУ-?21|ЦУ-?5|ЦЛ-?11|ОЗЛ-?[68]|ЭА-?[349]\d{2}|BÖHLER\s*FOX\s*EV|KOBE/i.test(
      upper
    )
  ) {
    return 'Б';
  }
  // Целлюлозные (Ц): FOX CEL, Fleetweld 5P+, Pipeweld 6010/7010/8010
  if (/CEL|6010|7010|8010|FLEETWELD\s*5P|ВСТЦ|ОЗЦ/i.test(upper)) {
    return 'Ц';
  }
  // Рутилово-целлюлозные (РЦ): ОК 46.00, АНО-21, МР-3С, ОЗС-12
  if (/46\.00|АНО-?21|МР-?3С|ОЗС-?12/i.test(upper)) {
    return 'РЦ';
  }
  // Рутиловые (Р): МР-3, АНО-4, ОЗС-4
  if (/МР-?3|АНО-?4|ОЗС-?4/i.test(upper)) {
    return 'Р';
  }
  return undefined;
}

/**
 * Преобразует марку стали (например «09Г2С», «К60», «12Х18Н10Т») в канонический код группы НАКС,
 * если в строке отсутствует явный код М01/М03/М11.
 */
export function inferSteelGroupFromGrade(raw: string): string | null {
  const upper = raw
    .toUpperCase()
    .replace(/A/g, 'А')
    .replace(/C/g, 'С')
    .replace(/E/g, 'Е')
    .replace(/K/g, 'К')
    .replace(/M/g, 'М')
    .replace(/O/g, 'О')
    .replace(/P/g, 'Р')
    .replace(/T/g, 'Т')
    .replace(/X/g, 'Х');

  // Аустенитные нержавеющие стали -> М11
  if (
    /12Х18Н|08Х18Н|10Х17Н|03Х17Н|AISI\s*3\d{2}|304L?|316L?|321/.test(upper)
  ) {
    return 'М11';
  }
  // Арматурные стали (А500С, А400, А240, 35ГС, 25Г2С) -> М07
  if (
    /А500С?|А400С?|А240|А300|А600|35ГС|25Г2С|А-?III|А-?II|А-?I(?=$|[^А-ЯЁA-Z0-9])/.test(
      upper
    )
  ) {
    return 'М07';
  }
  // Высокопрочные трубные стали (К52..К70, 10Г2ФБЮ, X60..X80) -> М03
  if (
    /(?:^|[^А-ЯЁA-Z0-9])К(5[2-9]|6\d|7\d)(?=$|[^А-ЯЁA-Z0-9])|10Г2ФБЮ|09Г2ФБ|13Г1С-?У|(?:^|[^А-ЯЁA-Z0-9])Х(5[2-9]|6\d|7\d|8\d)(?=$|[^А-ЯЁA-Z0-9])/.test(
      upper
    )
  ) {
    return 'М03';
  }
  // Углеродистые и низколегированные конструкционные стали (Ст3, 20, 09Г2С, 17Г1С, К34..К50) -> М01
  if (
    /09Г2С|17Г1С|13ХФА|09ГСФ|20А|20ЮЧ|СТ\.?\s*20|СТАЛЬ\s*20|(?:^|[^А-ЯЁA-Z0-9])20(?=$|[^А-ЯЁA-Z0-9])|СТ\.?\s*3|09Г2|(?:^|[^А-ЯЁA-Z0-9])К(3[4-9]|4\d|50)(?=$|[^А-ЯЁA-Z0-9])/.test(
      upper
    )
  ) {
    return 'М01';
  }
  return null;
}

/**
 * Извлекает канонический набор кодов групп сталей НАКС из строки:
 * - «1(М01)» -> ['М01']
 * - «2(М03)» -> ['М03']
 * - «2(М03)+1(М01)» -> ['М01', 'М03']
 * - «М03+М01» / «М01/М03» -> ['М01', 'М03']
 * - «09Г2С (М01)» -> ['М01']
 * - «К60» -> ['М03']
 */
export function extractCanonicalSteelGroups(raw?: string | null): string[] {
  if (!raw || !String(raw).trim()) return [];
  const text = String(raw)
    .toUpperCase()
    .replace(/M(?=\d{2})/g, 'М');

  // Сначала извлекаем явные коды М01..М99
  const matches = text.match(/М\d{2}/g);
  if (matches && matches.length > 0) {
    return Array.from(new Set(matches)).sort();
  }

  // Если явных кодов нет, пробуем разделить по «+» или «/» (разнородные марки: «К60 + 09Г2С»)
  const parts = text
    .split(/[+/]/)
    .map((p) => p.trim())
    .filter(Boolean);
  const inferred: string[] = [];
  for (const part of parts) {
    const g = inferSteelGroupFromGrade(part);
    if (g) inferred.push(g);
  }
  if (inferred.length > 0) {
    return Array.from(new Set(inferred)).sort();
  }

  const single = inferSteelGroupFromGrade(text);
  return single ? [single] : [];
}

/**
 * Формирует канонический ключ группы стали («М01», «М03», «М01+М03»).
 * Порядок в разнородной паре нормализуется, чтобы «М03+М01» совпадало с «М01+М03» и «2(М03)+1(М01)».
 */
export function canonicalizeSteelGroupKey(raw?: string | null): string {
  const tokens = extractCanonicalSteelGroups(raw);
  if (tokens.length > 0) {
    return tokens.join('+');
  }
  return String(raw || '')
    .toUpperCase()
    .replace(/M(?=\d{2})/g, 'М')
    .replace(/\s+/g, '')
    .replace(/\//g, '+')
    .trim();
}

/**
 * Определяет каноническую группу стали стыка с учётом ТК и марок двух свариваемых элементов.
 * Если elem1 и elem2 относятся к разным группам (напр. 09Г2С -> М01 и К60 -> М03),
 * возвращает разнородную группу «М01+М03».
 */
export function resolveJointSteelGroupKey(params: {
  steelGroup?: string | null;
  elem1Material?: string | null;
  elem2Material?: string | null;
}): string {
  const fromElements = Array.from(
    new Set([
      ...extractCanonicalSteelGroups(params.elem1Material),
      ...extractCanonicalSteelGroups(params.elem2Material),
    ])
  ).sort();

  const fromExplicit = extractCanonicalSteelGroups(params.steelGroup);

  // Если в явной группе (например из ТК) уже указана разнородная или конкретная группа,
  // но элементы дают разнородную пару — учитываем разнородность элементов!
  if (fromElements.length >= 2) {
    return fromElements.join('+');
  }
  if (fromExplicit.length > 0) {
    return fromExplicit.join('+');
  }
  if (fromElements.length === 1) {
    return fromElements[0];
  }
  return canonicalizeSteelGroupKey(params.steelGroup);
}

/**
 * Строгая проверка совпадения группы стали стыка с допуском сварщика:
 * - Однородный стык «М01» совпадает только с «М01» (не с «М03+М01» без отдельного «М01», если не указан М01).
 * - Разнородный стык «М03+М01» требует явного разнородного допуска «М03+М01» (или «М01+М03» / «2(М03)+1(М01)»).
 *   Допуск только на «М01» НЕ пропустит «М03+М01»!
 */
export function doesSteelGroupMatchAllowed(
  jointSteelKey: string,
  allowedRawGroup: string
): boolean {
  const jKey = canonicalizeSteelGroupKey(jointSteelKey);
  const aKey = canonicalizeSteelGroupKey(allowedRawGroup);
  if (!jKey || !aKey) return false;
  return jKey === aKey;
}

/**
 * Проверяет, подходит ли способ сварки удостоверения к требуемому способу стыка.
 */
export function doesCertMatchWeldingMethod(
  certWeldingType: string,
  requiredMethod?: string | null
): boolean {
  const req = (requiredMethod || '').trim();
  if (!req) return true;
  const cw = (certWeldingType || '').trim();
  if (cw.toLowerCase() === req.toLowerCase()) return true;
  if ((req === 'РАД' || req === 'РД') && cw === 'РАД+РД') return true;
  return false;
}

/**
 * Возвращает список всех допущенных групп сталей для удостоверения
 * (из materialScopes + steelGroups с сохранением исходного текста и дедупликацией по каноническому ключу).
 */
export function getCertSteelGroups(
  cert: WelderNaksCert | undefined,
  welder?: WelderProfile
): string[] {
  const list: string[] = [];
  if (cert?.scopeColumns && cert.scopeColumns.length > 0) {
    for (const col of cert.scopeColumns) {
      for (const g of col.steelGroups || []) {
        if (g?.trim()) list.push(g.trim());
      }
    }
  }
  if (cert?.materialScopes && cert.materialScopes.length > 0) {
    for (const sc of cert.materialScopes) {
      if (sc.steelGroup?.trim()) list.push(sc.steelGroup.trim());
    }
  }
  if (cert?.steelGroups && cert.steelGroups.length > 0) {
    for (const g of cert.steelGroups) {
      if (g?.trim()) list.push(g.trim());
    }
  }
  if (list.length === 0 && welder) {
    if (welder.steelGroups && welder.steelGroups.length > 0) {
      list.push(...welder.steelGroups.filter((g) => Boolean(g && g.trim())));
    } else if (welder.attestationArea) {
      const found = welder.attestationArea.match(/[МM]\d{2}(?:\s*[+/]\s*[МM]\d{2})?/gi);
      if (found) list.push(...found);
    }
  }

  const seen = new Set<string>();
  const unique: string[] = [];
  for (const item of list) {
    const key = canonicalizeSteelGroupKey(item);
    if (key && !seen.has(key)) {
      seen.add(key);
      unique.push(item);
    }
  }
  return unique;
}

export interface ResolvedDiameterThicknessBounds {
  minDiameterMm?: number;
  maxDiameterMm?: number;
  minWallThicknessMm?: number;
  maxWallThicknessMm?: number;
  matchedSteelGroupLabel?: string;
}

function isRebarColumnHint(col: {
  isRebarDiameter?: boolean;
  detailTypes?: string[];
  rodAxisPositions?: string[];
  rebarJointTypes?: string[];
}): boolean {
  if (col.isRebarDiameter) return true;
  if ((col.rodAxisPositions?.length ?? 0) > 0 || (col.rebarJointTypes?.length ?? 0) > 0) {
    return true;
  }
  const details = (col.detailTypes || []).map((d) => d.trim().toUpperCase()).filter(Boolean);
  const hasRebar = details.some((d) => ['С', 'Л+С', 'С+С', 'П'].includes(d));
  const hasPipeOrPlate = details.some((d) => ['Т', 'Л', 'Л+Т'].includes(d));
  return hasRebar && !hasPipeOrPlate;
}

/**
 * Определяет эффективные границы диаметра и толщины стенки для конкретного стыка и удостоверения:
 * 1. Если у удостоверения заполнены scopeColumns — ищет совпадающую колонку по группе стали.
 * 2. Если заполнены materialScopes — ищет точное совпадение по группе стали.
 * 3. Для разнородного стыка (напр. М03+М01), если у записи «М03+М01» не заданы собственные Ø/S,
 *    берёт наиболее строгие границы (max из min, min из max) среди составляющих групп (М01 и М03).
 * 4. Если scopeColumns и materialScopes не заполнены — использует общие поля удостоверения,
 *    затем профиля сварщика, затем текстовый фолбэк из attestationArea.
 */
export function resolveCertBoundsForSteel(
  cert: WelderNaksCert | undefined,
  welder: WelderProfile | undefined,
  jointSteelKey: string
): ResolvedDiameterThicknessBounds {
  const scopeCols = cert?.scopeColumns || [];
  if (scopeCols.length > 0) {
    const colHasOwnBounds = (col?: (typeof scopeCols)[number]) =>
      Boolean(
        col &&
          (col.minDiameterMm != null ||
            col.maxDiameterMm != null ||
            col.minWallThicknessMm != null ||
            col.maxWallThicknessMm != null)
      );

    const matchingCols = jointSteelKey
      ? scopeCols.filter(
          (col) =>
            (col.steelGroups || []).some((g) => doesSteelGroupMatchAllowed(jointSteelKey, g)) &&
            colHasOwnBounds(col)
        )
      : scopeCols.filter(colHasOwnBounds);

    const preferredCol =
      matchingCols.find((col) => !isRebarColumnHint(col)) || matchingCols[0];

    if (preferredCol) {
      return {
        minDiameterMm: preferredCol.minDiameterMm,
        maxDiameterMm: preferredCol.maxDiameterMm,
        minWallThicknessMm: preferredCol.minWallThicknessMm,
        maxWallThicknessMm: preferredCol.maxWallThicknessMm,
        matchedSteelGroupLabel:
          preferredCol.steelGroups?.join(', ') || preferredCol.label || jointSteelKey,
      };
    }

    const componentTokens = extractCanonicalSteelGroups(jointSteelKey);
    if (componentTokens.length >= 2) {
      const compCols = componentTokens
        .map((tok) => {
          const cols = scopeCols.filter(
            (col) =>
              (col.steelGroups || []).some((g) => canonicalizeSteelGroupKey(g) === tok) &&
              colHasOwnBounds(col)
          );
          return cols.find((c) => !isRebarColumnHint(c)) || cols[0];
        })
        .filter((col): col is NonNullable<typeof col> => Boolean(col));

      if (compCols.length > 0) {
        const minDs = compCols
          .map((c) => c.minDiameterMm)
          .filter((v): v is number => v != null);
        const maxDs = compCols
          .map((c) => c.maxDiameterMm)
          .filter((v): v is number => v != null);
        const minSs = compCols
          .map((c) => c.minWallThicknessMm)
          .filter((v): v is number => v != null);
        const maxSs = compCols
          .map((c) => c.maxWallThicknessMm)
          .filter((v): v is number => v != null);

        return {
          minDiameterMm: minDs.length > 0 ? Math.max(...minDs) : undefined,
          maxDiameterMm: maxDs.length > 0 ? Math.min(...maxDs) : undefined,
          minWallThicknessMm: minSs.length > 0 ? Math.max(...minSs) : undefined,
          maxWallThicknessMm: maxSs.length > 0 ? Math.min(...maxSs) : undefined,
          matchedSteelGroupLabel: jointSteelKey,
        };
      }
    }
  }

  const scopes = cert?.materialScopes || [];
  if (scopes.length > 0) {
    const exactScope = jointSteelKey
      ? scopes.find((s) => doesSteelGroupMatchAllowed(jointSteelKey, s.steelGroup))
      : scopes.length === 1
        ? scopes[0]
        : undefined;

    const hasOwnBounds = (s?: NaksMaterialScope) =>
      Boolean(
        s &&
          (s.minDiameterMm != null ||
            s.maxDiameterMm != null ||
            s.minWallThicknessMm != null ||
            s.maxWallThicknessMm != null)
      );

    if (exactScope && hasOwnBounds(exactScope)) {
      return {
        minDiameterMm: exactScope.minDiameterMm,
        maxDiameterMm: exactScope.maxDiameterMm,
        minWallThicknessMm: exactScope.minWallThicknessMm,
        maxWallThicknessMm: exactScope.maxWallThicknessMm,
        matchedSteelGroupLabel: exactScope.steelGroup,
      };
    }

    // Разнородное соединение (М01+М03) без отдельных чисел в строке М03+М01:
    // применяем пересечение границ составляющих групп (наиболее строгие пределы)
    const componentTokens = extractCanonicalSteelGroups(jointSteelKey);
    if (componentTokens.length >= 2) {
      const componentScopes = componentTokens
        .map((tok) =>
          scopes.find((s) => canonicalizeSteelGroupKey(s.steelGroup) === tok)
        )
        .filter((s): s is NaksMaterialScope => Boolean(s && hasOwnBounds(s)));

      if (componentScopes.length > 0) {
        const minDs = componentScopes
          .map((s) => s.minDiameterMm)
          .filter((v): v is number => v != null);
        const maxDs = componentScopes
          .map((s) => s.maxDiameterMm)
          .filter((v): v is number => v != null);
        const minSs = componentScopes
          .map((s) => s.minWallThicknessMm)
          .filter((v): v is number => v != null);
        const maxSs = componentScopes
          .map((s) => s.maxWallThicknessMm)
          .filter((v): v is number => v != null);

        return {
          minDiameterMm: minDs.length > 0 ? Math.max(...minDs) : undefined,
          maxDiameterMm: maxDs.length > 0 ? Math.min(...maxDs) : undefined,
          minWallThicknessMm: minSs.length > 0 ? Math.max(...minSs) : undefined,
          maxWallThicknessMm: maxSs.length > 0 ? Math.min(...maxSs) : undefined,
          matchedSteelGroupLabel: exactScope?.steelGroup || jointSteelKey,
        };
      }
    }
  }

  // Fallback: плоские поля удостоверения -> плоские поля профиля -> текст attestationArea
  let minD = cert?.minDiameterMm ?? welder?.minDiameterMm;
  let maxD = cert?.maxDiameterMm ?? welder?.maxDiameterMm;
  let minS = cert?.minWallThicknessMm ?? welder?.minWallThicknessMm;
  let maxS = cert?.maxWallThicknessMm ?? welder?.maxWallThicknessMm;

  const area = welder?.attestationArea || '';
  if (minD === undefined && maxD === undefined && area) {
    const dRange = area.match(/Ø\s*(\d+(?:[.,]\d+)?)\s*[-–—]\s*(\d+(?:[.,]\d+)?)/i);
    if (dRange) {
      minD = parseFloat(dRange[1].replace(',', '.'));
      maxD = parseFloat(dRange[2].replace(',', '.'));
    } else {
      const dOpen = area.match(/Ø\s*(?:от|>=|≥)\s*(\d+(?:[.,]\d+)?)/i);
      if (dOpen) minD = parseFloat(dOpen[1].replace(',', '.'));
    }
  }
  if (minS === undefined && maxS === undefined && area) {
    const sRange = area.match(/S\s*(\d+(?:[.,]\d+)?)\s*[-–—]\s*(\d+(?:[.,]\d+)?)/i);
    if (sRange) {
      minS = parseFloat(sRange[1].replace(',', '.'));
      maxS = parseFloat(sRange[2].replace(',', '.'));
    } else {
      const sOpen = area.match(/S\s*(?:от|>=|≥)\s*(\d+(?:[.,]\d+)?)/i);
      if (sOpen) minS = parseFloat(sOpen[1].replace(',', '.'));
    }
  }

  return {
    minDiameterMm: minD,
    maxDiameterMm: maxD,
    minWallThicknessMm: minS,
    maxWallThicknessMm: maxS,
  };
}

/**
 * Добавляет 6 календарных месяцев к ISO-дате (YYYY-MM-DD).
 */
export function addSixMonthsISO(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map((n) => parseInt(n, 10));
  if (!y || !m || !d) return isoDate;
  const targetMonthIndex = m - 1 + 6;
  const targetYear = y + Math.floor(targetMonthIndex / 12);
  const targetMonth = targetMonthIndex % 12;
  const maxDayInMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(d, maxDayInMonth);
  const mm = String(targetMonth + 1).padStart(2, '0');
  const dd = String(clampedDay).padStart(2, '0');
  return `${targetYear}-${mm}-${dd}`;
}

/**
 * Проверяет соблюдение требования стр. 4 удостоверения НАКС:
 * подтверждение непрерывности работы сварщика каждые 6 месяцев.
 * Опорная дата: дата последней отметки о работе, либо дата выдачи удостоверения (первые 6 мес.).
 */
export function checkWorkConfirmationStatus(
  lastWorkConfirmationDate?: string | null,
  issueDate?: string | null,
  referenceDateStr?: string | null
): WorkConfirmationStatusInfo {
  const baseIso =
    normalizeDateToISO(lastWorkConfirmationDate || '') ||
    normalizeDateToISO(issueDate || '');

  if (!baseIso) {
    return {
      status: 'unknown',
      message: 'Дата подтверждения стажа не указана',
      badgeVariant: 'unknown',
    };
  }

  const dueDateIso = addSixMonthsISO(baseIso);
  const refIso = referenceDateStr ? normalizeDateToISO(referenceDateStr) : '';
  const refDate = refIso ? new Date(refIso + 'T00:00:00Z') : new Date();
  if (!refIso) {
    refDate.setUTCHours(0, 0, 0, 0);
  }

  const dueDate = new Date(dueDateIso + 'T00:00:00Z');
  const diffDays = Math.ceil((dueDate.getTime() - refDate.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    const overdue = Math.abs(diffDays);
    return {
      status: 'expired',
      referenceDateIso: baseIso,
      dueDateIso,
      daysRemaining: diffDays,
      message: `Просрочено подтверждение работы на ${overdue} дн. — срок был до ${formatDateDDMMYY(dueDateIso)}`,
      badgeVariant: 'expired',
    };
  }

  if (diffDays <= 30) {
    return {
      status: 'expiring',
      referenceDateIso: baseIso,
      dueDateIso,
      daysRemaining: diffDays,
      message: `Подтверждение работы через ${diffDays} дн. — до ${formatDateDDMMYY(dueDateIso)}`,
      badgeVariant: 'expiring',
    };
  }

  return {
    status: 'valid',
    referenceDateIso: baseIso,
    dueDateIso,
    daysRemaining: diffDays,
    message: `Стаж подтверждён до ${formatDateDDMMYY(dueDateIso)}`,
    badgeVariant: 'valid',
  };
}

/**
 * Подбирает наиболее подходящее удостоверение НАКС сварщика среди всех записей `naksCerts[]`
 * с учётом способа сварки, требований ПАО «Газпром» / ОПО, группы стали, диаметра, толщины и сроков.
 */
export function selectBestWelderNaksCert(
  welder: WelderProfile,
  weldingType?: string | null,
  context?: WelderCertSelectionContext
): WelderNaksCert | undefined {
  const certs = welder.naksCerts || [];
  if (certs.length === 0) return undefined;

  const method = (weldingType || '').trim();
  const candidates = method
    ? certs.filter((c) => doesCertMatchWeldingMethod(c.weldingType, method))
    : certs;

  if (candidates.length === 0) return undefined;
  if (candidates.length === 1) return candidates[0];

  const needsGazprom = requiresGazpromAttestation(context?.ntd);
  const jointSteelKey = resolveJointSteelGroupKey({
    steelGroup: context?.steelGroup,
    elem1Material: context?.elem1Material,
    elem2Material: context?.elem2Material,
  });
  const refIso = context?.weldingDate ? normalizeDateToISO(context.weldingDate) : '';
  const reqSeam = jointKindToSeamCode(context?.jointKind);
  const reqCoating = normalizeElectrodeCoatingCode(context?.electrodeCoatingType);
  const reqPos = (context?.weldingPosition || '').trim().toUpperCase();

  let bestCert = candidates[0];
  let bestScore = -Infinity;

  for (const cert of candidates) {
    let score = 0;

    // 1. Соответствие контуру ПАО «Газпром» / ОПО — главный приоритет
    if (needsGazprom) {
      score += cert.isGazpromAttested ? 120 : -60;
    } else if (context?.ntd) {
      // Для общепромышленных ОПО (ГОСТ 32569 / СП 70 / ОХНВП) предпочитаем общепромышленное ОПО
      score += cert.isGazpromAttested ? 10 : 50;
    }

    // 2. Срок действия на дату сварки (или текущую дату)
    const expIso = normalizeDateToISO(cert.expiryDate || welder.certExpiryDate || '');
    const issIso = normalizeDateToISO(cert.issueDate || welder.certIssueDate || '');
    const effectiveRef = refIso || new Date().toISOString().slice(0, 10);
    if (expIso) {
      score += effectiveRef <= expIso ? 40 : -50;
    }
    if (issIso && effectiveRef < issIso) {
      score -= 40;
    }

    // 3. Группа стали
    if (jointSteelKey) {
      const groups = getCertSteelGroups(cert, welder);
      if (groups.some((g) => doesSteelGroupMatchAllowed(jointSteelKey, g))) {
        score += 35;
      } else if (groups.length > 0) {
        score -= 25;
      }
    }

    // 4. Границы диаметра и толщины
    const bounds = resolveCertBoundsForSteel(cert, welder, jointSteelKey);
    if (context?.diameterMm && context.diameterMm > 0) {
      const dOk =
        (bounds.minDiameterMm == null || context.diameterMm >= bounds.minDiameterMm) &&
        (bounds.maxDiameterMm == null || context.diameterMm <= bounds.maxDiameterMm);
      score += dOk ? 15 : -20;
    }
    if (context?.wallThickness && context.wallThickness > 0) {
      const sOk =
        (bounds.minWallThicknessMm == null ||
          context.wallThickness >= bounds.minWallThicknessMm) &&
        (bounds.maxWallThicknessMm == null ||
          context.wallThickness <= bounds.maxWallThicknessMm);
      score += sOk ? 15 : -20;
    }

    // 5. Вид шва (СШ / УШ), тип покрытия электрода и положение сварки
    const effectiveSeams =
      cert.scopeColumns && cert.scopeColumns.length > 0
        ? cert.scopeColumns.flatMap((col) => col.seamTypes || [])
        : cert.seamTypes || [];
    const effectiveCoatings =
      cert.scopeColumns && cert.scopeColumns.length > 0
        ? cert.scopeColumns.flatMap((col) => col.electrodeCoatingTypes || [])
        : cert.electrodeCoatingTypes || [];
    const effectivePositions =
      cert.scopeColumns && cert.scopeColumns.length > 0
        ? cert.scopeColumns.flatMap((col) => col.weldingPositions || [])
        : cert.weldingPositions || [];

    if (reqSeam && effectiveSeams.length > 0) {
      const hasSeam = effectiveSeams.some((s) => s.trim().toUpperCase() === reqSeam);
      score += hasSeam ? 10 : -15;
    }
    if (reqCoating && effectiveCoatings.length > 0) {
      const hasCoat = effectiveCoatings.some(
        (c) => normalizeElectrodeCoatingCode(c) === reqCoating
      );
      score += hasCoat ? 10 : -15;
    }
    if (reqPos && effectivePositions.length > 0) {
      const hasPos = effectivePositions.some((p) => p.trim().toUpperCase() === reqPos);
      score += hasPos ? 10 : -15;
    }

    // 6. Подтверждение стажа за 6 месяцев
    const workConf = checkWorkConfirmationStatus(
      cert.lastWorkConfirmationDate || welder.lastWorkConfirmationDate,
      cert.issueDate || welder.certIssueDate,
      refIso || undefined
    );
    if (workConf.status === 'valid') score += 10;
    else if (workConf.status === 'expired') score -= 15;

    if (score > bestScore) {
      bestScore = score;
      bestCert = cert;
    }
  }

  return bestCert;
}

/**
 * Форматирует границы диапазона: «от 3,0 и выше», «3,0–20,0», «до 20,0».
 */
export function formatNumericBoundRange(
  minVal?: number,
  maxVal?: number,
  unit = 'мм'
): string {
  if (minVal == null && maxVal == null) return '—';
  if (minVal != null && maxVal == null) return `от ${minVal} ${unit} и выше`;
  if (minVal == null && maxVal != null) return `до ${maxVal} ${unit}`;
  return `${minVal}–${maxVal} ${unit}`;
}

/**
 * Форматирует список групп ТУ ОПО в компактную строку: «НГДО пп. 3, 4; ОХНВП п. 16; СК пп. 1, 3».
 */
export function formatOpoGroups(opoGroups?: NaksOpoGroupScope[]): string {
  if (!opoGroups || opoGroups.length === 0) return '';
  return opoGroups
    .filter((g) => g.group?.trim())
    .map((g) => {
      const pts = (g.points || []).map((p) => p.trim()).filter(Boolean);
      if (pts.length === 0) return g.group.trim();
      const prefix = pts.length > 1 ? 'пп.' : 'п.';
      return `${g.group.trim()} ${prefix} ${pts.join(', ')}`;
    })
    .join('; ');
}

/**
 * Генерирует краткую текстовую сводку области аттестации из структурированных удостоверений НАКС.
 */
export function buildAttestationAreaSummary(certs?: WelderNaksCert[]): string {
  if (!certs || certs.length === 0) return '';
  return certs
    .map((c) => {
      const parts: string[] = [c.weldingType];
      if (c.isGazpromAttested) parts.push('ПАО «Газпром»');
      const opo = formatOpoGroups(c.opoGroups);
      if (opo) parts.push(opo);

      if (c.scopeColumns && c.scopeColumns.length > 0) {
        const colSummaries = c.scopeColumns
          .map((col, idx) => {
            const colParts: string[] = [];
            if (col.detailTypes && col.detailTypes.length > 0) {
              colParts.push(col.detailTypes.join('; '));
            }
            if (col.steelGroups && col.steelGroups.length > 0) {
              colParts.push(col.steelGroups.join('; '));
            }
            if (col.minWallThicknessMm != null || col.maxWallThicknessMm != null) {
              colParts.push(
                col.maxWallThicknessMm == null
                  ? `S≥${col.minWallThicknessMm}`
                  : `S${col.minWallThicknessMm ?? 0}–${col.maxWallThicknessMm}`
              );
            }
            if (col.minDiameterMm != null || col.maxDiameterMm != null) {
              const dPrefix = isRebarColumnHint(col) ? 'Øстерж.' : 'Ø';
              colParts.push(
                col.maxDiameterMm == null
                  ? `${dPrefix}≥${col.minDiameterMm}`
                  : `${dPrefix}${col.minDiameterMm ?? 0}–${col.maxDiameterMm}`
              );
            }
            if (col.seamTypes && col.seamTypes.length > 0) {
              colParts.push(col.seamTypes.join(', '));
            }
            const byDetailEntries = col.weldingPositionsByDetail
              ? Object.entries(col.weldingPositionsByDetail).filter(([, pos]) => pos.length > 0)
              : [];
            if (byDetailEntries.length > 0) {
              colParts.push(
                byDetailEntries.map(([det, pos]) => `${det}: ${pos.join(', ')}`).join('; ')
              );
            } else if (col.weldingPositions && col.weldingPositions.length > 0) {
              colParts.push(col.weldingPositions.join(', '));
            }
            if (col.electrodeCoatingTypes && col.electrodeCoatingTypes.length > 0) {
              colParts.push(`покр. ${col.electrodeCoatingTypes.join(', ')}`);
            }
            if (col.rodAxisPositions && col.rodAxisPositions.length > 0) {
              colParts.push(`оси ${col.rodAxisPositions.join(', ')}`);
            }
            const joined = colParts.join(', ');
            if (!joined) return '';
            return c.scopeColumns!.length > 1
              ? `[Кол.${idx + 1}: ${joined}]`
              : joined;
          })
          .filter(Boolean);
        if (colSummaries.length > 0) {
          parts.push(colSummaries.join(' '));
        }
        return parts.join(' · ');
      }

      if (c.materialScopes && c.materialScopes.length > 0) {
        const scopesText = c.materialScopes
          .filter((s) => s.steelGroup?.trim())
          .map((s) => {
            const detail: string[] = [];
            if (s.minDiameterMm != null || s.maxDiameterMm != null) {
              detail.push(
                s.maxDiameterMm == null
                  ? `Ø≥${s.minDiameterMm}`
                  : `Ø${s.minDiameterMm ?? 0}–${s.maxDiameterMm}`
              );
            }
            if (s.minWallThicknessMm != null || s.maxWallThicknessMm != null) {
              detail.push(
                s.maxWallThicknessMm == null
                  ? `S≥${s.minWallThicknessMm}`
                  : `S${s.minWallThicknessMm ?? 0}–${s.maxWallThicknessMm}`
              );
            }
            return detail.length > 0
              ? `${s.steelGroup} ${detail.join(', ')}`
              : s.steelGroup;
          })
          .join('; ');
        if (scopesText) parts.push(scopesText);
      } else {
        if (c.steelGroups && c.steelGroups.length > 0) {
          parts.push(c.steelGroups.join(', '));
        }
        if (c.minDiameterMm != null || c.maxDiameterMm != null) {
          parts.push(`Ø ${formatNumericBoundRange(c.minDiameterMm, c.maxDiameterMm)}`);
        }
        if (c.minWallThicknessMm != null || c.maxWallThicknessMm != null) {
          parts.push(`S ${formatNumericBoundRange(c.minWallThicknessMm, c.maxWallThicknessMm)}`);
        }
      }
      if (c.seamTypes && c.seamTypes.length > 0) {
        parts.push(c.seamTypes.join(', '));
      }
      if (c.detailTypes && c.detailTypes.length > 0) {
        parts.push(c.detailTypes.join(', '));
      }
      if (c.weldingPositions && c.weldingPositions.length > 0) {
        parts.push(c.weldingPositions.join(', '));
      }
      if (c.electrodeCoatingTypes && c.electrodeCoatingTypes.length > 0) {
        parts.push(`покрытие ${c.electrodeCoatingTypes.join(', ')}`);
      }
      return parts.join(' · ');
    })
    .join(' | ');
}

export interface DerivedWelderAttestationParams {
  allowedMethods: WeldingType[];
  steelGroups: string[];
  minDiameterMm?: number;
  maxDiameterMm?: number;
  minWallThicknessMm?: number;
  maxWallThicknessMm?: number;
  certNumber: string;
  certIssueDate?: string;
  certExpiryDate?: string;
  lastWorkConfirmationDate?: string;
  attestationArea: string;
}

/**
 * Вычисляет сводные параметры аттестации сварщика строго на основе его удостоверений НАКС:
 * способы сварки, группы сталей, общий диапазон Ø и S (с отделением арматурных стержней),
 * реквизиты основного удостоверения и сводку области.
 */
export function deriveWelderAttestationFromCerts(
  certs?: WelderNaksCert[]
): DerivedWelderAttestationParams {
  if (!certs || certs.length === 0) {
    return {
      allowedMethods: [],
      steelGroups: [],
      minDiameterMm: undefined,
      maxDiameterMm: undefined,
      minWallThicknessMm: undefined,
      maxWallThicknessMm: undefined,
      certNumber: '',
      certIssueDate: undefined,
      certExpiryDate: undefined,
      lastWorkConfirmationDate: undefined,
      attestationArea: '',
    };
  }

  const allowedMethods: WeldingType[] = [];
  const seenMethods = new Set<string>();
  const steelGroups: string[] = [];
  const seenSteelKeys = new Set<string>();

  const pipeMinDs: number[] = [];
  const pipeMaxDs: number[] = [];
  let pipeHasOpenMaxD = false;

  const rebarMinDs: number[] = [];
  const rebarMaxDs: number[] = [];
  let rebarHasOpenMaxD = false;

  const minSs: number[] = [];
  const maxSs: number[] = [];
  let hasOpenMaxS = false;

  const pushSteelGroup = (raw?: string | null) => {
    const clean = (raw || '').trim();
    if (!clean) return;
    const key = canonicalizeSteelGroupKey(clean);
    if (key && !seenSteelKeys.has(key)) {
      seenSteelKeys.add(key);
      steelGroups.push(clean);
    }
  };

  const recordDiameter = (minD?: number, maxD?: number, isRebar = false) => {
    if (minD == null && maxD == null) return;
    if (isRebar) {
      if (minD != null) rebarMinDs.push(minD);
      if (maxD != null) rebarMaxDs.push(maxD);
      else if (minD != null) rebarHasOpenMaxD = true;
    } else {
      if (minD != null) pipeMinDs.push(minD);
      if (maxD != null) pipeMaxDs.push(maxD);
      else if (minD != null) pipeHasOpenMaxD = true;
    }
  };

  const recordThickness = (minS?: number, maxS?: number) => {
    if (minS == null && maxS == null) return;
    if (minS != null) minSs.push(minS);
    if (maxS != null) maxSs.push(maxS);
    else if (minS != null) hasOpenMaxS = true;
  };

  for (const cert of certs) {
    if (cert.weldingType && !seenMethods.has(cert.weldingType)) {
      seenMethods.add(cert.weldingType);
      allowedMethods.push(cert.weldingType);
    }

    if (cert.scopeColumns && cert.scopeColumns.length > 0) {
      for (const col of cert.scopeColumns) {
        for (const sg of col.steelGroups || []) {
          pushSteelGroup(sg);
        }
        recordDiameter(col.minDiameterMm, col.maxDiameterMm, isRebarColumnHint(col));
        recordThickness(col.minWallThicknessMm, col.maxWallThicknessMm);
      }
      for (const sg of cert.steelGroups || []) {
        pushSteelGroup(sg);
      }
      continue;
    }

    const scopes = (cert.materialScopes || []).filter((s) =>
      Boolean(s.steelGroup && s.steelGroup.trim())
    );
    for (const sc of scopes) {
      pushSteelGroup(sc.steelGroup);
    }
    for (const sg of cert.steelGroups || []) {
      pushSteelGroup(sg);
    }

    const certIsRebar = isRebarColumnHint(cert);
    const boundedSingleScopes = scopes.filter((sc) => {
      const clean = sc.steelGroup.trim();
      const isCombined =
        clean.includes('+') || extractCanonicalSteelGroups(clean).length >= 2;
      if (isCombined) return false;
      return (
        sc.minDiameterMm != null ||
        sc.maxDiameterMm != null ||
        sc.minWallThicknessMm != null ||
        sc.maxWallThicknessMm != null
      );
    });

    if (boundedSingleScopes.length > 0) {
      for (const sc of boundedSingleScopes) {
        recordDiameter(sc.minDiameterMm, sc.maxDiameterMm, certIsRebar);
        recordThickness(sc.minWallThicknessMm, sc.maxWallThicknessMm);
      }
    } else {
      recordDiameter(cert.minDiameterMm, cert.maxDiameterMm, certIsRebar);
      recordThickness(cert.minWallThicknessMm, cert.maxWallThicknessMm);
    }
  }

  const primary = certs.find((c) => c.certNumber && c.certNumber.trim()) || certs[0];
  const certNumber = primary?.certNumber?.trim() || '';
  const certIssueDate =
    primary?.issueDate || certs.find((c) => c.issueDate)?.issueDate || undefined;
  const certExpiryDate =
    primary?.expiryDate || certs.find((c) => c.expiryDate)?.expiryDate || undefined;
  const lastWorkConfirmationDate =
    primary?.lastWorkConfirmationDate ||
    certs.find((c) => c.lastWorkConfirmationDate)?.lastWorkConfirmationDate ||
    undefined;

  const useRebarFallbackD = pipeMinDs.length === 0 && pipeMaxDs.length === 0;
  const effMinDs = useRebarFallbackD ? rebarMinDs : pipeMinDs;
  const effMaxDs = useRebarFallbackD ? rebarMaxDs : pipeMaxDs;
  const effOpenMaxD = useRebarFallbackD ? rebarHasOpenMaxD : pipeHasOpenMaxD;

  return {
    allowedMethods,
    steelGroups,
    minDiameterMm: effMinDs.length > 0 ? Math.min(...effMinDs) : undefined,
    maxDiameterMm: effOpenMaxD
      ? undefined
      : effMaxDs.length > 0
        ? Math.max(...effMaxDs)
        : undefined,
    minWallThicknessMm: minSs.length > 0 ? Math.min(...minSs) : undefined,
    maxWallThicknessMm: hasOpenMaxS
      ? undefined
      : maxSs.length > 0
        ? Math.max(...maxSs)
        : undefined,
    certNumber,
    certIssueDate,
    certExpiryDate,
    lastWorkConfirmationDate,
    attestationArea: buildAttestationAreaSummary(certs),
  };
}

/**
 * Синхронизирует сводные параметры аттестации в профиле сварщика с его массивом удостоверений НАКС.
 */
export function syncWelderProfileWithCerts(
  profile: WelderProfile,
  options?: { clearWhenEmpty?: boolean }
): WelderProfile {
  if (profile.isBrigade) return profile;
  const certs = profile.naksCerts || [];
  if (certs.length === 0) {
    if (!options?.clearWhenEmpty) return profile;
    return {
      ...profile,
      allowedMethods: [],
      steelGroups: [],
      minDiameterMm: undefined,
      maxDiameterMm: undefined,
      minWallThicknessMm: undefined,
      maxWallThicknessMm: undefined,
      certNumber: '',
      certIssueDate: '',
      certExpiryDate: '',
      lastWorkConfirmationDate: '',
      attestationArea: '',
    };
  }
  const derived = deriveWelderAttestationFromCerts(certs);
  return {
    ...profile,
    allowedMethods: derived.allowedMethods,
    steelGroups: derived.steelGroups,
    minDiameterMm: derived.minDiameterMm,
    maxDiameterMm: derived.maxDiameterMm,
    minWallThicknessMm: derived.minWallThicknessMm,
    maxWallThicknessMm: derived.maxWallThicknessMm,
    certNumber: derived.certNumber,
    certIssueDate: derived.certIssueDate || '',
    certExpiryDate: derived.certExpiryDate || '',
    lastWorkConfirmationDate: derived.lastWorkConfirmationDate || '',
    attestationArea: derived.attestationArea,
  };
}
