import {
  LrvElementCategory,
  LRVItem,
  MaterialMasterSubcategory,
  WeldJoint,
  getMaterialMasterSubcategory,
} from '../../types/welding';
import { getLrvItemDn1, getLrvItemDn2 } from './pipeGeometry';

export function detectLrvElementType(shortName: string): LrvElementCategory {
  const s = (shortName || '').toLowerCase();
  if (s.includes('труб')) return 'Труба';
  if (s.includes('тройник')) return 'Тройник';
  if (s.includes('отвод')) return 'Отвод';
  if (
    s.includes('кран') ||
    s.includes('задвижк') ||
    s.includes('клапан') ||
    s.includes('вентиль') ||
    s.includes('заслонк') ||
    s.includes('затвор') ||
    s.includes('переключающ') ||
    s.includes('фильтр') ||
    s.includes('регулятор') ||
    s.includes('арматур')
  ) {
    return 'ЗРА';
  }
  if (s.includes('флан')) return 'Фланец';
  if (s.includes('заглуш') || s.includes('днищ')) return 'Заглушка';
  if (s.includes('штуцер')) return 'Штуцер';
  if (s.includes('бобышк')) return 'Бобышка';
  if (s.includes('переход')) return 'Переход';
  return 'Прочее';
}

/**
 * Проверяет, может ли элемент трубопровода иметь два диаметра (переход, тройник, крестовина)
 */
export function isDualDimensionElement(
  shortName?: string | null,
  category?: LrvElementCategory | string | null
): boolean {
  if (category === 'Переход' || category === 'Тройник') return true;
  const s = (shortName || '').toLowerCase();
  return s.includes('переход') || s.includes('тройник') || s.includes('крестовин');
}

const CANONICAL_LRV_CATEGORY_MAP: Record<string, LrvElementCategory> = {
  'труба': 'Труба',
  'отвод': 'Отвод',
  'переход': 'Переход',
  'тройник': 'Тройник',
  'зра': 'ЗРА',
  'кран': 'ЗРА',
  'фланец': 'Фланец',
  'заглушка': 'Заглушка',
  'штуцер': 'Штуцер',
  'бобышка': 'Бобышка',
  'прочее': 'Прочее',
};

/**
 * Получает каноническую категорию элемента ЛРВ (совместимую с LrvElementCategoryEnum в БД).
 * Поддерживает регистронезависимый ввод («прочее» -> «Прочее») и групповые ярлыки из Excel
 * («СДТ», «Оборудование», «Опоры», «Бобышки/штуцеры») с уточнением по краткому наименованию.
 */
export function resolveLrvItemCategory(
  item: { shortName?: string; category?: string } | undefined | null
): LrvElementCategory {
  if (!item) return 'Прочее';
  const raw = (item.category || '').trim();
  if (raw && raw !== 'Все типы') {
    const canonical = CANONICAL_LRV_CATEGORY_MAP[raw.toLowerCase()];
    if (canonical) return canonical;
  }
  return detectLrvElementType(item.shortName || '');
}

/**
 * Определяет тип подсоединения элемента ЛРВ (приварной, фланцевый или резьбовой).
 */
export function detectLrvConnectionType(
  shortName: string,
  explicitType?: string
): 'приварной' | 'фланцевый' | 'резьбовой' | undefined {
  if (explicitType) {
    const clean = explicitType.trim().toLowerCase();
    if (clean.includes('фланц')) return 'фланцевый';
    if (clean.includes('резьб') || clean.includes('муфт')) return 'резьбовой';
    if (clean.includes('привар') || clean.includes('свар')) return 'приварной';
  }
  const s = (shortName || '').toLowerCase();
  if (
    s.includes('фланц') ||
    s.includes('флан.') ||
    s.includes('под фланец') ||
    s.includes('исп. b') ||
    s.includes('исп. 1')
  ) {
    return 'фланцевый';
  }
  if (s.includes('резьб') || s.includes('муфтов')) {
    return 'резьбовой';
  }
  if (s.includes('привар') || s.includes('сварн') || s.includes('под приварку')) {
    return 'приварной';
  }
  return undefined;
}

/**
 * Получает тип подсоединения элемента ЛРВ
 */
export function resolveLrvConnectionType(
  item: { shortName?: string; connectionType?: string } | undefined | null
): 'приварной' | 'фланцевый' | 'резьбовой' | undefined {
  if (!item) return undefined;
  return detectLrvConnectionType(item.shortName || '', item.connectionType);
}

