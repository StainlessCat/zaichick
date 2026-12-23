import {
  PreheatRegimeRule,
  TechCardItem,
  WelderProfile,
  WeldingMaterialCertificate,
  WeldJoint,
} from '../types/welding';
import { normalizeStampString } from './weldersDirectory';

export const DEFAULT_PREHEAT_RULES: PreheatRegimeRule[] = [
  {
    ambientMinC: -60,
    ambientMaxC: -5,
    minPreheatTempC: 150,
    conditionLabel: 'При T возд. от -60 °C до -5 °C: подогрев ≥ +150 °C',
  },
  {
    ambientMinC: -4.9,
    ambientMaxC: 5,
    minPreheatTempC: 100,
    conditionLabel: 'При T возд. от -4.9 °C до +5 °C: подогрев ≥ +100 °C',
  },
  {
    ambientMinC: 5.1,
    ambientMaxC: 50,
    minPreheatTempC: 0,
    conditionLabel: 'При T возд. от +5.1 °C до +50 °C: подогрев не требуется',
  },
];

export function getTechCardElementCombinations(
  tc: Pick<TechCardItem, 'elementCombination' | 'elementCombinations'>
): import('../types/welding').ElementCombination[] {
  if (Array.isArray(tc.elementCombinations) && tc.elementCombinations.length > 0) {
    return Array.from(new Set(tc.elementCombinations));
  }
  return [tc.elementCombination || 'Труба+Труба'];
}

export function formatPreheatConditionLabel(
  rule: Pick<
    PreheatRegimeRule,
    'ambientMinC' | 'ambientMaxC' | 'minPreheatTempC' | 'maxPreheatTempC'
  >
): string {
  const hasMin =
    rule.ambientMinC !== null &&
    rule.ambientMinC !== undefined &&
    !Number.isNaN(rule.ambientMinC);
  const maxVal = Number(rule.ambientMaxC);
  const maxStr = Number.isNaN(maxVal)
    ? '—'
    : maxVal > 0
      ? `+${maxVal}`
      : `${maxVal}`;

  let ambientPrefix: string;
  if (!hasMin) {
    ambientPrefix = `При T возд. ниже ${maxStr} °C`;
  } else {
    const minVal = Number(rule.ambientMinC);
    const minStr = minVal > 0 ? `+${minVal}` : `${minVal}`;
    const isAllWeather = !Number.isNaN(maxVal) && minVal <= -55 && maxVal >= 45;
    ambientPrefix = isAllWeather
      ? 'Независимо от T возд.'
      : `При T возд. от ${minStr} °C до ${maxStr} °C`;
  }

  if (rule.minPreheatTempC > 0) {
    if (
      rule.maxPreheatTempC !== null &&
      rule.maxPreheatTempC !== undefined &&
      rule.maxPreheatTempC > rule.minPreheatTempC
    ) {
      return `${ambientPrefix}: подогрев +${rule.minPreheatTempC}…+${rule.maxPreheatTempC} °C`;
    }
    return `${ambientPrefix}: подогрев ≥ +${rule.minPreheatTempC} °C`;
  }
  return `${ambientPrefix}: подогрев не требуется`;
}

export interface TechCardElementBounds {
  elem1MinDiameterMm: number;
  elem1MaxDiameterMm: number;
  elem1MinWallThicknessMm: number;
  elem1MaxWallThicknessMm: number;
  elem2MinDiameterMm: number;
  elem2MaxDiameterMm: number;
  elem2MinWallThicknessMm: number;
  elem2MaxWallThicknessMm: number;
}

export function getTechCardElementBounds(tc: TechCardItem): TechCardElementBounds {
  return {
    elem1MinDiameterMm: tc.elem1MinDiameterMm ?? tc.minDiameterMm,
    elem1MaxDiameterMm: tc.elem1MaxDiameterMm ?? tc.maxDiameterMm,
    elem1MinWallThicknessMm: tc.elem1MinWallThicknessMm ?? tc.minWallThicknessMm,
    elem1MaxWallThicknessMm: tc.elem1MaxWallThicknessMm ?? tc.maxWallThicknessMm,
    elem2MinDiameterMm: tc.elem2MinDiameterMm ?? tc.minDiameterMm,
    elem2MaxDiameterMm: tc.elem2MaxDiameterMm ?? tc.maxDiameterMm,
    elem2MinWallThicknessMm: tc.elem2MinWallThicknessMm ?? tc.minWallThicknessMm,
    elem2MaxWallThicknessMm:
      tc.elem2MaxWallThicknessMm ?? tc.maxJoinedWallThicknessMm ?? tc.maxWallThicknessMm,
  };
}

