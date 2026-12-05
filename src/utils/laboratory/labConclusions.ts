import {
  ControlResult,
  LabConclusionMethodKey,
  LabConclusionsMap,
  NdtLabControlStage,
  NdtLabRequest,
  NdtMethod,
  ProjectLineItem,
  WeldJoint,
} from '../../types/welding';
import { isJointCurrentlyInRepair } from '../readiness';
import {
  derivePrimaryNdtMethod,
  isJointPassedByMethod,
  LabConclusionFormInput,
  matchesPhysicalMethod,
  NdtLineDeficitRow,
} from './labDeficit';

export function suggestNextLabRequestNumber(existingRequests: NdtLabRequest[]): string {
  const year = new Date().getFullYear();
  let maxNum = 0;
  for (const r of existingRequests) {
    const match = r.requestNumber.match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (!Number.isNaN(n) && n > maxNum) maxNum = n;
    }
  }
  return `ЗНК-${year}-${String(maxNum + 1).padStart(3, '0')}`;
}

/**
 * Генерирует следующий порядковый номер заключения НК / ВИК (напр. РК-2026/025).
 */
export function suggestNextConclusionNumber(
  joints: WeldJoint[],
  prefix: string = 'РК'
): string {
  const cleanPrefix = prefix.replace('+УЗК', '').trim() || 'НК';
  let maxSeq = 0;
  for (const j of joints) {
    const candidates = [
      j.vikReportNumber,
      j.ndtReportNumber,
      j.dupNdtReportNumber,
      j.repairVikNumber,
      j.repairNdtNumber,
      j.repairDupNdtNumber,
    ];
    for (const c of candidates) {
      if (!c) continue;
      if (c.toUpperCase().includes(cleanPrefix.toUpperCase())) {
        const m = c.match(/(\d+)\s*$/);
        if (m) {
          const val = parseInt(m[1], 10);
          if (!Number.isNaN(val) && val < 99999 && val > maxSeq) {
            maxSeq = val;
          }
        }
      }
    }
  }
  return `${cleanPrefix}-26/${String(maxSeq + 1).padStart(3, '0')}`;
}

/**
 * Формирует патч обновления стыка при приёмке заявки дефектоскопистом в работу.
 */
export function buildAcceptIntoWorkJointPatch(
  joint: WeldJoint,
  request: Pick<NdtLabRequest, 'controlStage' | 'requestedMethod' | 'requestedMethods'>,
  inspectorShortName: string
): Partial<WeldJoint> {
  const patch: Partial<WeldJoint> = {};
  const reqMethods = getRequestMethodsList(request);
  const physMethods = reqMethods.filter(
    (m): m is 'РК' | 'УЗК' | 'ПВК' | 'МПК' => m !== 'ВИК'
  );
  const primaryPhysNdt = derivePrimaryNdtMethod(reqMethods);

  const stageTag: 'primary' | 'repair' | 'duplicate' =
    request.controlStage === 'Повторный НК после ремонта' || isJointCurrentlyInRepair(joint)
      ? 'repair'
      : request.controlStage === 'Дублирующий контроль'
      ? 'duplicate'
      : 'primary';

  // Обновляем карту labConclusions только для запрошенных методов, не стирая существующие заключения
  const mergedConclusions: LabConclusionsMap = { ...(joint.labConclusions || {}) };
  let lcChanged = false;
  for (const m of reqMethods) {
    const existing = mergedConclusions[m];
    const alreadyDoneForStage =
      existing &&
      existing.result === 'Годен' &&
      (stageTag === 'primary' || existing.stage === stageTag);
    if (!alreadyDoneForStage) {
      mergedConclusions[m] = {
        reportNumber: existing?.stage === stageTag ? existing.reportNumber || '' : '',
        date: existing?.stage === stageTag ? existing.date || '' : '',
        result: 'В работе',
        inspector: inspectorShortName,
        stage: stageTag,
      };
      lcChanged = true;
    }
  }
  if (lcChanged) {
    patch.labConclusions = mergedConclusions;
  }

  if (stageTag === 'repair') {
    if (
      (reqMethods.includes('ВИК') || request.controlStage === 'Повторный НК после ремонта') &&
      joint.repairVikResult !== 'Годен'
    ) {
      patch.repairVikResult = 'В работе';
      patch.repairVikInspector = inspectorShortName;
    }
    if (physMethods.length > 0 && primaryPhysNdt !== 'Не требуется') {
      patch.repairNdtType = primaryPhysNdt;
      if (joint.repairNdtResult !== 'Годен') {
        patch.repairNdtResult = 'В работе';
      }
      patch.repairNdtInspector = inspectorShortName;
    }
    return patch;
  }

  if (stageTag === 'duplicate') {
    if (physMethods.length > 0 && primaryPhysNdt !== 'Не требуется') {
      patch.dupNdtType = primaryPhysNdt;
      if (joint.dupNdtResult !== 'Годен') {
        patch.dupNdtResult = 'В работе';
      }
      patch.dupNdtInspector = inspectorShortName;
    }
    return patch;
  }

  if (
    (reqMethods.includes('ВИК') || request.controlStage === 'Первичный ВИК и НК') &&
    joint.vikResult !== 'Годен'
  ) {
    patch.vikResult = 'В работе';
    patch.vikInspector = inspectorShortName;
  }

  if (physMethods.length > 0 && primaryPhysNdt !== 'Не требуется') {
    patch.ndtType = primaryPhysNdt;
    if (joint.ndtResult !== 'Годен') {
      patch.ndtResult = 'В работе';
    }
    patch.ndtInspector = inspectorShortName;
  }
  return patch;
}

