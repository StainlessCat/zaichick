import type {
  FacilityObject,
  FacilityOrganizationRequisites,
  FacilityOrganizationRoleKey,
  FacilityOrganizationsMap,
} from '../types/welding';

export const FACILITY_ORG_ROLE_META: Record<
  FacilityOrganizationRoleKey,
  {
    key: FacilityOrganizationRoleKey;
    label: string;
    shortLabel: string;
    description: string;
  }
> = {
  customer: {
    key: 'customer',
    label: 'Заказчик',
    shortLabel: 'Заказчик',
    description: 'Застройщик или технический заказчик объекта строительства',
  },
  contractor: {
    key: 'contractor',
    label: 'Подрядчик',
    shortLabel: 'Подрядчик',
    description: 'Генеральный подрядчик или строительно-монтажная организация',
  },
  designer: {
    key: 'designer',
    label: 'Проектная организация',
    shortLabel: 'Проектная орг.',
    description: 'Разработчик проектной и рабочей документации',
  },
  customerSk: {
    key: 'customerSk',
    label: 'СК заказчика',
    shortLabel: 'СК заказчика',
    description: 'Организация строительного контроля заказчика',
  },
};

/**
 * Форматирует российский номер телефона в вид +7(XXX)XXX-XX-XX.
 * Пример: 8129967889 -> +7(812)996-78-89
 */
export function formatRuPhoneNumber(raw: string): string {
  const input = String(raw || '');
  const digits = input.replace(/\D/g, '');
  if (!digits) return '';

  let localDigits = digits;
  if (/^\s*\+7/.test(input)) {
    localDigits = digits.slice(1);
  } else if (digits.length >= 11 && (digits[0] === '7' || digits[0] === '8')) {
    localDigits = digits.slice(1);
  }
  localDigits = localDigits.slice(0, 10);

  if (!localDigits) return '';

  let out = `+7(${localDigits.slice(0, 3)}`;
  if (localDigits.length > 3) {
    out += `)${localDigits.slice(3, 6)}`;
  }
  if (localDigits.length > 6) {
    out += `-${localDigits.slice(6, 8)}`;
  }
  if (localDigits.length > 8) {
    out += `-${localDigits.slice(8, 10)}`;
  }
  return out;
}

export function createEmptyOrgRequisites(): FacilityOrganizationRequisites {
  return {
    fullName: '',
    shortName: '',
    inn: '',
    kpp: '',
    ogrn: '',
    legalAddress: '',
    actualAddress: '',
    phone: '',
    email: '',
    directorPosition: '',
    directorName: '',
    authorityBasis: '',
    representativePosition: '',
    representativeName: '',
    representativeOrder: '',
    sroName: '',
    sroInn: '',
    sroOgrn: '',
    sroRegNumber: '',
    bankName: '',
    bik: '',
    settlementAccount: '',
    corrAccount: '',
  };
}

export function createEmptyFacilityOrganizations(): FacilityOrganizationsMap {
  return {
    customer: createEmptyOrgRequisites(),
    contractor: createEmptyOrgRequisites(),
    designer: createEmptyOrgRequisites(),
    customerSk: createEmptyOrgRequisites(),
  };
}

export function normalizeOrgRequisites(
  raw?: Partial<FacilityOrganizationRequisites> | null
): FacilityOrganizationRequisites {
  const empty = createEmptyOrgRequisites();
  if (!raw || typeof raw !== 'object') return empty;
  return {
    fullName: String(raw.fullName || '').trim(),
    shortName: String(raw.shortName || '').trim(),
    inn: String(raw.inn || '').trim(),
    kpp: String(raw.kpp || '').trim(),
    ogrn: String(raw.ogrn || '').trim(),
    legalAddress: String(raw.legalAddress || '').trim(),
    actualAddress: String(raw.actualAddress || '').trim(),
    phone: (() => {
      const rawPhone = String(raw.phone || '').trim();
      const digits = rawPhone.replace(/\D/g, '');
      return digits.length >= 10 ? formatRuPhoneNumber(rawPhone) : rawPhone;
    })(),
    email: String(raw.email || '').trim(),
    directorPosition: String(raw.directorPosition || '').trim(),
    directorName: String(raw.directorName || '').trim(),
    authorityBasis: String(raw.authorityBasis || '').trim(),
    representativePosition: String(raw.representativePosition || '').trim(),
    representativeName: String(raw.representativeName || '').trim(),
    representativeOrder: String(raw.representativeOrder || '').trim(),
    sroName: String(raw.sroName || '').trim(),
    sroInn: String(raw.sroInn || '').trim(),
    sroOgrn: String(raw.sroOgrn || '').trim(),
    sroRegNumber: String(raw.sroRegNumber || '').trim(),
    bankName: String(raw.bankName || '').trim(),
    bik: String(raw.bik || '').trim(),
    settlementAccount: String(raw.settlementAccount || '').trim(),
    corrAccount: String(raw.corrAccount || '').trim(),
  };
}