/**
 * Удаляет из краткого наименования элемента диаметр, толщину стенки и номинальные параметры DN/PN
 */
export function stripElementDimensionsFromName(
  rawName: string | undefined | null
): string {
  if (!rawName) return '';
  return rawName
    .replace(/[()]/g, '')
    .replace(
      /(?:^|\s)(?:Ø|Дн\s*)?\d+(?:[.,]\d+)?\s*[хx×ХX*]\s*\d+(?:[.,]\d+)?(?:\s*[-–/]\s*(?:Ø|Дн\s*)?\d+(?:[.,]\d+)?\s*[хx×ХX*]\s*\d+(?:[.,]\d+)?)?(?=\s|$|,)/gi,
      ' '
    )
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Преобразует наименование элемента запорно-регулирующей арматуры (ЗРА)
 * с фланцевым типом подсоединения для журнала сварочных работ:
 * например, «Кран DN50» -> «Фланец крана DN50», «Задвижка DN100» -> «Фланец задвижки DN100».
 */
export function formatFlangedZraName(rawName: string): string {
  if (!rawName) return '';
  const trimmed = rawName.trim();
  if (!trimmed) return '';

  const WB = '(?=\\s|$|[^а-яёa-z0-9])';

  // Если в наименовании уже присутствует слово «Фланец» / «фланец», не дублируем его
  if (new RegExp(`^флан(?:ец|ца|цем|цу)?${WB}`, 'i').test(trimmed)) {
    return trimmed;
  }

  // Очищаем слово «фланцевый/фланцевая/фланцевое» из середины/конца, если оно есть, чтобы избежать тавтологии
  const cleanBase = trimmed
    .replace(new RegExp(`\\s+фланцев(?:ый|ая|ое|ому|ом|ых|ым)${WB}`, 'gi'), '')
    .trim();

  const isUpper = /^[А-ЯЁA-Z]/.test(cleanBase);

  // Словарь сопоставлений для начальных слов ЗРА
  const replacements: [RegExp, string, string][] = [
    [new RegExp(`^кран\\s+шаров(?:ый|ой)${WB}`, 'i'), 'фланец крана шарового', 'Фланец крана шарового'],
    [new RegExp(`^кран${WB}`, 'i'), 'фланец крана', 'Фланец крана'],
    [new RegExp(`^крана${WB}`, 'i'), 'фланец крана', 'Фланец крана'],
    [new RegExp(`^задвижк[аеиуой]?\\s+клинов(?:ая|ой)${WB}`, 'i'), 'фланец задвижки клиновой', 'Фланец задвижки клиновой'],
    [new RegExp(`^задвижк[аеиуой]?\\s+шиберн(?:ая|ой)${WB}`, 'i'), 'фланец задвижки шиберной', 'Фланец задвижки шиберной'],
    [new RegExp(`^задвижк[аеиуой]?${WB}`, 'i'), 'фланец задвижки', 'Фланец задвижки'],
    [new RegExp(`^клапан[аеуом]?\\s+обратн(?:ый|ого|ому|ым)${WB}`, 'i'), 'фланец клапана обратного', 'Фланец клапана обратного'],
    [new RegExp(`^клапан[аеуом]?\\s+предохранительн(?:ый|ого|ому|ым)${WB}`, 'i'), 'фланец клапана предохранительного', 'Фланец клапана предохранительного'],
    [new RegExp(`^клапан[аеуом]?\\s+регулирующ(?:ий|его|ему|им)${WB}`, 'i'), 'фланец клапана регулирующего', 'Фланец клапана регулирующего'],
    [new RegExp(`^клапан[аеуом]?\\s+запорн(?:ый|ого|ому|ым)${WB}`, 'i'), 'фланец клапана запорного', 'Фланец клапана запорного'],
    [new RegExp(`^клапан[аеуом]?${WB}`, 'i'), 'фланец клапана', 'Фланец клапана'],
    [new RegExp(`^вентил[ьяеюем]?\\s+игольчат(?:ый|ого|ому|ым)${WB}`, 'i'), 'фланец вентиля игольчатого', 'Фланец вентиля игольчатого'],
    [new RegExp(`^вентил[ьяеюем]?\\s+запорн(?:ый|ого|ому|ым)${WB}`, 'i'), 'фланец вентиля запорного', 'Фланец вентиля запорного'],
    [new RegExp(`^вентил[ьяеюем]?${WB}`, 'i'), 'фланец вентиля', 'Фланец вентиля'],
    [new RegExp(`^фильтр[аеуом]?\\s+сетчат(?:ый|ого|ому|ым)${WB}`, 'i'), 'фланец фильтра сетчатого', 'Фланец фильтра сетчатого'],
    [new RegExp(`^фильтр[аеуом]?\\s+жидкостн(?:ый|ого|ому|ым)${WB}`, 'i'), 'фланец фильтра жидкостного', 'Фланец фильтра жидкостного'],
    [new RegExp(`^фильтр[аеуом]?${WB}`, 'i'), 'фланец фильтра', 'Фланец фильтра'],
    [new RegExp(`^заслонк[аеиуой]?\\s+дроссельн(?:ая|ой)${WB}`, 'i'), 'фланец заслонки дроссельной', 'Фланец заслонки дроссельной'],
    [new RegExp(`^заслонк[аеиуой]?${WB}`, 'i'), 'фланец заслонки', 'Фланец заслонки'],
    [new RegExp(`^затвор[аеуом]?\\s+дисков(?:ый|ого|ому|ым)${WB}`, 'i'), 'фланец затвора дискового', 'Фланец затвора дискового'],
    [new RegExp(`^затвор[аеуом]?\\s+поворотн(?:ый|ого|ому|ым)${WB}`, 'i'), 'фланец затвора поворотного', 'Фланец затвора поворотного'],
    [new RegExp(`^затвор[аеуом]?${WB}`, 'i'), 'фланец затвора', 'Фланец затвора'],
    [new RegExp(`^регулятор[аеуом]?\\s+давлен(?:ия|ие|ием|ию)${WB}`, 'i'), 'фланец регулятора давления', 'Фланец регулятора давления'],
    [new RegExp(`^регулятор[аеуом]?${WB}`, 'i'), 'фланец регулятора', 'Фланец регулятора'],
    [new RegExp(`^переключающ(?:ее|его|ему|им|ем)?\\s+устройств[оаеуом]?${WB}`, 'i'), 'фланец переключающего устройства', 'Фланец переключающего устройства'],
    [new RegExp(`^арматур[аеиуой]?${WB}`, 'i'), 'фланец арматуры', 'Фланец арматуры'],
  ];

  for (const [regex, lowerRepl, upperRepl] of replacements) {
    if (regex.test(cleanBase)) {
      const repl = isUpper ? upperRepl : lowerRepl;
      return cleanBase.replace(regex, repl);
    }
  }

  const prefix = isUpper ? 'Фланец ' : 'фланец ';
  const lowercasedHead = cleanBase.charAt(0).toLowerCase() + cleanBase.slice(1);
  return `${prefix}${lowercasedHead}`;
}

/**
 * Проверяет, является ли элемент фланцевой запорно-регулирующей арматурой (ЗРА)
 */
export function isFlangedZraElement(
  elementName: string | undefined | null,
  lrvCode?: string | null,
  rdCode?: string | null,
  lrvCatalog: LRVItem[] = []
): boolean {
  if (lrvCode) {
    const lrv =
      lrvCatalog.find((i) => i.lrvCode === lrvCode && i.rdCode === rdCode) ||
      lrvCatalog.find((i) => i.lrvCode === lrvCode);
    if (lrv) {
      const cat = resolveLrvItemCategory(lrv);
      const conn = resolveLrvConnectionType(lrv);
      if (cat === 'ЗРА' && conn === 'фланцевый') {
        return true;
      }
      if (cat === 'ЗРА' && conn === 'приварной') {
        return false;
      }
    }
  }

  const raw = elementName || '';
  const cat = detectLrvElementType(raw);
  const conn = detectLrvConnectionType(raw);
  return cat === 'ЗРА' && conn === 'фланцевый';
}

/**
 * Форматирует наименование элемента для журнала сварочных работ (СТО Газпром / ГОСТ 32569)
 * с учетом правила: для фланцевой ЗРА указывать «фланец крана DN50», а не «кран DN50».
 */
export function formatJournalElementName(
  elementName: string | undefined | null,
  lrvCode?: string | null,
  rdCode?: string | null,
  lrvCatalog: LRVItem[] = []
): string {
  if (!elementName) return '';
  const stripped = stripElementDimensionsFromName(elementName) || elementName;
  if (isFlangedZraElement(elementName, lrvCode, rdCode, lrvCatalog)) {
    return formatFlangedZraName(stripped);
  }
  return stripped;
}

export const LRV_ELEMENT_TYPE_OPTIONS: LrvElementCategory[] = [
  'Все типы',
  'Труба',
  'Отвод',
  'Переход',
  'Тройник',
  'ЗРА',
  'Фланец',
  'Заглушка',
  'Штуцер',
  'Бобышка',
  'Прочее',
];

export interface GenerateLrvFullNameParams {
  category?: LrvElementCategory | string | null;
  shortName?: string;
  dn1?: number | string | null;
  pnMpa?: number | string | null;
  marking?: string | null;
  material?: string | null;
  ntd?: string | null;
  diameterMm?: number | string | null;
  wallThickness?: number | string | null;
  diameterMm2?: number | string | null;
  wallThickness2?: number | string | null;
}

function formatDimNum(val: number | string | null | undefined): string {
  if (val == null) return '';
  const s = String(val).trim();
  if (!s || s === '0') return '';
  return s.replace('.', ',');
}

/**
 * Автогенерация полного наименования позиции базы материалов по корпоративным правилам:
 * 1. Для категорий tube (Трубы) и sdt (Отводы, Переходы, Тройники, Заглушки):
 *    - Если заполнена маркировка:
 *      <Краткое наименование>, <Маркировка>, <НТД>
 *    - Если маркировка не заполнена:
 *      - Одиночный диаметр: <Краткое наименование> <Ø1>х<S1>, <Материал>, <НТД> (напр. "Труба 530х8,0, К60, ГОСТ 180419-80")
 *      - Два диаметра: <Краткое наименование> <Ø1>х<S1>-<Ø2>х<S2>, <Материал>, <НТД> (напр. "Переход 108х6-89х4, К48, ГОСТ 19375-2015")
 * 2. Для категорий zra (ЗРА) и flange (Фланцы):
 *    - Включаются DN и PN: <Краткое наименование>[ DN <DN>][, PN <PN> МПа][, <Маркировка>][, <Материал>][, <НТД>]
 * 3. Для категорий weldolet (Штуцеры, Бобышки) и equip (Прочее):
 *    - Без DN/PN: <Краткое наименование>[ <Ø1>х<S1>][, <Маркировка>][, <Материал>][, <НТД>]
 */
export function generateLrvFullName(params: GenerateLrvFullNameParams): string {
  const shortName = (params.shortName || '').trim();
  const subcategory: MaterialMasterSubcategory = getMaterialMasterSubcategory(
    params.category || (shortName ? detectLrvElementType(shortName) : '')
  );
  const isZraOrFlange = subcategory === 'zra' || subcategory === 'flange';
  const isTubeOrSdt = subcategory === 'tube' || subcategory === 'sdt';

  // 1. Трубы и СДТ
  if (isTubeOrSdt) {
    if (params.marking && params.marking.trim()) {
      return [shortName, params.marking.trim(), params.ntd?.trim()].filter(Boolean).join(', ');
    }

    const d1Str = formatDimNum(params.diameterMm);
    const s1Str = formatDimNum(params.wallThickness);
    const d2Str = formatDimNum(params.diameterMm2);
    const s2Str = formatDimNum(params.wallThickness2);

    let dimStr = '';
    if (d1Str && s1Str && d2Str && s2Str) {
      dimStr = `${d1Str}х${s1Str}-${d2Str}х${s2Str}`;
    } else if (d1Str && s1Str) {
      dimStr = `${d1Str}х${s1Str}`;
    }

    let head = shortName;
    if (dimStr) {
      const alreadyHasDims = /\d+(?:[.,]\d+)?\s*[xх×]\s*\d+(?:[.,]\d+)?/i.test(shortName);
      if (!alreadyHasDims) {
        head = shortName ? `${shortName} ${dimStr}` : dimStr;
      }
    }

    return [head, params.material?.trim(), params.ntd?.trim()].filter(Boolean).join(', ');
  }

  // 2. ЗРА и Фланцы
  if (isZraOrFlange) {
    const rawDn = params.dn1 != null && params.dn1 !== '' ? String(params.dn1).trim() : '';
    const hasDnInShortName = /\b(?:DN|ДУ|Ду)\s*\d+/i.test(shortName);
    const dnPart = rawDn && !hasDnInShortName ? `DN ${rawDn.replace(/^DN\s*/i, '')}` : '';

    let head = '';
    if (shortName && dnPart) {
      head = `${shortName} ${dnPart}`;
    } else if (shortName) {
      head = shortName;
    } else if (dnPart) {
      head = dnPart;
    }

    const parts: string[] = [];
    if (head) {
      parts.push(head);
    }

    const hasPnInShortName = /\b(?:PN|РУ|Ру)\s*[\d.,]+/i.test(shortName);
    if (params.pnMpa != null && !hasPnInShortName) {
      let pnStr = String(params.pnMpa).trim();
      if (pnStr) {
        pnStr = pnStr.replace(/^PN\s*/i, '').replace(/\s*МПа$/i, '').trim();
        if (pnStr) {
          parts.push(`PN ${pnStr} МПа`);
        }
      }
    }

    if (params.marking && params.marking.trim()) {
      parts.push(params.marking.trim());
    }
    if (params.material && params.material.trim()) {
      parts.push(params.material.trim());
    }
    if (params.ntd && params.ntd.trim()) {
      parts.push(params.ntd.trim());
    }

    return parts.join(', ');
  }

  // 3. Штуцеры, бобышки, прочее
  const d1Str = formatDimNum(params.diameterMm);
  const s1Str = formatDimNum(params.wallThickness);
  let dimStr = '';
  if (d1Str && s1Str) {
    dimStr = `${d1Str}х${s1Str}`;
  }
  let head = shortName;
  if (dimStr && !/\d+(?:[.,]\d+)?\s*[xх×]\s*\d+(?:[.,]\d+)?/i.test(shortName)) {
    head = shortName ? `${shortName} ${dimStr}` : dimStr;
  }

  return [head, params.marking?.trim(), params.material?.trim(), params.ntd?.trim()].filter(Boolean).join(', ');
}

/**
 * Единая функция вычисления отображаемого и фильтруемого полного наименования позиции базы материалов.
 * Если fullName не сохранено или пустое, формирует полное наименование по корпоративным правилам из реквизитов позиции.
 */
export function resolveLrvFullName(item: Partial<LRVItem>): string {
  const explicit = (item.fullName || '').trim();
  if (explicit) {
    return explicit;
  }
  const generated = generateLrvFullName({
    category: item.category || (item.shortName ? detectLrvElementType(item.shortName) : undefined),
    shortName: item.shortName,
    dn1: item.dn1,
    pnMpa: item.pnMpa,
    marking: item.marking,
    material: item.material,
    ntd: item.ntd,
    diameterMm: item.diameterMm,
    wallThickness: item.wallThickness,
    diameterMm2: item.diameterMm2,
    wallThickness2: item.wallThickness2,
  }).trim();

  return generated || (item.shortName || '').trim();
}

export interface LrvSizeOption {
  key: string;
  label: string;
  diameterMm: number;
  wallThickness: number;
}

/**
 * Проверяет, используется ли позиция ЛРВ хотя бы в одном сварном стыке
 */
export function isLrvItemUsedInJoints(item: LRVItem, joints: WeldJoint[]): boolean {
  if (!item || !item.lrvCode) return false;
  return joints.some(
    (j) => j.lrv1Code === item.lrvCode || j.lrv2Code === item.lrvCode
  );
}

/**
 * Возвращает список стыков, в которых используется данная позиция ЛРВ
 */
export function getJointsUsingLrvItem(item: LRVItem, joints: WeldJoint[]): WeldJoint[] {
  if (!item || !item.lrvCode) return [];
  return joints.filter(
    (j) => j.lrv1Code === item.lrvCode || j.lrv2Code === item.lrvCode
  );
}

/**
 * Правило 1 ремонта:
 * Проверяет, запрещён ли повторный ремонт (второй ремонт шва).
 * Если стык уже подвергался ремонту (есть дата, клеймо, ТК ремонта или статус ремонта)
 * и контроль после ремонта выявил дефект — повторный ремонт запрещён, допускается только вырез катушки.
 */
export function isSecondRepairForbidden(joint: Partial<WeldJoint>): boolean {
  const hadFirstRepair = Boolean(
    joint.repairDate ||
    joint.repairTechCard ||
    joint.repairWelderStamp ||
    joint.repairAction === 'Ремонт'
  );
  if (!hadFirstRepair) return false;

  const postRepairFailed =
    joint.repairVikResult === 'Ремонт' ||
    joint.repairVikResult === 'Вырезать' ||
    joint.repairNdtResult === 'Ремонт' ||
    joint.repairNdtResult === 'Вырезать' ||
    joint.repairDupNdtResult === 'Ремонт' ||
    joint.repairDupNdtResult === 'Вырезать';

  return postRepairFailed;
}

/**
 * Получение уникальных типоразмеров (Ø и S) из каталога ЛРВ для выбранного типа элемента
 */
export function getAvailableSizesFromLrv(
  items: LRVItem[],
  elementTypeFilter: LrvElementCategory | string = 'Все типы',
  includeSuperseded: boolean = false
): LrvSizeOption[] {
  const cleanType = (elementTypeFilter || 'Все типы').trim();
  const filtered = items.filter((item) => {
    if (!includeSuperseded && (item.status === 'superseded' || item.status === 'archived')) {
      return false;
    }
    if (!cleanType || cleanType === 'Все типы' || cleanType === 'ALL') {
      return true;
    }
    const itemCategory = resolveLrvItemCategory(item);
    const targetType = cleanType === 'Кран' ? 'ЗРА' : cleanType;
    const actualType = itemCategory === 'Кран' ? 'ЗРА' : itemCategory;
    return actualType.toLowerCase() === targetType.toLowerCase();
  });

  const sizeMap = new Map<string, LrvSizeOption>();
  for (const it of filtered) {
    if (it.diameterMm && it.wallThickness) {
      const key = `${it.diameterMm}x${it.wallThickness}`;
      if (!sizeMap.has(key)) {
        sizeMap.set(key, {
          key,
          label: `Ø${it.diameterMm} × ${it.wallThickness} мм`,
          diameterMm: it.diameterMm,
          wallThickness: it.wallThickness,
        });
      }
    }
    if (it.diameterMm2) {
      const wt2 = it.wallThickness2 ?? it.wallThickness;
      const key2 = `${it.diameterMm2}x${wt2}`;
      if (!sizeMap.has(key2)) {
        sizeMap.set(key2, {
          key: key2,
          label: `Ø${it.diameterMm2} × ${wt2} мм`,
          diameterMm: it.diameterMm2,
          wallThickness: wt2,
        });
      }
    }
  }

  return Array.from(sizeMap.values()).sort((a, b) => {
    if (a.diameterMm !== b.diameterMm) return a.diameterMm - b.diameterMm;
    return a.wallThickness - b.wallThickness;
  });
}

/**
 * Комплексный поиск элемента в базе ЛРВ
 */
export function searchLrvCatalogItems(
  items: LRVItem[],
  searchQuery: string,
  elementTypeFilter: LrvElementCategory | string = 'Все типы',
  sizeFilter: string = 'all',
  includeSuperseded: boolean = false
): LRVItem[] {
  const cleanType = (elementTypeFilter || 'Все типы').trim();
  const cleanQuery = (searchQuery || '').trim().toLowerCase();
  const cleanSize = (sizeFilter || 'all').trim();

  return items.filter((item) => {
    if (!includeSuperseded && (item.status === 'superseded' || item.status === 'archived')) {
      return false;
    }
    const itemCategory = resolveLrvItemCategory(item);
    if (cleanType && cleanType !== 'Все типы' && cleanType !== 'ALL') {
      const targetType = cleanType === 'Кран' ? 'ЗРА' : cleanType;
      const actualType = itemCategory === 'Кран' ? 'ЗРА' : itemCategory;
      if (actualType.toLowerCase() !== targetType.toLowerCase()) {
        return false;
      }
    }

    if (cleanSize && cleanSize !== 'all') {
      const s1 = `${item.diameterMm}x${item.wallThickness}`;
      const s2 = item.diameterMm2
        ? `${item.diameterMm2}x${item.wallThickness2 ?? item.wallThickness}`
        : null;
      if (s1 !== cleanSize && s2 !== cleanSize) {
        return false;
      }
    }

    if (!cleanQuery) return true;

    const dn1Val = getLrvItemDn1(item);
    const dn2Val = getLrvItemDn2(item);
    const connType = resolveLrvConnectionType(item) || '';

    const searchableFields = [
      item.lrvCode,
      item.shortName,
      item.ntd,
      item.material,
      String(item.diameterMm),
      `ø${item.diameterMm}`,
      dn1Val ? `dn${dn1Val}` : '',
      dn1Val ? `dn ${dn1Val}` : '',
      item.diameterMm2 ? String(item.diameterMm2) : '',
      item.diameterMm2 ? `ø${item.diameterMm2}` : '',
      dn2Val ? `dn${dn2Val}` : '',
      dn2Val ? `dn ${dn2Val}` : '',
      `${item.diameterMm}х${item.wallThickness}`,
      `${item.diameterMm}x${item.wallThickness}`,
      itemCategory,
      connType,
    ]
      .join(' ')
      .toLowerCase();

    const tokens = cleanQuery.split(/\s+/).filter(Boolean);
    return tokens.every((tok) => searchableFields.includes(tok));
  });
}