export function syncTechCardSummaryBoundsFromElements(tc: TechCardItem): TechCardItem {
  const b = getTechCardElementBounds(tc);
  const e1MinD = b.elem1MinDiameterMm ?? 0;
  const e1MaxD = b.elem1MaxDiameterMm ?? 0;
  const e1MinS = b.elem1MinWallThicknessMm ?? 0;
  const e1MaxS = b.elem1MaxWallThicknessMm ?? 0;
  const e2MinD = b.elem2MinDiameterMm ?? e1MinD;
  const e2MaxD = b.elem2MaxDiameterMm ?? e1MaxD;
  const e2MinS = b.elem2MinWallThicknessMm ?? e1MinS;
  const e2MaxS = b.elem2MaxWallThicknessMm ?? e1MaxS;
  const minD = Math.min(e1MinD, e2MinD);
  const maxD = Math.max(e1MaxD, e2MaxD);
  const minS = Math.min(e1MinS, e2MinS);
  const maxS = Math.max(e1MaxS, e2MaxS);
  return {
    ...tc,
    elem1MinDiameterMm: b.elem1MinDiameterMm,
    elem1MaxDiameterMm: b.elem1MaxDiameterMm,
    elem1MinWallThicknessMm: b.elem1MinWallThicknessMm,
    elem1MaxWallThicknessMm: b.elem1MaxWallThicknessMm,
    elem2MinDiameterMm: b.elem2MinDiameterMm,
    elem2MaxDiameterMm: b.elem2MaxDiameterMm,
    elem2MinWallThicknessMm: b.elem2MinWallThicknessMm,
    elem2MaxWallThicknessMm: b.elem2MaxWallThicknessMm,
    minDiameterMm: minD,
    maxDiameterMm: maxD,
    minWallThicknessMm: minS,
    maxWallThicknessMm: maxS,
    maxJoinedWallThicknessMm:
      e2MaxS !== e1MaxS ? Math.max(e1MaxS, e2MaxS) : tc.maxJoinedWallThicknessMm ?? null,
  };
}

export interface TechCardObjectScope {
  objectName?: string;
  facilityId?: string | null;
}

export interface TechCardObjectScopeResult {
  scopedTechCards: TechCardItem[];
  unassignedTechCards: TechCardItem[];
}

/**
 * Фильтрует технологические карты строго по текущему объекту строительства.
 * В выборку попадают только ТК с явной привязкой к текущему объекту (по facilityId или objectName),
 * а также принудительно включённые номера (для уже сохранённого исторического стыка в паспорте).
 * Непривязанные ТК и ТК других объектов не подмешиваются.
 */
export function filterTechCardsByObject(
  techCards: TechCardItem[],
  selectedObjectName?: string | null,
  selectedFacilityId?: string | null,
  _joints?: WeldJoint[],
  includeTechCardNumbers?: string[]
): TechCardObjectScopeResult {
  const cleanSelectedName = (selectedObjectName || '').trim();
  const normSelectedFacId = (selectedFacilityId || '').trim().toLowerCase();

  if ((!cleanSelectedName || cleanSelectedName.toUpperCase() === 'ALL') && !normSelectedFacId) {
    return {
      scopedTechCards: techCards,
      unassignedTechCards: [],
    };
  }

  const normSelectedName =
    cleanSelectedName && cleanSelectedName.toUpperCase() !== 'ALL'
      ? cleanSelectedName.toLowerCase()
      : '';
  const forceIncludeSet = new Set(
    (includeTechCardNumbers || [])
      .map((n) => (n || '').trim().toLowerCase())
      .filter(Boolean)
  );

  const scopedTechCards: TechCardItem[] = [];
  const unassignedTechCards: TechCardItem[] = [];

  for (const tc of techCards) {
    const tcNumLower = (tc.number || '').trim().toLowerCase();
    if (tcNumLower && forceIncludeSet.has(tcNumLower)) {
      scopedTechCards.push(tc);
      continue;
    }

    const tcObjName = (tc.objectName || '').trim().toLowerCase();
    const tcFacId = (tc.facilityId || '').trim().toLowerCase();

    if (tcObjName || tcFacId) {
      const matchesFacId = Boolean(normSelectedFacId && tcFacId && tcFacId === normSelectedFacId);
      const matchesObjName = Boolean(normSelectedName && tcObjName && tcObjName === normSelectedName);
      if (matchesFacId || matchesObjName) {
        scopedTechCards.push(tc);
      }
      continue;
    }

    unassignedTechCards.push(tc);
  }

  return { scopedTechCards, unassignedTechCards };
}

/**
 * Фильтрует сварочные материалы строго по выбранному объекту строительства.
 * При выборе «ALL» возвращает все записи; при выборе конкретного объекта —
 * только материалы, привязанные к этому объекту (facilityId или objectName).
 */
export function filterWeldingMaterialsByObject(
  materials: WeldingMaterialCertificate[],
  selectedObjectName?: string | null,
  selectedFacilityId?: string | null
): WeldingMaterialCertificate[] {
  const cleanSelectedName = (selectedObjectName || '').trim();
  const normSelectedFacId = (selectedFacilityId || '').trim().toLowerCase();

  if ((!cleanSelectedName || cleanSelectedName.toUpperCase() === 'ALL') && !normSelectedFacId) {
    return materials;
  }

  const normSelectedName =
    cleanSelectedName && cleanSelectedName.toUpperCase() !== 'ALL'
      ? cleanSelectedName.toLowerCase()
      : '';

  return materials.filter((m) => {
    const matFacId = (m.facilityId || '').trim().toLowerCase();
    const matObjName = (m.objectName || '').trim().toLowerCase();
    if (!matFacId && !matObjName) return false;
    const matchesFacId = Boolean(normSelectedFacId && matFacId && matFacId === normSelectedFacId);
    const matchesObjName = Boolean(normSelectedName && matObjName && matObjName === normSelectedName);
    return matchesFacId || matchesObjName;
  });
}

/**
 * Проверяет принадлежность допускного листа КСС выбранному объекту строительства.
 */
