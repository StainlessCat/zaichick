import { humanizeAuditEntry } from '../../utils/auditHumanizer';
import { createEmptyOrgRequisites } from '../../utils/facilityPassport';
import type {
  AuditLogEntry,
  CustomWeatherStation,
  DepartmentCode,
  FacilityObject,
  FacilityOrganizationRequisites,
  FacilityOrganizationsMap,
  RecordStatus,
  SystemRole,
  UserAccount,
} from '../../types/welding';
import {
  DEPARTMENT_LABELS_RU,
  SYSTEM_ROLE_LABELS_RU,
} from '../../utils/rbac';

export type BackendRole = SystemRole | 'ADMIN' | 'PTO' | 'OGS' | 'PIL' | 'VIEWER';

export function toSystemRole(input: string | BackendRole | undefined): SystemRole {
  const raw = String(input || '').trim().toUpperCase();
  if (raw === 'SUPERADMIN' || raw === 'ADMIN') return 'SUPERADMIN';
  if (raw === 'DEPT_ADMIN') return 'DEPT_ADMIN';
  if (raw === 'OPERATOR' || raw === 'PTO' || raw === 'OGS' || raw === 'PIL') return 'OPERATOR';
  if (raw === 'VIEWER') return 'VIEWER';

  const low = String(input || '').toLowerCase();
  if (low.includes('суперадмин') || low.includes('администратор системы') || low.includes('полный')) {
    return 'SUPERADMIN';
  }
  if (low.includes('администратор отдела') || low.includes('начальник')) {
    return 'DEPT_ADMIN';
  }
  if (low.includes('заказчик') || low.includes('стройконтрол') || low.includes('наблюдатель') || low.includes('чтение')) {
    return 'VIEWER';
  }
  return 'OPERATOR';
}

export function toDepartmentCode(
  input: string | DepartmentCode | undefined,
  roleHint?: SystemRole | string
): DepartmentCode {
  const raw = String(input || '').trim().toUpperCase();
  if (
    raw === 'PTO' ||
    raw === 'OGS' ||
    raw === 'PIL' ||
    raw === 'SK' ||
    raw === 'VK' ||
    raw === 'OMTO' ||
    raw === 'ALL'
  ) {
    return raw;
  }
  const low = String(input || '').toLowerCase();
  if (low.includes('все отделы') || low.includes('администрац')) return 'ALL';
  if (low.includes('омто') || low.includes('снабж')) return 'OMTO';
  if (low.includes('входн') || low === 'вк' || low.includes('инженер вк')) return 'VK';
  if (low.includes('огс') || low.includes('сварщик') || low.includes('технолог')) return 'OGS';
  if (low.includes('пил') || low.includes('лнк') || low.includes('лаборатор') || low.includes('дефект')) return 'PIL';
  if (low.includes('ск') || low.includes('стройконтрол') || low.includes('заказчик')) return 'SK';
  if (low.includes('пто') || low.includes('смр') || low.includes('участок')) return 'PTO';

  const roleUpper = String(roleHint || '').toUpperCase();
  if (roleUpper === 'SUPERADMIN' || roleUpper === 'ADMIN') return 'ALL';
  if (roleUpper === 'OGS') return 'OGS';
  if (roleUpper === 'PIL') return 'PIL';
  if (roleUpper === 'VIEWER') return 'SK';
  return 'PTO';
}

export function toBackendRole(input: string | BackendRole | undefined): SystemRole {
  return toSystemRole(input);
}

export function asRecordStatus(val: unknown): RecordStatus {
  const raw = String(val || 'DRAFT').trim().toUpperCase();
  if (raw === 'VERIFIED' || raw === 'LOCKED') return raw;
  return 'DRAFT';
}

export function asIsoDateOrNull(val: string | undefined | null): string | null {
  if (!val) return null;
  const trimmed = String(val).trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) return trimmed.slice(0, 10);
  const ddmmyy = trimmed.match(/^(\d{2})\.(\d{2})\.(\d{2,4})$/);
  if (ddmmyy) {
    const year = ddmmyy[3].length === 2 ? `20${ddmmyy[3]}` : ddmmyy[3];
    return `${year}-${ddmmyy[2]}-${ddmmyy[1]}`;
  }
  return null;
}

