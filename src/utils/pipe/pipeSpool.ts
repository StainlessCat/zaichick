import type { LRVItem, WeldJoint } from '../../types/welding';
import { parseDecimalNumber } from '../weldingLogic';

export const NORMATIVE_MAX_PIPE_LENGTH_M = 12;

export interface ParsedSpoolFactoryNumber {
  normalized: string;
  baseFactoryNumber: string;
  spoolIndex: number | null;
  isSpool: boolean;
}

export function parseSpoolFactoryNumber(raw?: string | null): ParsedSpoolFactoryNumber {
  const normalized = (raw || '').trim();
  if (!normalized) {
    return {
      normalized: '',
      baseFactoryNumber: '',
      spoolIndex: null,
      isSpool: false,
    };
  }
  const match = normalized.match(/^(.+?)\/(\d+)$/);
  if (match && match[1].trim()) {
    return {
      normalized,
      baseFactoryNumber: match[1].trim(),
      spoolIndex: parseInt(match[2], 10),
      isSpool: true,
    };
  }
  return {
    normalized,
    baseFactoryNumber: normalized,
    spoolIndex: null,
    isSpool: false,
  };
}

export function extractBasePipeFactoryNumber(raw?: string | null): string {
  return parseSpoolFactoryNumber(raw).baseFactoryNumber;
}

/**
 * Возвращает суммарное количество метров, допущенных по актам входного контроля для позиции ЛРВ.
 * Если акты в метрах отсутствуют и статус не переведён из pending, возвращает null.
 */
export function getLrvAcceptedMeters(lrvItem?: LRVItem | null): number | null {
  if (!lrvItem) return null;
  const meterAcceptedBatches = (lrvItem.batches || []).filter(
    (b) => b.verdict === 'accepted' && b.unit === 'м'
  );
  if (meterAcceptedBatches.length > 0) {
    return meterAcceptedBatches.reduce((sum, b) => sum + (Number(b.quantity) || 0), 0);
  }
  if (
    lrvItem.unit === 'м' &&
    lrvItem.controlStatus &&
    lrvItem.controlStatus !== 'pending' &&
    typeof lrvItem.acceptedQty === 'number'
  ) {
    return Math.max(0, lrvItem.acceptedQty);
  }
  return null;
}

export interface PipeLengthLimitResolution {
  maxLengthM: number;
  limitSource: 'normative' | 'lrv_spec' | 'avk_total' | 'avk_batch';
  lrvSpecMeters: number | null;
  avkAcceptedMeters: number | null;
  matchedBatchMeters: number | null;
}

/**
 * Определяет эффективный верхний предел длины трубы / катушек по одной трубе:
 * минимум из нормативных 12 м, спецификации ЛРВ (если unit === 'м'),
 * допущенного объёма по АВК (если unit === 'м') и конкретной партии АВК по заводскому номеру.
 */
export function resolveEffectivePipeLengthLimitM(params: {
  lrvItem?: LRVItem | null;
  baseFactoryNumber?: string | null;
}): PipeLengthLimitResolution {
  const { lrvItem, baseFactoryNumber } = params;
  let maxLengthM = NORMATIVE_MAX_PIPE_LENGTH_M;
  let limitSource: PipeLengthLimitResolution['limitSource'] = 'normative';

  const lrvSpecMeters =
    lrvItem && lrvItem.unit === 'м' && lrvItem.specQty > 0
      ? Number(lrvItem.specQty)
      : null;
  if (lrvSpecMeters !== null && lrvSpecMeters < maxLengthM) {
    maxLengthM = lrvSpecMeters;
    limitSource = 'lrv_spec';
  }

  const avkAcceptedMeters = getLrvAcceptedMeters(lrvItem);
  if (avkAcceptedMeters !== null && avkAcceptedMeters > 0 && avkAcceptedMeters < maxLengthM) {
    maxLengthM = avkAcceptedMeters;
    limitSource = 'avk_total';
  }

  const cleanBase = extractBasePipeFactoryNumber(baseFactoryNumber).toLowerCase();
  let matchedBatchMeters: number | null = null;
  if (cleanBase && cleanBase !== '—' && cleanBase !== 'б/н' && lrvItem?.batches?.length) {
    const matchingBatches = lrvItem.batches.filter((b) => {
      if (b.verdict !== 'accepted' || b.unit !== 'м') return false;
      return (b.serialNumbers || []).some((sn) => {
        const cleanSn = (sn || '').trim().toLowerCase();
        const snBase = extractBasePipeFactoryNumber(sn).toLowerCase();
        return cleanSn === cleanBase || (snBase && snBase === cleanBase);
      });
    });
    if (matchingBatches.length > 0) {
      const sumBatchQty = matchingBatches.reduce((sum, b) => sum + (Number(b.quantity) || 0), 0);
      if (sumBatchQty > 0) {
        matchedBatchMeters = sumBatchQty;
        if (sumBatchQty < maxLengthM) {
          maxLengthM = sumBatchQty;
          limitSource = 'avk_batch';
        }
      }
    }
  }

  return {
    maxLengthM,
    limitSource,
    lrvSpecMeters,
    avkAcceptedMeters,
    matchedBatchMeters,
  };
}

/**
 * Подбирает следующий номер катушки для трубы (напр. 35-10168 -> 35-10168/1, 35-10168/2...)
 * на основании всех существующих стыков и текущего черновика паспорта.
 */