export function normalizeFacilityOrganizations(
  raw?:
    | {
        [K in FacilityOrganizationRoleKey]?: Partial<FacilityOrganizationRequisites> | null;
      }
    | null
): FacilityOrganizationsMap {
  return {
    customer: normalizeOrgRequisites(raw?.customer),
    contractor: normalizeOrgRequisites(raw?.contractor),
    designer: normalizeOrgRequisites(raw?.designer),
    customerSk: normalizeOrgRequisites(raw?.customerSk),
  };
}

export function hasOrganizationRequisitesData(
  org?: Partial<FacilityOrganizationRequisites> | null
): boolean {
  if (!org) return false;
  return Object.values(org).some((val) => String(val || '').trim().length > 0);
}

/**
 * Объединяет наименование объекта и подобъекта в единую строку для исполнительной документации.
 */
export function joinObjectAndSubobject(
  objectFullName?: string | null,
  subObjectName?: string | null,
  fallbackObjectName?: string | null
): string {
  const obj = String(objectFullName || '').trim() || String(fallbackObjectName || '').trim();
  const sub = String(subObjectName || '').trim();
  if (!obj) return sub;
  if (!sub) return obj;
  if (obj.toLowerCase().includes(sub.toLowerCase())) return obj;
  const endsWithPunct = /[.,;!?]$/.test(obj);
  return endsWithPunct ? `${obj} ${sub}` : `${obj}. ${sub}`;
}

/**
 * Объединяет наименование проекта и строку объекта/подобъекта для титульных листов и актов СП 392.
 */
export function joinProjectAndObjectTitle(
  projectName?: string | null,
  objectWithSubobject?: string | null
): string {
  const proj = String(projectName || '').trim();
  const obj = String(objectWithSubobject || '').trim();
  if (!proj) return obj;
  if (!obj) return proj;
  if (obj.toLowerCase().includes(proj.toLowerCase())) return obj;
  const endsWithPunct = /[.,;!?]$/.test(proj);
  return endsWithPunct ? `${proj} ${obj}` : `${proj}, ${obj}`;
}

export interface ResolvedFacilityDocumentNaming {
  projectName: string;
  objectBaseName: string;
  subObjectName: string;
  subObjectSource: 'rd' | 'facility' | 'none';
  objectWithSubobject: string;
  fullProjectObjectTitle: string;
  customerName: string;
  contractorName: string;
  designerName: string;
  customerSkName: string;
}

