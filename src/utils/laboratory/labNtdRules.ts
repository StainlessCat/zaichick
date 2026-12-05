import type {
  LabDocumentMeta,
  LabDocumentType,
  LabDetailedConclusion,
} from '../../types/laboratory';
import type {
  LabConclusionMethodKey,
  ProjectLineItem,
  WeldJoint,
} from '../../types/welding';

const HIGH_STRENGTH_STEEL_RE = /(?:К|K)60|(?:К|K)65|X70|X80|10Г2ФБЮ|09ГСФ/i;
const SDT_TPA_RE = /отвод|переход|тройник|заглушк|кран|зра|клапан|задвиж|флан|сдт|тпа/i;
const BRANCH_RE = /врезк|штуцер|бобышк|велдолет|патруб/i;

export interface ColdWeatherRuleEvaluation {
  isColdWeather: boolean;
  ambientC: number | null;
  isHighStrengthSteel: boolean;
  minHoldHours: number;
  maxConclusionHours: number;
  elapsedHours: number | null;
  holdSatisfied: boolean;
  remainingHours: number;
  summaryText: string;
}

export function parseAmbientTempC(raw?: string | number | null): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  const cleaned = String(raw).replace(',', '.').match(/-?\d+(?:\.\d+)?/);
  if (!cleaned) return null;
  const parsed = Number(cleaned[0]);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Оценивает правило СТО Газпром 15-1.3-004-2023 п. 7.3.1 по выдержке до физического НК при Т <= -30 °C:
 * - обычные стали: >= 48 ч;
 * - высокопрочные стали класса >= К60: >= 72 ч;
 * - оформление/выдача заключений: <= 120 ч.
 */
export function evaluateColdWeatherNdtRule(
  joint: Pick<WeldJoint, 'ambientTemp' | 'weldingDate' | 'elem1Material' | 'elem2Material'>,
  referenceDateIso?: string | null
): ColdWeatherRuleEvaluation {
  const ambientC = parseAmbientTempC(joint.ambientTemp);
  const mats = `${joint.elem1Material || ''} ${joint.elem2Material || ''}`;
  const isHighStrengthSteel = HIGH_STRENGTH_STEEL_RE.test(mats);

  if (ambientC === null || ambientC > -30) {
    return {
      isColdWeather: false,
      ambientC,
      isHighStrengthSteel,
      minHoldHours: 0,
      maxConclusionHours: 120,
      elapsedHours: null,
      holdSatisfied: true,
      remainingHours: 0,
      summaryText:
        ambientC !== null
          ? `Температура при сварке ${ambientC} °C (> -30 °C) — спецвыдержка не требуется`
          : 'Температура при сварке не указана',
    };
  }

  const minHoldHours = isHighStrengthSteel ? 72 : 48;
  const targetIso = (referenceDateIso || new Date().toISOString().slice(0, 10)).slice(0, 10);

  let elapsedHours: number | null = null;
  let holdSatisfied = true;
  let remainingHours = 0;

  if (joint.weldingDate && /^\d{4}-\d{2}-\d{2}/.test(joint.weldingDate)) {
    const weldMs = Date.parse(`${joint.weldingDate.slice(0, 10)}T00:00:00Z`);
    const refMs = Date.parse(`${targetIso}T00:00:00Z`);
    if (Number.isFinite(weldMs) && Number.isFinite(refMs)) {
      elapsedHours = Math.max(0, Math.round((refMs - weldMs) / (1000 * 60 * 60)));
      holdSatisfied = elapsedHours >= minHoldHours;
      remainingHours = holdSatisfied ? 0 : minHoldHours - elapsedHours;
    }
  }

  const summaryText = holdSatisfied
    ? `Сварка при ${ambientC} °C (выдержка ${minHoldHours} ч выполнена${
        elapsedHours !== null ? `: прошло ~${elapsedHours} ч` : ''
      })`
    : `Сварка при ${ambientC} °C: требуется выдержка ${minHoldHours} ч до НК (прошло ~${
        elapsedHours ?? 0
      } ч, осталось ${remainingHours} ч)`;

  return {
    isColdWeather: true,
    ambientC,
    isHighStrengthSteel,
    minHoldHours,
    maxConclusionHours: 120,
    elapsedHours,
    holdSatisfied,
    remainingHours,
    summaryText,
  };
}