export function matchesAdmissionSheetObjectScope(
  sheetObjectName: string | undefined | null,
  selectedObjectName?: string | null
): boolean {
  const cleanSelected = (selectedObjectName || '').trim();
  if (!cleanSelected || cleanSelected.toUpperCase() === 'ALL') return true;
  const sheetObj = (sheetObjectName || '').trim();
  if (!sheetObj) return false;
  return sheetObj.toLowerCase() === cleanSelected.toLowerCase();
}

/**
 * Находит технологическую карту для конкретного стыка с учётом его объекта строительства.
 * Исключает ложное совпадение с ТК другого объекта при одинаковом шифре.
 */
export function resolveTechCardForJoint(
  techCards: TechCardItem[],
  joint: Pick<WeldJoint, 'techCardNumber' | 'objectName' | 'facilityId'>
): TechCardItem | undefined {
  const targetNum = (joint.techCardNumber || '').trim().toLowerCase();
  if (!targetNum || !techCards.length) return undefined;

  const matchesByNumber = techCards.filter(
    (tc) => (tc.number || '').trim().toLowerCase() === targetNum
  );
  if (matchesByNumber.length === 0) return undefined;

  const jointObj = (joint.objectName || '').trim().toLowerCase();
  const jointFac = (joint.facilityId || '').trim().toLowerCase();

  if (!jointObj && !jointFac) {
    return matchesByNumber[0];
  }

  const exactScopeMatch = matchesByNumber.find((tc) => {
    const tcObj = (tc.objectName || '').trim().toLowerCase();
    const tcFac = (tc.facilityId || '').trim().toLowerCase();
    return Boolean(
      (jointFac && tcFac && tcFac === jointFac) ||
        (jointObj && tcObj && tcObj === jointObj)
    );
  });
  if (exactScopeMatch) return exactScopeMatch;

  // Если ни у одной подходящей ТК не задан объект (напр., минимальные тестовые фикстуры) — допускаем только непривязанные
  return matchesByNumber.find(
    (tc) => !(tc.objectName || '').trim() && !(tc.facilityId || '').trim()
  );
}

/**
 * Создаёт чистую заготовку новой технологической карты без зашитого конфликтующего шифра.
 */
export function createEmptyTechCardDraft(objectScope?: TechCardObjectScope): TechCardItem {
  const cleanObjectName =
    objectScope?.objectName && objectScope.objectName !== 'ALL'
      ? objectScope.objectName.trim()
      : undefined;
  return {
    id: `tc-${Date.now()}`,
    facilityId: objectScope?.facilityId ?? null,
    objectName: cleanObjectName,
    number: '',
    title: '',
    weldingType: '' as import('../types/welding').WeldingType,
    jointKind: '' as import('../types/welding').JointKind,
    elementCombination: '' as import('../types/welding').ElementCombination,
    elementCombinations: [],
    ntd: '',
    steelGroup: '',
    steelStrengthClass: '',
    maxCarbonEquivalent: null,
    minDiameterMm: undefined as unknown as number,
    maxDiameterMm: undefined as unknown as number,
    minWallThicknessMm: undefined as unknown as number,
    maxWallThicknessMm: undefined as unknown as number,
    maxJoinedWallThicknessMm: null,
    elem1MinDiameterMm: null,
    elem1MaxDiameterMm: null,
    elem1MinWallThicknessMm: null,
    elem1MaxWallThicknessMm: null,
    elem2MinDiameterMm: null,
    elem2MaxDiameterMm: null,
    elem2MinWallThicknessMm: null,
    elem2MaxWallThicknessMm: null,
    recommendedMaterials: '',
    rootPassMaterials: '',
    rootPassElectrodeDiameterMm: null,
    fillPassMaterials: '',
    fillPassElectrodeDiameterMm: null,
    capPassMaterials: '',
    capPassElectrodeDiameterMm: null,
    minElectrodeDiameterMm: null,
    maxElectrodeDiameterMm: null,
    minWeldersCount: null,
    requiredOpoGroups: [],
    requiredSupervisorLevel: '',
    preheatRules: [],
    thermalWeatherRegime: undefined,
    interruptionPolicy: undefined,
    documentCode: '',
    revision: '',
    isSpecialProcess: false,
    approvalStatus: '' as import('../types/welding').TechCardApprovalStatus,
    approvedDate: '',
    approvalSignatories: [],
    documents: [],
  };
}

/**
 * Подбирает уникальный шифр ТК на основе исходного шифра:
 * если оканчивается на числовой суффикс (например «ТК-045-РАД/РД-01»), увеличивает его с сохранением ведущих нулей;
 * иначе добавляет «-копия» / «-копия 2» и т.д.
 */
export function suggestUniqueTechCardNumber(
  sourceNumber: string,
  existingTechCards: TechCardItem[]
): string {
  const existingSet = new Set(
    existingTechCards.map((tc) => tc.number.trim().toLowerCase())
  );
  const base = sourceNumber.trim();
  if (!base) return '';

  const trailingMatch = base.match(/^(.*?)(\d+)$/);
  if (trailingMatch) {
    const prefix = trailingMatch[1];
    const digits = trailingMatch[2];
    const padLen = digits.length;
    let num = parseInt(digits, 10) + 1;
    for (let attempt = 0; attempt < 500; attempt++) {
      const candidate = `${prefix}${String(num).padStart(padLen, '0')}`;
      if (!existingSet.has(candidate.toLowerCase())) {
        return candidate;
      }
      num += 1;
    }
  }

  let candidate = `${base}-копия`;
  let counter = 2;
  while (existingSet.has(candidate.toLowerCase()) && counter < 500) {
    candidate = `${base}-копия-${counter}`;
    counter += 1;
  }
  return candidate;
}