/**
 * Проверяет и формирует патч сохранения заключения лаборатории по конкретному стыку.
 * Возвращает { ok, error?, patch }.
 */
export function buildLabConclusionPatch(
  joint: WeldJoint,
  input: LabConclusionFormInput
): { ok: boolean; error?: string; patch: Partial<WeldJoint> } {
  const reportNum = input.ndtReportNumber.trim();
  const reportDate = input.ndtDate.trim();
  const inspector = input.ndtInspector.trim();

  if (
    (input.ndtResult === 'Годен' ||
      input.ndtResult === 'Ремонт' ||
      input.ndtResult === 'Вырезать') &&
    !reportNum
  ) {
    return {
      ok: false,
      error: `Для стыка № ${joint.jointNumber} необходимо указать номер заключения НК.`,
      patch: {},
    };
  }

  if (
    (input.ndtResult === 'Годен' ||
      input.ndtResult === 'Ремонт' ||
      input.ndtResult === 'Вырезать') &&
    !reportDate
  ) {
    return {
      ok: false,
      error: `Для стыка № ${joint.jointNumber} необходимо указать дату заключения НК.`,
      patch: {},
    };
  }

  if (reportDate && joint.weldingDate && reportDate < joint.weldingDate) {
    return {
      ok: false,
      error: `Стык № ${joint.jointNumber}: дата заключения НК (${reportDate}) не может быть раньше даты сварки (${joint.weldingDate}).`,
      patch: {},
    };
  }

  if (
    input.includeVik &&
    input.vikDate &&
    joint.weldingDate &&
    input.vikDate < joint.weldingDate
  ) {
    return {
      ok: false,
      error: `Стык № ${joint.jointNumber}: дата акта ВИК (${input.vikDate}) не может быть раньше даты сварки (${joint.weldingDate}).`,
      patch: {},
    };
  }

  const patch: Partial<WeldJoint> = {};
  const stageTag: 'primary' | 'repair' | 'duplicate' =
    input.stage === 'Повторный НК после ремонта'
      ? 'repair'
      : input.stage === 'Дублирующий контроль'
      ? 'duplicate'
      : 'primary';

  const syncedConclusions: LabConclusionsMap = { ...(joint.labConclusions || {}) };
  const targetPhysMethods: ('РК' | 'УЗК' | 'ПВК' | 'МПК')[] = [];
  if (matchesPhysicalMethod(input.ndtMethod, 'РК')) targetPhysMethods.push('РК');
  if (matchesPhysicalMethod(input.ndtMethod, 'УЗК')) targetPhysMethods.push('УЗК');
  if (matchesPhysicalMethod(input.ndtMethod, 'ПВК')) targetPhysMethods.push('ПВК');
  if (matchesPhysicalMethod(input.ndtMethod, 'МПК')) targetPhysMethods.push('МПК');
  for (const pm of targetPhysMethods) {
    syncedConclusions[pm] = {
      reportNumber: reportNum,
      date: reportDate,
      result: input.ndtResult,
      inspector,
      stage: stageTag,
    };
  }
  if (input.includeVik) {
    syncedConclusions['ВИК'] = {
      reportNumber: input.vikReportNumber?.trim() || '',
      date: input.vikDate?.trim() || reportDate,
      result: input.vikResult || (input.ndtResult === 'Годен' ? 'Годен' : input.ndtResult),
      inspector: input.vikInspector?.trim() || inspector,
      stage: stageTag,
    };
  }
  if (Object.keys(syncedConclusions).length > 0) {
    patch.labConclusions = syncedConclusions;
  }

  if (input.stage === 'Повторный НК после ремонта') {
    if (input.includeVik) {
      patch.repairVikNumber = input.vikReportNumber?.trim() || '';
      patch.repairVikDate = input.vikDate?.trim() || reportDate;
      patch.repairVikResult = input.vikResult || input.ndtResult;
      patch.repairVikInspector = input.vikInspector?.trim() || inspector;
    }
    patch.repairNdtType = input.ndtMethod;
    patch.repairNdtNumber = reportNum;
    patch.repairNdtDate = reportDate;
    patch.repairNdtResult = input.ndtResult;
    if (inspector) patch.repairNdtInspector = inspector;
    return { ok: true, patch };
  }

  if (input.stage === 'Дублирующий контроль') {
    patch.dupNdtType = input.ndtMethod;
    patch.dupNdtReportNumber = reportNum;
    patch.dupNdtDate = reportDate;
    patch.dupNdtResult = input.ndtResult;
    if (inspector) patch.dupNdtInspector = inspector;
    return { ok: true, patch };
  }

  // Первичный ВИК и НК / Физический НК
  if (input.includeVik) {
    patch.vikReportNumber = input.vikReportNumber?.trim() || '';
    patch.vikDate = input.vikDate?.trim() || reportDate;
    patch.vikResult = input.vikResult || (input.ndtResult === 'Годен' ? 'Годен' : input.ndtResult);
    if (input.vikInspector?.trim() || inspector) {
      patch.vikInspector = input.vikInspector?.trim() || inspector;
    }
  }

  patch.ndtType = input.ndtMethod;
  patch.ndtReportNumber = reportNum;
  patch.ndtDate = reportDate;
  patch.ndtResult = input.ndtResult;
  if (inspector) {
    patch.ndtInspector = inspector;
  }

  return { ok: true, patch };
}

