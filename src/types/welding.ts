export type JointType = 'Монтажный' | 'Цеховой';

export type WeldingType = 'РАД' | 'РД' | 'РАД+РД' | 'МП' | 'АФ' | 'АПГ';

export type LrvElementCategory =
  | 'Все типы'
  | 'Труба'
  | 'Отвод'
  | 'Переход'
  | 'Тройник'
  | 'ЗРА'
  | 'Кран'
  | 'Фланец'
  | 'Заглушка'
  | 'Штуцер'
  | 'Бобышка'
  | 'Прочее';

/**
 * Низкоуровневые системные надкатегории материалов для внутренней нормализации и шаблонизации
 */
export type MaterialMasterSubcategory =
  | 'tube'
  | 'sdt'
  | 'zra'
  | 'flange'
  | 'equip'
  | 'weldolet';

export const MATERIAL_CATEGORY_TO_SUBCATEGORY: Record<string, MaterialMasterSubcategory> = {
  'Труба': 'tube',
  'Отвод': 'sdt',
  'Переход': 'sdt',
  'Тройник': 'sdt',
  'Заглушка': 'sdt',
  'ЗРА': 'zra',
  'Кран': 'zra',
  'Фланец': 'flange',
  'Штуцер': 'weldolet',
  'Бобышка': 'weldolet',
  'Прочее': 'equip',
};

export function getMaterialMasterSubcategory(categoryOrShortName?: string | null): MaterialMasterSubcategory {
  if (!categoryOrShortName) return 'equip';
  const trimmed = categoryOrShortName.trim();
  if (MATERIAL_CATEGORY_TO_SUBCATEGORY[trimmed]) {
    return MATERIAL_CATEGORY_TO_SUBCATEGORY[trimmed];
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('труб')) return 'tube';
  if (lower.startsWith('отвод') || lower.startsWith('переход') || lower.startsWith('тройник') || lower.startsWith('заглушк')) return 'sdt';
  if (lower.startsWith('кран') || lower.startsWith('зра') || lower.includes('задвиж') || lower.includes('клапан')) return 'zra';
  if (lower.startsWith('флан')) return 'flange';
  if (lower.startsWith('штуцер') || lower.startsWith('бобышк')) return 'weldolet';
  return 'equip';
}

export type ControlResult = 'Годен' | 'Ремонт' | 'Вырезать' | 'В работе' | 'Не проводился';

export type NdtMethod = 'РК' | 'УЗК' | 'ПВК' | 'МК' | 'МПК' | 'РК+УЗК' | 'Не требуется';

export type SystemRole = 'SUPERADMIN' | 'DEPT_ADMIN' | 'OPERATOR' | 'VIEWER';

export type DepartmentCode = 'PTO' | 'OGS' | 'PIL' | 'SK' | 'VK' | 'OMTO' | 'ALL';

export type RecordStatus = 'DRAFT' | 'VERIFIED' | 'LOCKED';

export type LrvUnit = 'шт' | 'м' | 'кг' | 'т' | 'м³' | 'м²' | 'л' | 'упак' | 'компл';

export const LRV_UNIT_OPTIONS: LrvUnit[] = [
  'шт',
  'м',
  'кг',
  'т',
  'м³',
  'м²',
  'л',
  'упак',
  'компл',
];

export type LrvMaterialScope = 'piping' | 'welding_consumable' | 'general';

export const LRV_MATERIAL_SCOPE_LABELS: Record<LrvMaterialScope, string> = {
  piping: 'Элементы трубопровода',
  welding_consumable: 'Сварочные материалы',
  general: 'Общестрой и прочие МТР',
};

export type AppSection =
  | 'registry'
  | 'testing_circuits'
  | 'executive_docs'
  | 'svok'
  | 'laboratory'
  | 'project_linelist'
  | 'welding_tech'
  | 'journals'
  | 'id_package'
  | 'welder_lists'
  | 'line_specification'
  | 'readiness'
  | 'lrv_catalog'
  | 'incoming_control'
  | 'audit_log'
  | 'user_guide';

export type SriStatus = 'IN_DEVELOPMENT' | 'DEVELOPED' | 'APPROVED';

export type CircuitTestStatus = 'NOT_TESTED' | 'TESTED';

export interface CircuitLineSummary {
  lineId: string;
  lineNumber: string;
  uniqueLineId: string;
  rdCode: string;
  assignedJointsCount: number;
  lineTotalJointsCount: number;
  isFullLine: boolean;
}

export interface CircuitJointBrief {
  id: string;
  lineId: string;
  jointNumber: string;
  uniqueLineId: string;
  lineNumber: string;
  rdCode: string;
  diameterMm: number;
  diameterInch: string;
  wallThickness: number;
  dInch: number;
  edi: number;
  weldingDate?: string | null;
  welderStamp?: string;
  isWelded: boolean;
  vikResult: string;
  ndtType?: string;
  ndtResult: string;
  hasUnresolvedDefect: boolean;
  recordStatus: RecordStatus;
  version?: number;
}

export interface TestCircuit {
  id: string;
  facilityId: string;
  objectName?: string;
  name: string;
  sriName?: string | null;
  sriStatus: SriStatus;
  testStatus: CircuitTestStatus;
  plannedDate?: string | null;
  actualTestDate?: string | null;
  actNumber?: string | null;
  recordStatus: RecordStatus;
  version: number;
  createdById?: string | null;
  updatedById?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  // Computed metrics (from PostgreSQL or local calculation)
  totalJoints: number;
  weldedJoints: number;
  weldingJointsPercent: number;
  totalDInch: number;
  weldedDInch: number;
  weldingDInchPercent: number;
  totalEdi: number;
  weldedEdi: number;
  weldingEdiPercent: number;
  defectiveJointsCount: number;
  linesSummary: CircuitLineSummary[];
}

export interface TestCircuitDetail extends TestCircuit {
  joints: CircuitJointBrief[];
}

export interface CircuitAssignmentConflictItem {
  jointId: string;
  jointNumber: string;
  uniqueLineId: string;
  lineNumber?: string;
  currentCircuitId: string;
  currentCircuitName: string;
}

export interface CircuitAssignmentResult {
  circuit: TestCircuitDetail;
  affectedJointsCount: number;
}

export type NdtLabRequestStatus = 'Подана ПТО' | 'В работе ЛНК' | 'Выполнена';

export type JointLabRequestStatus =
  | 'Заявка не подана'
  | 'Заявка подана'
  | 'Заявка в работе'
  | 'Заявка исполнена';

export type NdtLabControlStage =
  | 'Первичный ВИК и НК'
  | 'Физический НК (РК/УЗК/ПВК)'
  | 'Повторный НК после ремонта'
  | 'Дублирующий контроль';

export type LabConclusionMethodKey = 'ВИК' | 'РК' | 'УЗК' | 'ПВК' | 'МПК';

export interface LabMethodConclusionEntry {
  reportNumber: string;
  date: string;
  result: ControlResult;
  inspector: string;
  stage?: 'primary' | 'repair' | 'duplicate';
}

