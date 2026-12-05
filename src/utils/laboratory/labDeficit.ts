import {
  ControlResult,
  LabConclusionMethodKey,
  NdtLabControlStage,
  NdtLabRequest,
  NdtMethod,
  ProjectLineItem,
  WeldJoint,
} from '../../types/welding';
import { isJointCurrentlyInRepair, isJointFullyAccepted } from '../readiness';

export interface WelderQuotaDeficitItem {
  stamp: string;
  weldedCount: number;
  controlledCount: number;
  requiredCount: number;
  deficitCount: number;
  missingMethods?: ('РК' | 'УЗК' | 'ПВК')[];
}

export interface NdtLineDeficitRow {
  uniqueLineId: string;
  rdCode: string;
  objectName: string;
  lineNumber: string;
  lineName: string;
  contour: string;
  controlNtd: string;
  pipelineCategory: string;
  qualityLevel: string;
  totalJoints: number;
  weldedCount: number;
  fullyAcceptedCount: number;
  inRepairCount: number;
  jointsInWorkCount: number;

  // ВИК (100% обязательный контроль сваренных стыков)
  vikPlanPct: number;
  vikRequired: number;
  vikCompleted: number;
  vikInWork: number;
  vikDeficit: number;
  vikActualPct: number;

  // РК (Радиографический контроль)
  rkPlanPct: number;
  rkRequired: number;
  rkCompleted: number;
  rkInWork: number;
  rkDeficit: number;
  rkActualPct: number;

  // УЗК (Ультразвуковой контроль)
  uzkPlanPct: number;
  uzkRequired: number;
  uzkCompleted: number;
  uzkInWork: number;
  uzkDeficit: number;
  uzkActualPct: number;

  // ПВК / МК (Капиллярный / Магнитопорошковый контроль)
  pvkPlanPct: number;
  pvkRequired: number;
  pvkCompleted: number;
  pvkInWork: number;
  pvkDeficit: number;
  pvkActualPct: number;

  // Суммарный дефицит физических методов НК по линии
  totalPhysicalDeficit: number;
  recommendedMethod: NdtMethod;
  welderDeficits: WelderQuotaDeficitItem[];
  candidateJoints: WeldJoint[];
  allWeldedJoints: WeldJoint[];
  hasDeficit: boolean;
}

export interface NdtRdDeficitGroup {
  rdCode: string;
  objectName: string;
  lines: NdtLineDeficitRow[];
  totalLines: number;
  deficitLinesCount: number;
  totalJoints: number;
  weldedCount: number;
  vikRequired: number;
  vikCompleted: number;
  vikDeficit: number;
  rkRequired: number;
  rkCompleted: number;
  rkDeficit: number;
  uzkRequired: number;
  uzkCompleted: number;
  uzkDeficit: number;
  pvkRequired: number;
  pvkCompleted: number;
  pvkDeficit: number;
  totalPhysicalDeficit: number;
}

export interface NdtDeficitStatementResult {
  rdGroups: NdtRdDeficitGroup[];
  allLineRows: NdtLineDeficitRow[];
  totals: {
    totalRdCodes: number;
    totalLines: number;
    deficitLinesCount: number;
    totalWelded: number;
    jointsInWorkCount: number;
    vikDeficit: number;
    rkDeficit: number;
    uzkDeficit: number;
    pvkDeficit: number;
    totalPhysicalDeficit: number;
  };
}

export interface LabConclusionFormInput {
  stage: NdtLabControlStage;
  // Поля ВИК (для первичного ВИК и НК или после ремонта)
  includeVik?: boolean;
  vikReportNumber?: string;
  vikDate?: string;
  vikResult?: ControlResult;
  vikInspector?: string;
  // Поля физического НК (основного, повторного после ремонта или дублирующего)
  ndtMethod: NdtMethod;
  ndtReportNumber: string;
  ndtDate: string;
  ndtResult: ControlResult;
  ndtInspector: string;
}

export function derivePrimaryNdtMethod(methods: LabConclusionMethodKey[]): NdtMethod {
  const hasRk = methods.includes('РК');
  const hasUzk = methods.includes('УЗК');
  const hasPvk = methods.includes('ПВК');
  const hasMpk = methods.includes('МПК');
  if (hasRk && hasUzk) return 'РК+УЗК';
  if (hasRk) return 'РК';
  if (hasUzk) return 'УЗК';
  if (hasPvk) return 'ПВК';
  if (hasMpk) return 'МПК';
  return 'Не требуется';
}

