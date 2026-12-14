import {
  NaksMaterialScope,
  WelderNaksCert,
  WelderProfile,
  WeldingType,
} from '../../types/welding';
import {
  STANDARD_NAKS_STEEL_GROUPS,
} from './constants';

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

export function isRebarColumnHint(col: {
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
