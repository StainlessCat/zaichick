import {
  AuditLogEntry,
  ExecutiveDocStatus,
  FacilityObject,
  LRVItem,
  ProjectLineItem,
  WeldJoint,
  getMaterialMasterSubcategory,
} from '../types/welding';
import { formatDateDDMMYY, isDateColumnKey, normalizeDateToISO } from './dates';
import {
  detectLrvConnectionType,
  generateLrvFullName,
  mmToNominalBoreDn,
  resolveLrvItemCategory,
} from './pipeCalc';
import { getDefaultOdForDn } from './lrvMaterialHelpers';

/**
 * Извлекает уникальный суффикс из шифра РД.
 * Для классических шифров вида "...045.0077.001-TX3" возвращает "001-TX3".
 * Для шифров с отличающимся префиксом установки/блока включает различающий сегмент, исключая коллизии uniqueLineId.
 */
export function extractRdSuffix(rdCode: string): string {
  const trimmed = rdCode.trim();
  if (!trimmed) return '';
  const lastDotIdx = trimmed.lastIndexOf('.');
  if (lastDotIdx === -1) return trimmed;
  const tail = trimmed.slice(lastDotIdx + 1).trim();
  const prefix = trimmed.slice(0, lastDotIdx).trim();

  // Сохраняем обратную совместимость со стартовыми шифрами "...045.0077.001-TX3" -> "001-TX3"
  if (prefix.endsWith('045.0077') && prefix.includes('0092.049')) {
    return tail;
  }

  // Извлекаем значимый идентификатор книги/блока из префикса, чтобы исключить коллизии разных шифров с одинаковым хвостом
  const tokens = prefix.split(/[.\s/]+/).filter(Boolean);
  const distinctive = tokens
    .filter((t) => !/^(0092|049|Р|13|1|0004|045|0077)$/i.test(t))
    .slice(-2)
    .join('-');

  return distinctive ? `${distinctive}-${tail}` : tail;
}

/**
 * Формирует уникальный идентификатор линии:
 * связка суффикса шифра РД, дефиса и полного номера линии.
 */
export function buildUniqueLineId(rdCode: string, lineNumber: string): string {
  const suffix = extractRdSuffix(rdCode);
  const cleanLine = lineNumber.trim();
  if (!suffix && !cleanLine) return '';
  if (!suffix) return cleanLine;
  if (!cleanLine) return suffix;
  return `${suffix}-${cleanLine}`;
}

/**
 * Предлагает номер следующего стыка на линии.
 * - Для основных стыков: шаг 10 (010, 020, 030, 040...)
 * - Для дополнительных стыков после базового (напр. "010"): 011, 012 и т.д.
 */
export function suggestNextJointNumber(
  existingJointNumbersInLine: string[],
  baseJointForSupplementary?: string
): string {
  const parsedNums = existingJointNumbersInLine
    .map((n) => parseInt(n.replace(/\D/g, ''), 10))
    .filter((n) => !Number.isNaN(n));

  if (baseJointForSupplementary) {
    const baseNum = parseInt(baseJointForSupplementary.replace(/\D/g, ''), 10);
    if (!Number.isNaN(baseNum)) {
      const decadeBase = Math.floor(baseNum / 10) * 10;
      let candidate = decadeBase + 1;
      while (parsedNums.includes(candidate)) {
        candidate += 1;
      }
      return String(candidate).padStart(3, '0');
    }
  }

  if (parsedNums.length === 0) return '010';
  const maxMainDecade = Math.max(...parsedNums.map((n) => Math.floor(n / 10) * 10));
  const nextDecade = maxMainDecade + 10;
  return String(nextDecade).padStart(3, '0');
}

/**
 * Фильтрация каталога ЛРВ по шифру РД.
 * По умолчанию в паспорте стыка запрещено брать материалы из других шифров РД.
 */
// Реэкспорт функций фильтрации и сортировки из изолированного модуля filters.ts
export { filterLrvCatalogByRd, sortJointsChronologically } from './filters';

/**
 * Массовое редактирование выбранных стыков (за исключением номера стыка jointNumber!)
 * Возвращает обновлённый массив стыков и массив записей журнала аудита.
 */