/**
 * Копирует все технологические параметры из существующей ТК в черновик новой ТК,
 * подбирая свободный шифр и очищая серверные метаданные (id, version, recordStatus, documents).
 */
export function buildTechCardCopyDraft(
  source: TechCardItem,
  existingTechCards: TechCardItem[],
  objectScope?: TechCardObjectScope
): TechCardItem {
  const combs = getTechCardElementCombinations(source);
  const resolvedObjectName =
    objectScope?.objectName && objectScope.objectName !== 'ALL'
      ? objectScope.objectName.trim()
      : source.objectName;
  const resolvedFacilityId =
    objectScope?.facilityId !== undefined
      ? objectScope.facilityId
      : source.facilityId ?? null;
  return {
    id: `tc-${Date.now()}`,
    facilityId: resolvedFacilityId,
    objectName: resolvedObjectName,
    number: suggestUniqueTechCardNumber(source.number, existingTechCards),
    title: source.title || '',
    weldingType: source.weldingType || 'РАД+РД',
    jointKind: source.jointKind || 'Стыковое',
    elementCombination: combs[0] || 'Труба+Труба',
    elementCombinations: [...combs],
    ntd: source.ntd || 'СТО Газпром 15-1.1-002-2023',
    steelGroup: source.steelGroup || '',
    steelStrengthClass: source.steelStrengthClass || '',
    maxCarbonEquivalent: source.maxCarbonEquivalent ?? null,
    minDiameterMm: source.minDiameterMm ?? 57,
    maxDiameterMm: source.maxDiameterMm ?? 325,
    minWallThicknessMm: source.minWallThicknessMm ?? 4,
    maxWallThicknessMm: source.maxWallThicknessMm ?? 16,
    maxJoinedWallThicknessMm: source.maxJoinedWallThicknessMm ?? null,
    elem1MinDiameterMm: source.elem1MinDiameterMm ?? source.minDiameterMm ?? 57,
    elem1MaxDiameterMm: source.elem1MaxDiameterMm ?? source.maxDiameterMm ?? 325,
    elem1MinWallThicknessMm: source.elem1MinWallThicknessMm ?? source.minWallThicknessMm ?? 4,
    elem1MaxWallThicknessMm: source.elem1MaxWallThicknessMm ?? source.maxWallThicknessMm ?? 16,
    elem2MinDiameterMm: source.elem2MinDiameterMm ?? source.minDiameterMm ?? 57,
    elem2MaxDiameterMm: source.elem2MaxDiameterMm ?? source.maxDiameterMm ?? 325,
    elem2MinWallThicknessMm: source.elem2MinWallThicknessMm ?? source.minWallThicknessMm ?? 4,
    elem2MaxWallThicknessMm:
      source.elem2MaxWallThicknessMm ??
      source.maxJoinedWallThicknessMm ??
      source.maxWallThicknessMm ??
      16,
    recommendedMaterials: source.recommendedMaterials || '',
    rootPassMaterials: source.rootPassMaterials || '',
    rootPassElectrodeDiameterMm: source.rootPassElectrodeDiameterMm ?? null,
    fillPassMaterials: source.fillPassMaterials || '',
    fillPassElectrodeDiameterMm: source.fillPassElectrodeDiameterMm ?? null,
    capPassMaterials: source.capPassMaterials || '',
    capPassElectrodeDiameterMm: source.capPassElectrodeDiameterMm ?? null,
    minElectrodeDiameterMm: source.minElectrodeDiameterMm ?? null,
    maxElectrodeDiameterMm: source.maxElectrodeDiameterMm ?? null,
    minWeldersCount: source.minWeldersCount ?? null,
    requiredOpoGroups: Array.isArray(source.requiredOpoGroups)
      ? source.requiredOpoGroups.map((g) => ({
          group: g.group,
          points: [...(g.points || [])],
        }))
      : [],
    requiredSupervisorLevel: source.requiredSupervisorLevel || '',
    preheatRules: (source.preheatRules || []).map((r) => ({ ...r })),
    thermalWeatherRegime: source.thermalWeatherRegime
      ? { ...source.thermalWeatherRegime }
      : undefined,
    interruptionPolicy: source.interruptionPolicy
      ? { ...source.interruptionPolicy }
      : undefined,
    documentCode: source.documentCode || '',
    revision: source.revision || '',
    isSpecialProcess: Boolean(source.isSpecialProcess),
    approvalStatus: source.approvalStatus || 'Черновик',
    approvedDate: '',
    approvalSignatories: Array.isArray(source.approvalSignatories)
      ? source.approvalSignatories.map((s) => ({ ...s, signedDate: '' }))
      : [],
    documents: [],
  };
}

/**
 * Комплексная валидация формы технологической карты перед отправкой на сервер.
 */