export type LabConclusionsMap = Partial<Record<LabConclusionMethodKey, LabMethodConclusionEntry>>;

export interface NdtLabRequest {
  id: string;
  requestNumber: string; // напр. ЗНК-2026-001
  createdAt: string; // YYYY-MM-DD HH:mm или ISO
  createdDate: string; // YYYY-MM-DD
  createdBy: string; // ФИО инженера ПТО
  objectName: string;
  rdCode: string;
  lineNumber: string;
  uniqueLineId: string;
  contour: string;
  controlStage: NdtLabControlStage;
  requestedMethod: NdtMethod;
  requestedMethods?: string[];
  jointIds: string[];
  status: NdtLabRequestStatus;
  acceptedAt?: string;
  acceptedBy?: string; // ФИО дефектоскописта
  completedAt?: string;
  notes?: string;
  metadata?: import('./laboratory').LabRequestMetadata;
  recordStatus?: RecordStatus;
  createdById?: string | null;
  version?: number;
}

export type JournalStandard = 'СТО Газпром 15-1.1-002-2023' | 'ГОСТ 32569-2013';

export type ReadinessGroupCondition = 'objectName' | 'contour' | 'rdCode' | 'uniqueLineId';

export type ReadinessTestAllowanceStatus =
  | 'allowed'
  | 'welding_done_id_pending'
  | 'id_signed_welding_pending'
  | 'in_work'
  | 'no_lines';

export interface ReadinessSummaryRow {
  groupKey: string;
  subLabel: string;
  totalJoints: number;
  supplementaryJoints: number;
  weldedCount: number;
  vikPassedCount: number;
  ndtPassedCount: number;
  ndtNotRequiredCount: number;
  dupNdtPassedCount: number;
  repairCount: number;
  fullyCompletedCount: number;
  weldingPct: number;
  readinessPct: number;
  totalEquivDiameterMm: number;
  totalNominalInches: number;
  totalEquivInches: number;
  weldedEquivInches: number;
  equivWeldingPct: number;
  totalLinesCount: number;
  signedIdLinesCount: number;
  idReadinessPct: number;
  lineIdStatus?: 'SIGNED' | 'IN_WORK' | null;
  testAllowanceStatus?: ReadinessTestAllowanceStatus | null;
  testStatusLabel?: string | null;
}

export interface CustomWeatherStation {
  id: string; // custom ID, e.g. "amk-1"
  name: string; // e.g. "АМК КС-4 Воркутинская"
  region: string;
  latitude: number;
  longitude: number;
  elevationM?: number;
  deviceModel?: string; // "Метеокомплекс АМК-03"
  verificationCertNumber?: string; // "Свидетельство о поверке №СП-2026/8841"
  verificationValidUntil?: string; // YYYY-MM-DD
  isVerified: boolean;
  createdAt: string;
  createdBy?: string;
  source: 'custom';
}

export interface WeatherStationMetadata {
  id: string; // WMO ID / Meteostat ID / Custom ID (напр. '26078' или 'amk-1')
  name: string; // Наименование метеостанции
  region: string; // Регион / субъект РФ
  country: string; // 'RU'
  latitude: number;
  longitude: number;
  elevationM?: number;
  distanceKm?: number; // Расстояние от объекта (км)
  wmoId?: string;
  source: 'meteostat' | 'rosgidromet' | 'custom' | string;
  deviceModel?: string; // Модель прибора (для ведомственных станций)
  verificationCertNumber?: string; // № свидетельства о поверке Росстандарта
  verificationValidUntil?: string; // Срок действия поверки
  isVerified?: boolean;
}

export type FacilityOrganizationRoleKey =
  | 'customer'
  | 'contractor'
  | 'designer'
  | 'customerSk';

export interface FacilityOrganizationRequisites {
  fullName: string;
  shortName: string;
  inn: string;
  kpp: string;
  ogrn: string;
  legalAddress: string;
  actualAddress: string;
  phone: string;
  email: string;
  directorPosition: string;
  directorName: string;
  authorityBasis: string;
  representativePosition: string;
  representativeName: string;
  representativeOrder: string;
  sroName: string;
  sroInn?: string;
  sroOgrn: string;
  sroRegNumber: string;
  bankName: string;
  bik: string;
  settlementAccount: string;
  corrAccount: string;
}

export interface FacilityOrganizationsMap {
  customer: FacilityOrganizationRequisites;
  contractor: FacilityOrganizationRequisites;
  designer: FacilityOrganizationRequisites;
  customerSk: FacilityOrganizationRequisites;
}

export interface FacilityObject {
  id: string;
  version?: number;
  name: string;
  shortName: string;
  fullName?: string;
  projectName?: string;
  objectFullName?: string;
  subObjectName?: string;
  organizations?: FacilityOrganizationsMap;
  region: string;
  address?: string;
  weatherStation?: string;
  weatherStationId?: string;
  weatherStationDistanceKm?: number;
  weatherStationSource?: 'meteostat' | 'open-meteo-era5' | 'custom' | 'ugms-certificate' | string;
  weatherLastCheckStatus?: 'online' | 'offline';
  weatherLastCheckedAt?: string;
  weatherLastErrorMessage?: string;
  latitude: number;
  longitude: number;
  weatherArchive?: Record<string, string>;
  weatherObservations?: Record<string, any>;
  customWeatherStations?: CustomWeatherStation[];
  rdCodes: {
    code: string;
    title: string;
    actualRevision?: string;
    subObjectName?: string;
    contours: string[];
  }[];
}

export interface FacilityLocationPreset {
  id: string;
  title: string;
  region: string;
  weatherStation: string;
  weatherStationId?: string;
  latitude: number;
  longitude: number;
}

export interface LRVItem {
  id: string;
  facilityId?: string;
  lrvCode: string; // Уникальный внутренний код закупок для конкретного Шифра РД
  rdCode: string; // Строгая привязка к Шифру РД
  objectName: string;
  shortName: string; // Краткое наименование элемента (Отвод 90°, Труба БШ, Переход К, Тройник переходной, Фланец)
  category?: LrvElementCategory;
  materialScope?: LrvMaterialScope; // Опциональная категория материала (элементы трубопровода, сварочные материалы, общестрой)
  masterSubcategory?: MaterialMasterSubcategory; // Категория элемента (Труба, Отвод, Переход, Тройник, ЗРА, Фланец, Заглушка, Прочее)
  connectionType?: 'приварной' | 'фланцевый' | string; // Тип подсоединения (для ЗРА: приварной / фланцевый)
  material: string; // Сталь 09Г2С, 20, 12Х18Н10Т и т.д.
  ntd: string; // ГОСТ / ТУ / ОСТ
  manufacturer?: string; // Завод-изготовитель / завод-поставщик элемента трубопровода
  marking?: string; // Маркировка (напр. КШР-50-16-Ф.ХЛ1)
  pnMpa?: string; // Номинальное давление PN, МПа
  fullName?: string; // Полное наименование элемента
  dn1?: number; // Условный проход DN 1 (напр. 50, 150, 300)
  diameterMm: number; // Основной диаметр Ø1, мм
  wallThickness: number; // Основная толщина стенки S1, мм
  dn2?: number; // Второй условный проход DN 2 (для переходов и переходных тройников; пусто для элементов с одним диаметром)
  diameterMm2?: number; // Второй диаметр Ø2, мм (для переходов и переходных тройников)
  wallThickness2?: number; // Вторая толщина стенки S2, мм (для переходов и переходных тройников)
  specQty: number; // Количество по спецификации
  unit: LrvUnit;
  status?: 'active' | 'superseded' | 'archived'; // Статус позиции: активная / аннулирована (заменена) / архивная
  replacementLetter?: string; // № и дата официального письма согласования замены от института/Заказчика
  controlStatus?: import('./materialControl').MaterialControlStatus;
  totalSpecQty?: number;
  acceptedQty?: number;
  rejectedQty?: number;
  replacedQty?: number;
  pendingQty?: number;
  batches?: import('./materialControl').MaterialBatchAct[];
  parentMaterialId?: string;
  replacementNotice?: import('./materialControl').MaterialReplacementNotice;
  replacementDate?: string; // Дата согласования замены (YYYY-MM-DD)
  recordStatus?: RecordStatus;
  createdById?: string | null;
  version?: number;
}