export function applyBulkUpdateToJoints(
  joints: WeldJoint[],
  selectedIds: string[],
  patch: Partial<WeldJoint>,
  user: { login: string; fullName: string; role: string },
  fieldLabels: Record<string, string>,
  timestampIso = new Date().toISOString()
): { updatedJoints: WeldJoint[]; auditEntries: AuditLogEntry[] } {
  const selectedSet = new Set(selectedIds);
  const safePatch: Partial<WeldJoint> = { ...patch };
  // Запрещаем массовое изменение номера стыка и уникального ID
  delete safePatch.id;
  delete safePatch.jointNumber;

  const auditEntries: AuditLogEntry[] = [];

  const updatedJoints = joints.map((joint) => {
    if (!selectedSet.has(joint.id)) return joint;

    const nextJoint: WeldJoint = { ...joint };
    let changed = false;

    for (const [key, rawVal] of Object.entries(safePatch)) {
      if (rawVal === undefined) continue;
      const k = key as keyof WeldJoint;
      const prevVal = joint[k];
      if (String(prevVal ?? '') !== String(rawVal ?? '')) {
        (nextJoint as unknown as Record<string, unknown>)[k] = rawVal;
        changed = true;
        const isDate = isDateColumnKey(key);
        const fmtOld = isDate ? formatDateDDMMYY(String(prevVal ?? '')) : String(prevVal ?? '');
        const fmtNew = isDate ? formatDateDDMMYY(String(rawVal ?? '')) : String(rawVal ?? '');
        auditEntries.push({
          id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          timestamp: timestampIso,
          userLogin: user.login,
          userFullName: user.fullName,
          userRole: user.role,
          jointId: joint.id,
          jointNumber: joint.jointNumber,
          uniqueLineId: joint.uniqueLineId,
          rdCode: joint.rdCode,
          fieldKey: key,
          fieldLabel: fieldLabels[key] || key,
          oldValue: fmtOld || '—',
          newValue: fmtNew || '—',
          operationType: 'bulk_edit',
        });
      }
    }

    if (safePatch.rdCode !== undefined || safePatch.lineNumber !== undefined) {
      nextJoint.uniqueLineId = buildUniqueLineId(nextJoint.rdCode, nextJoint.lineNumber);
    }

    if (changed) {
      nextJoint.updatedAt = timestampIso;
      nextJoint.updatedBy = user.fullName;
    }

    return nextJoint;
  });

  return { updatedJoints, auditEntries };
}

export function normalizeExecutiveDocStatus(raw?: string | null): ExecutiveDocStatus {
  const normalized = (raw || '').trim().toLowerCase();
  if (
    normalized === 'signed' ||
    normalized === 'подписана' ||
    normalized === 'подписан' ||
    normalized === 'подписано' ||
    normalized === 'сдана'
  ) {
    return 'SIGNED';
  }
  return 'IN_WORK';
}

export function formatExecutiveDocStatusLabel(status?: ExecutiveDocStatus | string | null): string {
  return normalizeExecutiveDocStatus(status) === 'SIGNED' ? 'Подписана' : 'В работе';
}

/**
 * Преобразует массив объектов из листа Excel (или CSV/TSV) с аналогичной структурой полей
 * в типизированный список ProjectLineItem[] для раздела «Проект (лайнлист)».
 */
