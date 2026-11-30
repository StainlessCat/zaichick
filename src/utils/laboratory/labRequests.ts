import {
  ControlResult,
  JointLabRequestStatus,
  NdtLabRequest,
  ProjectLineItem,
  NdtLabRequestStatus,
  WelderProfile,
  WeldJoint,
} from '../../types/welding';
import {
  checkNaksCertStatus,
  findWelderByStamp,
  getWelderCertForMethod,
  validateWelderNaksAttestation,
} from '../weldingLogic';
import { isJointCurrentlyInRepair } from '../readiness';
import { calculateLaboratoryDeficitStatement, getActiveLabRequestForJoint } from './labDeficit';
import {
  getRequestMethodsList,
  isJointConclusionCompletedForRequest,
} from './labConclusions';

export function syncLabRequestStatusWithJoints(
  request: NdtLabRequest,
  jointsById: Map<string, WeldJoint>
): NdtLabRequest {
  if (request.jointIds.length === 0) return request;
  const reqMethods = getRequestMethodsList(request);
  const allCompleted = request.jointIds.every((id) =>
    isJointConclusionCompletedForRequest(jointsById.get(id), request.controlStage, reqMethods)
  );
  if (allCompleted && request.status !== 'Выполнена') {
    return {
      ...request,
      status: 'Выполнена',
      completedAt: new Date().toISOString().slice(0, 10),
    };
  }
  return request;
}

/**
 * Определяет статус заявки на НК для конкретного стыка в разделе «Реестр стыков»:
 * - «Заявка не подана»
 * - «Заявка подана»
 * - «Заявка в работе»
 * - «Заявка исполнена»
 */
export function getJointLabRequestStatus(
  joint: WeldJoint,
  labRequests: NdtLabRequest[] = []
): JointLabRequestStatus {
  // 1. Проверяем актуальные заявки в журнале заявок ЛНК (от новых к старым)
  for (const req of labRequests) {
    if (req.jointIds.includes(joint.id)) {
      const reqMethods = getRequestMethodsList(req);
      if (
        req.status === 'Выполнена' ||
        isJointConclusionCompletedForRequest(joint, req.controlStage, reqMethods)
      ) {
        return 'Заявка исполнена';
      }
      if (req.status === 'В работе ЛНК') {
        return 'Заявка в работе';
      }
      if (req.status === 'Подана ПТО') {
        return 'Заявка подана';
      }
    }
  }

  // 2. Проверяем фактическое состояние полей контроля самого стыка
  const isFinalResult = (res?: ControlResult) =>
    res === 'Годен' || res === 'Ремонт' || res === 'Вырезать';

  if (isJointCurrentlyInRepair(joint)) {
    if (
      Boolean(joint.repairNdtNumber?.trim()) &&
      Boolean(joint.repairNdtDate?.trim()) &&
      isFinalResult(joint.repairNdtResult)
    ) {
      return 'Заявка исполнена';
    }
    if (joint.repairNdtResult === 'В работе' || joint.repairVikResult === 'В работе') {
      return 'Заявка в работе';
    }
    return 'Заявка не подана';
  }

  if (
    Boolean(joint.ndtReportNumber?.trim()) &&
    Boolean(joint.ndtDate?.trim()) &&
    isFinalResult(joint.ndtResult)
  ) {
    return 'Заявка исполнена';
  }

  const hasAnyLabConclusionInWork = Object.values(joint.labConclusions || {}).some(
    (c) => c?.result === 'В работе'
  );
  if (
    joint.ndtResult === 'В работе' ||
    joint.vikResult === 'В работе' ||
    joint.dupNdtResult === 'В работе' ||
    hasAnyLabConclusionInWork
  ) {
    return 'Заявка в работе';
  }

  return 'Заявка не подана';
}

/**
 * Проверяет допустимость подачи заявки на НК по стыку из раздела «Реестр стыков».
 * Правило: Допускается подача заявки, если заполнена дата сварки и клеймо сварщика без замечаний.
 */