export function validateTechCardDraft(
  draft: TechCardItem,
  existingTechCards: TechCardItem[],
  editingId: string | null
): string | null {
  const cleanNum = draft.number.trim();
  if (!cleanNum) {
    return 'Укажите шифр технологической карты.';
  }

  const isDuplicate = existingTechCards.some(
    (tc) =>
      tc.id !== editingId &&
      tc.number.trim().toLowerCase() === cleanNum.toLowerCase()
  );
  if (isDuplicate) {
    return `Технологическая карта с шифром «${cleanNum}» уже существует.`;
  }

  if (!draft.title.trim()) {
    return 'Укажите наименование технологической карты.';
  }

  if (!String(draft.weldingType || '').trim()) {
    return 'Выберите способ сварки.';
  }

  if (!String(draft.jointKind || '').trim()) {
    return 'Выберите тип соединения.';
  }

  if (!draft.ntd.trim()) {
    return 'Укажите нормативный документ (НТД / регламент).';
  }

  const combs = Array.isArray(draft.elementCombinations)
    ? draft.elementCombinations.filter(Boolean)
    : draft.elementCombination
      ? [draft.elementCombination]
      : [];
  if (combs.length === 0) {
    return 'Выберите хотя бы одно сочетание свариваемых элементов.';
  }

  const hasExplicitElemFields =
    draft.elem1MinDiameterMm !== undefined ||
    draft.elem1MaxDiameterMm !== undefined ||
    draft.elem1MinWallThicknessMm !== undefined ||
    draft.elem1MaxWallThicknessMm !== undefined ||
    draft.elem2MinDiameterMm !== undefined ||
    draft.elem2MaxDiameterMm !== undefined ||
    draft.elem2MinWallThicknessMm !== undefined ||
    draft.elem2MaxWallThicknessMm !== undefined;

  if (hasExplicitElemFields || draft.jointKind === 'Угловое') {
    const e1MinD = draft.elem1MinDiameterMm;
    const e1MaxD = draft.elem1MaxDiameterMm;
    const e1MinS = draft.elem1MinWallThicknessMm;
    const e1MaxS = draft.elem1MaxWallThicknessMm;
    const e2MinD = draft.elem2MinDiameterMm;
    const e2MaxD = draft.elem2MaxDiameterMm;
    const e2MinS = draft.elem2MinWallThicknessMm;
    const e2MaxS = draft.elem2MaxWallThicknessMm;

    if (
      e1MinD == null ||
      e1MaxD == null ||
      Number.isNaN(e1MinD) ||
      Number.isNaN(e1MaxD) ||
      e1MinD < 10 ||
      e1MaxD > 2520 ||
      e1MinD > e1MaxD
    ) {
      return 'Элемент 1: укажите корректный диаметр от 10 до 2520 мм (мин. не превышает макс.).';
    }
    if (
      e1MinS == null ||
      e1MaxS == null ||
      Number.isNaN(e1MinS) ||
      Number.isNaN(e1MaxS) ||
      e1MinS < 1 ||
      e1MaxS > 150 ||
      e1MinS > e1MaxS
    ) {
      return 'Элемент 1: укажите корректную толщину стенки от 1 до 150 мм (мин. не превышает макс.).';
    }
    if (
      e2MinD == null ||
      e2MaxD == null ||
      Number.isNaN(e2MinD) ||
      Number.isNaN(e2MaxD) ||
      e2MinD < 10 ||
      e2MaxD > 2520 ||
      e2MinD > e2MaxD
    ) {
      return 'Элемент 2: укажите корректный диаметр от 10 до 2520 мм (мин. не превышает макс.).';
    }
    if (
      e2MinS == null ||
      e2MaxS == null ||
      Number.isNaN(e2MinS) ||
      Number.isNaN(e2MaxS) ||
      e2MinS < 1 ||
      e2MaxS > 150 ||
      e2MinS > e2MaxS
    ) {
      return 'Элемент 2: укажите корректную толщину стенки от 1 до 150 мм (мин. не превышает макс.).';
    }
  } else {
    if (
      Number.isNaN(draft.minDiameterMm) ||
      Number.isNaN(draft.maxDiameterMm) ||
      draft.minDiameterMm < 10 ||
      draft.maxDiameterMm > 2520 ||
      draft.minDiameterMm > draft.maxDiameterMm
    ) {
      return 'Минимальный диаметр должен быть от 10 мм и не превышать максимальный диаметр (до 2520 мм).';
    }

    if (
      Number.isNaN(draft.minWallThicknessMm) ||
      Number.isNaN(draft.maxWallThicknessMm) ||
      draft.minWallThicknessMm < 1 ||
      draft.maxWallThicknessMm > 150 ||
      draft.minWallThicknessMm > draft.maxWallThicknessMm
    ) {
      return 'Минимальная толщина стенки должна быть от 1 мм и не превышать максимальную толщину (до 150 мм).';
    }
  }

  if (
    draft.minElectrodeDiameterMm !== null &&
    draft.minElectrodeDiameterMm !== undefined &&
    (Number.isNaN(draft.minElectrodeDiameterMm) ||
      draft.minElectrodeDiameterMm < 0.5 ||
      draft.minElectrodeDiameterMm > 50)
  ) {
    return 'Минимальный диаметр электродов должен быть в пределах 0.5…50 мм.';
  }

  if (
    draft.maxElectrodeDiameterMm !== null &&
    draft.maxElectrodeDiameterMm !== undefined &&
    (Number.isNaN(draft.maxElectrodeDiameterMm) ||
      draft.maxElectrodeDiameterMm < 0.5 ||
      draft.maxElectrodeDiameterMm > 50)
  ) {
    return 'Максимальный диаметр электродов должен быть в пределах 0.5…50 мм.';
  }

  if (
    draft.minElectrodeDiameterMm !== null &&
    draft.minElectrodeDiameterMm !== undefined &&
    draft.maxElectrodeDiameterMm !== null &&
    draft.maxElectrodeDiameterMm !== undefined &&
    draft.minElectrodeDiameterMm > draft.maxElectrodeDiameterMm
  ) {
    return `Минимальный диаметр электродов (${draft.minElectrodeDiameterMm} мм) не может превышать максимальный (${draft.maxElectrodeDiameterMm} мм).`;
  }

  const layerDiamChecks: Array<[string, number | null | undefined]> = [
    ['корневого слоя', draft.rootPassElectrodeDiameterMm],
    ['заполняющих слоёв', draft.fillPassElectrodeDiameterMm],
    ['облицовочного слоя', draft.capPassElectrodeDiameterMm],
  ];
  for (const [layerLabel, diam] of layerDiamChecks) {
    if (
      diam !== null &&
      diam !== undefined &&
      (Number.isNaN(diam) || diam < 0.5 || diam > 50)
    ) {
      return `Диаметр электрода для ${layerLabel} должен быть в пределах 0.5…50 мм.`;
    }
  }

  if (
    draft.maxJoinedWallThicknessMm !== null &&
    draft.maxJoinedWallThicknessMm !== undefined &&
    (Number.isNaN(draft.maxJoinedWallThicknessMm) ||
      draft.maxJoinedWallThicknessMm < draft.minWallThicknessMm ||
      draft.maxJoinedWallThicknessMm > 200)
  ) {
    return 'Предельная толщина присоединяемого элемента должна быть не ниже минимальной толщины и не выше 200 мм.';
  }

  if (
    draft.maxCarbonEquivalent !== null &&
    draft.maxCarbonEquivalent !== undefined &&
    (Number.isNaN(draft.maxCarbonEquivalent) ||
      draft.maxCarbonEquivalent < 0.05 ||
      draft.maxCarbonEquivalent > 1.5)
  ) {
    return 'Максимальный углеродный эквивалент Cэкв должен быть в пределах 0.05…1.50 %.';
  }

  if (
    draft.minWeldersCount !== null &&
    draft.minWeldersCount !== undefined &&
    (Number.isNaN(Number(draft.minWeldersCount)) ||
      !Number.isInteger(Number(draft.minWeldersCount)) ||
      Number(draft.minWeldersCount) < 1 ||
      Number(draft.minWeldersCount) > 20)
  ) {
    return 'Минимальное количество сварщиков на стык должно быть целым числом от 1 до 20.';
  }

  const tw = draft.thermalWeatherRegime;
  if (
    tw &&
    tw.interpassMinTempC !== null &&
    tw.interpassMinTempC !== undefined &&
    tw.interpassMaxTempC !== null &&
    tw.interpassMaxTempC !== undefined &&
    tw.interpassMinTempC > tw.interpassMaxTempC
  ) {
    return 'Минимальная межслойная температура не может превышать максимальную.';
  }

  for (let i = 0; i < draft.preheatRules.length; i++) {
    const r = draft.preheatRules[i];
    if (
      r.ambientMaxC === null ||
      r.ambientMaxC === undefined ||
      Number.isNaN(r.ambientMaxC) ||
      r.minPreheatTempC === null ||
      r.minPreheatTempC === undefined ||
      Number.isNaN(r.minPreheatTempC)
    ) {
      return `Заполните числовые значения в строке режима подогрева №${i + 1}.`;
    }
    if (r.ambientMinC !== null && r.ambientMinC !== undefined) {
      if (Number.isNaN(r.ambientMinC)) {
        return `Укажите корректный нижний предел температуры воздуха в строке режима подогрева №${i + 1}.`;
      }
      if (r.ambientMinC > r.ambientMaxC) {
        return `В строке режима подогрева №${i + 1} нижний предел температуры воздуха (${r.ambientMinC} °C) превышает верхний (${r.ambientMaxC} °C).`;
      }
    }
    if (r.minPreheatTempC < 0 || r.minPreheatTempC > 600) {
      return `В строке режима подогрева №${i + 1} укажите температуру подогрева от 0 до 600 °C.`;
    }
    if (
      r.maxPreheatTempC !== null &&
      r.maxPreheatTempC !== undefined &&
      (Number.isNaN(r.maxPreheatTempC) ||
        r.maxPreheatTempC < r.minPreheatTempC ||
        r.maxPreheatTempC > 800)
    ) {
      return `В строке режима подогрева №${i + 1} максимальная температура подогрева не может быть ниже минимальной (${r.minPreheatTempC} °C).`;
    }
  }

  return null;
}