export function matchesPhysicalMethod(
  methodValue: NdtMethod | string | undefined,
  targetMethod: 'РК' | 'УЗК' | 'ПВК' | 'МПК'
): boolean {
  if (!methodValue) return false;
  if (targetMethod === 'РК') return methodValue === 'РК' || methodValue === 'РК+УЗК';
  if (targetMethod === 'УЗК') return methodValue === 'УЗК' || methodValue === 'РК+УЗК';
  if (targetMethod === 'ПВК') return methodValue === 'ПВК';
  if (targetMethod === 'МПК') return methodValue === 'МПК' || methodValue === 'МК';
  return false;
}

/**
 * Проверяет, засчитан ли стык по методу РК / УЗК / ПВК / МПК
 * (с учётом раздельной карты labConclusions и плоских полей первичного/дублирующего/ремонтного контроля).
 */
export function isJointPassedByMethod(
  joint: WeldJoint,
  targetMethod: 'РК' | 'УЗК' | 'ПВК' | 'МПК'
): boolean {
  const lcEntry = joint.labConclusions?.[targetMethod];

  // Если стык в открытом ремонте, первичное заключение не засчитывается до закрытия ремонта
  const inOpenRepair = isJointCurrentlyInRepair(joint);
  if (inOpenRepair) {
    return (
      (lcEntry?.stage === 'repair' && lcEntry.result === 'Годен') ||
      (matchesPhysicalMethod(joint.repairNdtType, targetMethod) && joint.repairNdtResult === 'Годен') ||
      (matchesPhysicalMethod(joint.repairDupNdtType, targetMethod) && joint.repairDupNdtResult === 'Годен')
    );
  }

  return (
    lcEntry?.result === 'Годен' ||
    (matchesPhysicalMethod(joint.ndtType, targetMethod) && joint.ndtResult === 'Годен') ||
    (matchesPhysicalMethod(joint.dupNdtType, targetMethod) && joint.dupNdtResult === 'Годен') ||
    (matchesPhysicalMethod(joint.repairNdtType, targetMethod) && joint.repairNdtResult === 'Годен') ||
    (matchesPhysicalMethod(joint.repairDupNdtType, targetMethod) && joint.repairDupNdtResult === 'Годен')
  );
}

/**
 * Проверяет, находится ли стык «В работе» у лаборатории НК по указанному методу.
 */
export function isJointInWorkByMethod(
  joint: WeldJoint,
  targetMethod: 'РК' | 'УЗК' | 'ПВК' | 'МПК'
): boolean {
  const lcEntry = joint.labConclusions?.[targetMethod];
  return (
    lcEntry?.result === 'В работе' ||
    (matchesPhysicalMethod(joint.ndtType, targetMethod) && joint.ndtResult === 'В работе') ||
    (matchesPhysicalMethod(joint.dupNdtType, targetMethod) && joint.dupNdtResult === 'В работе') ||
    (matchesPhysicalMethod(joint.repairNdtType, targetMethod) && joint.repairNdtResult === 'В работе')
  );
}

/**
 * Проверяет, включен ли стык в активную заявку на НК («Подана ПТО» или «В работе ЛНК»).
 * Если указан requestedMethod, проверяет конфликтность по запрашиваемому методу контроля.
 */
export function getActiveLabRequestForJoint(
  jointId: string,
  labRequests: NdtLabRequest[],
  requestedMethod?: string
): NdtLabRequest | undefined {
  if (!labRequests || labRequests.length === 0) return undefined;
  return labRequests.find((r) => {
    if (r.status !== 'Подана ПТО' && r.status !== 'В работе ЛНК') {
      return false;
    }
    if (!r.jointIds || !r.jointIds.includes(jointId)) {
      return false;
    }
    if (requestedMethod && r.requestedMethod) {
      const rmNorm = requestedMethod.trim().toUpperCase();
      const reqNorm = r.requestedMethod.trim().toUpperCase();
      if (rmNorm !== reqNorm && !reqNorm.includes(rmNorm) && !rmNorm.includes(reqNorm)) {
        return false;
      }
    }
    return true;
  });
}

/**
 * Вычисляет полную дефицитную ведомость неразрушающего контроля с группировкой по шифрам РД и линиям
 * и учётом нормативного процента контроля (РК %, УЗК %, ПВК %, ВИК 100%) и квот по сварщикам.
 */