/**
 * Проверяет, оформлено ли итоговое заключение по стыку в рамках заявки.
 */
export const CANONICAL_LAB_METHODS: readonly LabConclusionMethodKey[] = [
  'ВИК',
  'РК',
  'УЗК',
  'ПВК',
  'МПК',
];

const METHOD_ALIASES_MAP: Record<string, LabConclusionMethodKey> = {
  ВИК: 'ВИК',
  VIK: 'ВИК',
  VT: 'ВИК',
  РК: 'РК',
  RK: 'РК',
  RT: 'РК',
  РНК: 'РК',
  RNK: 'РК',
  УЗК: 'УЗК',
  UZK: 'УЗК',
  UT: 'УЗК',
  ПВК: 'ПВК',
  PVK: 'ПВК',
  PT: 'ПВК',
  МПК: 'МПК',
  MPK: 'МПК',
  МК: 'МПК',
  MT: 'МПК',
};

export function normalizeLabMethodKey(token?: string | null): LabConclusionMethodKey | null {
  const clean = String(token ?? '').trim().toUpperCase();
  return METHOD_ALIASES_MAP[clean] ?? null;
}

export function getRequestMethodsList(
  req?: Pick<NdtLabRequest, 'requestedMethods' | 'requestedMethod'> | null
): LabConclusionMethodKey[] {
  if (!req) return ['РК'];
  const tokens: LabConclusionMethodKey[] = [];
  const source =
    Array.isArray(req.requestedMethods) && req.requestedMethods.length > 0
      ? req.requestedMethods
      : String(req.requestedMethod || '').split(/[+,;/]+/);

  for (const item of source) {
    for (const part of String(item || '').split(/[+,;/]+/)) {
      const m = normalizeLabMethodKey(part);
      if (m && !tokens.includes(m)) {
        tokens.push(m);
      }
    }
  }
  const ordered = CANONICAL_LAB_METHODS.filter((m) => tokens.includes(m));
  return ordered.length > 0 ? ordered : ['РК'];
}

export interface LineMethodAvailability {
  method: LabConclusionMethodKey;
  planPct: number;
  required: boolean;
  disabled: boolean;
}

export interface LineLabNormsEvaluation {
  hasLineNorms: boolean;
  warningMessage?: string;
  methods: Record<LabConclusionMethodKey, LineMethodAvailability>;
  requiredMethods: LabConclusionMethodKey[];
}

