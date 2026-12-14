import {
  NaksMaterialScope,
  NaksOpoGroupScope,
  WelderNaksCert,
  WelderProfile,
  WeldingType,
} from '../../types/welding';
import { formatDateDDMMYY, normalizeDateToISO } from '../dates';
export * from '../naksOpoCatalog';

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