export function parseProjectLineListRecords(
  rows: Record<string, unknown>[],
  defaultObjectName: string,
  defaultRdCode: string
): ProjectLineItem[] {
  const result: ProjectLineItem[] = [];

  const getField = (
    row: Record<string, unknown>,
    candidates: string[],
    fallbackIdx?: number,
    excludeSubstrings: string[] = []
  ): string => {
    const keys = Object.keys(row);
    const isExcluded = (k: string) => {
      const low = k.trim().toLowerCase();
      return excludeSubstrings.some((ex) => low.includes(ex.toLowerCase()));
    };
    for (const cand of candidates) {
      const exactKey = keys.find(
        (k) => !isExcluded(k) && k.trim().toLowerCase() === cand.toLowerCase()
      );
      if (exactKey !== undefined && row[exactKey] !== undefined && row[exactKey] !== null) {
        return String(row[exactKey]).trim();
      }
    }
    for (const cand of candidates) {
      const partialKey = keys.find(
        (k) => !isExcluded(k) && k.trim().toLowerCase().includes(cand.toLowerCase())
      );
      if (partialKey !== undefined && row[partialKey] !== undefined && row[partialKey] !== null) {
        return String(row[partialKey]).trim();
      }
    }
    if (
      fallbackIdx !== undefined &&
      keys[fallbackIdx] !== undefined &&
      /^__EMPTY/i.test(keys[fallbackIdx]) &&
      row[keys[fallbackIdx]] !== undefined &&
      row[keys[fallbackIdx]] !== null
    ) {
      return String(row[keys[fallbackIdx]]).trim();
    }
    return '';
  };

  const parsePercent = (val: string, defaultVal = 0): number => {
    if (!val) return defaultVal;
    const cleaned = val.replace('%', '').replace(',', '.').trim();
    const num = Number(cleaned);
    if (Number.isNaN(num)) return defaultVal;
    return Math.min(100, Math.max(0, num));
  };

  rows.forEach((row, idx) => {
    const objectName =
      getField(row, ['название объекта', 'наименование объекта', 'объект'], 0) ||
      defaultObjectName;
    const rdCode =
      getField(row, ['шифр рд', 'шифр рабочей документации', 'шифр'], 1) ||
      defaultRdCode;
    const lineNumber = getField(row, ['номер линии', 'линия №', 'обозначение линии'], 2);
    const lineName = getField(row, ['наименование линии', 'название линии'], 3);

    // Пропускаем полностью пустые строки или строки-заголовки
    if (
      (!lineNumber && !lineName) ||
      lineNumber.toLowerCase() === 'номер линии'
    ) {
      return;
    }

    const product = getField(row, ['продукт', 'среда', 'рабочая среда'], 4);
    const testContour = getField(row, ['контур испытания', 'контур'], 5);
    const weldingNtd = getField(row, ['нтд на сварку', 'нтд сварка'], 6);
    const controlNtd = getField(row, ['нтд на контроль', 'нтд контроль', 'нтд нк'], 7);
    const qualityLevel = getField(row, ['уровень качества', 'уровень'], 8);
    const pipelineCategory = getField(
      row,
      ['категория трубопровода', 'категория'],
      9
    );
    const workingPressure = getField(row, ['рабочее давление', 'давление'], 10);
    const workingTemperature = getField(row, ['температура', 'рабочая температура'], 11);
    const rkPercent = parsePercent(
      getField(row, ['процент контроля рк', 'рк, %', 'контроль рк', 'рк (%)'], 12),
      0
    );
    const uzkPercent = parsePercent(
      getField(row, ['процент контроля узк', 'узк, %', 'контроль узк', 'узк (%)'], 13),
      0
    );
    const pvkPercent = parsePercent(
      getField(row, ['процент контроля пвк', 'пвк, %', 'контроль пвк', 'пвк (%)'], 14),
      0
    );
    const manualStatus = getField(
      row,
      ['статус линии', 'статус сварки', 'статус'],
      15,
      ['статус ид']
    );
    const rawTestDate = getField(row, ['дата испытания', 'испытание'], 16);
    const testDate = normalizeDateToISO(rawTestDate) || rawTestDate;
    const rawIdStatus = getField(row, ['статус ид', 'исполнительная документация']);
    const idStatus = normalizeExecutiveDocStatus(rawIdStatus);
    const responsiblePto = getField(row, [
      'ответственный пто',
      'ответственный инженер пто',
      'инженер пто',
      'ответственный',
    ]);

    const finalLineNumber = lineNumber.trim();

    result.push({
      id: `ll-imp-${Date.now()}-${idx}`,
      objectName,
      rdCode,
      lineNumber: finalLineNumber,
      uniqueLineId: finalLineNumber ? buildUniqueLineId(rdCode, finalLineNumber) : '',
      lineName: lineName.trim(),
      product,
      testContour,
      weldingNtd,
      controlNtd,
      qualityLevel,
      pipelineCategory,
      workingPressure,
      workingTemperature,
      rkPercent,
      uzkPercent,
      pvkPercent,
      manualStatus: manualStatus || undefined,
      testDate,
      idStatus,
      responsiblePto: responsiblePto || undefined,
    });
  });

  return result;
}