export function getNextPipeSpoolNumber(
  factoryNumber: string,
  allJoints: WeldJoint[],
  currentJoint?: Partial<WeldJoint>
): string {
  const { baseFactoryNumber } = parseSpoolFactoryNumber(factoryNumber);
  if (!baseFactoryNumber) return '';

  const baseLower = baseFactoryNumber.toLowerCase();
  let maxIndex = 0;

  const inspect = (val?: string | null) => {
    const parsed = parseSpoolFactoryNumber(val);
    if (
      parsed.isSpool &&
      parsed.spoolIndex !== null &&
      parsed.baseFactoryNumber.toLowerCase() === baseLower
    ) {
      if (parsed.spoolIndex > maxIndex) {
        maxIndex = parsed.spoolIndex;
      }
    }
  };

  for (const j of allJoints) {
    inspect(j.elem1FactoryNumber);
    inspect(j.elem2FactoryNumber);
  }
  if (currentJoint) {
    inspect(currentJoint.elem1FactoryNumber);
    inspect(currentJoint.elem2FactoryNumber);
  }

  return `${baseFactoryNumber}/${maxIndex + 1}`;
}

/**
 * Подсчитывает количество использований (приваренных торцов) конкретного заводского номера
 * в других стыках реестра (без учёта исключённого стыка).
 */
export function countFactoryNumberWeldEnds(
  factoryNumber: string,
  allJoints: WeldJoint[],
  excludeJointId?: string
): number {
  const target = (factoryNumber || '').trim().toLowerCase();
  if (!target || target === '—' || target === 'б/н') return 0;

  let count = 0;
  for (const joint of allJoints) {
    if (excludeJointId && joint.id === excludeJointId) continue;
    const f1 = (joint.elem1FactoryNumber || '').trim().toLowerCase();
    const f2 = (joint.elem2FactoryNumber || '').trim().toLowerCase();
    if (f1 === target) count += 1;
    if (f2 === target) count += 1;
  }
  return count;
}

export interface PipeSpoolUsageSummary {
  baseFactoryNumber: string;
  totalLengthM: number;
  maxLengthM: number;
  remainingLengthM: number;
  spoolCount: number;
  serialLengths: Array<{ serial: string; lengthM: number }>;
}

/**
 * Суммирует длину всех катушек/отрезков, относящихся к одному базовому заводскому номеру трубы.
 * Если одна и та же катушка (например, 35-10168/1) приварена с двух торцов в разных стыках,
 * её длина учитывается однократно (берётся актуальная или максимальная длина этой катушки).
 */
export function computeBasePipeSpoolUsage(
  baseFactoryNumber: string,
  currentJoint: Partial<WeldJoint> | undefined,
  allJoints: WeldJoint[],
  excludeJointId?: string,
  maxLengthM = NORMATIVE_MAX_PIPE_LENGTH_M
): PipeSpoolUsageSummary {
  const cleanBase = extractBasePipeFactoryNumber(baseFactoryNumber);
  const safeMax = Number.isFinite(maxLengthM) && maxLengthM > 0 ? maxLengthM : NORMATIVE_MAX_PIPE_LENGTH_M;
  if (!cleanBase) {
    return {
      baseFactoryNumber: '',
      totalLengthM: 0,
      maxLengthM: safeMax,
      remainingLengthM: safeMax,
      spoolCount: 0,
      serialLengths: [],
    };
  }

  const baseLower = cleanBase.toLowerCase();
  const effectiveExcludeId = excludeJointId || currentJoint?.id;
  const bySerial = new Map<string, { serial: string; lengthM: number; isSpool: boolean }>();

  const registerSlot = (
    facRaw?: string | null,
    lenRaw?: string | number | null,
    preferIncoming = false
  ) => {
    const parsed = parseSpoolFactoryNumber(facRaw);
    if (!parsed.normalized || parsed.baseFactoryNumber.toLowerCase() !== baseLower) {
      return;
    }
    const key = parsed.normalized.toLowerCase();
    const lenNum = parseDecimalNumber(lenRaw ?? '') ?? 0;
    const existing = bySerial.get(key);
    if (!existing) {
      bySerial.set(key, {
        serial: parsed.normalized,
        lengthM: Math.max(0, lenNum),
        isSpool: parsed.isSpool,
      });
    } else if (preferIncoming && lenNum > 0) {
      bySerial.set(key, {
        serial: parsed.normalized,
        lengthM: lenNum,
        isSpool: existing.isSpool || parsed.isSpool,
      });
    } else if (lenNum > existing.lengthM) {
      bySerial.set(key, {
        serial: existing.serial,
        lengthM: lenNum,
        isSpool: existing.isSpool || parsed.isSpool,
      });
    }
  };

  for (const joint of allJoints) {
    if (effectiveExcludeId && joint.id === effectiveExcludeId) continue;
    registerSlot(joint.elem1FactoryNumber, joint.elem1Length, false);
    registerSlot(joint.elem2FactoryNumber, joint.elem2Length, false);
  }

  if (currentJoint) {
    registerSlot(currentJoint.elem1FactoryNumber, currentJoint.elem1Length, true);
    registerSlot(currentJoint.elem2FactoryNumber, currentJoint.elem2Length, true);
  }

  const entries = Array.from(bySerial.values());
  const totalLengthM = entries.reduce((sum, item) => sum + item.lengthM, 0);

  return {
    baseFactoryNumber: cleanBase,
    totalLengthM,
    maxLengthM: safeMax,
    remainingLengthM: Math.max(0, safeMax - totalLengthM),
    spoolCount: entries.filter((e) => e.isSpool).length,
    serialLengths: entries.map((e) => ({ serial: e.serial, lengthM: e.lengthM })),
  };
}
