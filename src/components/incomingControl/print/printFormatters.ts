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

export interface Sp392SignatorySlot {
  roleKey: 'subcontractor' | 'contractor_sk' | 'developer_sk' | 'developer';
  roleTitle: string;
  member: CommissionMember | null;
}

export const SP_392_STANDARD_ROLES: ReadonlyArray<{
  roleKey: Sp392SignatorySlot['roleKey'];
  roleTitle: string;
}> = [
  {
    roleKey: 'subcontractor',
    roleTitle: 'Представитель субподрядчика',
  },
  {
    roleKey: 'contractor_sk',
    roleTitle: 'Представитель строительного контроля подрядчика',
  },
  {
    roleKey: 'developer_sk',
    roleTitle: 'Представитель строительного контроля застройщика или технического заказчика',
  },
  {
    roleKey: 'developer',
    roleTitle: 'Представитель застройщика (технического заказчика)',
  },
];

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
  const normCode = String(rdCode || '').trim().toLowerCase();
  if (!normCode) return '';

  if (Array.isArray(svokEntries) && svokEntries.length > 0) {
    const entry = svokEntries.find(
      (e) => String(e.code || '').trim().toLowerCase() === normCode && e.title?.trim()
    );
    if (entry?.title?.trim()) return entry.title.trim();
  }

  const targetFacId = String(act.facilityId || '').trim().toLowerCase();
  const targetObjName = String(act.objectName || '').trim().toLowerCase();

  const prioritized = facilities.filter((f) => {
    const fId = String(f.id || '').trim().toLowerCase();
    const fName = String(f.name || '').trim().toLowerCase();
    return (targetFacId && fId === targetFacId) || (targetObjName && fName === targetObjName);
  });
  const searchPool = prioritized.length > 0 ? [...prioritized, ...facilities] : facilities;

  for (const fac of searchPool) {
    for (const rc of fac.rdCodes || []) {
      if (String(rc.code || '').trim().toLowerCase() === normCode && rc.title?.trim()) {
        return rc.title.trim();
      }
    }
  }
  return '';
}

export function collectForm21Block2Documents(
  act: Pick<
    import('../../../types/incomingControl').IncomingControlAct,
    'items' | 'supportingDocs' | 'documents'
  >,
  docTypeLabels: Record<string, string>
): string[] {
  const result: string[] = [];
  const seen = new Set<string>();

  const pushUnique = (title: string, rawNumber?: string | null, rawDate?: string | null) => {
    const cleanTitle = title.trim();
    const cleanNum = String(rawNumber || '').trim().replace(/^№[ \t\u00A0]*/u, '');
    const cleanDate = String(rawDate || '').trim();
    if (!cleanTitle && !cleanNum && !cleanDate) return;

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

  for (const doc of act.documents || []) {
    const fallbackType = docTypeLabels[doc.docType] || doc.docType || 'Прилагаемый документ';
    pushUnique(
      doc.title?.trim() || fallbackType,
      doc.docNumber,
      doc.docDate
    );
  }

  return result;
}

