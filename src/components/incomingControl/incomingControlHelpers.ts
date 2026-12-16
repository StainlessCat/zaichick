import type {
  IncomingControlAct,
  IncomingControlActItem,
  IncomingControlHeaderDefaults,
  IncomingControlInspectionMode,
  ResponsiblePerson,
} from '../../types/incomingControl';
import type { FacilityObject, LRVItem } from '../../types/welding';
import { formatExpectedLrvGeometry } from '../../utils/incomingControlGeometry';
import { resolveEffectiveLrvFields } from '../../utils/materialControlLogic';

/** Format geometry string from LRV item dimensions (e.g. Ø219×18 or Ø219×18 / Ø159×12). */
export function formatLrvGeometry(
  lrv: Partial<
    Pick<
      LRVItem,
      'diameterMm' | 'wallThickness' | 'diameterMm2' | 'wallThickness2' | 'dn1' | 'dn2'
    >
  >
): string {
  const parts: string[] = [];
  if (lrv.diameterMm && lrv.diameterMm > 0) {
    parts.push(
      lrv.wallThickness && lrv.wallThickness > 0
        ? `Ø${lrv.diameterMm}×${lrv.wallThickness}`
        : `Ø${lrv.diameterMm}`
    );
  }
  if (lrv.diameterMm2 && lrv.diameterMm2 > 0) {
    parts.push(
      lrv.wallThickness2 && lrv.wallThickness2 > 0
        ? `Ø${lrv.diameterMm2}×${lrv.wallThickness2}`
        : `Ø${lrv.diameterMm2}`
    );
  }
  if (parts.length > 0) return parts.join(' / ');
  if (lrv.dn1 && lrv.dn1 > 0) {
    return lrv.dn2 && lrv.dn2 > 0 ? `DN${lrv.dn1} / DN${lrv.dn2}` : `DN${lrv.dn1}`;
  }
  return '';
}

/** Parse comma/semicolon-separated RD codes into a deduplicated list. */
export function parseActRdCodes(rdCode?: string | null): string[] {
  const raw = String(rdCode || '').trim();
  if (!raw) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[,;\n]+/)) {
    const cleaned = part.trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
  }
  return out;
}

/** Join multiple RD codes with ", " for storage and printing. */
export function joinActRdCodes(codes: string[]): string {
  return parseActRdCodes(codes.join(', ')).join(', ');
}

/** Filter facility LRV catalog items by selected RD code(s) (returns all items if rdCode is empty). */
export function filterLrvItemsByRdCode(
  items: LRVItem[],
  rdCode?: string | null
): LRVItem[] {
  const codes = parseActRdCodes(rdCode).map((c) => c.toLowerCase());
  if (codes.length === 0) return items;
  const codeSet = new Set(codes);
  return items.filter((item) =>
    codeSet.has((item.rdCode || '').trim().toLowerCase())
  );
}

/**
 * Determine whether the currently selected LRV item remains valid after changing/clearing rdCode.
 * When rdCode is cleared, or the selected LRV belongs to a different rdCode, returns `shouldClear: true`.
 */
export function resolveLrvValidityForRdChange(params: {
  nextRdCode: string;
  currentLrvCode: string;
  currentLrvItemId: string | null;
  facilityLrvItems: LRVItem[];
}): { shouldClear: boolean; matchedValidItem: LRVItem | null } {
  const { nextRdCode, currentLrvCode, currentLrvItemId, facilityLrvItems } = params;
  const cleanRd = nextRdCode.trim().toLowerCase();
  const cleanLrv = currentLrvCode.trim().toLowerCase();

  if (!cleanLrv && !currentLrvItemId) {
    return { shouldClear: false, matchedValidItem: null };
  }

  if (!cleanRd) {
    return { shouldClear: true, matchedValidItem: null };
  }

  const scoped = filterLrvItemsByRdCode(facilityLrvItems, cleanRd);
  const byId = currentLrvItemId
    ? scoped.find((it) => it.id === currentLrvItemId) || null
    : null;
  if (byId) {
    return { shouldClear: false, matchedValidItem: byId };
  }

  const byCode = cleanLrv
    ? scoped.find((it) => it.lrvCode.trim().toLowerCase() === cleanLrv) || null
    : null;
  if (byCode) {
    return { shouldClear: false, matchedValidItem: byCode };
  }

  return { shouldClear: true, matchedValidItem: null };
}