export function resolveLineLabMethodAvailability(
  lineRow?: Pick<NdtLineDeficitRow, 'rkPlanPct' | 'uzkPlanPct' | 'pvkPlanPct'> | Pick<ProjectLineItem, 'rkPercent' | 'uzkPercent' | 'pvkPercent'> | null,
  activeRequestMethods?: LabConclusionMethodKey[]
): LineLabNormsEvaluation {
  const activeSet = new Set(activeRequestMethods ?? []);

  if (!lineRow) {
    const methods: Record<LabConclusionMethodKey, LineMethodAvailability> = {
      ВИК: { method: 'ВИК', planPct: 100, required: true, disabled: false },
      РК: { method: 'РК', planPct: 0, required: activeSet.has('РК'), disabled: false },
      УЗК: { method: 'УЗК', planPct: 0, required: activeSet.has('УЗК'), disabled: false },
      ПВК: { method: 'ПВК', planPct: 0, required: activeSet.has('ПВК'), disabled: false },
      МПК: { method: 'МПК', planPct: 0, required: activeSet.has('МПК'), disabled: false },
    };
    return {
      hasLineNorms: false,
      warningMessage: 'Линия не привязана к Лайнлисту — методы контроля оставлены доступными',
      methods,
      requiredMethods: CANONICAL_LAB_METHODS.filter((m) => methods[m].required),
    };
  }

  const rkPct = 'rkPlanPct' in lineRow ? lineRow.rkPlanPct : Number(lineRow.rkPercent ?? 0);
  const uzkPct = 'uzkPlanPct' in lineRow ? lineRow.uzkPlanPct : Number(lineRow.uzkPercent ?? 0);
  const pvkPct = 'pvkPlanPct' in lineRow ? lineRow.pvkPlanPct : Number(lineRow.pvkPercent ?? 0);

  const hasLineNorms = rkPct > 0 || uzkPct > 0 || pvkPct > 0;

  if (!hasLineNorms) {
    const methods: Record<LabConclusionMethodKey, LineMethodAvailability> = {
      ВИК: { method: 'ВИК', planPct: 100, required: true, disabled: false },
      РК: { method: 'РК', planPct: 0, required: activeSet.has('РК'), disabled: false },
      УЗК: { method: 'УЗК', planPct: 0, required: activeSet.has('УЗК'), disabled: false },
      ПВК: { method: 'ПВК', planPct: 0, required: activeSet.has('ПВК'), disabled: false },
      МПК: { method: 'МПК', planPct: 0, required: activeSet.has('МПК'), disabled: false },
    };
    return {
      hasLineNorms: false,
      warningMessage: 'В Лайнлисте не заполнены проценты НК — методы оставлены доступными',
      methods,
      requiredMethods: CANONICAL_LAB_METHODS.filter((m) => methods[m].required),
    };
  }

  const methods: Record<LabConclusionMethodKey, LineMethodAvailability> = {
    ВИК: { method: 'ВИК', planPct: 100, required: true, disabled: false },
    РК: {
      method: 'РК',
      planPct: rkPct,
      required: rkPct > 0 || activeSet.has('РК'),
      disabled: rkPct <= 0 && !activeSet.has('РК'),
    },
    УЗК: {
      method: 'УЗК',
      planPct: uzkPct,
      required: uzkPct > 0 || activeSet.has('УЗК'),
      disabled: uzkPct <= 0 && !activeSet.has('УЗК'),
    },
    ПВК: {
      method: 'ПВК',
      planPct: pvkPct,
      required: pvkPct > 0 || activeSet.has('ПВК'),
      disabled: pvkPct <= 0 && !activeSet.has('ПВК'),
    },
    МПК: {
      method: 'МПК',
      planPct: pvkPct,
      required: activeSet.has('МПК'),
      disabled: pvkPct <= 0 && !activeSet.has('МПК'),
    },
  };

  return {
    hasLineNorms: true,
    methods,
    requiredMethods: CANONICAL_LAB_METHODS.filter((m) => methods[m].required),
  };
}