export interface NaksOpoGroupScope {
  group: string; // Группа ТУ ОПО: НГДО, ОХНВП, СК, ГО, КО, ПТО, МО, ГДО
  points: string[]; // Пункты перечня ТУ ОПО (напр. ['3', '4'], ['16'], ['1', '3'])
}

export interface NaksMaterialScope {
  steelGroup: string; // Группа свариваемого материала (М01, М03, М03+М01, 1(М01), 2(М03) и т.д.)
  minWallThicknessMm?: number; // Мин. толщина деталей, мм
  maxWallThicknessMm?: number; // Макс. толщина деталей, мм (undefined = «и выше»)
  minDiameterMm?: number; // Мин. наружный диаметр, мм
  maxDiameterMm?: number; // Макс. наружный диаметр, мм (undefined = «и выше»)
}

export interface NaksAttestationScopeColumn {
  label?: string; // Название колонки (напр. «Трубы и листы», «Арматура СК»)
  weldingType?: WeldingType; // Вид (способ) сварки в колонке
  detailTypes?: string[]; // Вид деталей: Т, Л, Л+Т, С, Л+С, С+С, П
  seamTypes?: string[]; // Типы швов: СШ, УШ
  steelGroups?: string[]; // Группы сталей в колонке: М01, М07, М01+М07
  electrodeCoatingTypes?: string[]; // Типы покрытий электродов: Б, А, Р, РА, РБ, РЦ, Ц
  weldingMaterialsText?: string; // Текстовое описание сварочных материалов (напр. «Сварочные материалы для групп 1(М01), (М07)»)
  minWallThicknessMm?: number; // Толщина деталей от, мм
  maxWallThicknessMm?: number; // Толщина деталей до, мм (undefined = «и выше»)
  minDiameterMm?: number; // Диаметр деталей / стержней от, мм
  maxDiameterMm?: number; // Диаметр деталей / стержней до, мм (undefined = «и выше»)
  isRebarDiameter?: boolean; // Признак диапазона диаметров стержней (для СК: С, Л+С, С+С)
  weldingPositions?: string[]; // Положения при сварке: В1, Г, Н1, Н2, Н45, П1, П2
  weldingPositionsByDetail?: Record<string, string[]>; // Положения при сварке в разрезе каждого вида деталей (Т, Л, Л+Т...)
  jointRootTypes?: string[]; // Вид соединения: ос, дс, ос (бп), ос (сп), дс (бз), дс (зк)
  rodAxisPositions?: string[]; // Положение осей стержней (ГОСТ 14098): В, Г, Н
  rebarJointTypes?: string[]; // Типы сварных соединений арматуры: С21-Рн, С23-Рэ, Н1-Рш, К3-Рп, Т12-Рз
}

export interface WelderNaksCert {
  weldingType: WeldingType; // Способ сварки (РАД, РД, РАД+РД, МП, АФ)
  certNumber: string; // Номер удостоверения НАКС
  issueDate?: string; // Дата выдачи
  expiryDate?: string; // Срок действия
  admissionSheetNumber?: string; // Номер допускного листа
  admissionSheetDate?: string; // Дата допускного листа
  minDiameterMm?: number; // Минимальный аттестованный диаметр трубы Ø, мм (общий / фолбэк)
  maxDiameterMm?: number; // Максимальный аттестованный диаметр трубы Ø, мм (undefined = «и выше»)
  minWallThicknessMm?: number; // Минимальная аттестованная толщина стенки S, мм (общий / фолбэк)
  maxWallThicknessMm?: number; // Максимальная аттестованная толщина стенки S, мм (undefined = «и выше»)
  steelGroups?: string[]; // Группы свариваемых сталей (М01, М03, М03+М01, М07, М11 и др.)
  isGazpromAttested?: boolean; // Аттестован с учётом «Положения об аттестации на объектах ПАО „Газпром“»
  opoGroups?: NaksOpoGroupScope[]; // Группы ТУ ОПО и пункты
  materialScopes?: NaksMaterialScope[]; // Раздельные допуски по Ø и S в разрезе групп сталей
  scopeColumns?: NaksAttestationScopeColumn[]; // Многоколоночная «Область распространения аттестации» (стр. 3 бланка НАКС)
  lastWorkConfirmationDate?: string; // Стр. 4: дата последней отметки «Сведения о работе сварщика» (раз в 6 мес.)
  seamTypes?: string[]; // Вид шва: СШ, УШ
  detailTypes?: string[]; // Вид деталей: Т, Л, Л+Т, С, Л+С, С+С, П
  jointRootTypes?: string[]; // Вид соединения / корень: ос, дс, ос (бп), ос (сп), ос (оп), дс (бз), дс (зк)
  weldingPositions?: string[]; // Положения при сварке: Н1, Н2, Г, В1, В2, Н45, П1, П2
  electrodeCoatingTypes?: string[]; // Типы покрытий электродов (для РД): Б, А, Р, РА, РБ, РЦ, Ц
  weldingMaterialsText?: string; // Сварочные материалы (текст по бланку)
  rodAxisPositions?: string[]; // Положение осей стержней: В, Г, Н
  rebarJointTypes?: string[]; // Типы сварного соединения арматуры: С21-Рн, С23-Рэ, Н1-Рш, К3-Рп, Т12-Рз
  protocolNumber?: string; // № протокола аттестации НАКС
  protocolDate?: string; // Дата протокола аттестации (YYYY-MM-DD / ДД.ММ.ГГ)
  protocolKind?: string; // Вид аттестации (Первичная, Периодическая, Дополнительная, Внеочередная)
  attestationPlace?: string; // Место проведения аттестации (напр. ТОР-5АЦ, 8АП)
  specialPrepCert?: string; // Удостоверение о спецподготовке (напр. ТОР-1ЦСП-I-22889 от 04.11.2024 г.)
  attestationCenter?: string; // Аттестационный центр (АЦ НАКС)
  attestationComplianceNumber?: string; // Аттестат соответствия АЦ № (напр. АС-САСв-133)
  attestationComplianceExpiryDate?: string; // Срок действия аттестата соответствия АЦ
  naksCheckUrl?: string; // Ссылка на проверку удостоверения в реестре НАКС (с QR-кода)
}