/**
 * Преобразует массив объектов из подготовленного файла Excel (.xlsx / .xls / .csv)
 * в типизированный список LRVItem[] для раздела «Каталог ЛРВ и спецификации».
 */
export function parseLrvCatalogRecords(
  rows: Record<string, unknown>[],
  defaultObjectName: string,
  defaultRdCode: string,
  existingCodes?: Set<string>
): LRVItem[] {
  const result: LRVItem[] = [];
  const seenCodes = new Set<string>(
    existingCodes
      ? Array.from(existingCodes).map((c) => c.trim().toLowerCase())
      : []
  );

  const normalizeHeader = (raw: string): string =>
    raw
      .replace(/[\u00A0\r\n\t]+/g, ' ')
      .trim()
      .toLowerCase()
      .replace(/[⌀∅φϕ]/g, 'ø')
      .replace(/ф\s*(?=[12](?:\D|$))/g, 'ø')
      .replace(/\s*\(\s*мм\s*\)/g, ', мм')
      .replace(/(^|[\s,(])(ø|d|д|s|dn|ду)\s+([12])(?=\D|$)/g, '$1$2$3')
      .replace(/\s*,\s*/g, ', ')
      .replace(/\s+/g, ' ')
      .trim();

  const getField = (
    row: Record<string, unknown>,
    candidates: string[],
    fallbackIdx?: number
  ): string => {
    const keys = Object.keys(row);
    const normalizedKeys = keys.map((k) => ({ raw: k, norm: normalizeHeader(k) }));

    // 1. Сначала точное совпадение заголовка (с нормализацией символов диаметра и пробелов)
    for (const cand of candidates) {
      const normCand = normalizeHeader(cand);
      const exactEntry = normalizedKeys.find(
        (entry) =>
          entry.norm === normCand &&
          row[entry.raw] !== undefined &&
          row[entry.raw] !== null &&
          String(row[entry.raw]).trim() !== ''
      );
      if (exactEntry) {
        return String(row[exactEntry.raw]).trim();
      }
    }
    // 2. Затем частичное совпадение (для длинных/вариативных заголовков)
    for (const cand of candidates) {
      const normCand = normalizeHeader(cand);
      if (normCand.length < 3) continue;
      const partialEntry = normalizedKeys.find(
        (entry) =>
          entry.norm.includes(normCand) &&
          row[entry.raw] !== undefined &&
          row[entry.raw] !== null &&
          String(row[entry.raw]).trim() !== ''
      );
      if (partialEntry) {
        return String(row[partialEntry.raw]).trim();
      }
    }
    // 3. Позиционный fallback — только для безымянных колонок (__EMPTY), чтобы не подтягивать чужие именованные столбцы
    if (
      fallbackIdx !== undefined &&
      keys[fallbackIdx] !== undefined &&
      /^__EMPTY/i.test(keys[fallbackIdx]) &&
      row[keys[fallbackIdx]] !== undefined &&
      row[keys[fallbackIdx]] !== null
    ) {
      return String(row[keys[fallbackIdx]]).trim();
    }
    return '';
  };

  const parseNum = (val: string): number | undefined => {
    if (!val) return undefined;
    const normalized = val.replace(/\u00A0/g, ' ').trim();
    // Берём первое число, чтобы значения вроде "1420х37,9" или "Ø159 мм" не склеивались в 142037.9
    const tokenMatch = normalized.match(/-?\d+(?:\s+\d{3})*(?:[.,]\d+)?/);
    if (!tokenMatch) return undefined;
    const cleaned = tokenMatch[0].replace(/\s+/g, '').replace(',', '.');
    const num = Number(cleaned);
    return Number.isNaN(num) || num <= 0 ? undefined : num;
  };

  rows.forEach((row, idx) => {
    const rawCode = getField(
      row,
      ['код лрв', 'lrv', 'шифр лрв', 'код материала', 'код'],
      0
    );
    const shortName = getField(
      row,
      [
        'краткое наименование',
        'наименование',
        'элемент',
        'деталь',
        'материал/деталь',
      ],
      2
    );

    if (
      (!rawCode && !shortName) ||
      rawCode.toLowerCase() === 'код лрв' ||
      shortName.toLowerCase() === 'краткое наименование'
    ) {
      return;
    }

    // Никакой автогенерации кода ЛРВ — только фактический код из файла
    const finalCode = rawCode.trim();
    if (finalCode && seenCodes.has(finalCode.toLowerCase())) {
      return;
    }
    if (finalCode) {
      seenCodes.add(finalCode.toLowerCase());
    }

    const rdCode =
      getField(row, ['шифр рд', 'шифр рабочей документации', 'рд'], 1) ||
      defaultRdCode ||
      '';
    const objectName =
      getField(row, ['объект', 'название объекта', 'наименование объекта']) ||
      defaultObjectName ||
      '';
    const material = getField(
      row,
      ['материал (сталь)', 'марка стали', 'материал', 'сталь'],
      3
    ).replace(/^ст\.?\s*/i, '');
    const ntd = getField(row, ['нтд (гост / ту)', 'нтд', 'гост', 'ту', 'стандарт'], 4);
    const rawManufacturer = getField(
      row,
      ['завод-изготовитель', 'завод', 'изготовитель', 'производитель'],
      5
    );
    const manufacturer =
      rawManufacturer && rawManufacturer !== '0' ? rawManufacturer : undefined;

    const marking =
      getField(row, ['маркировка', 'обозначение', 'марка детали']) || undefined;
    const rawFullName =
      getField(row, [
        'полное наименование',
        'полное наименование элемента',
        'полное наименование материала',
      ]) || undefined;

    const dimSources = [shortName, marking || '', rawFullName || ''].filter(Boolean);
    let dualMatch: RegExpMatchArray | null = null;
    let singleMatch: RegExpMatchArray | null = null;
    for (const src of dimSources) {
      if (!dualMatch) {
        dualMatch = src.match(
          /(\d+)[xх×](\d+(?:[.,]\d+)?)\s*-\s*(\d+)[xх×](\d+(?:[.,]\d+)?)/i
        );
      }
      if (!singleMatch) {
        singleMatch = src.match(/(\d+)[xх×](\d+(?:[.,]\d+)?)/i);
      }
      if (dualMatch && singleMatch) break;
    }

    const rawDn1 = parseNum(
      getField(row, ['условный проход dn 1', 'dn 1', 'dn1', 'ду 1', 'ду1'])
    );
    const rawD1 =
      parseNum(
        getField(
          row,
          [
            'ø1, мм',
            'ø1,мм',
            'ø1 мм',
            'd1, мм',
            'd1,мм',
            'д1, мм',
            'д1,мм',
            'диаметр ø1, мм',
            'диаметр 1, мм',
            'наружный диаметр 1',
            'наружный диаметр',
            'диаметр 1',
            'диаметр, мм',
            'ø1',
            'd1',
            'д1',
          ],
          6
        )
      ) ??
      (dualMatch
        ? Number(dualMatch[1])
        : singleMatch
          ? Number(singleMatch[1])
          : undefined) ??
      (rawDn1 !== undefined ? getDefaultOdForDn(rawDn1) ?? undefined : undefined);
    const rawS1 =
      parseNum(
        getField(
          row,
          [
            's1, мм',
            's1,мм',
            's1 мм',
            'толщина стенки s1, мм',
            'толщина стенки 1, мм',
            'толщина стенки 1',
            'толщина s1',
            'толщина 1',
            'толщина стенки, мм',
            'стенка 1',
            's1',
          ],
          7
        )
      ) ??
      (dualMatch
        ? Number(dualMatch[2].replace(',', '.'))
        : singleMatch
          ? Number(singleMatch[2].replace(',', '.'))
          : undefined);

    const safeD1 = rawD1 !== undefined && rawD1 >= 10 && rawD1 <= 2520 ? rawD1 : 0;
    const safeS1 =
      rawS1 !== undefined && rawS1 >= 1 && (safeD1 === 0 || rawS1 < safeD1 / 2) ? rawS1 : 0;
    const dn1 = rawDn1 ?? (safeD1 > 0 ? mmToNominalBoreDn(safeD1) : undefined);

    const rawDn2 = parseNum(
      getField(row, ['условный проход dn 2', 'dn 2', 'dn2', 'ду 2', 'ду2'])
    );
    const rawD2 =
      parseNum(
        getField(row, [
          'ø2, мм',
          'ø2,мм',
          'ø2 мм',
          'd2, мм',
          'd2,мм',
          'д2, мм',
          'д2,мм',
          'диаметр ø2, мм',
          'диаметр 2, мм',
          'наружный диаметр 2',
          'диаметр 2',
          'ø2',
          'd2',
          'д2',
        ])
      ) ??
      (dualMatch ? Number(dualMatch[3]) : undefined) ??
      (rawDn2 !== undefined ? getDefaultOdForDn(rawDn2) ?? undefined : undefined);
    const rawS2 =
      parseNum(
        getField(
          row,
          [
            's2, мм',
            's2,мм',
            's2 мм',
            'толщина стенки s2, мм',
            'толщина стенки 2, мм',
            'толщина стенки 2',
            'толщина s2',
            'толщина 2',
            'стенка 2',
            's2',
          ]
        )
      ) ?? (dualMatch ? Number(dualMatch[4].replace(',', '.')) : undefined);

    const safeD2 =
      rawD2 !== undefined && rawD2 >= 10 && rawD2 <= 2520 ? rawD2 : undefined;
    const safeS2 =
      safeD2 !== undefined &&
      rawS2 !== undefined &&
      rawS2 >= 1 &&
      rawS2 < safeD2 / 2
        ? rawS2
        : undefined;
    const dn2 =
      rawDn2 ?? (safeD2 !== undefined ? mmToNominalBoreDn(safeD2) : undefined);

    const rawQtyStr = getField(
      row,
      ['кол-во по спец.', 'кол-во', 'количество', 'объем']
    );
    // Если количество пустое — оставляем 0 (никакой заглушки 10)
    const specQty = parseNum(rawQtyStr) ?? 0;
    const rawUnit = getField(row, ['ед. изм.', 'ед.', 'единица']);
    const lowerUnit = (rawUnit || rawQtyStr).trim().toLowerCase();
    const unit: LRVItem['unit'] =
      lowerUnit.includes('м³') || lowerUnit.includes('м3') || lowerUnit.includes('куб')
        ? 'м³'
        : lowerUnit.includes('м²') || lowerUnit.includes('м2') || lowerUnit.includes('кв')
          ? 'м²'
          : lowerUnit.includes('компл') || lowerUnit.includes('к-т')
            ? 'компл'
            : lowerUnit.includes('упак') || lowerUnit.includes('пач')
              ? 'упак'
              : lowerUnit.includes('кг')
                ? 'кг'
                : lowerUnit === 'т' || lowerUnit === 'т.' || lowerUnit.includes('тонн')
                  ? 'т'
                  : lowerUnit === 'л' || lowerUnit === 'л.' || lowerUnit.includes('литр')
                    ? 'л'
                    : lowerUnit === 'м' ||
                        lowerUnit === 'м.' ||
                        lowerUnit.includes('п.м') ||
                        lowerUnit.includes('пог') ||
                        lowerUnit.includes('метр')
                      ? 'м'
                      : 'шт';

    const rawCategory = getField(row, [
      'категория элемента',
      'категория',
      'тип элемента',
      'тип детали',
      'вид элемента',
    ]);
    const rawConnectionType = getField(row, [
      'тип подсоединения',
      'тип присоединения',
      'подсоединение',
      'присоединение',
      'тип соединения',
    ]);

    const itemCategory = resolveLrvItemCategory({
      shortName,
      category: rawCategory,
    });
    const connectionType =
      rawConnectionType || itemCategory === 'ЗРА'
        ? detectLrvConnectionType(shortName, rawConnectionType)
        : undefined;

    const pnMpa =
      getField(row, [
        'давление pn, мпа',
        'давление pn',
        'pn, мпа',
        'pn',
        'давление',
        'давление p',
        'p, мпа',
      ]) || undefined;

    const fullName =
      rawFullName ||
      generateLrvFullName({
        category: itemCategory,
        shortName,
        dn1,
        pnMpa,
        marking,
        material,
        ntd,
        diameterMm: safeD1,
        wallThickness: safeS1,
        diameterMm2: safeD2,
        wallThickness2: safeS2,
      });

    const masterSubcategory = getMaterialMasterSubcategory(itemCategory);

    result.push({
      id: `lrv-xls-${Date.now()}-${idx}`,
      lrvCode: finalCode,
      rdCode,
      objectName,
      shortName,
      category: itemCategory,
      masterSubcategory,
      connectionType,
      material,
      ntd,
      manufacturer,
      marking,
      pnMpa,
      fullName,
      dn1,
      diameterMm: safeD1,
      wallThickness: safeS1,
      dn2,
      diameterMm2: safeD2,
      wallThickness2: safeS2,
      specQty,
      unit,
    });
  });

  return result;
}

// Реэкспорт вывода объектов из изолированного модуля jointDerived.ts
export { deriveFacilitiesFromLineList } from './jointDerived';

/**
 * Групповое редактирование выбранных строк лайнлиста (за исключением индивидуального номера линии).
 * При изменении Шифра РД автоматически пересчитывает uniqueLineId.
 */
export function applyBulkUpdateToLineList(
  lineList: ProjectLineItem[],
  selectedIds: string[],
  patch: Partial<ProjectLineItem>
): ProjectLineItem[] {
  const selectedSet = new Set(selectedIds);
  const safePatch: Partial<ProjectLineItem> = { ...patch };
  delete safePatch.id;
  delete safePatch.lineNumber;
  delete safePatch.uniqueLineId;

  return lineList.map((item) => {
    if (!selectedSet.has(item.id)) return item;
    const nextItem: ProjectLineItem = {
      ...item,
      ...safePatch,
    };
    nextItem.uniqueLineId = buildUniqueLineId(nextItem.rdCode, nextItem.lineNumber);
    return nextItem;
  });
}

/**
 * Очищает строку температуры или давления от единиц измерения (°C, МПа) для вывода в таблице.
 */
export function cleanUnitDisplay(val: string | null | undefined): string {
  if (!val) return '—';
  const trimmed = String(val).trim();
  if (!trimmed) return '—';
  const cleaned = trimmed.replace(/\s*(°C|°С|C|С|МПа|MPa)\s*$/gi, '').trim();
  return cleaned || '—';
}

/**
 * Разбирает сохраненное значение температуры или давления на парные компоненты "От" и "До".
 */
export function parseRangeValue(val: string | null | undefined): { from: string; to: string } {
  if (!val) return { from: '', to: '' };
  const raw = String(val).trim().replace(/\s*(°C|°С|C|С|МПа|MPa)\s*$/gi, '').trim();
  if (!raw) return { from: '', to: '' };

  if (raw.includes('...')) {
    const [f, ...rest] = raw.split('...');
    return { from: f.trim(), to: rest.join('...').trim() };
  }
  if (raw.includes('..')) {
    const [f, ...rest] = raw.split('..');
    return { from: f.trim(), to: rest.join('..').trim() };
  }
  if (raw.includes(' - ')) {
    const [f, ...rest] = raw.split(' - ');
    return { from: f.trim(), to: rest.join(' - ').trim() };
  }

  return { from: raw, to: '' };
}

/**
 * Объединяет введенные поля "От" и "До" в единую строку по правилам:
 * - Если заполнено только одно поле (или значения идентичны) -> сохраняется одно значение.
 * - Если заполнены оба и различаются -> формат "<От>...<До>".
 * - Для температуры: сохраняется знак "+" перед положительным числом, если указан, либо форматируется единообразно.
 */
export function formatRangeValue(fromVal: string, toVal: string, isTemperature = false): string {
  const f = (fromVal || '').trim().replace(/[°CСМПа\s]/gi, '');
  const t = (toVal || '').trim().replace(/[°CСМПа\s]/gi, '');

  if (!f && !t) return '';
  if (!f) return t;
  if (!t) return f;
  if (f === t) return f;

  const formattedF = f;
  let formattedT = t;

  if (isTemperature) {
    const numT = parseFloat(t.replace(',', '.'));
    if (!Number.isNaN(numT) && numT > 0 && !t.startsWith('+')) {
      formattedT = `+${t}`;
    }
  }

  return `${formattedF}...${formattedT}`;
}