export function isJointConclusionCompletedForRequest(
  joint: WeldJoint | undefined,
  stage: NdtLabControlStage,
  requestedMethods?: LabConclusionMethodKey[]
): boolean {
  if (!joint) return false;
  const isFinalResult = (res?: ControlResult) =>
    res === 'Годен' || res === 'Ремонт' || res === 'Вырезать';

  const methods = requestedMethods && requestedMethods.length > 0 ? requestedMethods : null;
  const lc = joint.labConclusions;

  if (stage === 'Повторный НК после ремонта') {
    if (methods) {
      return methods.every((m) => {
        const entry = lc?.[m];
        if (
          entry &&
          entry.stage === 'repair' &&
          Boolean(entry.reportNumber?.trim()) &&
          Boolean(entry.date?.trim()) &&
          isFinalResult(entry.result)
        ) {
          return true;
        }
        if (m === 'ВИК') {
          return Boolean(joint.repairVikNumber?.trim()) && isFinalResult(joint.repairVikResult);
        }
        return (
          matchesPhysicalMethod(joint.repairNdtType, m) &&
          Boolean(joint.repairNdtNumber?.trim()) &&
          Boolean(joint.repairNdtDate?.trim()) &&
          isFinalResult(joint.repairNdtResult)
        );
      });
    }
    return (
      Boolean(joint.repairNdtNumber?.trim()) &&
      Boolean(joint.repairNdtDate?.trim()) &&
      isFinalResult(joint.repairNdtResult)
    );
  }

  if (stage === 'Дублирующий контроль') {
    if (methods) {
      return methods.every((m) => {
        const entry = lc?.[m];
        if (
          entry &&
          entry.stage === 'duplicate' &&
          Boolean(entry.reportNumber?.trim()) &&
          Boolean(entry.date?.trim()) &&
          isFinalResult(entry.result)
        ) {
          return true;
        }
        if (m === 'ВИК') {
          return Boolean(joint.vikReportNumber?.trim()) && isFinalResult(joint.vikResult);
        }
        return (
          matchesPhysicalMethod(joint.dupNdtType, m) &&
          Boolean(joint.dupNdtReportNumber?.trim()) &&
          Boolean(joint.dupNdtDate?.trim()) &&
          isFinalResult(joint.dupNdtResult)
        );
      });
    }
    return (
      Boolean(joint.dupNdtReportNumber?.trim()) &&
      Boolean(joint.dupNdtDate?.trim()) &&
      isFinalResult(joint.dupNdtResult)
    );
  }

  if (methods) {
    return methods.every((m) => {
      const entry = lc?.[m];
      if (
        entry &&
        (!entry.stage || entry.stage === 'primary') &&
        Boolean(entry.reportNumber?.trim()) &&
        Boolean(entry.date?.trim()) &&
        isFinalResult(entry.result)
      ) {
        return true;
      }
      if (m === 'ВИК') {
        return Boolean(joint.vikReportNumber?.trim()) && isFinalResult(joint.vikResult);
      }
      return (
        matchesPhysicalMethod(joint.ndtType, m) &&
        Boolean(joint.ndtReportNumber?.trim()) &&
        Boolean(joint.ndtDate?.trim()) &&
        isFinalResult(joint.ndtResult)
      );
    });
  }

  return (
    Boolean(joint.ndtReportNumber?.trim()) &&
    Boolean(joint.ndtDate?.trim()) &&
    isFinalResult(joint.ndtResult)
  );
}

/**
 * Собирает патч обновления стыка из раздельных заключений по методам (ВИК/РК/УЗК/ПВК)
 * с одновременной синхронизацией агрегированных полей для журналов и готовности.
 */