/**
 * Результаты контроля качества конкретного контрольного сварного соединения (КСС) в Допускном листе
 */
export interface AdmissionSheetKssControl {
  kssStamp: string; // Клеймо КСС (напр. ДС-13)
  vikResult?: string; // Результат и № заключения ВИК
  rkResult?: string; // Результат и № заключения РК
  uzkResult?: string; // Результат и № заключения УЗК
}

/**
 * Допускной лист сварщика по результатам сварки и контроля КСС (СТО Газпром 15-1.1-002-2023)
 */
export interface WelderAdmissionSheet {
  id: string;
  number: string; // № допускного листа (напр. А-11)
  date?: string; // Дата оформления (YYYY-MM-DD)
  objectName?: string; // Объект строительства (напр. КС-9 «Дальнереченская»)
  naksCertNumber?: string; // № удостоверения НАКС, к которому привязан ДЛ

  // Раздел 2: Данные о сварке (наплавке) КСС
  weldingType: WeldingType; // Вид (способ) сварки КСС
  ntdAndTechCards?: string; // Шифр НД по сварке и ОТК
  kssStamps?: string; // Клейма КСС (напр. ДС-13; ДС-14)
  kssMaterialGrade?: string; // Группа и класс прочности / марка стали КСС (напр. 2 (М03), К60)
  kssDetailType?: string; // Вид свариваемых деталей (Т, Л, Л+Т)
  kssSeamType?: string; // Тип шва (СШ, УШ)
  kssWeldLayers?: string; // Слой шва (К, Зп, О)
  kssDiameterMm?: number; // Диаметр КСС, мм
  kssWallThicknessMm?: number; // Толщина стенки КСС, мм
  kssJointType?: string; // Тип и вид соединения (С; ос(бп))
  kssPosition?: string; // Положение при сварке КСС (В1, Н45 и т.д.)
  kssEquipment?: string; // Сварочное оборудование
  kssElectrodes?: string; // Вид покрытия и марка электродов
  kssFillerWire?: string; // Марка присадочной проволоки
  kssShieldingGas?: string; // Марка защитного газа, флюса и др.
  kssNotes?: string; // Дополнительная информация о КСС

  // Раздел 3: Контроль качества КСС
  controlNtd?: string; // НД по контролю (напр. СТО Газпром 15-1.3-004-2023 изм. 1)
  controlResults: AdmissionSheetKssControl[]; // Таблица заключений ВИК / РК / УЗК

  // Раздел 4: Область распространения КСС
  scopeWeldingType?: WeldingType; // Способ сварки в области распространения
  scopeElementCombinations?: string[]; // Сочетания деталей: Т+Т, Т+СДТ, СДТ+СДТ, Т+ЗРА, СДТ+ЗРА
  scopeSeamTypes?: string[]; // Типы швов: СШ, УШ
  scopeWeldLayers?: string[]; // Слои шва: К, П, Зп, О
  scopeSteelGroups?: string[]; // Группы свариваемых сталей: 1(М01), 2(М03), 1(М01)+2(М03)
  scopeMaterialsText?: string; // Сварочные материалы в области распространения
  scopeElectrodeCoatings?: string[]; // Типы покрытий электродов: Б, Р, РЦ и т.д.
  scopeMinWallThicknessMm?: number; // Толщина деталей от, мм
  scopeMaxWallThicknessMm?: number; // Толщина деталей до, мм (undefined = «и выше»)
  scopeMinDiameterMm?: number; // Наружный диаметр от, мм
  scopeMaxDiameterMm?: number; // Наружный диаметр до, мм (undefined = «и выше»)
  scopePositions?: string[]; // Положения при сварке: В1, Н1 и т.д.
  scopeJointRootTypes?: string[]; // Вид соединения: ос (бп), ос (сп), дс (зк)
  scopeEquipmentText?: string; // Сварочное оборудование в области распространения
  maxWallThicknessRatio?: number; // Допустимая разнотолщинность (по умолчанию 2.0)
  requireInnerRootBackweldDn1000?: boolean; // Подварка корня изнутри для разнотолщинных стыков DN ≥ 1000

  // Подписанты и утверждение
  approverTitle?: string;
  approverName?: string;
  contractorRepTitle?: string;
  contractorRepName?: string;
  pilRepTitle?: string;
  pilRepName?: string;
  customerSkRepTitle?: string;
  customerSkRepName?: string;
}

export type WelderDocumentType = 'NAKS_CERT' | 'ADMISSION_SHEET' | 'OTHER';

/**
 * Метаданные прикреплённого скана документа сварщика (удостоверение НАКС, допускной лист и др.)
 */
export interface WelderDocumentMeta {
  id: string;
  welderId: string;
  docType: WelderDocumentType;
  documentRef?: string; // Привязка к № удостоверения НАКС или № допускного листа
  title?: string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  sha256Hash: string;
  notes?: string;
  uploadedById?: string | null;
  uploadedByName?: string;
  createdAt?: string;
}

/**
 * Профиль сварщика или сварочной бригады в разделе «Технология сварочного производства»
 */
export interface WelderProfile {
  id?: string;
  version?: number;
  stamp: string; // Личное клеймо сварщика (напр. А142) или бригадное клеймо (напр. БР-01)
  isBrigade?: boolean; // Признак бригадного клейма
  brigadeMembers?: string[]; // Клейма сварщиков, входящих в бригаду
  fullName: string; // ФИО сварщика (или состав бригады)
  birthDate?: string; // Дата рождения сварщика (YYYY-MM-DD)
  qualificationGrade?: string; // Разряд сварщика (напр. 5 разряд)
  weldingExperience?: string; // Стаж работы по сварке (п. 1.3 допускного листа, напр. «18 месяцев»)
  stampOrderNumber?: string; // № приказа о присвоении клейма (Форма 2.3 ВСН)
  stampOrderDate?: string; // Дата приказа о присвоении клейма (YYYY-MM-DD / ДД.ММ.ГГ)
  kssJournalNumber?: string; // № журнала учёта и проверки качества КСС (Форма 5 ГОСТ)
  certNumber: string; // № основного удостоверения НАКС (для совместимости)
  certIssueDate?: string; // Дата выдачи удостоверения (YYYY-MM-DD / ДД.ММ.ГГ)
  certExpiryDate?: string; // Срок действия удостоверения (YYYY-MM-DD / ДД.ММ.ГГ)
  lastWorkConfirmationDate?: string; // Стр. 4: дата последней отметки о работе (каждые 6 мес.)
  attestationArea?: string; // Область аттестации (способ сварки, группа сталей, Ø и S, НТД)
  admissionSheetNumber?: string; // № основного / последнего допускного листа (для совместимости)
  admissionSheetDate?: string; // Дата основного / последнего допускного листа (YYYY-MM-DD / ДД.ММ.ГГ)
  admissionSheets?: WelderAdmissionSheet[]; // Полный перечень допускных листов (КСС) сварщика с областью распространения
  documents?: WelderDocumentMeta[]; // Прикреплённые сканы документов (НАКС, допускные листы, прочее)
  allowedMethods: WeldingType[];
  naksCerts?: WelderNaksCert[]; // Перечень удостоверений НАКС (поддерживается несколько корочек на один способ: ОПО, ПАО «Газпром» и др.)
  crewForeman?: string; // Устаревшее поле (не заполняется у сварщика; ответственное лицо назначается на стык)
  // Аттестационные параметры НАКС (для автоматической валидации параметров стыка)
  steelGroups?: string[]; // Группы свариваемых сталей (напр. ['М01', 'М03', 'М03+М01', 'М11'])
  minDiameterMm?: number; // Мин. аттестованный диаметр, мм
  maxDiameterMm?: number; // Макс. аттестованный диаметр, мм (undefined = «и выше»)
  minWallThicknessMm?: number; // Мин. аттестованная толщина стенки, мм
  maxWallThicknessMm?: number; // Макс. аттестованная толщина стенки, мм (undefined = «и выше»)
  recordStatus?: RecordStatus;
  createdById?: string | null;
}