/**
 * Аккуратно добавляет марку сварочного материала в поле рекомендуемых материалов ТК без дублирования.
 */
export function appendMaterialToRecommendedList(
  current: string,
  brandAndDiameter: string
): string {
  const cleanAdd = brandAndDiameter.trim();
  if (!cleanAdd) return current;
  const trimmed = current.trim();
  if (!trimmed) return cleanAdd;

  const existingParts = trimmed
    .split(/\s+\/\s+|\s*;\s*/)
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
  if (
    existingParts.includes(cleanAdd.toLowerCase()) ||
    trimmed.toLowerCase().includes(cleanAdd.toLowerCase())
  ) {
    return trimmed;
  }

  return `${trimmed} / ${cleanAdd}`;
}

export function hasTechCardLayerMaterials(
  tc: Pick<
    TechCardItem,
    | 'rootPassMaterials'
    | 'rootPassElectrodeDiameterMm'
    | 'fillPassMaterials'
    | 'fillPassElectrodeDiameterMm'
    | 'capPassMaterials'
    | 'capPassElectrodeDiameterMm'
  >
): boolean {
  return Boolean(
    tc.rootPassMaterials?.trim() ||
      tc.rootPassElectrodeDiameterMm != null ||
      tc.fillPassMaterials?.trim() ||
      tc.fillPassElectrodeDiameterMm != null ||
      tc.capPassMaterials?.trim() ||
      tc.capPassElectrodeDiameterMm != null
  );
}