/** Format human-readable diameter label for LRV suggestion items. */
export function formatLrvDiameterLabel(item: LRVItem): string {
  const { effective } = resolveEffectiveLrvFields(item);
  if (effective.diameterMm > 0) {
    if (item.diameterMm2 && item.diameterMm2 > 0) {
      return `Ø ${effective.diameterMm} / ${item.diameterMm2} мм`;
    }
    return `Ø ${effective.diameterMm} мм`;
  }
  if (item.dn1 && item.dn1 > 0) {
    if (item.dn2 && item.dn2 > 0) {
      return `DN ${item.dn1} / ${item.dn2}`;
    }
    return `DN ${item.dn1}`;
  }
  return '';
}

export interface LrvSuggestionDisplay {
  id: string;
  lrvCode: string;
  name: string;
  geometry: string;
  diameterLabel: string;
  material: string;
  searchHaystack: string;
}

/** Build display fields for LRV code autocomplete options without exposing rdCode. */
export function formatLrvSuggestionDisplay(item: LRVItem): LrvSuggestionDisplay {
  const { effective } = resolveEffectiveLrvFields(item);
  const name = (effective.fullName || effective.shortName || '').trim();
  const geometry = formatExpectedLrvGeometry(item);
  const diameterLabel = formatLrvDiameterLabel(item);
  const material = (effective.material || '').trim();

  return {
    id: item.id,
    lrvCode: item.lrvCode,
    name,
    geometry,
    diameterLabel,
    material,
    searchHaystack: [item.lrvCode, name, geometry, diameterLabel, material]
      .filter(Boolean)
      .join(' ')
      .toLowerCase(),
  };
}

export interface ResponsibleAutocompletePerson {
  key: string;
  organization: string;
  position: string;
  fullName: string;
  roleLabel?: string;
  sourceLabel?: string;
}

export interface ResponsibleAutocompleteSources {
  people: ResponsibleAutocompletePerson[];
  organizations: string[];
  positions: string[];
}

/**
 * Aggregate unique responsible people, organizations, and positions for act commission autocomplete
 * from the facility catalog, historical acts, header defaults, and facility passport organizations.
 */
export function buildResponsibleAutocompleteSources(params: {
  responsiblePersons: ResponsiblePerson[];
  acts?: IncomingControlAct[];
  activeFacility?: FacilityObject | null;
  headerDefaults?: IncomingControlHeaderDefaults;
}): ResponsibleAutocompleteSources {
  const { responsiblePersons, acts = [], activeFacility, headerDefaults } = params;
  const peopleMap = new Map<string, ResponsibleAutocompletePerson>();
  const orgSet = new Set<string>();
  const posSet = new Set<string>();

  const registerPerson = (
    raw: Omit<ResponsibleAutocompletePerson, 'key'>
  ) => {
    const organization = (raw.organization || '').trim();
    const position = (raw.position || '').trim();
    const fullName = (raw.fullName || '').trim();
    const roleLabel = (raw.roleLabel || '').trim() || undefined;

    if (organization) orgSet.add(organization);
    if (position) posSet.add(position);
    if (!fullName && !position && !organization) return;
    if (!fullName) return;

    const dedupKey = [
      fullName.toLowerCase(),
      position.toLowerCase(),
      organization.toLowerCase(),
    ].join('|');

    const existing = peopleMap.get(dedupKey);
    if (!existing) {
      peopleMap.set(dedupKey, {
        key: dedupKey,
        organization,
        position,
        fullName,
        roleLabel,
        sourceLabel: raw.sourceLabel,
      });
    } else if (!existing.roleLabel && roleLabel) {
      peopleMap.set(dedupKey, { ...existing, roleLabel });
    }
  };

  for (const person of responsiblePersons) {
    registerPerson({
      organization: person.organization,
      position: person.position,
      fullName: person.fullName,
      roleLabel: person.roleLabel,
      sourceLabel: 'Каталог',
    });
  }

  if (activeFacility?.organizations) {
    const orgRoles: Array<{
      key: keyof NonNullable<FacilityObject['organizations']>;
      roleLabel: string;
    }> = [
      { key: 'contractor', roleLabel: 'Представитель субподрядчика' },
      { key: 'customer', roleLabel: 'Застройщик / тех. заказчик' },
      { key: 'customerSk', roleLabel: 'СК застройщика / тех. заказчика' },
      { key: 'designer', roleLabel: '' },
    ];
    for (const { key, roleLabel } of orgRoles) {
      const card = activeFacility.organizations[key];
      if (!card) continue;
      const orgName = (card.shortName || card.fullName || '').trim();
      if (orgName) orgSet.add(orgName);
      if (card.representativeName?.trim()) {
        registerPerson({
          organization: orgName,
          position: card.representativePosition || '',
          fullName: card.representativeName,
          roleLabel,
          sourceLabel: 'Паспорт объекта',
        });
      }
      if (card.directorName?.trim()) {
        registerPerson({
          organization: orgName,
          position: card.directorPosition || '',
          fullName: card.directorName,
          roleLabel,
          sourceLabel: 'Паспорт объекта',
        });
      }
    }
  }

  if (headerDefaults?.orgTrust?.trim()) orgSet.add(headerDefaults.orgTrust.trim());
  if (headerDefaults?.orgSmu?.trim()) orgSet.add(headerDefaults.orgSmu.trim());

  const facilityActs = activeFacility?.id
    ? acts.filter((a) => a.facilityId === activeFacility.id)
    : acts;
  for (const act of facilityActs) {
    for (const m of act.commissionMembers || []) {
      registerPerson({
        organization: m.organization,
        position: m.position,
        fullName: m.fullName,
        roleLabel: m.roleLabel,
        sourceLabel: 'Из актов',
      });
    }
  }

  return {
    people: Array.from(peopleMap.values()),
    organizations: Array.from(orgSet).sort((a, b) => a.localeCompare(b, 'ru')),
    positions: Array.from(posSet).sort((a, b) => a.localeCompare(b, 'ru')),
  };
}