/**
 * Правило выбора минимальной температуры подогрева по ТК в зависимости от температуры воздуха
 */
export interface PreheatRegimeRule {
  ambientMinC: number | null; // Нижний предел T возд., °C (null = ниже верхнего предела)
  ambientMaxC: number; // Верхний предел T возд., °C
  minPreheatTempC: number; // Мин. требуемая температура подогрева, °C (0 = не требуется)
  maxPreheatTempC?: number | null; // Макс. допустимая температура подогрева, °C (коридор подогрева)
  conditionLabel: string; // Текстовое описание диапазона
}

export type JointKind = 'Стыковое' | 'Угловое';
export type ElementCombination =
  | 'Труба+Труба'
  | 'Труба+СДТ'
  | 'СДТ+СДТ'
  | 'Труба+ЗРА'
  | 'СДТ+ЗРА';

export type TechCardApprovalStatus =
  | 'Черновик'
  | 'На согласовании'
  | 'Утверждена'
  | 'Архив';

export type TechCardDocumentType =
  | 'TECH_CARD_SCAN'
  | 'APPROVAL_SHEET'
  | 'APPENDIX'
  | 'OTHER';

export interface TechCardDocumentMeta {
  id: string;
  techCardId: string;
  docType: TechCardDocumentType;
  title?: string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  sha256Hash: string;
  notes?: string;
  uploadedById?: string | null;
  uploadedByName?: string;
  createdAt?: string;
}

export interface TechCardThermalWeatherRegime {
  interpassMinTempC?: number | null;
  interpassMaxTempC?: number | null;
  windShelterThresholdMs?: number | null;
  shelterOnPrecipitation?: boolean;
  extremeColdThresholdC?: number | null;
  extremeColdNotes?: string;
  insulationBeltRequired?: boolean;
  insulationCoolToAmbientDeltaC?: number | null;
}

export interface TechCardInterruptionPolicy {
  mode: 'continuous_only' | 'allowed_with_conditions';
  minFillFraction?: string;
  maxPauseHours?: number | null;
  requireReheatBeforeResume?: boolean;
  requireInsulationDuringPause?: boolean;
  notes?: string;
}

export interface TechCardApprovalSignatory {
  role: string;
  position?: string; // Должность подписанта (с автоподстановкой)
  organization?: string;
  fullName?: string;
  signedDate?: string;
}

/**
 * Технологическая карта (ТК) на сварку в разделе «Технология сварочного производства»
 */
export interface TechCardItem {
  id: string;
  version?: number;
  facilityId?: string | null; // Привязка к ID объекта строительства
  objectName?: string; // Привязка к объекту строительства
  number: string; // Шифр ТК (напр. ЛГСС-РД-9478)
  title: string; // Наименование ТК
  weldingType: WeldingType; // Способ сварки
  jointKind: JointKind; // Тип соединения ('Стыковое' | 'Угловое')
  elementCombination: ElementCombination; // Основное сочетание элементов (для обратной совместимости)
  elementCombinations?: ElementCombination[]; // Полный набор охватываемых сочетаний элементов
  ntd: string; // НТД на сварку
  steelGroup: string; // Группа и марки свариваемых сталей
  steelStrengthClass?: string; // Класс прочности сталей (напр. К42–К54)
  maxCarbonEquivalent?: number | null; // Максимальный углеродный эквивалент C_IIW, %
  minDiameterMm: number; // Мин. диаметр свариваемых элементов, мм
  maxDiameterMm: number; // Макс. диаметр свариваемых элементов, мм
  minWallThicknessMm: number; // Мин. толщина стенки, мм
  maxWallThicknessMm: number; // Макс. толщина стенки, мм
  maxJoinedWallThicknessMm?: number | null; // Предельная номинальная толщина присоединяемой детали Sn макс, мм
  elem1MinDiameterMm?: number | null; // Мин. диаметр Элемента 1, мм
  elem1MaxDiameterMm?: number | null; // Макс. диаметр Элемента 1, мм
  elem1MinWallThicknessMm?: number | null; // Мин. толщина стенки Элемента 1, мм
  elem1MaxWallThicknessMm?: number | null; // Макс. толщина стенки Элемента 1, мм
  elem2MinDiameterMm?: number | null; // Мин. диаметр Элемента 2, мм
  elem2MaxDiameterMm?: number | null; // Макс. диаметр Элемента 2, мм
  elem2MinWallThicknessMm?: number | null; // Мин. толщина стенки Элемента 2, мм
  elem2MaxWallThicknessMm?: number | null; // Макс. толщина стенки Элемента 2, мм
  recommendedMaterials: string; // Применяемые сварочные материалы (сводно)
  rootPassMaterials?: string; // Сварочные материалы на корневой слой (опционально)
  rootPassElectrodeDiameterMm?: number | null; // Диаметр электрода для корневого слоя, мм
  fillPassMaterials?: string; // Сварочные материалы на заполняющие слои (опционально)
  fillPassElectrodeDiameterMm?: number | null; // Диаметр электрода для заполняющих слоёв, мм
  capPassMaterials?: string; // Сварочные материалы на облицовочный слой (опционально)
  capPassElectrodeDiameterMm?: number | null; // Диаметр электрода для облицовочного слоя, мм
  minElectrodeDiameterMm?: number | null; // Мин. допустимый диаметр (толщина) электрода, мм
  maxElectrodeDiameterMm?: number | null; // Макс. допустимый диаметр (толщина) электрода, мм
  minWeldersCount?: number | null; // Минимальное количество сварщиков на стык
  requiredOpoGroups?: NaksOpoGroupScope[]; // Требуемые пункты ОПО НАКС (напр. НГДО п. 3)
  requiredSupervisorLevel?: string; // Требуемый уровень специалистов сварочного производства
  preheatRules: PreheatRegimeRule[]; // Режимы подогрева при разных T окр. среды
  thermalWeatherRegime?: TechCardThermalWeatherRegime; // Межслойная T, ветер, осадки, мороз, термопояс
  interruptionPolicy?: TechCardInterruptionPolicy; // Политика перерывов при сварке
  documentCode?: string; // Код / обозначение документа
  revision?: string; // Номер редакции / изменения
  isSpecialProcess?: boolean; // Отметка «Особо ответственный процесс»
  approvalStatus?: TechCardApprovalStatus; // Статус согласования ТК
  approvedDate?: string; // Дата утверждения (YYYY-MM-DD)
  approvalSignatories?: TechCardApprovalSignatory[]; // Согласующие стороны
  documents?: TechCardDocumentMeta[]; // Прикреплённые PDF/сканы ТК
  documentsCount?: number; // Число прикреплённых файлов ТК
  recordStatus?: RecordStatus;
  createdById?: string | null;
}