function formatLayerSpec(material?: string | null, diam?: number | null): string {
  const mat = (material || '').trim();
  const hasDiam = diam !== null && diam !== undefined && Number.isFinite(Number(diam)) && Number(diam) > 0;
  if (!mat && !hasDiam) return '';
  if (mat && hasDiam) return `${mat} (Ø${diam} мм)`;
  return mat || `Ø${diam} мм`;
}

/**
 * Формирует сводную строку рекомендуемых материалов из слоёв (корень / заполнение / облицовка).
 */
export function buildSummaryFromLayerMaterials(
  tc: Pick<
    TechCardItem,
    | 'rootPassMaterials'
    | 'rootPassElectrodeDiameterMm'
    | 'fillPassMaterials'
    | 'fillPassElectrodeDiameterMm'
    | 'capPassMaterials'
    | 'capPassElectrodeDiameterMm'
  >
): string {
  const parts: string[] = [];
  const rootSpec = formatLayerSpec(tc.rootPassMaterials, tc.rootPassElectrodeDiameterMm);
  const fillSpec = formatLayerSpec(tc.fillPassMaterials, tc.fillPassElectrodeDiameterMm);
  const capSpec = formatLayerSpec(tc.capPassMaterials, tc.capPassElectrodeDiameterMm);
  if (rootSpec) parts.push(`Корень: ${rootSpec}`);
  if (fillSpec) parts.push(`Заполнение: ${fillSpec}`);
  if (capSpec) parts.push(`Облицовка: ${capSpec}`);
  return parts.join('; ');
}

/**
 * Форматирует компактную спецификацию сварочного материала с диаметром Ø и длиной L (при наличии).
 */
export function formatWeldingMaterialLabel(
  m: Pick<WeldingMaterialCertificate, 'brandAndDiameter' | 'diameterMm' | 'electrodeLengthMm'>
): string {
  const base = (m.brandAndDiameter || '').trim();
  const dims: string[] = [];
  if (m.diameterMm != null && Number.isFinite(m.diameterMm) && m.diameterMm > 0) {
    const hasDiamInBase =
      base.includes(`Ø${m.diameterMm}`) || base.includes(`Ø ${m.diameterMm}`);
    if (!hasDiamInBase) {
      dims.push(`Ø${m.diameterMm} мм`);
    }
  }
  if (
    m.electrodeLengthMm != null &&
    Number.isFinite(m.electrodeLengthMm) &&
    m.electrodeLengthMm > 0
  ) {
    dims.push(`L=${m.electrodeLengthMm} мм`);
  }
  if (dims.length === 0) return base;
  return base ? `${base} · ${dims.join(' · ')}` : dims.join(' · ');
}

export interface TechUsageCounts {
  techCardCounts: Map<string, number>;
  welderCounts: Map<string, number>;
  materialCounts: Map<string, number>;
}

/**
 * Подсчитывает применяемость техкарт, сварщиков и сварочных материалов в реестре стыков.
 */
export function computeTechUsageCounts(
  joints: WeldJoint[],
  techCards: TechCardItem[],
  welders: WelderProfile[],
  materials: WeldingMaterialCertificate[]
): TechUsageCounts {
  const techCardCounts = new Map<string, number>();
  const welderCounts = new Map<string, number>();
  const materialCounts = new Map<string, number>();

  const tcByNumberLower = new Map<string, string>();
  for (const tc of techCards) {
    techCardCounts.set(tc.id, 0);
    const key = tc.number.trim().toLowerCase();
    if (key) tcByNumberLower.set(key, tc.id);
  }

  const welderByStampNorm = new Map<string, string>();
  for (const w of welders) {
    welderCounts.set(w.stamp, 0);
    const norm = normalizeStampString(w.stamp);
    if (norm) welderByStampNorm.set(norm, w.stamp);
  }

  const matEntries = materials.map((m) => {
    materialCounts.set(m.id, 0);
    return { id: m.id, brandLower: m.brandAndDiameter.trim().toLowerCase() };
  });

  for (const j of joints) {
    // 1. Техкарты (основная и ремонтная — без двойного счёта на одном стыке)
    const matchedTcIds = new Set<string>();
    const mainTc = (j.techCardNumber || '').trim().toLowerCase();
    const repTc = (j.repairTechCard || '').trim().toLowerCase();
    if (mainTc && tcByNumberLower.has(mainTc)) {
      matchedTcIds.add(tcByNumberLower.get(mainTc)!);
    }
    if (repTc && tcByNumberLower.has(repTc)) {
      matchedTcIds.add(tcByNumberLower.get(repTc)!);
    }
    for (const tcId of matchedTcIds) {
      techCardCounts.set(tcId, (techCardCounts.get(tcId) || 0) + 1);
    }

    // 2. Сварщики и бригадные клейма
    const matchedWelderStamps = new Set<string>();
    const rawStamps: string[] = [];
    if (j.welderStamp) {
      rawStamps.push(...j.welderStamp.split(/[,;/\s]+/));
    }
    if (Array.isArray(j.welderStampsList)) {
      rawStamps.push(...j.welderStampsList);
    }
    if (j.brigadeStamp) {
      rawStamps.push(j.brigadeStamp);
    }
    if (j.repairWelderStamp) {
      rawStamps.push(...j.repairWelderStamp.split(/[,;/\s]+/));
    }
    for (const raw of rawStamps) {
      const norm = normalizeStampString(raw);
      if (norm && welderByStampNorm.has(norm)) {
        matchedWelderStamps.add(welderByStampNorm.get(norm)!);
      }
    }
    for (const stamp of matchedWelderStamps) {
      welderCounts.set(stamp, (welderCounts.get(stamp) || 0) + 1);
    }

    // 3. Сварочные материалы
    const jointMatsLower = (j.weldingMaterials || '').toLowerCase();
    if (jointMatsLower) {
      for (const m of matEntries) {
        if (m.brandLower && jointMatsLower.includes(m.brandLower)) {
          materialCounts.set(m.id, (materialCounts.get(m.id) || 0) + 1);
        }
      }
    }
  }

  return { techCardCounts, welderCounts, materialCounts };
}