export interface JointSiteNdtProfile {
  qualityLevel: string;
  isDirectBranch: boolean;
  isSdtOrTpa: boolean;
  isWeldolet: boolean;
  hasUnequalWall: boolean;
  wallRatio: number | null;
  branchRuleLabel: string | null;
  recommendedZeroMark: '12h' | '3h';
  perimeterMm: number;
  repairCount: number;
  reRepairProhibited: boolean;
  repairLengthLimitMm: number;
  hasPriorVikPassed: boolean;
  requiresPostRepairComplex: boolean;
  coldWeather: ColdWeatherRuleEvaluation;
  warnings: string[];
}

export function normalizeQualityLevel(raw?: string | null): string {
  const clean = String(raw || '').trim().toUpperCase();
  if (!clean) return 'А';
  if (clean === 'A') return 'А';
  if (clean === 'B') return 'В';
  if (clean === 'C') return 'С';
  return clean;
}

export function evaluateJointSiteNdtProfile(
  joint: WeldJoint,
  lineItem?: ProjectLineItem | null,
  referenceDateIso?: string | null
): JointSiteNdtProfile {
  const qualityLevel = normalizeQualityLevel(lineItem?.qualityLevel);
  const elemText = `${joint.elem1Name || ''} ${joint.elem2Name || ''}`.toLowerCase();
  const isWeldolet = /велдолет|штуцер|бобышк/.test(elemText);
  const isDirectBranch =
    joint.jointKind === 'Угловое' ||
    String(joint.gostJointType || '').trim().toUpperCase().startsWith('У') ||
    BRANCH_RE.test(elemText);
  const isSdtOrTpa = SDT_TPA_RE.test(elemText);

  const s1 = joint.elem1WallThickness ?? joint.wallThickness ?? 0;
  const s2 = joint.elem2WallThickness ?? joint.wallThickness ?? 0;
  let wallRatio: number | null = null;
  let hasUnequalWall = false;
  if (s1 > 0 && s2 > 0 && Math.abs(s1 - s2) >= 0.5) {
    wallRatio = Number((Math.max(s1, s2) / Math.min(s1, s2)).toFixed(2));
    hasUnequalWall = true;
  }

  let branchRuleLabel: string | null = null;
  if (isDirectBranch) {
    const dn = Number(joint.diameterMm || 0);
    if (dn > 0 && dn < 57) {
      branchRuleLabel = 'Прямая врезка Дн < 57 мм: ВИК + ПВК/МПК 100%';
    } else if (dn >= 57 && dn < 114) {
      branchRuleLabel = 'Прямая врезка 57 ≤ Дн < 114 мм: ВИК + ПВК/МПК + РНК/УЗК';
    } else {
      branchRuleLabel = 'Прямая врезка Дн ≥ 114 мм: ВИК + УЗК/РНК + ПВК/МПК 100%';
    }
  }

  const diameterMm = Number(joint.diameterMm || 159);
  const recommendedZeroMark: '12h' | '3h' = diameterMm >= 1000 ? '3h' : '12h';
  const perimeterMm = Math.max(100, Math.round(Math.PI * diameterMm));
  const repairLengthLimitMm = Math.round(perimeterMm / 6);
  const repairCount = Number(joint.repairCount ?? 0);
  const reRepairProhibited = repairCount >= 1;

  const hasPriorVikPassed =
    joint.vikResult === 'Годен' || joint.labConclusions?.['ВИК']?.result === 'Годен';

  const requiresPostRepairComplex =
    repairCount > 0 ||
    joint.vikResult === 'Ремонт' ||
    joint.ndtResult === 'Ремонт' ||
    joint.repairAction === 'Ремонт';

  const coldWeather = evaluateColdWeatherNdtRule(joint, referenceDateIso);
  const warnings: string[] = [];

  if (!hasPriorVikPassed) {
    warnings.push('Отсутствует подтверждённый ВИК («Годен») перед физическим НК.');
  }
  if (coldWeather.isColdWeather && !coldWeather.holdSatisfied) {
    warnings.push(coldWeather.summaryText);
  }
  if (reRepairProhibited && (joint.ndtResult === 'Ремонт' || joint.vikResult === 'Ремонт')) {
    warnings.push('Повторный ремонт участка запрещён — при дефекте требуется решение «Вырезать».');
  }
  if (requiresPostRepairComplex) {
    warnings.push(
      'После ремонта обязателен 100% контроль ВИК + РНК + УЗК с перекрытием прилегающих участков +100 мм.'
    );
  }
  if (isDirectBranch && branchRuleLabel) {
    warnings.push(branchRuleLabel);
  }

  return {
    qualityLevel,
    isDirectBranch,
    isSdtOrTpa,
    isWeldolet,
    hasUnequalWall,
    wallRatio,
    branchRuleLabel,
    recommendedZeroMark,
    perimeterMm,
    repairCount,
    reRepairProhibited,
    repairLengthLimitMm,
    hasPriorVikPassed,
    requiresPostRepairComplex,
    coldWeather,
    warnings,
  };
}