/**
 * Перечень сварочных материалов с сертификатами и датами проведения входного контроля (ВК)
 */
export interface WeldingMaterialCertificate {
  id: string;
  version?: number;
  facilityId?: string | null; // Привязка к ID объекта строительства
  objectName?: string; // Привязка к объекту строительства
  brandAndDiameter: string; // Марка и диаметр (напр. Св-08Г2С Ø2.0 / УОНИ-13/55 Ø3.0)
  diameterMm?: number | null; // Диаметр сварочного материала (электрода / проволоки), мм
  electrodeLengthMm?: number | null; // Длина электрода L, мм
  materialType: 'Проволока сварочная' | 'Электроды покрытые' | 'Защитный газ' | 'Комбинированный комплект (РАД+РД)';
  weldingMethod: WeldingType;
  batchNumber: string; // Партия / плавка
  certificateNumber: string; // № сертификата качества
  incomingControlAct: string; // № акта входного контроля
  incomingControlDate: string; // Дата проведения входного контроля (YYYY-MM-DD / ДД.ММ.ГГ)
  lrvCode?: string; // Связанный код ЛРВ проекта
  incomingControlActId?: string; // Ссылка на проведённый акт ВК
  electrodeCoatingType?: string; // Тип покрытия электрода: Б, Р, РЦ, Ц, А, РА, РБ
  isGazpromApproved?: boolean; // Включён в Реестр сварочных материалов ПАО «Газпром»
  gazpromRegistryNumber?: string; // № свидетельства / записи в Реестре ПАО «Газпром»
  status: 'Допущен в производство' | 'На испытании';
  recordStatus?: RecordStatus;
  createdById?: string | null;
}

export interface InspectorProfile {
  fullName: string;
  certLevel: string; // Уровень аттестации (II ур. ВИК/РК/УЗК)
  labName: string;
}

/**
 * Сварной стык (содержит >30 полей проектной и производственной информации)
 */
export interface WeldJoint {
  id: string;
  lineId?: string;
  facilityId?: string;
  testCircuitId?: string | null;
  // Архитектурная привязка (из лайнлиста, нередактируемый справочный блок для созданного стыка)
  objectName: string;
  rdCode: string;
  contour: string;
  lineNumber: string;
  uniqueLineId: string; // Связка символов после последней точки в шифре + дефис + полный номер линии (напр. 001-ТХ3-ФП1.2/1)

  // 1. Вносимые на этапе подготовки производства
  jointNumber: string; // 010, 020... или доп. стыки 011, 012
  isSupplementary?: boolean; // Признак дополнительного стыка
  jointKind?: 'Стыковое' | 'Угловое'; // Тип соединения (стыковое / угловое)
  jointType: JointType; // Монтажный | Цеховой
  diameterMm: number; // Диаметр стыка в мм
  diameterInch: string; // Дюйм-диаметр
  equivDiameterInch?: number; // Эквивалентный дюйм-диаметр (Метод А: EDI = D_inch * K_толщ(S))
  wallThickness: number; // Толщина стенки, мм

  // Элемент 1
  lrv1Code: string; // Код ЛРВ 1
  elem1Name: string; // Краткое наименование элемента 1
  elem1Material: string; // Материал элемента 1
  elem1Ntd: string; // НТД элемента 1
  elem1DiameterMm?: number; // Стыкуемый диаметр элемента 1, мм
  elem1WallThickness?: number; // Стыкуемая толщина стенки элемента 1, мм
  elem1FactoryNumber?: string; // Заводской номер элемента 1 (вручную заполняет инженер ПТО)
  elem1SerialNumber?: string; // Серийный/заводской номер элемента 1
  elem1Manufacturer?: string; // Завод-изготовитель элемента 1 (из базы ЛРВ)
  elem1Length?: string; // Длина элемента 1, м (вручную заполняется в паспорте и реестре стыков, попадает в журнал по СТО)
  elem1CertNumber?: string; // № сертификата качества элемента 1 (заводской сертификат на трубу/деталь)
  elem1HeatNumber?: string; // № плавки элемента 1
  elem1BatchNumber?: string; // № партии элемента 1

  // Элемент 2
  lrv2Code: string; // Код ЛРВ 2
  elem2Name: string; // Краткое наименование элемента 2
  elem2Material: string; // Материал элемента 2
  elem2Ntd: string; // НТД элемента 2
  elem2DiameterMm?: number; // Стыкуемый диаметр элемента 2, мм
  elem2WallThickness?: number; // Стыкуемая толщина стенки элемента 2, мм
  elem2FactoryNumber?: string; // Заводской номер элемента 2 (вручную заполняет инженер ПТО)
  elem2SerialNumber?: string; // Серийный/заводской номер элемента 2
  elem2Manufacturer?: string; // Завод-изготовитель элемента 2 (из базы ЛРВ)
  elem2Length?: string; // Длина элемента 2, м (вручную заполняется в паспорте и реестре стыков, попадает в журнал по СТО)
  elem2CertNumber?: string; // № сертификата качества элемента 2 (заводской сертификат на трубу/деталь)
  elem2HeatNumber?: string; // № плавки элемента 2
  elem2BatchNumber?: string; // № партии элемента 2