const TC_MATERIAL_HISTORY_STORAGE_KEY = 'zaychick:tech_card_material_history';

function extractMaterialTokens(raw?: string | null): string[] {
  if (!raw || !raw.trim()) return [];
  return raw
    .split(/\s+\/\s+|\s*;\s*|\r?\n/)
    .map((part) =>
      part
        .replace(/^(Корень|Заполнение|Облицовка)\s*:\s*/iu, '')
        .trim()
    )
    .filter(Boolean);
}

export function loadSavedTechCardMaterialHistory(): string[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(TC_MATERIAL_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.map((x) => String(x).trim()).filter(Boolean)
      : [];
  } catch {
    return [];
  }
}

export function saveTechCardMaterialHistory(
  tc: Pick<
    TechCardItem,
    'recommendedMaterials' | 'rootPassMaterials' | 'fillPassMaterials' | 'capPassMaterials'
  >
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const fresh = [
    ...extractMaterialTokens(tc.recommendedMaterials),
    ...extractMaterialTokens(tc.rootPassMaterials),
    ...extractMaterialTokens(tc.fillPassMaterials),
    ...extractMaterialTokens(tc.capPassMaterials),
  ];
  if (fresh.length === 0) return;
  const map = new Map<string, string>();
  for (const token of [...loadSavedTechCardMaterialHistory(), ...fresh]) {
    const key = token.toLowerCase();
    if (!map.has(key)) map.set(key, token);
  }
  try {
    window.localStorage.setItem(
      TC_MATERIAL_HISTORY_STORAGE_KEY,
      JSON.stringify(Array.from(map.values()).slice(0, 200))
    );
  } catch {
    // ignore storage quota errors
  }
}

export function collectEnteredWeldingMaterialSuggestions(
  techCards: Array<
    Pick<
      TechCardItem,
      'recommendedMaterials' | 'rootPassMaterials' | 'fillPassMaterials' | 'capPassMaterials'
    >
  >,
  extraHistory: string[] = loadSavedTechCardMaterialHistory()
): string[] {
  const seen = new Map<string, string>();
  const add = (token: string) => {
    const clean = token.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, clean);
    }
  };

  for (const tc of techCards) {
    for (const token of extractMaterialTokens(tc.recommendedMaterials)) add(token);
    for (const token of extractMaterialTokens(tc.rootPassMaterials)) add(token);
    for (const token of extractMaterialTokens(tc.fillPassMaterials)) add(token);
    for (const token of extractMaterialTokens(tc.capPassMaterials)) add(token);
  }

  for (const token of extraHistory) {
    add(token);
  }

  return Array.from(seen.values()).sort((a, b) =>
    a.localeCompare(b, 'ru', { sensitivity: 'base' })
  );
}

const TC_POSITION_HISTORY_STORAGE_KEY = 'zaychick:tech_card_position_history';

export function loadSavedTechCardPositionHistory(): string[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(TC_POSITION_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.map((x) => String(x).trim()).filter(Boolean)
      : [];
  } catch {
    return [];
  }
}

export function saveTechCardPositionHistory(
  tc: Pick<TechCardItem, 'approvalSignatories'>
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const fresh = (tc.approvalSignatories || [])
    .map((s) => String(s.position || '').trim())
    .filter(Boolean);
  if (fresh.length === 0) return;
  const map = new Map<string, string>();
  for (const token of [...loadSavedTechCardPositionHistory(), ...fresh]) {
    const key = token.toLowerCase();
    if (!map.has(key)) map.set(key, token);
  }
  try {
    window.localStorage.setItem(
      TC_POSITION_HISTORY_STORAGE_KEY,
      JSON.stringify(Array.from(map.values()).slice(0, 200))
    );
  } catch {
    // ignore storage quota errors
  }
}

export function collectEnteredTechCardPositionSuggestions(
  techCards: Array<Pick<TechCardItem, 'approvalSignatories'>>,
  extraHistory: string[] = loadSavedTechCardPositionHistory()
): string[] {
  const seen = new Map<string, string>();
  const add = (token?: string | null) => {
    const clean = String(token || '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, clean);
    }
  };

  for (const tc of techCards) {
    for (const sig of tc.approvalSignatories || []) {
      add(sig.position);
    }
  }

  for (const token of extraHistory) {
    add(token);
  }

  return Array.from(seen.values()).sort((a, b) =>
    a.localeCompare(b, 'ru', { sensitivity: 'base' })
  );
}