export function buildMultiMethodLabConclusionPatch(
  joint: WeldJoint,
  stage: NdtLabControlStage,
  conclusions: LabConclusionsMap
): { ok: boolean; error?: string; patch: Partial<WeldJoint> } {
  const isFinalResult = (res?: ControlResult) =>
    res === 'Годен' || res === 'Ремонт' || res === 'Вырезать';

  const resultPriority: Record<string, number> = {
    Вырезать: 4,
    Ремонт: 3,
    'В работе': 2,
    Годен: 1,
    'Не проводился': 0,
  };

  for (const m of CANONICAL_LAB_METHODS) {
    const entry = conclusions[m];
    if (!entry) continue;
    if (isFinalResult(entry.result) && !entry.reportNumber?.trim()) {
      return {
        ok: false,
        error: `Стык № ${joint.jointNumber}: укажите номер заключения для метода ${m}.`,
        patch: {},
      };
    }
    if (entry.date && joint.weldingDate && entry.date < joint.weldingDate) {
      return {
        ok: false,
        error: `Стык № ${joint.jointNumber}: дата заключения ${m} не может быть раньше даты сварки (${joint.weldingDate}).`,
        patch: {},
      };
    }
  }

  const normalizedMap: LabConclusionsMap = {};
  const stageTag: 'primary' | 'repair' | 'duplicate' =
    stage === 'Повторный НК после ремонта'
      ? 'repair'
      : stage === 'Дублирующий контроль'
      ? 'duplicate'
      : 'primary';

  for (const m of CANONICAL_LAB_METHODS) {
    const entry = conclusions[m];
    if (!entry) continue;
    normalizedMap[m] = {
      reportNumber: entry.reportNumber.trim(),
      date: entry.date.trim(),
      result: entry.result,
      inspector: entry.inspector.trim(),
      stage: stageTag,
    };
  }

  // Сохраняем существующие записи labConclusions для незатронутых методов;
  // для этапов ремонта и дублирующего контроля не перетираем первичные записи пустыми значениями.
  const mergedMap: LabConclusionsMap = { ...(joint.labConclusions || {}) };
  for (const m of CANONICAL_LAB_METHODS) {
    const entry = normalizedMap[m];
    if (!entry) continue;
    if (
      stageTag !== 'primary' &&
      entry.result === 'Не проводился' &&
      !entry.reportNumber
    ) {
      continue;
    }
    mergedMap[m] = entry;
  }

  const patch: Partial<WeldJoint> = {
    labConclusions: mergedMap,
  };

  const vikEntry = normalizedMap['ВИК'];
  const physEntries = (['РК', 'УЗК', 'ПВК', 'МПК'] as const)
    .map((m) => ({ method: m, entry: normalizedMap[m] }))
    .filter(
      (item): item is { method: 'РК' | 'УЗК' | 'ПВК' | 'МПК'; entry: NonNullable<LabConclusionsMap['РК']> } =>
        Boolean(item.entry) &&
        (item.entry!.result !== 'Не проводился' ||
          Boolean(item.entry!.reportNumber) ||
          Boolean(item.entry!.date))
    )
    .sort((a, b) => (resultPriority[b.entry.result] ?? 0) - (resultPriority[a.entry.result] ?? 0));

  const primaryPhys = physEntries[0];
  const resolveAggregatedPhysType = (): NdtMethod => {
    if (!primaryPhys) return 'Не требуется';
    const topPriority = resultPriority[primaryPhys.entry.result] ?? 0;
    const topMethods = physEntries
      .filter((item) => (resultPriority[item.entry.result] ?? 0) === topPriority)
      .map((item) => item.method);
    if (topMethods.includes('РК') && topMethods.includes('УЗК')) {
      return 'РК+УЗК';
    }
    return primaryPhys.method;
  };

  if (stage === 'Повторный НК после ремонта') {
    if (vikEntry && vikEntry.result !== 'Не проводился') {
      patch.repairVikNumber = vikEntry.reportNumber;
      patch.repairVikDate = vikEntry.date;
      patch.repairVikResult = vikEntry.result;
      patch.repairVikInspector = vikEntry.inspector;
    }
    if (primaryPhys) {
      patch.repairNdtType = resolveAggregatedPhysType();
      patch.repairNdtNumber = primaryPhys.entry.reportNumber;
      patch.repairNdtDate = primaryPhys.entry.date;
      patch.repairNdtResult = primaryPhys.entry.result;
      patch.repairNdtInspector = primaryPhys.entry.inspector;
    }
    return { ok: true, patch };
  }

  if (stage === 'Дублирующий контроль') {
    if (primaryPhys) {
      patch.dupNdtType = resolveAggregatedPhysType();
      patch.dupNdtReportNumber = primaryPhys.entry.reportNumber;
      patch.dupNdtDate = primaryPhys.entry.date;
      patch.dupNdtResult = primaryPhys.entry.result;
      patch.dupNdtInspector = primaryPhys.entry.inspector;
    }
    return { ok: true, patch };
  }

  if (vikEntry) {
    patch.vikReportNumber = vikEntry.reportNumber;
    patch.vikDate = vikEntry.date;
    patch.vikResult = vikEntry.result;
    patch.vikInspector = vikEntry.inspector;
  }

  if (primaryPhys) {
    patch.ndtType = resolveAggregatedPhysType();
    patch.ndtReportNumber = primaryPhys.entry.reportNumber;
    patch.ndtDate = primaryPhys.entry.date;
    patch.ndtResult = primaryPhys.entry.result;
    patch.ndtInspector = primaryPhys.entry.inspector;
  }

  return { ok: true, patch };
}

/**
 * Пересчитывает статус заявки на НК на основании текущего состояния стыков.
 */