export function normalizeDocMatchToken(val?: string | null): string {
  return String(val || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

export interface LabDocMatchResult {
  doc: LabDocumentMeta;
  score: number;
  exactNumberMatch: boolean;
}

/**
 * Автоподбор загруженных сканов в Библиотеке ЛНК по номеру, дате и методу заключения.
 */
export function findMatchingLabDocs(
  docs: LabDocumentMeta[],
  criteria: {
    docNumber?: string | null;
    docDate?: string | null;
    method?: LabConclusionMethodKey | null;
    docType?: LabDocumentType;
  }
): LabDocMatchResult[] {
  const numNorm = normalizeDocMatchToken(criteria.docNumber);
  if (!numNorm) return [];
  const dateNorm = String(criteria.docDate || '').trim().slice(0, 10);

  const matches: LabDocMatchResult[] = [];
  for (const doc of docs) {
    if (criteria.docType && doc.docType !== criteria.docType) continue;
    const docNumNorm = normalizeDocMatchToken(doc.docNumber);
    const titleNorm = normalizeDocMatchToken(doc.title);
    const exactNumberMatch = Boolean(docNumNorm && docNumNorm === numNorm);
    const partialMatch =
      !exactNumberMatch &&
      ((docNumNorm && (docNumNorm.includes(numNorm) || numNorm.includes(docNumNorm))) ||
        (titleNorm && titleNorm.includes(numNorm)));

    if (!exactNumberMatch && !partialMatch) continue;

    let score = exactNumberMatch ? 100 : 40;
    if (criteria.method && doc.method === criteria.method) score += 20;
    if (dateNorm && doc.docDate && doc.docDate.slice(0, 10) === dateNorm) score += 20;
    matches.push({ doc, score, exactNumberMatch });
  }

  return matches.sort((a, b) => b.score - a.score);
}

/**
 * Строка Журнала регистрации результатов контроля качества (Приложение Д.2, 21 графа).
 */
export interface JournalD2Row {
  seqNo: number;
  conclusionId?: string;
  objectAndLine: string;
  rdCode: string;
  jointNumber: string;
  diameterWall: string;
  weldingType: string;
  welderStamp: string;
  weldingDate: string;
  method: LabConclusionMethodKey;
  stageLabel: string;
  reportNumber: string;
  reportDate: string;
  otkCode: string;
  qualityLevel: string;
  controlVolumePct: string;
  equipmentAndBlocks: string;
  defectsSummary: string;
  result: string;
  conductedBy: string;
  issuedBy: string;
  hasSignedScan: boolean;
  notes: string;
}

export function buildJournalD2Rows(params: {
  conclusions: LabDetailedConclusion[];
  joints: WeldJoint[];
  lineList: ProjectLineItem[];
  rdCodeFilter?: string;
  methodFilter?: string;
}): JournalD2Row[] {
  const jointById = new Map<string, WeldJoint>(params.joints.map((j) => [j.id, j]));
  const lineByUnique = new Map<string, ProjectLineItem>(
    params.lineList.map((l) => [l.uniqueLineId, l])
  );

  const filtered = params.conclusions.filter((c) => {
    const j = jointById.get(c.jointId);
    if (!j) return false;
    if (params.rdCodeFilter && params.rdCodeFilter !== 'ALL' && j.rdCode !== params.rdCodeFilter) {
      return false;
    }
    if (params.methodFilter && params.methodFilter !== 'ALL' && c.method !== params.methodFilter) {
      return false;
    }
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (a.reportDate !== b.reportDate) return b.reportDate.localeCompare(a.reportDate);
    return a.reportNumber.localeCompare(b.reportNumber, 'ru', { numeric: true });
  });

  return sorted.map((c, idx) => {
    const j = jointById.get(c.jointId)!;
    const line = lineByUnique.get(j.uniqueLineId);
    const stageLabel =
      c.stage === 'repair'
        ? `После ремонта №${Math.max(1, c.repairSeq || 1)}`
        : c.stage === 'duplicate'
        ? 'Дублирующий'
        : 'Первичный';

    const equipParts = [
      c.equipmentSnapshot.deviceName,
      c.equipmentSnapshot.radiationSource,
      c.equipmentSnapshot.calibrationBlock,
      c.equipmentSnapshot.iqBlock,
      c.equipmentSnapshot.penetrantKit,
      c.equipmentSnapshot.magnetizerSpec,
    ]
      .map((s) => String(s || '').trim())
      .filter(Boolean);

    const defectsSummary =
      c.defects && c.defects.length > 0
        ? c.defects
            .map((d) => `${d.defectCode || d.defectName} (${d.clockPos || '—'}, ${d.dimensionsMm || '—'})`)
            .join('; ')
        : c.result === 'Годен'
        ? 'Дефекты не выявлены'
        : '—';

    const hasSignedScan = Boolean(
      c.docLinks?.some((l) => l.role === 'SIGNED_SCAN') ||
        c.documents?.some((d) => d.docType === 'CONCLUSION_SCAN')
    );

    return {
      seqNo: idx + 1,
      conclusionId: c.id,
      objectAndLine: `${j.objectName} · Линия ${j.lineNumber}${line?.lineName ? ` (${line.lineName})` : ''}`,
      rdCode: j.rdCode,
      jointNumber: j.jointNumber,
      diameterWall: `${j.diameterMm}×${j.wallThickness}`,
      weldingType: j.weldingType || '—',
      welderStamp: j.welderStamp || '—',
      weldingDate: j.weldingDate || '—',
      method: c.method,
      stageLabel,
      reportNumber: c.reportNumber,
      reportDate: c.reportDate,
      otkCode: c.otkCode || '—',
      qualityLevel: c.qualityLevel || 'А',
      controlVolumePct: `${c.controlVolumePct || 100}%`,
      equipmentAndBlocks: equipParts.join(', ') || '—',
      defectsSummary,
      result: c.isDno ? `${c.result} (ДНО)` : c.result,
      conductedBy: c.conductedByName
        ? `${c.conductedByName}${c.conductedByLevel ? ` (${c.conductedByLevel} ур.)` : ''}`
        : '—',
      issuedBy: c.issuedByName
        ? `${c.issuedByName}${c.issuedByLevel ? ` (${c.issuedByLevel} ур.)` : ''}`
        : '—',
      hasSignedScan,
      notes: c.notes || '',
    };
  });
}