export function calculateLaboratoryDeficitStatement(
  joints: WeldJoint[],
  lineList: ProjectLineItem[],
  selectedObjectName = 'ALL',
  selectedRdCode = 'ALL',
  labRequests: NdtLabRequest[] = []
): NdtDeficitStatementResult {
  const scopedJoints = joints.filter((j) => {
    if (selectedObjectName !== 'ALL' && j.objectName !== selectedObjectName) return false;
    if (selectedRdCode !== 'ALL' && j.rdCode !== selectedRdCode) return false;
    return true;
  });

  const scopedLines = lineList.filter((l) => {
    if (selectedObjectName !== 'ALL' && l.objectName !== selectedObjectName) return false;
    if (selectedRdCode !== 'ALL' && l.rdCode !== selectedRdCode) return false;
    return true;
  });

  const lineMap = new Map<string, ProjectLineItem>();
  for (const l of scopedLines) {
    lineMap.set(l.uniqueLineId, l);
    lineMap.set(`${l.rdCode}::${l.lineNumber}`, l);
  }

  // Собираем все уникальные ключи линий (из лайнлиста + из фактических стыков)
  const lineKeys = new Set<string>();
  const jointsByLineKey = new Map<string, WeldJoint[]>();

  for (const l of scopedLines) {
    const key = l.uniqueLineId || `${l.rdCode}-${l.lineNumber}`;
    lineKeys.add(key);
    jointsByLineKey.set(key, []);
  }

  for (const j of scopedJoints) {
    const matchedLine =
      lineMap.get(j.uniqueLineId) || lineMap.get(`${j.rdCode}::${j.lineNumber}`);
    const key = matchedLine?.uniqueLineId || j.uniqueLineId || `${j.rdCode}-${j.lineNumber}`;
    lineKeys.add(key);
    const arr = jointsByLineKey.get(key) || [];
    arr.push(j);
    jointsByLineKey.set(key, arr);
  }

  const allLineRows: NdtLineDeficitRow[] = [];

  for (const key of lineKeys) {
    const lineJoints = jointsByLineKey.get(key) || [];
    const sampleJoint = lineJoints[0];
    const lineItem =
      lineMap.get(key) ||
      (sampleJoint
        ? lineMap.get(`${sampleJoint.rdCode}::${sampleJoint.lineNumber}`)
        : undefined);

    if (!lineItem && lineJoints.length === 0) continue;

    const rdCode = lineItem?.rdCode || sampleJoint?.rdCode || 'БЕЗ-ШИФРА';
    const objectName = lineItem?.objectName || sampleJoint?.objectName || 'Объект';
    const lineNumber = lineItem?.lineNumber || sampleJoint?.lineNumber || key;
    const uniqueLineId = lineItem?.uniqueLineId || sampleJoint?.uniqueLineId || key;
    const lineName = lineItem?.lineName || `Линия ${lineNumber}`;
    const contour = lineItem?.testContour || sampleJoint?.contour || 'Основной контур';
    const controlNtd = lineItem?.controlNtd || 'СТО Газпром 15-1.1-002-2023';
    const pipelineCategory = lineItem?.pipelineCategory || 'II';
    const qualityLevel = lineItem?.qualityLevel || 'B';

    const rkPlanPct = Number(lineItem?.rkPercent ?? 100);
    const uzkPlanPct = Number(lineItem?.uzkPercent ?? 0);
    const pvkPlanPct = Number(lineItem?.pvkPercent ?? 0);

    const totalJoints = lineJoints.length;
    const allWeldedJoints = lineJoints.filter((j) =>
      Boolean(j.weldingDate && j.weldingDate.trim() !== '')
    );
    const weldedCount = allWeldedJoints.length;
    const fullyAcceptedCount = lineJoints.filter((j) => isJointFullyAccepted(j)).length;
    const inRepairCount = lineJoints.filter((j) => isJointCurrentlyInRepair(j)).length;

    // 1. ВИК (100% от сваренных стыков)
    const vikPlanPct = 100;
    const vikRequired = weldedCount;
    const isVikPassed = (j: WeldJoint): boolean => {
      const inRep = isJointCurrentlyInRepair(j);
      const lcVik = j.labConclusions?.['ВИК'];
      if (inRep) {
        return (
          j.repairVikResult === 'Годен' ||
          (lcVik?.stage === 'repair' && lcVik.result === 'Годен')
        );
      }
      return (
        j.vikResult === 'Годен' ||
        (j.vikResult === 'Ремонт' && j.repairVikResult === 'Годен') ||
        lcVik?.result === 'Годен'
      );
    };
    const isVikInWork = (j: WeldJoint): boolean =>
      j.vikResult === 'В работе' ||
      j.repairVikResult === 'В работе' ||
      j.labConclusions?.['ВИК']?.result === 'В работе';

    const vikCompleted = allWeldedJoints.filter(isVikPassed).length;
    const vikInWork = allWeldedJoints.filter(isVikInWork).length;
    const vikDeficit = Math.max(0, vikRequired - vikCompleted);
    const vikActualPct =
      weldedCount > 0 ? Math.min(100, Math.round((vikCompleted / weldedCount) * 100)) : 0;

    // 2. РК
    const rkRequired = Math.ceil(weldedCount * (rkPlanPct / 100));
    const rkCompleted = allWeldedJoints.filter((j) => isJointPassedByMethod(j, 'РК')).length;
    const rkInWork = allWeldedJoints.filter((j) => isJointInWorkByMethod(j, 'РК')).length;
    const rkDeficit = Math.max(0, rkRequired - rkCompleted);
    const rkActualPct =
      weldedCount > 0 ? Math.min(100, Math.round((rkCompleted / weldedCount) * 100)) : 0;

    // 3. УЗК
    const uzkRequired = Math.ceil(weldedCount * (uzkPlanPct / 100));
    const uzkCompleted = allWeldedJoints.filter((j) => isJointPassedByMethod(j, 'УЗК')).length;
    const uzkInWork = allWeldedJoints.filter((j) => isJointInWorkByMethod(j, 'УЗК')).length;
    const uzkDeficit = Math.max(0, uzkRequired - uzkCompleted);
    const uzkActualPct =
      weldedCount > 0 ? Math.min(100, Math.round((uzkCompleted / weldedCount) * 100)) : 0;

    // 4. ПВК / МПК
    const pvkRequired = Math.ceil(weldedCount * (pvkPlanPct / 100));
    const pvkCompleted = allWeldedJoints.filter(
      (j) => isJointPassedByMethod(j, 'ПВК') || isJointPassedByMethod(j, 'МПК')
    ).length;
    const pvkInWork = allWeldedJoints.filter(
      (j) => isJointInWorkByMethod(j, 'ПВК') || isJointInWorkByMethod(j, 'МПК')
    ).length;
    const pvkDeficit = Math.max(0, pvkRequired - pvkCompleted);
    const pvkActualPct =
      weldedCount > 0 ? Math.min(100, Math.round((pvkCompleted / weldedCount) * 100)) : 0;

    // Уникальные стыки линии, находящиеся в работе ЛНК хотя бы по одному методу
    const jointsInWorkCount = allWeldedJoints.filter(
      (j) =>
        isVikInWork(j) ||
        isJointInWorkByMethod(j, 'РК') ||
        isJointInWorkByMethod(j, 'УЗК') ||
        isJointInWorkByMethod(j, 'ПВК') ||
        isJointInWorkByMethod(j, 'МПК')
    ).length;

    // 5. Анализ квот по каждому сварщику на линии раздельно по каждому требуемому физическому методу НК
    const welderStats = new Map<
      string,
      { welded: number; rk: number; uzk: number; pvk: number }
    >();
    for (const j of allWeldedJoints) {
      const stamps = new Set<string>();
      if (j.welderStampsList && j.welderStampsList.length > 0) {
        j.welderStampsList.forEach((s) => {
          const clean = s.trim();
          if (clean) stamps.add(clean);
        });
      } else if (j.welderStamp?.trim()) {
        j.welderStamp.split(/[,;/+]+/).forEach((s) => {
          const clean = s.trim();
          if (clean) stamps.add(clean);
        });
      }
      const passedRk = isJointPassedByMethod(j, 'РК');
      const passedUzk = isJointPassedByMethod(j, 'УЗК');
      const passedPvk = isJointPassedByMethod(j, 'ПВК') || isJointPassedByMethod(j, 'МПК');
      stamps.forEach((stamp) => {
        const cur = welderStats.get(stamp) || { welded: 0, rk: 0, uzk: 0, pvk: 0 };
        cur.welded += 1;
        if (passedRk) cur.rk += 1;
        if (passedUzk) cur.uzk += 1;
        if (passedPvk) cur.pvk += 1;
        welderStats.set(stamp, cur);
      });
    }

    const requiredPhysicalSpecs: Array<{
      method: 'РК' | 'УЗК' | 'ПВК';
      planPct: number;
      key: 'rk' | 'uzk' | 'pvk';
    }> = [];
    if (rkPlanPct > 0) requiredPhysicalSpecs.push({ method: 'РК', planPct: rkPlanPct, key: 'rk' });
    if (uzkPlanPct > 0) requiredPhysicalSpecs.push({ method: 'УЗК', planPct: uzkPlanPct, key: 'uzk' });
    if (pvkPlanPct > 0) requiredPhysicalSpecs.push({ method: 'ПВК', planPct: pvkPlanPct, key: 'pvk' });

    const welderDeficits: WelderQuotaDeficitItem[] = [];
    if (requiredPhysicalSpecs.length > 0) {
      for (const [stamp, st] of welderStats.entries()) {
        const missingMethods: ('РК' | 'УЗК' | 'ПВК')[] = [];
        let worstDeficit = 0;
        let worstControlled = 0;
        let worstRequired = 0;

        for (const spec of requiredPhysicalSpecs) {
          const req = Math.max(1, Math.ceil(st.welded * (spec.planPct / 100)));
          const controlled = st[spec.key];
          if (controlled < req) {
            missingMethods.push(spec.method);
            const deficit = req - controlled;
            if (deficit > worstDeficit) {
              worstDeficit = deficit;
              worstControlled = controlled;
              worstRequired = req;
            }
          }
        }

        if (missingMethods.length > 0) {
          welderDeficits.push({
            stamp,
            weldedCount: st.welded,
            controlledCount: worstControlled,
            requiredCount: worstRequired,
            deficitCount: worstDeficit,
            missingMethods,
          });
        }
      }
    }

    const totalPhysicalDeficit = rkDeficit + uzkDeficit + pvkDeficit;
    let recommendedMethod: NdtMethod = 'РК';
    if (rkDeficit > 0 && uzkDeficit > 0) {
      recommendedMethod = 'РК+УЗК';
    } else if (uzkDeficit > 0 && rkDeficit === 0) {
      recommendedMethod = 'УЗК';
    } else if (pvkDeficit > 0 && rkDeficit === 0 && uzkDeficit === 0) {
      recommendedMethod = 'ПВК';
    } else if (uzkPlanPct > rkPlanPct && rkPlanPct === 0) {
      recommendedMethod = 'УЗК';
    }

    // Кандидаты на включение в заявку НК: сваренные стыки, у которых не завершён хотя бы один
    // обязательный метод или открыт ремонт, и которые ещё не находятся в активной заявке ЛНК
    const candidateJoints = allWeldedJoints.filter((j) => {
      if (
        getActiveLabRequestForJoint(j.id, labRequests, recommendedMethod) &&
        !isJointCurrentlyInRepair(j)
      ) {
        return false;
      }
      if (isJointCurrentlyInRepair(j)) return true;
      if (!isVikPassed(j)) return true;
      if (rkPlanPct > 0 && !isJointPassedByMethod(j, 'РК')) return true;
      if (uzkPlanPct > 0 && !isJointPassedByMethod(j, 'УЗК')) return true;
      if (pvkPlanPct > 0 && !isJointPassedByMethod(j, 'ПВК') && !isJointPassedByMethod(j, 'МПК')) return true;
      if (
        requiredPhysicalSpecs.length === 0 &&
        (!j.ndtResult ||
          j.ndtResult === 'Не проводился' ||
          j.ndtResult === 'В работе' ||
          !j.ndtReportNumber?.trim())
      ) {
        return true;
      }
      return false;
    });

    const hasDeficit =
      vikDeficit > 0 ||
      totalPhysicalDeficit > 0 ||
      welderDeficits.length > 0 ||
      inRepairCount > 0;

    allLineRows.push({
      uniqueLineId,
      rdCode,
      objectName,
      lineNumber,
      lineName,
      contour,
      controlNtd,
      pipelineCategory,
      qualityLevel,
      totalJoints,
      weldedCount,
      fullyAcceptedCount,
      inRepairCount,
      jointsInWorkCount,
      vikPlanPct,
      vikRequired,
      vikCompleted,
      vikInWork,
      vikDeficit,
      vikActualPct,
      rkPlanPct,
      rkRequired,
      rkCompleted,
      rkInWork,
      rkDeficit,
      rkActualPct,
      uzkPlanPct,
      uzkRequired,
      uzkCompleted,
      uzkInWork,
      uzkDeficit,
      uzkActualPct,
      pvkPlanPct,
      pvkRequired,
      pvkCompleted,
      pvkInWork,
      pvkDeficit,
      pvkActualPct,
      totalPhysicalDeficit,
      recommendedMethod,
      welderDeficits,
      candidateJoints,
      allWeldedJoints,
      hasDeficit,
    });
  }

  // Сортируем линии: сначала с дефицитом, затем по номеру линии
  allLineRows.sort((a, b) => {
    if (a.hasDeficit !== b.hasDeficit) return a.hasDeficit ? -1 : 1;
    if (a.rdCode !== b.rdCode) return a.rdCode.localeCompare(b.rdCode, 'ru');
    return a.lineNumber.localeCompare(b.lineNumber, 'ru', { numeric: true });
  });

  // Группируем по Шифрам РД
  const groupsMap = new Map<string, NdtLineDeficitRow[]>();
  for (const row of allLineRows) {
    const list = groupsMap.get(row.rdCode) || [];
    list.push(row);
    groupsMap.set(row.rdCode, list);
  }

  const rdGroups: NdtRdDeficitGroup[] = [];
  for (const [rdCode, lines] of groupsMap.entries()) {
    const objectName = lines[0]?.objectName || '';
    rdGroups.push({
      rdCode,
      objectName,
      lines,
      totalLines: lines.length,
      deficitLinesCount: lines.filter((l) => l.hasDeficit).length,
      totalJoints: lines.reduce((acc, l) => acc + l.totalJoints, 0),
      weldedCount: lines.reduce((acc, l) => acc + l.weldedCount, 0),
      vikRequired: lines.reduce((acc, l) => acc + l.vikRequired, 0),
      vikCompleted: lines.reduce((acc, l) => acc + l.vikCompleted, 0),
      vikDeficit: lines.reduce((acc, l) => acc + l.vikDeficit, 0),
      rkRequired: lines.reduce((acc, l) => acc + l.rkRequired, 0),
      rkCompleted: lines.reduce((acc, l) => acc + l.rkCompleted, 0),
      rkDeficit: lines.reduce((acc, l) => acc + l.rkDeficit, 0),
      uzkRequired: lines.reduce((acc, l) => acc + l.uzkRequired, 0),
      uzkCompleted: lines.reduce((acc, l) => acc + l.uzkCompleted, 0),
      uzkDeficit: lines.reduce((acc, l) => acc + l.uzkDeficit, 0),
      pvkRequired: lines.reduce((acc, l) => acc + l.pvkRequired, 0),
      pvkCompleted: lines.reduce((acc, l) => acc + l.pvkCompleted, 0),
      pvkDeficit: lines.reduce((acc, l) => acc + l.pvkDeficit, 0),
      totalPhysicalDeficit: lines.reduce((acc, l) => acc + l.totalPhysicalDeficit, 0),
    });
  }

  rdGroups.sort((a, b) => b.totalPhysicalDeficit - a.totalPhysicalDeficit);

  const totals = {
    totalRdCodes: rdGroups.length,
    totalLines: allLineRows.length,
    deficitLinesCount: allLineRows.filter((l) => l.hasDeficit).length,
    totalWelded: allLineRows.reduce((acc, l) => acc + l.weldedCount, 0),
    jointsInWorkCount: allLineRows.reduce((acc, l) => acc + l.jointsInWorkCount, 0),
    vikDeficit: allLineRows.reduce((acc, l) => acc + l.vikDeficit, 0),
    rkDeficit: allLineRows.reduce((acc, l) => acc + l.rkDeficit, 0),
    uzkDeficit: allLineRows.reduce((acc, l) => acc + l.uzkDeficit, 0),
    pvkDeficit: allLineRows.reduce((acc, l) => acc + l.pvkDeficit, 0),
    totalPhysicalDeficit: allLineRows.reduce((acc, l) => acc + l.totalPhysicalDeficit, 0),
  };

  return { rdGroups, allLineRows, totals };
}

/**
 * Генерирует следующий порядковый номер заявки на НК (напр., ЗНК-2026-004).
 */