export function resolveFacilityDocumentNaming(
  facility?: FacilityObject | null,
  rdCode?: string | null
): ResolvedFacilityDocumentNaming {
  if (!facility) {
    return {
      projectName: '',
      objectBaseName: '',
      subObjectName: '',
      subObjectSource: 'none',
      objectWithSubobject: '',
      fullProjectObjectTitle: '',
      customerName: '',
      contractorName: '',
      designerName: '',
      customerSkName: '',
    };
  }

  const projectName = String(facility.projectName || '').trim();
  const objectBaseName =
    String(facility.objectFullName || '').trim() ||
    String(facility.fullName || '').trim() ||
    String(facility.name || '').trim();

  const cleanRd = String(rdCode || '').trim().toLowerCase();
  const matchedRd = cleanRd
    ? (facility.rdCodes || []).find((r) => String(r.code || '').trim().toLowerCase() === cleanRd)
    : undefined;
  const rdSub = String(matchedRd?.subObjectName || '').trim();
  const facSub = String(facility.subObjectName || '').trim();

  const subObjectName = rdSub || facSub;
  const subObjectSource: 'rd' | 'facility' | 'none' = rdSub
    ? 'rd'
    : facSub
      ? 'facility'
      : 'none';

  // Если задан переопределённый подобъект по РД, либо объект/подобъект разделены, собираем из частей.
  // Если у объекта задан ручной fullName без разделения — используем его как базу.
  const hasStructuredParts = Boolean(facility.objectFullName?.trim() || subObjectName);
  const objectWithSubobject = hasStructuredParts
    ? joinObjectAndSubobject(objectBaseName, subObjectName, facility.name)
    : String(facility.fullName || '').trim() || String(facility.name || '').trim();

  const fullProjectObjectTitle = joinProjectAndObjectTitle(projectName, objectWithSubobject);

  const pickOrgDisplay = (org?: Partial<FacilityOrganizationRequisites>): string =>
    String(org?.shortName || '').trim() || String(org?.fullName || '').trim();

  return {
    projectName,
    objectBaseName,
    subObjectName,
    subObjectSource,
    objectWithSubobject,
    fullProjectObjectTitle,
    customerName: pickOrgDisplay(facility.organizations?.customer),
    contractorName: pickOrgDisplay(facility.organizations?.contractor),
    designerName: pickOrgDisplay(facility.organizations?.designer),
    customerSkName: pickOrgDisplay(facility.organizations?.customerSk),
  };
}

export function formatOrganizationRequisitesText(
  roleLabel: string,
  org: FacilityOrganizationRequisites
): string {
  const lines: string[] = [roleLabel];
  if (org.fullName) lines.push(`Полное наименование: ${org.fullName}`);
  if (org.shortName) lines.push(`Краткое наименование: ${org.shortName}`);
  const ids = [
    org.inn ? `ИНН ${org.inn}` : '',
    org.kpp ? `КПП ${org.kpp}` : '',
    org.ogrn ? `ОГРН ${org.ogrn}` : '',
  ]
    .filter(Boolean)
    .join(', ');
  if (ids) lines.push(ids);
  if (org.legalAddress) lines.push(`Юридический адрес: ${org.legalAddress}`);
  if (org.actualAddress) lines.push(`Фактический адрес: ${org.actualAddress}`);
  if (org.directorName || org.directorPosition) {
    lines.push(
      `Руководитель: ${[org.directorPosition, org.directorName].filter(Boolean).join(' ')}${
        org.authorityBasis ? `, на основании ${org.authorityBasis}` : ''
      }`
    );
  }
  if (org.representativeName || org.representativePosition) {
    lines.push(
      `Представитель на объекте: ${[org.representativePosition, org.representativeName]
        .filter(Boolean)
        .join(' ')}${org.representativeOrder ? `, ${org.representativeOrder}` : ''}`
    );
  }
  if (org.sroName || org.sroInn || org.sroOgrn || org.sroRegNumber) {
    lines.push(
      `СРО: ${[
        org.sroName,
        org.sroInn ? `ИНН ${org.sroInn}` : '',
        org.sroOgrn ? `ОГРН ${org.sroOgrn}` : '',
        org.sroRegNumber,
      ]
        .filter(Boolean)
        .join(', ')}`
    );
  }
  if (org.phone || org.email) {
    lines.push(`Контакты: ${[org.phone, org.email].filter(Boolean).join(' · ')}`);
  }
  if (org.bankName || org.settlementAccount) {
    lines.push(
      `Банк: ${[
        org.bankName,
        org.bik ? `БИК ${org.bik}` : '',
        org.settlementAccount ? `р/с ${org.settlementAccount}` : '',
        org.corrAccount ? `к/с ${org.corrAccount}` : '',
      ]
        .filter(Boolean)
        .join(', ')}`
    );
  }
  return lines.join('\n');
}