  // 2. Вносимые на этапе производства работ (сварка)
  weldingType: string; // Вид сварки (РАД, РД, РАД+РД, МП, АФ, АПГ)
  gostJointType?: string; // Тип сварного соединения по ГОСТ 16037-80 (напр. С17, С21, С8, У19, Т8)
  weldingPosition?: string; // Положение при сварке по системе НАКС (напр. В1, В2, Г, Н1, Н2, Н45, П1, П2, С)
  weldingDate: string; // Дата сварки (YYYY-MM-DD)
  welderStamp: string; // Клеймо сварщика (или список клейм / бригадное клеймо)
  welderStampsList?: string[]; // Массив личных клейм сварщиков (при сварке несколькими сварщиками)
  brigadeStamp?: string; // Бригадное клеймо (если применимо)
  weldingMaterials: string; // Сварочные материалы
  ambientTemp: string; // Температура окружающей среды, °C (наблюдения реальной метеостанции или пустая строка при отсутствии)
  weatherSource?: string; // Источник метеонаблюдений (станция, WMO ID) или статус отсутствия данных
  preheatTemp?: string; // Температура подогрева, °C (заполняется вручную инженером, проверяется по ТК и T возд.)
  responsiblePerson: string; // Ответственное лицо (мастер, прораб)
  welderFullName: string; // ФИО сварщика(ов) — подтягивается автоматически по клейму
  welderCertNumber: string; // № удостоверения сварщика(ов) — подтягивается автоматически по клейму
  techCardNumber: string; // № технологической карты (из выпадающего списка ТК)

  // 3. Контроль ВИК (4 поля)
  vikResult: ControlResult; // Результат контроля ВИК
  vikDate: string; // Дата контроля ВИК
  vikInspector: string; // ФИО дефектоскописта ВИК
  vikReportNumber?: string; // Графа 21: № заключения (акта) контроля ВИК

  // 4. Неразрушающий контроль НК (5 полей + статус заявки)
  labRequestStatus?: JointLabRequestStatus; // Статус заявки на НК в реестре стыков
  ndtType: NdtMethod; // Тип неразрушающего контроля
  ndtDate: string; // Дата контроля НК
  ndtResult: ControlResult; // Результат НК
  ndtInspector: string; // ФИО дефектоскописта НК
  ndtReportNumber?: string; // Графа 25 СТО Газпром / Графа 16 ГОСТ 32569: № заключения неразрушающего контроля

  // 5. Дублирующий контроль (5 полей)
  dupNdtType: NdtMethod; // Тип дублирующего контроля
  dupNdtDate: string; // Дата дублирующего контроля
  dupNdtResult: ControlResult; // Результат дублирующего контроля
  dupNdtInspector: string; // ФИО дефектоскописта дубл. контроля
  dupNdtReportNumber?: string; // Графа 29: № заключения дублирующего контроля

  // 6. Дополнительные графы журнала сварки по ГОСТ 32569-2013
  rootWeldControl?: string; // Графа 10: Отметка о контроле корня шва
  steeloscopyInfo?: string; // Графа 11: Стилоскопирование металла шва, N заключения, дата
  heatTreatOperator?: string; // Графа 12: Ф.И.О. оператора термиста, личное клеймо
  heatTreatDiagramNumber?: string; // Графа 13: № диаграммы по журналу термообработки сварных соединений
  hardnessTestInfo?: string; // Графа 14: Твердость металла шва, N заключения, дата
  ferritePhaseInfo?: string; // Графа 17: Результаты измерения ферритной фазы в металле шва, N заключения, дата
  labConclusions?: LabConclusionsMap; // Раздельные заключения ЛНК по методам (ВИК/РК/УЗК/ПВК)

  // 7. Сведения о проведении ремонта (СТО Газпром графы 32–37, ГОСТ 32569 графа 15)
  repairAction?: 'Ремонт' | 'Вырезано' | string; // Графа 32: Отремонтировано, вырезано
  repairDate?: string; // Графа 33: Дата устранения дефекта (YYYY-MM-DD)
  repairTechCard?: string; // Графа 34: Номер ОТК ремонта (техкарта на ремонт)
  repairWelderStamp?: string; // Графа 35: Номер шифра (клеймо) ремонтного сварщика
  repairForeman?: string; // Графа 36: Фамилия мастера (прораба) ремонта
  repairLengthMm?: number; // Суммарная длина участка(ов) выборки дефекта при ремонте, мм (по п. 19.4 СТО 15-1.1-002 <= Pi*D/6)
  repairDefectType?: string; // Характер исправляемого дефекта (поры, шлаковые включения, подрез, непровар)
  repairCount?: number; // Количество выполненных ремонтов стыка (разрешен строго 1 ремонт, повторный ремонт запрещен)

  // 8. Приемка сварного соединения после ремонта (СТО Газпром графы 38–48)
  // Контроль ВИК после ремонта (графы 38–40)
  repairVikNumber?: string; // Графа 38: № заключения ВИК после ремонта
  repairVikDate?: string; // Графа 39: Дата ВИК после ремонта (YYYY-MM-DD)
  repairVikResult?: ControlResult; // Графа 40: Результат ВИК после ремонта
  repairVikInspector?: string; // Дефектоскопист ВИК после ремонта

  // Контроль физическими методами (основной) после ремонта (графы 41–44)
  repairNdtType?: NdtMethod; // Графа 41: Вид НК после ремонта (РК, УЗК, ПВК и т.д.)
  repairNdtNumber?: string; // Графа 42: № заключения НК после ремонта
  repairNdtDate?: string; // Графа 43: Дата НК после ремонта (YYYY-MM-DD)
  repairNdtResult?: ControlResult; // Графа 44: Результат НК после ремонта
  repairNdtInspector?: string; // Дефектоскопист НК после ремонта

  // Контроль физическими методами (дублирующий) после ремонта (графы 45–48)
  repairDupNdtType?: NdtMethod; // Графа 45: Вид дублирующего НК после ремонта
  repairDupNdtNumber?: string; // Графа 46: № заключения дубл. НК после ремонта
  repairDupNdtDate?: string; // Графа 47: Дата дубл. НК после ремонта (YYYY-MM-DD)
  repairDupNdtResult?: ControlResult; // Графа 48: Результат дубл. НК после ремонта
  repairDupNdtInspector?: string; // Дефектоскопист дубл. НК после ремонта

  // Метаданные, жизненный цикл и оптимистическая блокировка (OCC)
  recordStatus?: RecordStatus;
  createdById?: string | null;
  version?: number;
  updatedAt: string;
  updatedBy: string;
}

export type WeldJointFieldKey = keyof Omit<
  WeldJoint,
  | 'id'
  | 'version'
  | 'recordStatus'
  | 'createdById'
  | 'isSupplementary'
  | 'elem1DiameterMm'
  | 'elem1WallThickness'
  | 'elem2DiameterMm'
  | 'elem2WallThickness'
  | 'welderStampsList'
  | 'brigadeStamp'
  | 'rootWeldControl'
  | 'steeloscopyInfo'
  | 'heatTreatOperator'
  | 'heatTreatDiagramNumber'
  | 'hardnessTestInfo'
  | 'ferritePhaseInfo'
  | 'updatedAt'
  | 'updatedBy'
>;

export interface OptimisticFieldDiff {
  fieldKey: string;
  fieldLabel: string;
  baseValue: string;
  clientValue: string;
  serverValue: string;
  isDirectCollision: boolean;
}