/** Return Russian labels of missing required fields on an Incoming Control act. */
export function getIncomingControlActMissingFields(act: IncomingControlAct): string[] {
  const missing: string[] = [];
  const items = act.items || [];

  if (!act.actNumber?.trim()) missing.push('Номер акта');
  if (!act.actDate?.trim()) missing.push('Дата акта');
  if (!act.inspectionType?.trim()) missing.push('Осмотр');

  const hasRd = Boolean(
    act.rdCode?.trim() || items.some((it) => Boolean(it.rdCode?.trim()))
  );
  if (!hasRd) missing.push('Шифр РД');

  if (items.length === 0) {
    missing.push('Позиции и сертификаты');
  } else {
    if (items.some((it) => !it.lrvCode?.trim())) missing.push('Код ЛРВ');
    if (items.some((it) => !it.productName?.trim())) missing.push('Наименование материала');
    if (
      items.some(
        (it) => !Number.isFinite(Number(it.quantity)) || Number(it.quantity) <= 0
      )
    ) {
      missing.push('Количество');
    }
    if (items.some((it) => !it.unit?.trim())) missing.push('Ед. изм.');
    if (items.some((it) => !it.certificateNumber?.trim())) {
      missing.push('№ документа качества');
    }
  }

  const hasResponsibleMember = (act.commissionMembers || []).some(
    (m) => Boolean(m.fullName?.trim()) && Boolean(m.organization?.trim())
  );
  if (!hasResponsibleMember) missing.push('Ответственные лица');

  return missing;
}

export function isIncomingControlActIncomplete(act: IncomingControlAct): boolean {
  return getIncomingControlActMissingFields(act).length > 0;
}

/** Coerce legacy or arbitrary inspectionType values into the 2 allowed v2 choices. */
export function normalizeInspectionMode(raw?: string | null): IncomingControlInspectionMode {
  return raw === 'Выборочный' ? 'Выборочный' : 'Сплошной';
}

/** Combine primary and optional second manufacturing NTD into display string. */
export function formatCombinedNtd(item: Pick<IncomingControlActItem, 'manufacturingNtd' | 'manufacturingNtd2'>): string {
  return [item.manufacturingNtd, item.manufacturingNtd2]
    .map((v) => (v || '').trim())
    .filter(Boolean)
    .join('; ');
}

/** Format bundle/batch label for tables & print. */
export function formatBatchAndBundle(
  item: Pick<IncomingControlActItem, 'batchNumber' | 'bundleNumber'>
): string {
  return [item.batchNumber, item.bundleNumber]
    .map((v) => (v || '').trim())
    .filter(Boolean)
    .join(' / ');
}

/** Convert ISO date YYYY-MM-DD to Russian DD.MM.YYYY. */
export function formatDateRu(iso?: string): string {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  if (!y || !m || !d) return iso;
  return `${d}.${m}.${y}`;
}

const MAX_SERIAL_RANGE_EXPANSION = 1000;

function formatExpandedSerialNumber(
  prefix: string,
  num: number,
  startStr: string,
  endStr: string
): string {
  const shouldPad =
    startStr.length === endStr.length && startStr.startsWith('0');
  const numStr = shouldPad
    ? String(num).padStart(startStr.length, '0')
    : String(num);
  return `${prefix}${numStr}`;
}