export function validateJointForLabRequestSubmission(
  joint: WeldJoint,
  welders: WelderProfile[] = [],
  ntd?: string
): { canSubmit: boolean; reasons: string[] } {
  const reasons: string[] = [];

  if (!joint.weldingDate || !joint.weldingDate.trim()) {
    reasons.push('Не заполнена дата сварки');
  }

  const rawStamp = (joint.welderStamp || '').trim();
  if (!rawStamp) {
    reasons.push('Не заполнено клеймо сварщика');
  }

  if (rawStamp && welders.length > 0) {
    // Извлекаем индивидуальные клейма или бригадное клеймо
    const stampsToCheck: string[] = [];
    if (joint.welderStampsList && joint.welderStampsList.length > 0) {
      stampsToCheck.push(
        ...joint.welderStampsList.map((s) => s.trim()).filter(Boolean)
      );
    } else {
      // Если формат вида "БР-01 (А142, К089)" — извлекаем клейма внутри скобок или само клеймо
      const parenMatch = rawStamp.match(/\(([^)]+)\)/);
      if (parenMatch) {
        stampsToCheck.push(
          ...parenMatch[1]
            .split(/[,;/+]+/)
            .map((s) => s.trim())
            .filter(Boolean)
        );
      } else {
        stampsToCheck.push(
          ...rawStamp
            .split(/[,;/+]+/)
            .map((s) => s.trim())
            .filter(Boolean)
        );
      }
    }

    const jointCertContext = {
      ntd,
      elem1Material: joint.elem1Material,
      elem2Material: joint.elem2Material,
      diameterMm: joint.diameterMm,
      wallThickness: joint.wallThickness,
      weldingDate: joint.weldingDate || undefined,
    };

    for (const st of stampsToCheck) {
      const profile =
        findWelderByStamp(welders, st, false) ||
        findWelderByStamp(welders, st, true);

      if (!profile) {
        reasons.push(`Клеймо сварщика «${st}» отсутствует в справочнике НАКС`);
        continue;
      }

      const certInfo = getWelderCertForMethod(profile, joint.weldingType, jointCertContext);
      const certStatus = checkNaksCertStatus(
        certInfo.expiryDate,
        joint.weldingDate || undefined
      );
      if (certStatus.status === 'expired') {
        reasons.push(`Клеймо «${profile.stamp}»: удостоверение НАКС просрочено (${certStatus.message})`);
      }

      const naksCheck = validateWelderNaksAttestation(profile, {
        diameterMm: joint.diameterMm,
        wallThickness: joint.wallThickness,
        elem1Material: joint.elem1Material,
        elem2Material: joint.elem2Material,
        weldingType: joint.weldingType,
        ntd,
        weldingDate: joint.weldingDate || undefined,
      });
      if (!naksCheck.isValid || naksCheck.errors.length > 0 || naksCheck.warnings.length > 0) {
        for (const err of naksCheck.errors) {
          reasons.push(`Клеймо «${profile.stamp}»: ${err}`);
        }
        for (const warn of naksCheck.warnings) {
          reasons.push(`Клеймо «${profile.stamp}»: ${warn}`);
        }
      }
    }
  }

  return {
    canSubmit: reasons.length === 0,
    reasons,
  };
}

/**
 * Формирует стартовый набор реалистичных производственных заявок на НК
 * на основе фактических сваренных стыков в базе данных.
 */
