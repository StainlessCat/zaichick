import type {
  CommissionMember,
  IncomingControlActItem,
} from '../../../types/incomingControl';
import {
  formatBatchAndBundle,
  formatCombinedNtd,
} from '../incomingControlHelpers';

const NON_SENTENCE_END_ABBR = new Set([
  'г',
  'ул',
  'пер',
  'пр',
  'бул',
  'ш',
  'д',
  'к',
  'стр',
  'лит',
  'кв',
  'оф',
  'пос',
  'с',
  'п',
  'ст',
  'обл',
  'р-н',
  'им',
  'см',
  'т',
  'др',
  'зав',
  'рис',
  'табл',
  'пп',
  'ч',
  'разд',
  'гл',
  'арт',
  'ед',
  'тыс',
  'млн',
  'млрд',
  'мкр',
  'наб',
  'пл',
  'тер',
  'снт',
  'днп',
  'вл',
  'эт',
  'пом',
  'ком',
]);

const SHORT_RU_PREPOSITIONS = new Set([
  'в',
  'во',
  'на',
  'по',
  'от',
  'до',
  'за',
  'из',
  'изо',
  'к',
  'ко',
  'о',
  'об',
  'обо',
  'с',
  'со',
  'у',
  'и',
  'а',
  'но',
  'да',
  'не',
  'ни',
  'же',
  'ли',
  'бы',
  'для',
  'при',
  'под',
  'над',
  'без',
  'про',
  'или',
]);

const NUMBER_UNIT_RE =
  /(\d(?:[\d.,/-]*\d)?)[ \t]+(шт\.?|пог\.[ \t]*м|м²|м³|м2|м3|мм|см|дм|км|мкм|м|т|кг|г\.?|мг|ц|л|ед\.?|компл\.?|упак\.?|рул\.?|пар|га|МВт|кВт|ГВт|Вт|МВА|кВА|кВ|В|кА|А|МГц|Гц|МПа|кПа|ГПа|Па|бар|атм|°[CС]|об\/мин|м³\/ч|м3\/ч|л\/с|т\/ч|мин|сут|ч|град\.?|%|тыс\.?|млн|млрд)(?![А-Яа-яЁёA-Za-z0-9_])/gu;

export function formatNoValue(value?: string | null): string {
  const raw = (value || '').trim();
  if (!raw) return '';
  const cleaned = raw.replace(/^№[ \t\u00A0]*/u, '').trim();
  return cleaned ? `№\u00A0${cleaned}` : '';
}

export function normalizeNoSignSpaces(text?: string | null): string {
  if (!text) return '';
  return text.replace(/№[ \t\u00A0]*/gu, '№\u00A0');
}

export function cleanPunctuationEdges(text?: string | null): string {
  if (!text) return '';
  return text
    .trim()
    .replace(/,[ \t\u00A0]*,+/gu, ', ')
    .replace(/;[ \t\u00A0]*;+/gu, '; ')
    .replace(/^[,;\s\u00A0]+|[,;\s\u00A0]+$/gu, '')
    .trim();
}

export function cleanCommaFragments(parts: Array<string | null | undefined>): string {
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const raw of parts) {
    const part = cleanPunctuationEdges(raw);
    if (!part) continue;
    const key = part.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(part);
  }
  return cleaned.join(', ');
}