export function asNullableFloat(val: string | number | undefined | null): number | null {
  if (val === undefined || val === null || val === '') return null;
  const n = typeof val === 'number' ? val : Number(String(val).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

export function asNullableStr(val: string | undefined | null): string | null {
  if (val === undefined || val === null) return null;
  const trimmed = String(val).trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function mapUserDtoToAccount(dto: Record<string, unknown>): UserAccount {
  const systemRole = toSystemRole(String(dto.role || 'VIEWER'));
  const departmentCode = toDepartmentCode(
    dto.department ? String(dto.department) : undefined,
    systemRole
  );
  const roleLabel =
    systemRole === 'SUPERADMIN'
      ? SYSTEM_ROLE_LABELS_RU.SUPERADMIN
      : `${SYSTEM_ROLE_LABELS_RU[systemRole]} · ${DEPARTMENT_LABELS_RU[departmentCode]}`;
  return {
    id: String(dto.id || ''),
    login: String(dto.login || ''),
    fullName: String(dto.full_name || dto.login || ''),
    role: roleLabel,
    systemRole,
    departmentCode,
    backendRole: systemRole,
    department: DEPARTMENT_LABELS_RU[departmentCode],
    positionTitle: String(dto.position_title || ''),
    isActive: dto.is_active !== false,
    sessionNumber: Number(dto.session_number ?? 1),
    version: Number(dto.version ?? 1),
    isAdmin: systemRole === 'SUPERADMIN',
    mustChangePassword: Boolean(dto.must_change_password),
  };
}

function mapOrgRequisitesDto(raw: unknown): FacilityOrganizationRequisites {
  const empty = createEmptyOrgRequisites();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return empty;
  const r = raw as Record<string, unknown>;
  const pick = (snake: string, camel: string): string =>
    String(r[snake] ?? r[camel] ?? '').trim();
  return {
    fullName: pick('full_name', 'fullName'),
    shortName: pick('short_name', 'shortName'),
    inn: pick('inn', 'inn'),
    kpp: pick('kpp', 'kpp'),
    ogrn: pick('ogrn', 'ogrn'),
    legalAddress: pick('legal_address', 'legalAddress'),
    actualAddress: pick('actual_address', 'actualAddress'),
    phone: pick('phone', 'phone'),
    email: pick('email', 'email'),
    directorPosition: pick('director_position', 'directorPosition'),
    directorName: pick('director_name', 'directorName'),
    authorityBasis: pick('authority_basis', 'authorityBasis'),
    representativePosition: pick('representative_position', 'representativePosition'),
    representativeName: pick('representative_name', 'representativeName'),
    representativeOrder: pick('representative_order', 'representativeOrder'),
    sroName: pick('sro_name', 'sroName'),
    sroInn: pick('sro_inn', 'sroInn'),
    sroOgrn: pick('sro_ogrn', 'sroOgrn'),
    sroRegNumber: pick('sro_reg_number', 'sroRegNumber'),
    bankName: pick('bank_name', 'bankName'),
    bik: pick('bik', 'bik'),
    settlementAccount: pick('settlement_account', 'settlementAccount'),
    corrAccount: pick('corr_account', 'corrAccount'),
  };
}

export function mapFacilityOrganizationsFromDto(raw: unknown): FacilityOrganizationsMap {
  const rec =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  return {
    customer: mapOrgRequisitesDto(rec.customer),
    contractor: mapOrgRequisitesDto(rec.contractor),
    designer: mapOrgRequisitesDto(rec.designer),
    customerSk: mapOrgRequisitesDto(rec.customer_sk ?? rec.customerSk),
  };
}

function mapOrgRequisitesToApi(org?: Partial<FacilityOrganizationRequisites>): Record<string, string> {
  const s = (v: unknown) => String(v ?? '').trim();
  return {
    full_name: s(org?.fullName),
    short_name: s(org?.shortName),
    inn: s(org?.inn),
    kpp: s(org?.kpp),
    ogrn: s(org?.ogrn),
    legal_address: s(org?.legalAddress),
    actual_address: s(org?.actualAddress),
    phone: s(org?.phone),
    email: s(org?.email),
    director_position: s(org?.directorPosition),
    director_name: s(org?.directorName),
    authority_basis: s(org?.authorityBasis),
    representative_position: s(org?.representativePosition),
    representative_name: s(org?.representativeName),
    representative_order: s(org?.representativeOrder),
    sro_name: s(org?.sroName),
    sro_inn: s(org?.sroInn),
    sro_ogrn: s(org?.sroOgrn),
    sro_reg_number: s(org?.sroRegNumber),
    bank_name: s(org?.bankName),
    bik: s(org?.bik),
    settlement_account: s(org?.settlementAccount),
    corr_account: s(org?.corrAccount),
  };
}

export function mapFacilityOrganizationsToApi(
  orgs?: Partial<FacilityOrganizationsMap>
): Record<string, Record<string, string>> {
  return {
    customer: mapOrgRequisitesToApi(orgs?.customer),
    contractor: mapOrgRequisitesToApi(orgs?.contractor),
    designer: mapOrgRequisitesToApi(orgs?.designer),
    customer_sk: mapOrgRequisitesToApi(orgs?.customerSk),
  };
}

export function mapFacilityDto(dto: Record<string, unknown>): FacilityObject {
  const rdCodesRaw = Array.isArray(dto.rd_codes) ? dto.rd_codes : [];
  const customStationsRaw = Array.isArray(dto.custom_weather_stations)
    ? dto.custom_weather_stations
    : [];
  const customWeatherStations: CustomWeatherStation[] = customStationsRaw.map((s) => {
    const rec = s as Record<string, unknown>;
    return {
      id: String(rec.id || rec.station_code || ''),
      name: String(rec.name || ''),
      region: String(rec.region || ''),
      latitude: Number(rec.latitude ?? 0),
      longitude: Number(rec.longitude ?? 0),
      elevationM: rec.elevation_m != null ? Number(rec.elevation_m) : undefined,
      deviceModel: rec.device_model ? String(rec.device_model) : undefined,
      verificationCertNumber: rec.verification_cert_number
        ? String(rec.verification_cert_number)
        : undefined,
      verificationValidUntil: rec.verification_valid_until
        ? String(rec.verification_valid_until)
        : undefined,
      isVerified: Boolean(rec.is_verified),
      createdAt: String(rec.created_at || ''),
      source: 'custom',
    };
  });

  return {
    id: String(dto.id || ''),
    version: Number(dto.version ?? 1),
    name: String(dto.name || ''),
    shortName: String(dto.short_name || dto.name || ''),
    fullName: dto.full_name ? String(dto.full_name) : '',
    projectName: dto.project_name ? String(dto.project_name) : '',
    objectFullName: dto.object_full_name ? String(dto.object_full_name) : '',
    subObjectName: dto.sub_object_name ? String(dto.sub_object_name) : '',
    organizations: mapFacilityOrganizationsFromDto(dto.organizations),
    region: String(dto.region || ''),
    address: dto.address ? String(dto.address) : '',
    latitude: Number(dto.latitude ?? 66.53),
    longitude: Number(dto.longitude ?? 66.6),
    weatherStation: dto.weather_station ? String(dto.weather_station) : undefined,
    weatherStationId: dto.weather_station_id ? String(dto.weather_station_id) : undefined,
    weatherStationDistanceKm:
      dto.weather_station_distance_km != null ? Number(dto.weather_station_distance_km) : undefined,
    weatherStationSource: dto.weather_station_source
      ? String(dto.weather_station_source)
      : undefined,
    weatherLastCheckStatus:
      dto.weather_last_check_status === 'online' || dto.weather_last_check_status === 'offline'
        ? dto.weather_last_check_status
        : undefined,
    weatherLastCheckedAt: dto.weather_last_checked_at
      ? String(dto.weather_last_checked_at)
      : undefined,
    weatherLastErrorMessage: dto.weather_last_error_message
      ? String(dto.weather_last_error_message)
      : undefined,
    customWeatherStations,
    rdCodes: rdCodesRaw.map((rc) => {
      const r = rc as Record<string, unknown>;
      return {
        code: String(r.code || ''),
        title: String(r.title || ''),
        actualRevision: String(r.actual_revision || ''),
        subObjectName: String(r.sub_object_name || ''),
        contours: Array.isArray(r.contours) ? r.contours.map(String) : [],
      };
    }),
  };
}


export function mapAuditLogDto(dto: Record<string, unknown>): AuditLogEntry {
  const action = String(dto.action || 'UPDATE').toUpperCase();
  const entityType = String(dto.entity_type || 'joint');
  let operationType: AuditLogEntry['operationType'] = 'single_edit';
  if (action === 'CREATE' && entityType === 'joint') operationType = 'create_joint';
  else if (action === 'DELETE' && entityType === 'joint') operationType = 'delete_joint';
  else if (action === 'BULK_UPDATE') operationType = 'bulk_edit';
  else if (action === 'PROJECT_PURGED') operationType = 'project_purged';
  else if (action === 'RECORD_UNLOCKED') operationType = 'record_unlocked';
  else if (action === 'RECORD_STATUS_CHANGED') operationType = 'record_status_changed';
  else if (entityType === 'lrv' && action === 'SUPERSEDE') operationType = 'lrv_superseded';
  else if (entityType === 'line') operationType = 'linelist_change';
  else if (entityType === 'test_circuit') operationType = 'test_circuit_change';
  else if (entityType === 'user' && action === 'CREATE') operationType = 'user_created';
  else if (entityType === 'user' && action === 'UPDATE') operationType = 'user_modified';
  else if (entityType === 'user' && action === 'DELETE') operationType = 'user_deleted';
  else if (action === 'EXPORT' || action === 'MIGRATION_QUARANTINE') operationType = 'batch_upload';

  const human = humanizeAuditEntry(dto);

  return {
    id: String(dto.id || ''),
    timestamp: String(dto.timestamp || new Date().toISOString()),
    userLogin: String(dto.user_login || ''),
    userFullName: String(dto.user_full_name || dto.user_login || ''),
    userRole: String(dto.user_role || ''),
    jointId: String(dto.entity_id || ''),
    jointNumber: String(dto.joint_number || '—'),
    uniqueLineId: String(dto.unique_line_id || entityType),
    rdCode: String(dto.rd_code || 'СИСТЕМА'),
    fieldKey: human.fieldKey,
    fieldLabel: human.fieldLabel,
    oldValue: human.oldValue,
    newValue: human.newValue,
    operationType,
  };
}

