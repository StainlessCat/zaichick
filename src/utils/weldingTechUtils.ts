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
  const minStr = rule.ambientMinC > 0 ? `+${rule.ambientMinC}` : `${rule.ambientMinC}`;
  const maxStr = rule.ambientMaxC > 0 ? `+${rule.ambientMaxC}` : `${rule.ambientMaxC}`;
  const isAllWeather = rule.ambientMinC <= -55 && rule.ambientMaxC >= 45;
  const ambientPrefix = isAllWeather
    ? 'Независимо от T возд.'
    : `При T возд. от ${minStr} °C до ${maxStr} °C`;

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
    weldingType: 'РАД+РД',
    jointKind: 'Стыковое',
    elementCombination: 'Труба+Труба',
    elementCombinations: ['Труба+Труба'],
    ntd: 'СТО Газпром 15-1.1-002-2023',
    steelGroup: '',
    steelStrengthClass: '',
    maxCarbonEquivalent: null,
    minDiameterMm: 57,
    maxDiameterMm: 325,
    minWallThicknessMm: 4,
    maxWallThicknessMm: 16,
    maxJoinedWallThicknessMm: null,
    recommendedMaterials: '',
    rootPassMaterials: '',
    fillPassMaterials: '',
    capPassMaterials: '',
    minWeldersCount: null,
    requiredOpoGroups: [],
    requiredSupervisorLevel: '',
    preheatRules: DEFAULT_PREHEAT_RULES.map((r) => ({ ...r })),
    thermalWeatherRegime: {
      interpassMinTempC: null,
      interpassMaxTempC: null,
      windShelterThresholdMs: 10,
      shelterOnPrecipitation: true,
      extremeColdThresholdC: -30,
      extremeColdNotes: '',
      insulationBeltRequired: false,
      insulationCoolToAmbientDeltaC: 10,
    },
    interruptionPolicy: {
      mode: 'allowed_with_conditions',
      minFillFraction: '2/3 S',
      maxPauseHours: 24,
      requireReheatBeforeResume: true,
      requireInsulationDuringPause: true,
      notes: '',
    },
    documentCode: '',
    revision: '',
    isSpecialProcess: false,
    approvalStatus: 'Черновик',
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
    recommendedMaterials: source.recommendedMaterials || '',
    rootPassMaterials: source.rootPassMaterials || '',
    fillPassMaterials: source.fillPassMaterials || '',
    capPassMaterials: source.capPassMaterials || '',
    minWeldersCount: source.minWeldersCount ?? null,
    requiredOpoGroups: Array.isArray(source.requiredOpoGroups)
      ? source.requiredOpoGroups.map((g) => ({
          group: g.group,
          points: [...(g.points || [])],
        }))
      : [],
    requiredSupervisorLevel: source.requiredSupervisorLevel || '',
    preheatRules: (source.preheatRules && source.preheatRules.length > 0
      ? source.preheatRules
      : DEFAULT_PREHEAT_RULES
    ).map((r) => ({ ...r })),
    thermalWeatherRegime: source.thermalWeatherRegime
      ? { ...source.thermalWeatherRegime }
      : undefined,
    interruptionPolicy: source.interruptionPolicy
      ? { ...source.interruptionPolicy }
      : undefined,
    documentCode: source.documentCode || '',
    revision: source.revision || '',
    isSpecialProcess: Boolean(source.isSpecialProcess),
    approvalStatus: 'Черновик',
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

  if (!draft.ntd.trim()) {
    return 'Укажите нормативный документ (НТД / регламент).';
  }

  const combs = getTechCardElementCombinations(draft);
  if (combs.length === 0) {
    return 'Выберите хотя бы одно сочетание свариваемых элементов.';
  }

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
      Number.isNaN(r.ambientMinC) ||
      Number.isNaN(r.ambientMaxC) ||
      Number.isNaN(r.minPreheatTempC)
    ) {
      return `Заполните числовые значения в строке режима подогрева №${i + 1}.`;
    }
    if (r.ambientMinC > r.ambientMaxC) {
      return `В строке режима подогрева №${i + 1} нижний предел температуры воздуха (${r.ambientMinC} °C) превышает верхний (${r.ambientMaxC} °C).`;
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
    .split(/\s*\/\s*|\s*;\s*/)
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
  tc: Pick<TechCardItem, 'rootPassMaterials' | 'fillPassMaterials' | 'capPassMaterials'>
): boolean {
  return Boolean(
    tc.rootPassMaterials?.trim() ||
      tc.fillPassMaterials?.trim() ||
      tc.capPassMaterials?.trim()
  );
}

/**
 * Формирует сводную строку рекомендуемых материалов из слоёв (корень / заполнение / облицовка).
 */
export function buildSummaryFromLayerMaterials(
  tc: Pick<TechCardItem, 'rootPassMaterials' | 'fillPassMaterials' | 'capPassMaterials'>
): string {
  const parts: string[] = [];
  if (tc.rootPassMaterials?.trim()) parts.push(`Корень: ${tc.rootPassMaterials.trim()}`);
  if (tc.fillPassMaterials?.trim()) parts.push(`Заполнение: ${tc.fillPassMaterials.trim()}`);
  if (tc.capPassMaterials?.trim()) parts.push(`Облицовка: ${tc.capPassMaterials.trim()}`);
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