function normalizeForContainment(text: string): string {
  return text
    .toLowerCase()
    .replace(/[«»"„“”']/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Склеивает наименование проекта и объекта без дублирования, если объект уже
 * содержит наименование проекта (или наоборот).
 */
export function buildDeduplicatedConstructionLine(
  project?: string | null,
  objectName?: string | null
): string {
  const proj = cleanPunctuationEdges(project);
  const obj = cleanPunctuationEdges(objectName);
  if (!proj) return obj;
  if (!obj) return proj;
  const normProj = normalizeForContainment(proj);
  const normObj = normalizeForContainment(obj);
  if (normObj.includes(normProj)) return obj;
  if (normProj.includes(normObj)) return proj;
  return cleanCommaFragments([proj, obj]);
}

const DEFAULT_LEGACY_CONCLUSIONS = new Set([
  'предъявленные материально-технические ресурсы и оборудование соответствуют требованиям проектной и нормативной документации, допускаются к применению',
  'предъявленные материалы и изделия соответствуют требованиям проектной и нормативной документации, допускаются в монтаж',
]);

export function isDefaultLegacyConclusion(text?: string | null): boolean {
  const clean = cleanPunctuationEdges(text)
    .replace(/[.!?]+$/u, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  if (!clean) return false;
  return DEFAULT_LEGACY_CONCLUSIONS.has(clean);
}

export function preventSingleWordAfterSentence(text?: string | null): string {
  if (!text) return '';
  const normalized = normalizeNoSignSpaces(text);
  return normalized.replace(
    /(^|[ \t\u00A0\n])([^ \t\u00A0\n.]{2,})\.[ \t]+([^ \t\n]+)[ \t]+(?=[^ \t\n]+)/gu,
    (full, lead: string, prevWord: string, nextFirstWord: string) => {
      const cleanPrev = prevWord.replace(/^["'«(]+|["'»)]+$/g, '').toLowerCase();
      if (NON_SENTENCE_END_ABBR.has(cleanPrev)) {
        return full;
      }
      return `${lead}${prevWord}. ${nextFirstWord}\u00A0`;
    }
  );
}

export function applyForm21Typography(text?: string | null): string {
  if (!text) return '';
  let out = normalizeNoSignSpaces(text)
    .replace(/,[ \t\u00A0]*,+/gu, ', ')
    .replace(/;[ \t\u00A0]*;+/gu, '; ')
    .replace(/[;,][ \t\u00A0]+(?=[—–-](?:[ \t\u00A0]|$))/gu, ' ');

  // Bind numbered sentence starts like "1. Осмотром" -> "1.\u00A0Осмотром"
  out = out.replace(/(^|\n)(\d+\.)[ \t]+(?=\S)/gu, '$1$2\u00A0');

  // Bind first two words after sentence-ending period (and first 3 if first is a short preposition)
  out = preventSingleWordAfterSentence(out);
  out = out.replace(
    /\. ([А-Яа-яЁё]{1,3})\u00A0([^ \t\u00A0\n]+)[ \t]+(?=[^ \t\u00A0\n]+)/gu,
    (full, first: string, second: string) =>
      SHORT_RU_PREPOSITIONS.has(first.toLowerCase())
        ? `. ${first}\u00A0${second}\u00A0`
        : full
  );

  // Bind numbers and units of measurement (152 шт, 16 МВт, 2026 г.)
  out = out.replace(NUMBER_UNIT_RE, (_full, num: string, unit: string) => {
    const normUnit = unit.replace(/^пог\.[ \t]*м$/u, 'пог.\u00A0м');
    return `${num}\u00A0${normUnit}`;
  });

  // Two passes to bind consecutive short Russian prepositions/conjunctions (e.g. "и в полном")
  const bindPrepositions = (src: string) =>
    src.replace(
      /(^|[\s\u00A0(«"'])([А-Яа-яЁё]{1,3})[ \t]+(?=[А-Яа-яЁёA-Za-z0-9«"(№])/gu,
      (full, lead: string, word: string) =>
        SHORT_RU_PREPOSITIONS.has(word.toLowerCase())
          ? `${lead}${word}\u00A0`
          : full
    );
  out = bindPrepositions(bindPrepositions(out));

  return out;
}

export function formatSignatoryOrgPosition(member: CommissionMember | null): string {
  if (!member) return '\u00A0';
  const org = cleanPunctuationEdges(member.organization);
  const pos = cleanPunctuationEdges(member.position);
  if (org && pos) return applyForm21Typography(`${org}, ${pos}`);
  if (org) return applyForm21Typography(`${org} —`);
  if (pos) return applyForm21Typography(`—, ${pos}`);
  return '—';
}

export interface Sp392SignatorySlot {
  roleKey: 'subcontractor' | 'contractor_sk' | 'developer_sk' | 'developer';
  roleTitle: string;
  member: CommissionMember | null;
}

export function formatFioNonBreaking(fullName?: string | null): string {
  const clean = cleanPunctuationEdges(fullName);
  if (!clean) return '';
  // Replace spaces between surname and initials (e.g. "Данилов И.С." -> "Данилов\u00A0И.С.")
  return clean.replace(/[ \t]+/g, '\u00A0');
}

export function formatSp392PreambleMember(member: CommissionMember | null): string {
  if (!member) return '';
  return applyForm21Typography(
    cleanCommaFragments([member.position, member.organization, member.fullName])
  );
}

export function formatSp392SignatureMember(member: CommissionMember | null): string {
  if (!member) return '';
  const org = cleanPunctuationEdges(member.organization);
  const fio = formatFioNonBreaking(member.fullName);
  return [org, fio].filter(Boolean).join('\n');
}

export const SP_392_STANDARD_ROLES: ReadonlyArray<{
  roleKey: Sp392SignatorySlot['roleKey'];
  preambleLabel: string;
  roleTitle: string;
}> = [
  {
    roleKey: 'subcontractor',
    preambleLabel: 'субподрядной организации',
    roleTitle: 'Представитель субподрядной строительной организации',
  },
  {
    roleKey: 'contractor_sk',
    preambleLabel: 'строительного контроля подрядчика',
    roleTitle: 'Представитель службы строительного контроля подрядчика',
  },
  {
    roleKey: 'developer_sk',
    preambleLabel: 'строительного контроля застройщика или технического заказчика',
    roleTitle: 'Представитель службы строительного контроля застройщика или технического заказчика',
  },
  {
    roleKey: 'developer',
    preambleLabel: 'застройщика или технического заказчика',
    roleTitle: 'Представитель застройщика или технического заказчика',
  },
];

export interface Sp392CommissionEntry {
  key: string;
  preambleRoleLabel: string;
  signatureRoleTitle: string;
  member: CommissionMember | null;
}

const SP_392_PRESET_ROLE_LABELS = new Set([
  'представитель субподрядчика',
  'субподрядной организации',
  'представитель субподрядной строительной организации',
  'ск подрядчика',
  'строительного контроля подрядчика',
  'представитель службы строительного контроля подрядчика',
  'ск застройщика / тех. заказчика',
  'ск застройщика / тех. заказчик',
  'строительного контроля застройщика или технического заказчика',
  'представитель службы строительного контроля застройщика или технического заказчика',
  'застройщик / тех. заказчик',
  'застройщика или технического заказчика',
  'представитель застройщика или технического заказчика',
]);

function formatCustomSp392Roles(rawLabel: string): {
  preambleRoleLabel: string;
  signatureRoleTitle: string;
} {
  const clean = cleanPunctuationEdges(rawLabel);
  if (!clean) {
    return {
      preambleRoleLabel: 'представителя комиссии',
      signatureRoleTitle: 'Представитель комиссии',
    };
  }
  const lower = clean.toLowerCase();
  if (lower.startsWith('представитель ')) {
    const stripped = clean.slice('представитель '.length).trim();
    return {
      preambleRoleLabel: stripped || clean,
      signatureRoleTitle: clean,
    };
  }
  return {
    preambleRoleLabel: clean,
    signatureRoleTitle: `Представитель ${clean.charAt(0).toLowerCase()}${clean.slice(1)}`,
  };
}

export function formatDatePartsSp392(iso?: string): {
  day: string;
  month: string;
  year2: string;
} {
  if (!iso) return { day: '', month: '', year2: '' };
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return { day: '', month: '', year2: '' };
  const months = [
    'января',
    'февраля',
    'марта',
    'апреля',
    'мая',
    'июня',
    'июля',
    'августа',
    'сентября',
    'октября',
    'ноября',
    'декабря',
  ];
  const monthIdx = Math.max(0, Math.min(11, parseInt(m[2], 10) - 1));
  return {
    day: m[3],
    month: months[monthIdx],
    year2: m[1].slice(-2),
  };
}

export function formatDateLongRu(iso?: string): string {
  if (!iso) return '«___» ____________ 20__ г.';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso;
  const months = [
    'января',
    'февраля',
    'марта',
    'апреля',
    'мая',
    'июня',
    'июля',
    'августа',
    'сентября',
    'октября',
    'ноября',
    'декабря',
  ];
  const monthIdx = Math.max(0, Math.min(11, parseInt(m[2], 10) - 1));
  return `«${m[3]}» ${months[monthIdx]} ${m[1]} г.`;
}

export function formatDateLongRuPlain(iso?: string): string {
  if (!iso) return '____ ____________ 20__ г.';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso;
  const months = [
    'января',
    'февраля',
    'марта',
    'апреля',
    'мая',
    'июня',
    'июля',
    'августа',
    'сентября',
    'октября',
    'ноября',
    'декабря',
  ];
  const monthIdx = Math.max(0, Math.min(11, parseInt(m[2], 10) - 1));
  return `${parseInt(m[3], 10)} ${months[monthIdx]} ${m[1]} г.`;
}

export function formatDateShortRu(iso?: string): string {
  if (!iso) return '';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso;
  return `${m[3]}.${m[2]}.${m[1]}`;
}

export interface Vsn012SignatorySlot {
  roleKey: 'builder' | 'quality_control' | 'customer';
  roleTitleInline: string;
  roleTitleSignature: string;
  member: CommissionMember | null;
}

export const VSN_012_STANDARD_ROLES: ReadonlyArray<{
  roleKey: Vsn012SignatorySlot['roleKey'];
  roleTitleInline: string;
  roleTitleSignature: string;
}> = [
  {
    roleKey: 'builder',
    roleTitleInline: 'строительной организации',
    roleTitleSignature: 'Представитель\nстроительной организации',
  },
  {
    roleKey: 'quality_control',
    roleTitleInline: 'службы контроля качества',
    roleTitleSignature: 'Представитель службы\nконтроля качества',
  },
  {
    roleKey: 'customer',
    roleTitleInline: 'заказчика',
    roleTitleSignature: 'Представитель\nзаказчика',
  },
];

function resolveRoleKeyByLabel(
  roleLabel?: string
): Sp392SignatorySlot['roleKey'] | null {
  const s = (roleLabel || '').trim().toLowerCase();
  if (!s) return null;
  if (s.includes('субподряд')) return 'subcontractor';
  if (
    (s.includes('ск') || s.includes('строительн') || s.includes('контрол')) &&
    (s.includes('застрой') || s.includes('заказчик'))
  ) {
    return 'developer_sk';
  }
  if (
    (s.includes('ск') || s.includes('строительн') || s.includes('контрол')) &&
    s.includes('подряд')
  ) {
    return 'contractor_sk';
  }
  if (s.includes('застрой') || s.includes('заказчик')) {
    return 'developer';
  }
  return null;
}

function inferRoleKeyFromMember(
  member: CommissionMember
): Sp392SignatorySlot['roleKey'] {
  const combined = `${member.position || ''} ${member.organization || ''}`.toLowerCase();
  const hasControl =
    combined.includes('строительн') ||
    combined.includes('контрол') ||
    /(^|\s)ск(\s|$)/.test(combined) ||
    combined.includes('технадзор');
  const hasDeveloper =
    combined.includes('застрой') ||
    combined.includes('заказчик') ||
    combined.includes('технадзор');

  if (hasControl && hasDeveloper) return 'developer_sk';
  if (hasControl) return 'contractor_sk';
  if (hasDeveloper) return 'developer';
  return 'subcontractor';
}

export function mapCommissionToSp392Slots(
  members: CommissionMember[] = []
): Sp392SignatorySlot[] {
  const slots: Record<Sp392SignatorySlot['roleKey'], CommissionMember | null> = {
    subcontractor: null,
    contractor_sk: null,
    developer_sk: null,
    developer: null,
  };

  const unassigned: CommissionMember[] = [];

  // Pass 1: explicit roleLabel
  for (const m of members) {
    const explicitKey = resolveRoleKeyByLabel(m.roleLabel);
    if (explicitKey && !slots[explicitKey]) {
      slots[explicitKey] = m;
    } else if (!explicitKey) {
      unassigned.push(m);
    }
  }

  // Pass 2: infer from position / organization
  const stillLeft: CommissionMember[] = [];
  for (const m of unassigned) {
    const inferred = inferRoleKeyFromMember(m);
    if (!slots[inferred]) {
      slots[inferred] = m;
    } else {
      stillLeft.push(m);
    }
  }

  // Pass 3: place remaining unlabeled members into any remaining empty slots
  const roleOrder: Sp392SignatorySlot['roleKey'][] = [
    'subcontractor',
    'contractor_sk',
    'developer_sk',
    'developer',
  ];
  for (const m of stillLeft) {
    const emptyKey = roleOrder.find((k) => !slots[k]);
    if (emptyKey) {
      slots[emptyKey] = m;
    }
  }

  return SP_392_STANDARD_ROLES.map((r) => ({
    roleKey: r.roleKey,
    roleTitle: r.roleTitle,
    member: slots[r.roleKey],
  }));
}

/**
 * Формирует список участников комиссии для Формы № 2.1 (преамбула + блок подписей)
 * с поддержкой 4 регламентных ролей СП 392, ручного переименования ролей и добавления
 * дополнительных участников (5-й и далее).
 */
export function buildSp392CommissionEntries(
  members: CommissionMember[] = []
): Sp392CommissionEntry[] {
  const entries: Sp392CommissionEntry[] = SP_392_STANDARD_ROLES.map((r) => ({
    key: r.roleKey,
    preambleRoleLabel: r.preambleLabel,
    signatureRoleTitle: r.roleTitle,
    member: null,
  }));

  if (members.length === 0) return entries;

  const entryByKey = new Map(entries.map((e) => [e.key, e]));
  const customOrExtra: Array<{ member: CommissionMember; isCustomLabel: boolean }> = [];

  // Шаг 1: участники со стандартными пресетными ролями
  for (const m of members) {
    const rawLabel = cleanPunctuationEdges(m.roleLabel);
    const normLabel = rawLabel.toLowerCase();
    const isPreset = !rawLabel || SP_392_PRESET_ROLE_LABELS.has(normLabel);
    if (rawLabel && isPreset) {
      const explicitKey = resolveRoleKeyByLabel(rawLabel);
      const slot = explicitKey ? entryByKey.get(explicitKey) : undefined;
      if (slot && !slot.member) {
        slot.member = m;
        continue;
      }
    }
    customOrExtra.push({ member: m, isCustomLabel: Boolean(rawLabel) && !isPreset });
  }

  // Шаг 2: участники без подписи роли (автоопределение по должности/организации)
  const stillLeft: Array<{ member: CommissionMember; isCustomLabel: boolean }> = [];
  for (const item of customOrExtra) {
    if (!item.isCustomLabel) {
      const inferred = inferRoleKeyFromMember(item.member);
      const slot = entryByKey.get(inferred);
      if (slot && !slot.member) {
        slot.member = item.member;
        continue;
      }
    }
    stillLeft.push(item);
  }

  // Шаг 3: переименованные роли (замещают первый пустой стандартный слот) и 5+ дополнительные участники
  let extraIdx = 0;
  for (const item of stillLeft) {
    const rawLabel = cleanPunctuationEdges(item.member.roleLabel);
    const customRoles = item.isCustomLabel ? formatCustomSp392Roles(rawLabel) : null;
    const emptySlot = entries.find((e) => !e.member);

    if (emptySlot) {
      emptySlot.member = item.member;
      if (customRoles) {
        emptySlot.preambleRoleLabel = customRoles.preambleRoleLabel;
        emptySlot.signatureRoleTitle = customRoles.signatureRoleTitle;
      }
    } else {
      extraIdx += 1;
      const roles = customRoles || formatCustomSp392Roles(rawLabel || formatVsn012ExtraRoleTitle(item.member));
      entries.push({
        key: `extra-${extraIdx}`,
        preambleRoleLabel: roles.preambleRoleLabel,
        signatureRoleTitle: roles.signatureRoleTitle,
        member: item.member,
      });
    }
  }

  return entries;
}

export function summarizeActQuantities(items: IncomingControlActItem[]): string {
  if (!items || items.length === 0) return '—';
  const totalsByUnit = new Map<string, number>();
  const secondaryNotes: string[] = [];

  for (const item of items) {
    const unit = item.unit || 'шт';
    totalsByUnit.set(unit, (totalsByUnit.get(unit) || 0) + Number(item.quantity || 0));
    if (item.secondaryQtyNote?.trim()) {
      secondaryNotes.push(item.secondaryQtyNote.trim());
    }
  }

  const primary = Array.from(totalsByUnit.entries())
    .map(([unit, qty]) => `${Number(qty.toFixed(4))} ${unit}`)
    .join(', ');

  if (secondaryNotes.length > 0) {
    return `${primary} (${Array.from(new Set(secondaryNotes)).join('; ')})`;
  }
  return primary;
}

export function collectUniqueNtdList(items: IncomingControlActItem[]): string {
  const list = new Set<string>();
  for (const item of items) {
    const combined = formatCombinedNtd(item);
    if (combined) list.add(combined);
  }
  return Array.from(list).join('; ');
}

export function formatItemIdentParts(item: IncomingControlActItem): string {
  const parts: string[] = [];
  if (item.serialNumbers && item.serialNumbers.length > 0) {
    parts.push(`Зав.\u00A0№\u00A0${item.serialNumbers.join(', ')}`);
  }
  const batchLabel = formatBatchAndBundle(item);
  if (batchLabel) parts.push(`партия/пакет ${batchLabel}`);
  if (item.heatNumber?.trim()) parts.push(`плавка ${item.heatNumber.trim()}`);
  return parts.join('; ');
}

/**
 * Форматирует позиции для п. 1 («наименование, заводской номер»), группируя
 * одинаковые наименования так, чтобы наименование выводилось только один раз в начале группы.
 */
export function formatForm21ItemsWithSerials(items: IncomingControlActItem[] = []): string {
  const groups = new Map<string, { displayName: string; idents: string[] }>();

  for (const item of items) {
    const name = cleanPunctuationEdges(item.productName);
    const ident = formatItemIdentParts(item);
    if (!name && !ident) continue;

    const groupKey = name.toLowerCase();
    const existing = groups.get(groupKey);
    if (existing) {
      if (ident) existing.idents.push(ident);
    } else {
      groups.set(groupKey, {
        displayName: name,
        idents: ident ? [ident] : [],
      });
    }
  }

  return Array.from(groups.values())
    .map(({ displayName, idents }) => {
      if (displayName && idents.length > 0) {
        return `${displayName}, ${idents.join('; ')}`;
      }
      return displayName || idents.join('; ');
    })
    .filter(Boolean)
    .join('; ');
}

export interface Vsn012CommissionMapping {
  slots: Vsn012SignatorySlot[];
  extraMembers: CommissionMember[];
}

export function mapCommissionToVsn012Slots(
  members: CommissionMember[] = []
): Vsn012CommissionMapping {
  const slots: Record<Vsn012SignatorySlot['roleKey'], CommissionMember | null> = {
    builder: null,
    quality_control: null,
    customer: null,
  };

  const unassigned: CommissionMember[] = [];

  for (const m of members) {
    const spKey =
      resolveRoleKeyByLabel(m.roleLabel) || inferRoleKeyFromMember(m);
    let targetKey: Vsn012SignatorySlot['roleKey'] = 'builder';
    if (spKey === 'contractor_sk') {
      targetKey = 'quality_control';
    } else if (spKey === 'developer_sk') {
      targetKey = !slots.quality_control ? 'quality_control' : 'customer';
    } else if (spKey === 'developer') {
      targetKey = 'customer';
    }

    if (!slots[targetKey]) {
      slots[targetKey] = m;
    } else {
      unassigned.push(m);
    }
  }

  const order: Vsn012SignatorySlot['roleKey'][] = [
    'builder',
    'quality_control',
    'customer',
  ];
  const extraMembers: CommissionMember[] = [];
  for (const m of unassigned) {
    const emptyKey = order.find((k) => !slots[k]);
    if (emptyKey) {
      slots[emptyKey] = m;
    } else {
      extraMembers.push(m);
    }
  }

  return {
    slots: VSN_012_STANDARD_ROLES.map((r) => ({
      roleKey: r.roleKey,
      roleTitleInline: r.roleTitleInline,
      roleTitleSignature: r.roleTitleSignature,
      member: slots[r.roleKey],
    })),
    extraMembers,
  };
}

export function resolveSvokRdTitleForAct(
  rdCode: string | null | undefined,
  act: Pick<
    import('../../../types/incomingControl').IncomingControlAct,
    'facilityId' | 'objectName'
  >,
  facilities: import('../../../types/welding').FacilityObject[] = [],
  svokEntries?: import('../../../utils/svokValidation').SvokRdEntry[]
): string {
  const normCodes = String(rdCode || '')
    .split(/[,;\n]+/)
    .map((c) => c.trim().toLowerCase())
    .filter(Boolean);
  if (normCodes.length === 0) return '';

  const foundTitles: string[] = [];
  const seenTitles = new Set<string>();
  const pushTitle = (t?: string | null) => {
    const clean = String(t || '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seenTitles.has(key)) return;
    seenTitles.add(key);
    foundTitles.push(clean);
  };

  const targetFacId = String(act.facilityId || '').trim().toLowerCase();
  const targetObjName = String(act.objectName || '').trim().toLowerCase();
  const prioritized = facilities.filter((f) => {
    const fId = String(f.id || '').trim().toLowerCase();
    const fName = String(f.name || '').trim().toLowerCase();
    return (targetFacId && fId === targetFacId) || (targetObjName && fName === targetObjName);
  });
  const searchPool = prioritized.length > 0 ? [...prioritized, ...facilities] : facilities;

  for (const normCode of normCodes) {
    let matched = false;
    if (Array.isArray(svokEntries) && svokEntries.length > 0) {
      const entry = svokEntries.find(
        (e) => String(e.code || '').trim().toLowerCase() === normCode && e.title?.trim()
      );
      if (entry?.title?.trim()) {
        pushTitle(entry.title);
        matched = true;
      }
    }
    if (!matched) {
      for (const fac of searchPool) {
        for (const rc of fac.rdCodes || []) {
          if (String(rc.code || '').trim().toLowerCase() === normCode && rc.title?.trim()) {
            pushTitle(rc.title);
            matched = true;
            break;
          }
        }
        if (matched) break;
      }
    }
  }
  return foundTitles.join(', ');
}

function parseSvokRevisionNumber(raw?: string | null): number | null {
  const s = String(raw || '').trim();
  if (!s) return null;
  const m = s.match(/\d+/);
  if (!m) return null;
  const n = parseInt(m[0], 10);
  return Number.isFinite(n) ? n : null;
}

/**
 * Ищет номер ревизии комплекта РД в СВОК (svokEntries или facilities.rdCodes)
 * и при ревизии > 0 добавляет «, изм. N» по стандарту РФ (например: «изм. 1», «изм. 4»).
 */
export function formatRdCodeWithSvokRevision(
  rdCode: string | undefined | null,
  act: Pick<import('../../../types/incomingControl').IncomingControlAct, 'facilityId' | 'objectName'>,
  facilities: import('../../../types/welding').FacilityObject[] = [],
  svokEntries?: import('../../../utils/svokValidation').SvokRdEntry[]
): string {
  const rawCodes = String(rdCode || '')
    .split(/[,;\n]+/)
    .map((c) => c.trim())
    .filter(Boolean);
  if (rawCodes.length === 0) return '';

  const targetFacId = String(act.facilityId || '').trim().toLowerCase();
  const targetObjName = String(act.objectName || '').trim().toLowerCase();
  const prioritized = facilities.filter((f) => {
    const fId = String(f.id || '').trim().toLowerCase();
    const fName = String(f.name || '').trim().toLowerCase();
    return (targetFacId && fId === targetFacId) || (targetObjName && fName === targetObjName);
  });
  const searchPool = prioritized.length > 0 ? [...prioritized, ...facilities] : facilities;

  const findRevisionForCode = (code: string): number | null => {
    const normCode = code.toLowerCase();
    if (Array.isArray(svokEntries) && svokEntries.length > 0) {
      const entry = svokEntries.find(
        (e) => String(e.code || '').trim().toLowerCase() === normCode
      );
      if (entry?.actualRevision) {
        return parseSvokRevisionNumber(entry.actualRevision);
      }
    }
    for (const fac of searchPool) {
      for (const rc of fac.rdCodes || []) {
        if (String(rc.code || '').trim().toLowerCase() === normCode && rc.actualRevision) {
          return parseSvokRevisionNumber(rc.actualRevision);
        }
      }
    }
    return null;
  };

  return rawCodes
    .map((code) => {
      if (/\bизм\.?\s*\d+/iu.test(code)) return code;
      const rev = findRevisionForCode(code);
      if (rev !== null && rev > 0) {
        return `${code}, изм.\u00A0${rev}`;
      }
      return code;
    })
    .join(', ');
}

const ATTACHED_SCAN_FILENAME_RE = /\.(pdf|jpe?g|png|tiff?|bmp|webp|docx?|xlsx?)$/iu;

export function collectForm21Block2Documents(
  act: Pick<
    import('../../../types/incomingControl').IncomingControlAct,
    'items' | 'supportingDocs' | 'documents'
  >,
  _docTypeLabels?: Record<string, string>
): string[] {
  const result: string[] = [];
  const seen = new Set<string>();

  const pushUnique = (title: string, rawNumber?: string | null, rawDate?: string | null) => {
    const cleanTitle = title.trim();
    const cleanNum = String(rawNumber || '').trim().replace(/^№[ \t\u00A0]*/u, '');
    const cleanDate = String(rawDate || '').trim();
    if (!cleanTitle && !cleanNum && !cleanDate) return;
    // Исключаем имена загруженных файлов-сканов (.pdf, .jpg и т.п.)
    if (ATTACHED_SCAN_FILENAME_RE.test(cleanTitle)) return;

    const dedupKey = `${cleanTitle.toLowerCase()}::${cleanNum.toLowerCase()}::${cleanDate}`;
    if (seen.has(dedupKey)) return;
    seen.add(dedupKey);

    const formatted = [
      cleanNum ? `${cleanTitle} №\u00A0${cleanNum}` : cleanTitle,
      cleanDate ? `от ${formatDateShortRu(cleanDate)}` : '',
    ]
      .filter(Boolean)
      .join(' ');
    if (formatted) result.push(formatted);
  };

  for (const item of act.items || []) {
    const hasDocMeta =
      Boolean(item.certificateTitle?.trim()) ||
      Boolean(item.certificateNumber?.trim()) ||
      Boolean(item.certificateDate?.trim());
    if (!hasDocMeta) continue;
    pushUnique(
      item.certificateTitle?.trim() || 'Сертификат / паспорт качества',
      item.certificateNumber,
      item.certificateDate
    );
  }

  for (const sd of act.supportingDocs || []) {
    pushUnique(
      sd.title?.trim() || 'Сопроводительный документ',
      sd.number,
      sd.date
    );
  }

  return result;
}

export function sanitizeExportFileNamePart(value?: string | null): string {
  return String(value || '')
    .replace(/[/\\:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildActExportBaseName(
  act: Pick<
    import('../../../types/incomingControl').IncomingControlAct,
    'actNumber' | 'actDate' | 'items'
  >
): string {
  const cleanNo = sanitizeExportFileNamePart(
    String(act.actNumber || '')
      .trim()
      .replace(/^№[ \t\u00A0]*/u, '')
  );
  const firstProduct = sanitizeExportFileNamePart(act.items?.[0]?.productName);
  const shortDate = sanitizeExportFileNamePart(formatDateShortRu(act.actDate));

  const parts = [
    cleanNo ? `Акт № ${cleanNo}` : 'Акт',
    shortDate,
    firstProduct,
  ].filter(Boolean);

  return parts.join(', ').replace(/[. ]+$/g, '').trim() || 'Акт входного контроля';
}

export function splitTextToRuledLines(
  text: string,
  firstLineMaxChars: number,
  nextLineMaxChars: number = firstLineMaxChars
): string[] {
  const clean = String(text || '').trim();
  if (!clean) return [''];
  const words = clean.split(/[ \t\r\n]+/);
  const lines: string[] = [];
  let current = '';

  const limitFor = (lineIdx: number) =>
    lineIdx === 0 ? Math.max(8, firstLineMaxChars) : Math.max(8, nextLineMaxChars);

  for (const word of words) {
    const limit = limitFor(lines.length);
    if (!current) {
      current = word;
      continue;
    }
    if (current.length + 1 + word.length <= limit) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

export function normalizeRdCodeForPrint(rdCode?: string | null): string {
  return String(rdCode || '')
    .trim()
    .replace(/,(\d{3}-(?:TX|ТХ))/gu, '.$1');
}

export function formatVsn012ExtraRoleTitle(
  member: CommissionMember,
  options?: { inlineCase?: boolean }
): string {
  const inline = options?.inlineCase ?? false;
  const rawLabel = String(member.roleLabel || '').trim();
  const labelLower = rawLabel.toLowerCase();
  const combined = `${member.position || ''} ${member.organization || ''}`.toLowerCase();

  const wrapRole = (nominative: string, genitiveNoun: string) =>
    inline ? genitiveNoun : nominative;

  if (rawLabel) {
    if (labelLower.startsWith('представител')) {
      return rawLabel.replace(/^представител[ьяюе]?/iu, 'Представитель');
    }
    if (labelLower.includes('ск') && (labelLower.includes('застрой') || labelLower.includes('заказчик'))) {
      return wrapRole(
        'Представитель строительного контроля застройщика',
        'Представитель строительного контроля застройщика'
      );
    }
    if (labelLower.includes('ск') && labelLower.includes('подряд')) {
      return wrapRole(
        'Представитель строительного контроля подрядчика',
        'Представитель строительного контроля подрядчика'
      );
    }
    if (labelLower.includes('застрой') || labelLower.includes('заказчик')) {
      return wrapRole('Представитель застройщика', 'Представитель застройщика');
    }
    if (labelLower.includes('генподряд')) {
      return wrapRole('Представитель генподрядчика', 'Представитель генподрядчика');
    }
    if (labelLower.includes('субподряд')) {
      return wrapRole('Представитель субподрядчика', 'Представитель субподрядчика');
    }
    return `Представитель ${rawLabel.charAt(0).toLowerCase()}${rawLabel.slice(1)}`;
  }

  if (combined.includes('генподряд')) {
    return 'Представитель генподрядчика';
  }
  const spKey = inferRoleKeyFromMember(member);
  if (spKey === 'developer_sk') {
    return 'Представитель строительного контроля застройщика';
  }
  if (spKey === 'developer') {
    return 'Представитель застройщика';
  }
  if (spKey === 'contractor_sk') {
    return 'Представитель строительного контроля подрядчика';
  }
  if (spKey === 'subcontractor' && (member.organization || member.position)) {
    return 'Представитель подрядной организации';
  }
  return 'Представитель комиссии';
}