export interface OptimisticLockConflictPayload {
  entityType: 'joint' | 'line' | 'lrv' | 'welder' | 'tech_card' | 'material';
  entityId: string;
  entityTitle: string;
  expectedVersion: number;
  actualServerVersion: number;
  serverUpdatedBy: string;
  serverUpdatedAt: string;
  baseRecord?: WeldJoint | null;
  clientRecord: WeldJoint;
  serverRecord: WeldJoint;
  autoMergedRecord: WeldJoint;
  fieldDiffs: OptimisticFieldDiff[];
}

export interface ServerDbMetadata {
  engine: string;
  journalMode: string;
  dbFilePath: string;
  globalRevision: number;
  lastUpdatedAt: string;
  lastUpdatedBy: string;
  lastAction: string;
  counts: {
    joints: number;
    projectLineList: number;
    lrvCatalog: number;
    welders: number;
    techCards: number;
    weldingMaterials: number;
    userAccounts: number;
    auditLogs: number;
  };
  activeSessions: {
    sessionId: string;
    login: string;
    fullName: string;
    role: string;
    lastSeenAt: string;
  }[];
}

export interface ColumnDefinition {
  key: WeldJointFieldKey;
  label: string;
  shortLabel?: string;
  group: 'project_id' | 'prep' | 'welding' | 'vik' | 'ndt' | 'dup_ndt' | 'repair' | 'repair_ndt';
  groupLabel: string;
  minWidth: number;
  isNumeric?: boolean;
  isSticky?: boolean;
}

export interface ColumnTemplate {
  id: string;
  name: string;
  description: string;
  isSystem?: boolean;
  columnOrder: WeldJointFieldKey[];
  visibleColumns: WeldJointFieldKey[];
  customWidths?: Partial<Record<WeldJointFieldKey, number>>;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  userLogin: string;
  userFullName: string;
  userRole: string;
  jointId: string;
  jointNumber: string;
  uniqueLineId: string;
  rdCode: string;
  fieldKey: string;
  fieldLabel: string;
  oldValue: string;
  newValue: string;
  operationType:
    | 'single_edit'
    | 'bulk_edit'
    | 'create_joint'
    | 'delete_joint'
    | 'cross_rd_lrv'
    | 'batch_upload'
    | 'lrv_superseded'
    | 'linelist_change'
    | 'user_created'
    | 'user_modified'
    | 'user_deleted'
    | 'project_purged'
    | 'record_status_changed'
    | 'record_unlocked'
    | 'test_circuit_change';
}

export interface UserAccount {
  id?: string;
  login: string;
  password?: string;
  fullName: string;
  role: string;
  systemRole?: SystemRole;
  departmentCode?: DepartmentCode;
  backendRole?: SystemRole | 'ADMIN' | 'PTO' | 'OGS' | 'PIL' | 'VIEWER';
  department: string;
  positionTitle?: string;
  isActive?: boolean;
  sessionNumber: number;
  version?: number;
  isAdmin?: boolean;
  passwordHash?: string;
  passwordSalt?: string;
  mustChangePassword?: boolean;
}

export const ANONYMOUS_USER: UserAccount = {
  login: '',
  fullName: 'Неавторизованный пользователь',
  role: 'Гость',
  systemRole: 'VIEWER',
  departmentCode: 'SK',
  backendRole: 'VIEWER',
  department: 'Строительный контроль',
  isActive: true,
  sessionNumber: 0,
};

export interface UserSessionInfo {
  id: string;
  deviceLabel: string;
  ipAddress?: string | null;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface AdminUserSessionInfo extends UserSessionInfo {
  userId: string;
  userLogin: string;
  userFullName: string;
  userRole: SystemRole;
  userDepartment: DepartmentCode;
}

export type ExecutiveDocStatus = 'IN_WORK' | 'SIGNED';

/**
 * Строка раздела «Проект (лайнлист)» (проектные параметры, статус ИД и ответственный инженер ПТО).
 * Поля «Уровень качества» (qualityLevel) и «Категория трубопровода» (pipelineCategory) могут быть пустыми.
 */
export interface ProjectLineItem {
  id: string;
  facilityId?: string;
  objectName: string; // 1. Название объекта
  rdCode: string; // 2. Шифр РД
  lineNumber: string; // 3. Номер линии
  uniqueLineId: string; // Авто-связка (напр. 001-TX3-ФП1.2/1)
  lineName: string; // 4. Наименование линии
  product: string; // 5. Продукт
  testContour: string; // 6. Контур испытания
  weldingNtd: string; // 7. НТД на сварку
  controlNtd: string; // 8. НТД на контроль
  qualityLevel: string; // 9. Уровень качества (может быть пустым "")
  pipelineCategory: string; // 10. Категория трубопровода (может быть пустой "")
  workingPressure: string; // 11. Рабочее давление
  workingTemperature: string; // 12. Температура
  rkPercent: number; // 13. Процент контроля РК
  uzkPercent: number; // 14. Процент контроля УЗК
  pvkPercent: number; // 15. Процент контроля ПВК
  manualStatus?: string; // 16. Статус из Excel (если по линии ещё нет стыков в базе)
  testDate: string; // 17. Дата испытания (хранится YYYY-MM-DD или ДД.ММ.ГГ, отображается ДД.ММ.ГГ)
  idStatus?: ExecutiveDocStatus; // Статус исполнительной документации (В работе / Подписана)
  responsiblePto?: string; // Ответственный инженер ПТО
  weatherStationId?: string; // Привязка к метеостанции РФ (weather_stations.id)
  weatherStationName?: string; // Название метеостанции (WMO)
  recordStatus?: RecordStatus;
  createdById?: string | null;
  version?: number;
}

export type LineListColumnKey =
  | 'objectName'
  | 'rdCode'
  | 'lineNumber'
  | 'lineName'
  | 'product'
  | 'testContour'
  | 'weldingNtd'
  | 'controlNtd'
  | 'qualityLevel'
  | 'pipelineCategory'
  | 'workingPressure'
  | 'workingTemperature'
  | 'rkPercent'
  | 'uzkPercent'
  | 'pvkPercent'
  | 'actualLength'
  | 'readinessProgress'
  | 'computedStatus'
  | 'idStatus'
  | 'responsiblePto'
  | 'testDate';

export interface WeatherStationItem {
  id: string;
  wmoId: string;
  usaf?: string;
  wban?: string;
  name: string;
  nameEn?: string;
  region?: string;
  latitude: number;
  longitude: number;
  isActive: boolean;
  distanceKm?: number;
  matchedSettlement?: string;
}

export interface WeatherStationAliasItem {
  id?: string;
  settlementName: string;
  stationId: string;
  distanceKm?: number;
}

export interface WeatherDailyItem {
  id: string;
  stationId: string;
  obsDate: string;
  tMin?: number | null;
  tMax?: number | null;
  tMean?: number | null;
  source: string;
  updatedAt?: string;
}

export interface ResponsibleForeman {
  id: string;
  version?: number;
  fullName: string;
  position?: string;
  naksLevel: string;
  certNumber: string;
  certDate?: string;
  naksExpiryDate?: string;
  opoGroups?: NaksOpoGroupScope[];
  recordStatus?: RecordStatus;
  createdById?: string | null;
}