export function buildInitialSeedLabRequests(
  joints: WeldJoint[],
  lineList: ProjectLineItem[]
): NdtLabRequest[] {
  const statement = calculateLaboratoryDeficitStatement(joints, lineList, 'ALL', 'ALL');
  const requests: NdtLabRequest[] = [];

  const deficitLines = statement.allLineRows.filter(
    (l) => l.candidateJoints.length > 0
  );

  // 1. Заявка в статусе «Подана ПТО» (ожидает приёмки дефектоскопистом в работу)
  if (deficitLines[0]) {
    const row = deficitLines[0];
    const targetJoints = row.candidateJoints.slice(0, 4);
    if (targetJoints.length > 0) {
      requests.push({
        id: 'lab-req-seed-1',
        requestNumber: 'ЗНК-2026-001',
        createdAt: '2026-06-16 09:15',
        createdDate: '2026-06-16',
        createdBy: 'Смирнов А.В. (Инженер ПТО)',
        objectName: row.objectName,
        rdCode: row.rdCode,
        lineNumber: row.lineNumber,
        uniqueLineId: row.uniqueLineId,
        contour: row.contour,
        controlStage: 'Первичный ВИК и НК',
        requestedMethod: row.recommendedMethod,
        jointIds: targetJoints.map((j) => j.id),
        status: 'Подана ПТО',
        notes: `Добор нормативного объёма контроля (норма РК ${row.rkPlanPct}%, УЗК ${row.uzkPlanPct}%) по дефицитной ведомости линии ${row.lineNumber}`,
      });
    }
  }

  // 2. Заявка в статусе «В работе ЛНК» (принята дефектоскопистом, ожидает внесения номеров заключений)
  const inWorkJoints = joints.filter(
    (j) =>
      Boolean(j.weldingDate) &&
      (j.ndtResult === 'В работе' || j.vikResult === 'В работе' || isJointCurrentlyInRepair(j))
  );
  const secondRow = deficitLines[1] || deficitLines[0];
  if (secondRow) {
    const pool =
      inWorkJoints.filter((j) => j.uniqueLineId === secondRow.uniqueLineId).length > 0
        ? inWorkJoints.filter((j) => j.uniqueLineId === secondRow.uniqueLineId)
        : secondRow.allWeldedJoints.slice(0, 3);
    if (pool.length > 0) {
      requests.push({
        id: 'lab-req-seed-2',
        requestNumber: 'ЗНК-2026-002',
        createdAt: '2026-06-15 14:20',
        createdDate: '2026-06-15',
        createdBy: 'Смирнов А.В. (Инженер ПТО)',
        objectName: secondRow.objectName,
        rdCode: secondRow.rdCode,
        lineNumber: secondRow.lineNumber,
        uniqueLineId: secondRow.uniqueLineId,
        contour: secondRow.contour,
        controlStage: 'Физический НК (РК/УЗК/ПВК)',
        requestedMethod: secondRow.recommendedMethod,
        jointIds: pool.map((j) => j.id),
        status: 'В работе ЛНК',
        acceptedAt: '2026-06-15 15:05',
        acceptedBy: 'Орлова Е.В.',
        notes: `Оперативный контроль сваренных монтажных стыков контура ${secondRow.contour}`,
      });
    }
  }

  // 3. Выполненная заявка (с уже оформленными заключениями)
  const completedJoints = joints.filter(
    (j) =>
      Boolean(j.weldingDate) &&
      Boolean(j.ndtReportNumber?.trim()) &&
      j.ndtResult === 'Годен'
  );
  if (completedJoints.length > 0) {
    const sample = completedJoints[0];
    const sameLineCompleted = completedJoints
      .filter((j) => j.uniqueLineId === sample.uniqueLineId)
      .slice(0, 4);
    requests.push({
      id: 'lab-req-seed-3',
      requestNumber: 'ЗНК-2026-003',
      createdAt: '2026-06-12 10:00',
      createdDate: '2026-06-12',
      createdBy: 'Смирнов А.В. (Инженер ПТО)',
      objectName: sample.objectName,
      rdCode: sample.rdCode,
      lineNumber: sample.lineNumber,
      uniqueLineId: sample.uniqueLineId,
      contour: sample.contour,
      controlStage: 'Первичный ВИК и НК',
      requestedMethod: sample.ndtType && sample.ndtType !== 'Не требуется' ? sample.ndtType : 'РК',
      jointIds: sameLineCompleted.map((j) => j.id),
      status: 'Выполнена',
      acceptedAt: '2026-06-12 11:30',
      acceptedBy: sample.ndtInspector || 'Орлова Е.В.',
      completedAt: sample.ndtDate || '2026-06-13',
      notes: 'Первичная партия стыков принята по ВИК и РК без замечаний',
    });
  }

  return requests;
}