/**
 * Разбирает список заводских номеров с поддержкой диапазонов через дефис
 * (напр., "101-105", "01-05", "КП-01-КП-05", "А10-А14", "Т-10-15").
 * Одиночные заводские номера труб с дефисом (напр., "35-10168") сохраняются целиком.
 */
export function parseSerialNumbersWithRanges(rawText: string): string[] {
  const tokens = (rawText || '')
    .split(/[,;\n]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const result: string[] = [];

  for (const token of tokens) {
    // 1. Чистый числовой диапазон: "101-105" или "01 - 05"
    const pureMatch = token.match(/^(\d+)\s*-\s*(\d+)$/);
    if (pureMatch) {
      const start = parseInt(pureMatch[1], 10);
      const end = parseInt(pureMatch[2], 10);
      if (
        !Number.isNaN(start) &&
        !Number.isNaN(end) &&
        end >= start &&
        end - start <= MAX_SERIAL_RANGE_EXPANSION
      ) {
        for (let n = start; n <= end; n += 1) {
          result.push(
            formatExpandedSerialNumber('', n, pureMatch[1], pureMatch[2])
          );
        }
        continue;
      }
      result.push(token);
      continue;
    }

    // 2. Диапазон с одинаковым префиксом с обеих сторон: "КП-01 - КП-05", "А10-А14"
    const dualPrefixMatch = token.match(
      /^([^\d\s]+?)\s*(\d+)\s*-\s*([^\d\s]+?)\s*(\d+)$/
    );
    if (
      dualPrefixMatch &&
      dualPrefixMatch[1] === dualPrefixMatch[3]
    ) {
      const prefix = dualPrefixMatch[1];
      const start = parseInt(dualPrefixMatch[2], 10);
      const end = parseInt(dualPrefixMatch[4], 10);
      if (
        !Number.isNaN(start) &&
        !Number.isNaN(end) &&
        end >= start &&
        end - start <= MAX_SERIAL_RANGE_EXPANSION
      ) {
        for (let n = start; n <= end; n += 1) {
          result.push(
            formatExpandedSerialNumber(
              prefix,
              n,
              dualPrefixMatch[2],
              dualPrefixMatch[4]
            )
          );
        }
        continue;
      }
    }

    // 3. Диапазон с общим буквенным/символьным префиксом в начале: "Т-01-05" или "№1-10"
    const shortPrefixMatch = token.match(
      /^([A-Za-zА-Яа-яЁё№.#/_-]+?)(\d+)\s*-\s*(\d+)$/
    );
    if (shortPrefixMatch) {
      const prefix = shortPrefixMatch[1];
      const start = parseInt(shortPrefixMatch[2], 10);
      const end = parseInt(shortPrefixMatch[3], 10);
      if (
        !Number.isNaN(start) &&
        !Number.isNaN(end) &&
        end >= start &&
        end - start <= 500
      ) {
        for (let n = start; n <= end; n += 1) {
          result.push(
            formatExpandedSerialNumber(
              prefix,
              n,
              shortPrefixMatch[2],
              shortPrefixMatch[3]
            )
          );
        }
        continue;
      }
    }

    result.push(token);
  }

  return result;
}

export interface PieceSerialValidationItem {
  unit: string;
  quantity: string | number;
  serialNumbersText: string;
}

export interface PieceSerialValidationSummary {
  hasPieceItems: boolean;
  totalPieceQty: number;
  totalPieceSerials: number;
  hasCountMismatch: boolean;
}

export function validatePieceSerialNumbersSummary(
  items: PieceSerialValidationItem[]
): PieceSerialValidationSummary {
  let hasPieceItems = false;
  let totalPieceQty = 0;
  let totalPieceSerials = 0;

  for (const item of items) {
    if (item.unit !== 'шт') continue;
    hasPieceItems = true;
    const qty =
      typeof item.quantity === 'number'
        ? item.quantity
        : parseFloat(String(item.quantity || '').replace(',', '.'));
    if (Number.isFinite(qty) && qty > 0) {
      totalPieceQty += qty;
    }
    totalPieceSerials += parseSerialNumbersWithRanges(item.serialNumbersText).length;
  }

  const hasCountMismatch =
    hasPieceItems &&
    totalPieceQty > 0 &&
    Math.abs(totalPieceSerials - totalPieceQty) > 1e-6;

  return {
    hasPieceItems,
    totalPieceQty,
    totalPieceSerials,
    hasCountMismatch,
  };
}

