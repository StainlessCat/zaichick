import {
  getMaterialMasterSubcategory,
  LRVItem,
  WeldJoint,
} from '../types/welding';

export type LineLengthElementGroup = 'pipe' | 'fitting' | 'valve' | 'excluded' | 'other';

export type LineLengthWarningKind =
  | 'length_conflict'
  | 'excess_mentions'
  | 'parent_and_spool_mix'
  | 'missing_lengths';

export interface LineLengthWarning {
  kind: LineLengthWarningKind;
  severity: 'error' | 'warning';
  factoryNumber?: string;
  jointNumbers: string[];
  message: string;
}

export interface DiameterLengthBreakdown {
  diameterMm: number;
  totalLengthM: number;
  pipesLengthM: number;
  fittingsValvesLengthM: number;
  exactLengthM: number;
  estimatedLengthM: number;
  numberedElementsCount: number;
  unnumberedMentionsCount: number;
}

export interface NumberedElementSummary {
  factoryNumber: string;
  parentPipeNumber: string | null;
  isSpool: boolean;
  elemName: string;
  categoryGroup: Exclude<LineLengthElementGroup, 'excluded'>;
  diameterMm: number;
  lengthM: number;
  mentionsCount: number;
  endpointsK: number;
  jointNumbers: string[];
  hasLengthConflict: boolean;
  conflictingLengthsM: number[];
  hasExcessMentions: boolean;
}

export interface UnnumberedElementGroupSummary {
  key: string;
  elemName: string;
  categoryGroup: Exclude<LineLengthElementGroup, 'excluded'>;
  diameterMm: number;
  endpointsK: number;
  mentionsCount: number;
  estimatedPieces: number;
  totalLengthM: number;
  jointNumbers: string[];
}

export interface LineActualLengthSummary {
  hasData: boolean;
  totalLengthM: number;
  pipesLengthM: number;
  fittingsValvesLengthM: number;
  exactLengthM: number;
  estimatedLengthM: number;
  exactSharePct: number;
  activeJointsCount: number;
  excludedCutOutJointsCount: number;
  excludedAngularJointsCount: number;
  numberedElementsCount: number;
  missingLengthJointNumbers: string[];
  byDiameter: DiameterLengthBreakdown[];
  numberedElements: NumberedElementSummary[];
  unnumberedGroups: UnnumberedElementGroupSummary[];
  warnings: LineLengthWarning[];
}

const JUNK_FACTORY_NUMBER_VALUES = new Set([
  '',
  '-',
  '—',
  '–',
  '0',
  'б/н',
  'б.н',
  'б.н.',
  'бн',
  'без номера',
  'без №',
  'нет',
  'н/д',
  'н.д',
  'н.д.',
  'отсутствует',
  'none',
  'null',
  'n/a',
  'na',
  'no',
]);

const LENGTH_CONFLICT_TOLERANCE_M = 0.005;

function roundMeters(val: number): number {
  return Math.round(val * 100) / 100;
}

function roundPieces(val: number): number {
  return Math.round(val * 10) / 10;
}

/**
 * Парсит строковую длину элемента из паспорта стыка в метры (напр. "11,45", "11.45 м", "0.45").
 */
export function parseElementLengthMeters(raw?: string | number | null): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? raw : null;
  }
  const cleaned = String(raw)
    .trim()
    .toLowerCase()
    .replace(/\u00a0/g, ' ')
    .replace(/(?:метр(?:ов|а)?|м\.?|m\.?)$/i, '')
    .trim()
    .replace(/\s+/g, '')
    .replace(',', '.');
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return parsed;
}

/**
 * Нормализует заводской номер элемента с сохранением дробной нумерации катушек ("4812 / 1" -> "4812/1").
 * Мусорные значения ("б/н", "-", "нет", "0") трактуются как отсутствие заводского номера (null).
 */
export function normalizeElementFactoryNumber(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = String(raw)
    .replace(/\u00a0/g, ' ')
    .trim()
    .replace(/^№\s*/i, '')
    .replace(/\\/g, '/')
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s+/g, ' ')
    .trim();

  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (JUNK_FACTORY_NUMBER_VALUES.has(lower)) return null;
  if (/^[-—–_.]+$/.test(lower)) return null;

  return trimmed.toUpperCase();
}

/**
 * Выделяет базовый номер трубы для дробных катушек ("4812/1" -> "4812").
 * Возвращает null, если номер не содержит дробного индекса катушки.
 */
export function extractParentPipeNumber(normalizedFactoryNumber: string): string | null {
  const match = /^(.+?)\/(\d+[A-ZА-ЯЁ]?)$/i.exec(normalizedFactoryNumber);
  if (!match) return null;
  const parent = match[1].trim();
  return parent.length > 0 ? parent : null;
}

export function isJointCutOut(joint: WeldJoint): boolean {
  const repair = String(joint.repairAction || '').trim().toLowerCase();
  return repair.includes('вырез');
}

export function classifyElementForLength(
  elemName?: string | null,
  lrvItem?: LRVItem | null
): { group: LineLengthElementGroup; endpointsK: number } {
  const category = String(lrvItem?.category || '').trim().toLowerCase();
  const name = String(elemName || lrvItem?.shortName || '').trim().toLowerCase();
  const combined = `${category} ${name}`.trim();

  if (
    category === 'штуцер' ||
    category === 'бобышка' ||
    name.startsWith('штуцер') ||
    name.startsWith('бобышк') ||
    name.includes('вельдолет') ||
    name.includes('weldolet')
  ) {
    return { group: 'excluded', endpointsK: 0 };
  }

  if (
    category === 'фланец' ||
    category === 'заглушка' ||
    name.startsWith('флан') ||
    name.startsWith('заглушк') ||
    name.startsWith('днище')
  ) {
    return { group: 'fitting', endpointsK: 1 };
  }

  if (category === 'тройник' || name.startsWith('тройник')) {
    return { group: 'fitting', endpointsK: 3 };
  }

  if (category === 'труба' || name.startsWith('труб') || name.startsWith('катушк')) {
    return { group: 'pipe', endpointsK: 2 };
  }

  if (
    category === 'отвод' ||
    category === 'переход' ||
    name.startsWith('отвод') ||
    name.startsWith('переход')
  ) {
    return { group: 'fitting', endpointsK: 2 };
  }

  if (
    category === 'зра' ||
    category === 'кран' ||
    combined.includes('кран') ||
    combined.includes('задвиж') ||
    combined.includes('клапан') ||
    combined.includes('зра')
  ) {
    return { group: 'valve', endpointsK: 2 };
  }

  const sub = getMaterialMasterSubcategory(lrvItem?.category || elemName);
  if (sub === 'tube') return { group: 'pipe', endpointsK: 2 };
  if (sub === 'weldolet') return { group: 'excluded', endpointsK: 0 };
  if (sub === 'flange') return { group: 'fitting', endpointsK: 1 };
  if (sub === 'zra') return { group: 'valve', endpointsK: 2 };
  if (sub === 'sdt') return { group: 'fitting', endpointsK: 2 };

  return { group: 'other', endpointsK: 2 };
}

function resolveElementDiameterMm(
  elemDiameterMm: number | undefined,
  lrvItem: LRVItem | undefined,
  jointDiameterMm: number | undefined
): number {
  if (typeof elemDiameterMm === 'number' && Number.isFinite(elemDiameterMm) && elemDiameterMm > 0) {
    return Math.round(elemDiameterMm * 10) / 10;
  }
  if (
    lrvItem &&
    typeof lrvItem.diameterMm === 'number' &&
    Number.isFinite(lrvItem.diameterMm) &&
    lrvItem.diameterMm > 0
  ) {
    return Math.round(lrvItem.diameterMm * 10) / 10;
  }
  if (typeof jointDiameterMm === 'number' && Number.isFinite(jointDiameterMm) && jointDiameterMm > 0) {
    return Math.round(jointDiameterMm * 10) / 10;
  }
  return 0;
}

function pickCanonicalLength(lengths: number[]): number {
  if (lengths.length === 1) return lengths[0];
  // Группируем с точностью до 1 мм и выбираем наиболее частое значение (при равенстве — наибольшее)
  const counts = new Map<number, { count: number; maxRaw: number }>();
  for (const val of lengths) {
    const key = Math.round(val * 1000);
    const prev = counts.get(key);
    if (prev) {
      prev.count += 1;
      if (val > prev.maxRaw) prev.maxRaw = val;
    } else {
      counts.set(key, { count: 1, maxRaw: val });
    }
  }
  let bestCount = -1;
  let bestVal = lengths[0];
  for (const entry of counts.values()) {
    if (entry.count > bestCount || (entry.count === bestCount && entry.maxRaw > bestVal)) {
      bestCount = entry.count;
      bestVal = entry.maxRaw;
    }
  }
  return bestVal;
}

function compareJointNumbers(a: string, b: string): number {
  return a.localeCompare(b, 'ru', { numeric: true });
}

interface NumberedAccumulator {
  factoryNumber: string;
  elemName: string;
  categoryGroup: Exclude<LineLengthElementGroup, 'excluded'>;
  diameterMm: number;
  endpointsK: number;
  lengths: number[];
  jointNumbers: string[];
}

interface UnnumberedAccumulator {
  key: string;
  elemName: string;
  categoryGroup: Exclude<LineLengthElementGroup, 'excluded'>;
  diameterMm: number;
  endpointsK: number;
  mentionsCount: number;
  lengthSumM: number;
  jointNumbers: Set<string>;
}

/**
 * Рассчитывает фактическую длину технологической линии по паспортам стыков:
 * - Уникальные заводские номера (включая катушки через дробь "4812/1", "4812/2") учитываются строго 1 раз.
 * - Позиции без заводского номера ("б/н") учитываются по числу сварных концов L / k
 *   (проходные трубы/отводы/переходы/ЗРА: k=2, тройники: k=3, фланцы/заглушки: k=1).
 * - Вырезанные стыки, угловые соединения, штуцеры и бобышки исключаются из осевой длины линии.
 */
export function calculateLineActualLength(
  lineJoints: WeldJoint[],
  lrvCatalogByCode?: Map<string, LRVItem>
): LineActualLengthSummary {
  let activeJointsCount = 0;
  let excludedCutOutJointsCount = 0;
  let excludedAngularJointsCount = 0;

  const missingLengthJointSet = new Set<string>();
  const numberedMap = new Map<string, NumberedAccumulator>();
  const unnumberedMap = new Map<string, UnnumberedAccumulator>();

  for (const joint of lineJoints) {
    if (isJointCutOut(joint)) {
      excludedCutOutJointsCount += 1;
      continue;
    }
    if (joint.jointKind === 'Угловое') {
      excludedAngularJointsCount += 1;
      continue;
    }

    activeJointsCount += 1;

    const sides: Array<{
      lrvCode: string;
      elemName: string;
      elemDiameterMm?: number;
      rawFactory?: string;
      rawLength?: string;
    }> = [
      {
        lrvCode: joint.lrv1Code,
        elemName: joint.elem1Name,
        elemDiameterMm: joint.elem1DiameterMm,
        rawFactory: joint.elem1FactoryNumber || joint.elem1SerialNumber,
        rawLength: joint.elem1Length,
      },
      {
        lrvCode: joint.lrv2Code,
        elemName: joint.elem2Name,
        elemDiameterMm: joint.elem2DiameterMm,
        rawFactory: joint.elem2FactoryNumber || joint.elem2SerialNumber,
        rawLength: joint.elem2Length,
      },
    ];

    for (const side of sides) {
      const lrvItem = side.lrvCode ? lrvCatalogByCode?.get(side.lrvCode.trim()) : undefined;
      const { group, endpointsK } = classifyElementForLength(side.elemName, lrvItem);
      if (group === 'excluded' || endpointsK <= 0) {
        continue;
      }

      const lengthM = parseElementLengthMeters(side.rawLength);
      if (lengthM === null) {
        missingLengthJointSet.add(joint.jointNumber || 'б/н');
        continue;
      }

      const diameterMm = resolveElementDiameterMm(
        side.elemDiameterMm,
        lrvItem,
        joint.diameterMm
      );
      const displayName = (side.elemName || lrvItem?.shortName || 'Элемент').trim();
      const normFactory = normalizeElementFactoryNumber(side.rawFactory);

      if (normFactory !== null) {
        const existing = numberedMap.get(normFactory);
        if (existing) {
          existing.lengths.push(lengthM);
          existing.jointNumbers.push(joint.jointNumber);
          if (existing.diameterMm <= 0 && diameterMm > 0) {
            existing.diameterMm = diameterMm;
          }
          if (group === 'pipe' && existing.categoryGroup !== 'pipe') {
            existing.categoryGroup = 'pipe';
            existing.endpointsK = 2;
          }
        } else {
          numberedMap.set(normFactory, {
            factoryNumber: normFactory,
            elemName: displayName,
            categoryGroup: group,
            diameterMm,
            endpointsK,
            lengths: [lengthM],
            jointNumbers: [joint.jointNumber],
          });
        }
      } else {
        const groupKey = `${diameterMm}::${group}::${endpointsK}::${displayName.toLowerCase()}`;
        const contribM = lengthM / endpointsK;
        const existing = unnumberedMap.get(groupKey);
        if (existing) {
          existing.mentionsCount += 1;
          existing.lengthSumM += contribM;
          existing.jointNumbers.add(joint.jointNumber);
        } else {
          unnumberedMap.set(groupKey, {
            key: groupKey,
            elemName: displayName,
            categoryGroup: group,
            diameterMm,
            endpointsK,
            mentionsCount: 1,
            lengthSumM: contribM,
            jointNumbers: new Set([joint.jointNumber]),
          });
        }
      }
    }
  }

  const diameterBuckets = new Map<
    number,
    {
      diameterMm: number;
      pipesLengthM: number;
      fittingsValvesLengthM: number;
      exactLengthM: number;
      estimatedLengthM: number;
      numberedElementsCount: number;
      unnumberedMentionsCount: number;
    }
  >();

  const ensureDiameterBucket = (diameterMm: number) => {
    let bucket = diameterBuckets.get(diameterMm);
    if (!bucket) {
      bucket = {
        diameterMm,
        pipesLengthM: 0,
        fittingsValvesLengthM: 0,
        exactLengthM: 0,
        estimatedLengthM: 0,
        numberedElementsCount: 0,
        unnumberedMentionsCount: 0,
      };
      diameterBuckets.set(diameterMm, bucket);
    }
    return bucket;
  };

  let pipesRawM = 0;
  let fittingsValvesRawM = 0;
  let exactRawM = 0;
  let estimatedRawM = 0;

  const warnings: LineLengthWarning[] = [];
  const numberedElements: NumberedElementSummary[] = [];
  const parentPipesUsedBySpools = new Map<string, string[]>();

  for (const acc of numberedMap.values()) {
    const uniqueJoints = Array.from(new Set(acc.jointNumbers)).sort(compareJointNumbers);
    const minLen = Math.min(...acc.lengths);
    const maxLen = Math.max(...acc.lengths);
    const hasLengthConflict = maxLen - minLen > LENGTH_CONFLICT_TOLERANCE_M;
    const canonicalLen = pickCanonicalLength(acc.lengths);
    const uniqueLengthsRounded = Array.from(
      new Set(acc.lengths.map((l) => roundMeters(l)))
    ).sort((a, b) => a - b);
    const hasExcessMentions = acc.lengths.length > acc.endpointsK;
    const parentPipeNumber = extractParentPipeNumber(acc.factoryNumber);

    if (parentPipeNumber) {
      const list = parentPipesUsedBySpools.get(parentPipeNumber) || [];
      list.push(acc.factoryNumber);
      parentPipesUsedBySpools.set(parentPipeNumber, list);
    }

    if (hasLengthConflict) {
      warnings.push({
        kind: 'length_conflict',
        severity: 'error',
        factoryNumber: acc.factoryNumber,
        jointNumbers: uniqueJoints,
        message: `Разные длины для зав. № ${acc.factoryNumber}: ${uniqueLengthsRounded
          .map((v) => `${v} м`)
          .join(' и ')} в стыках ${uniqueJoints.join(', ')}.`,
      });
    }

    if (hasExcessMentions) {
      warnings.push({
        kind: 'excess_mentions',
        severity: 'warning',
        factoryNumber: acc.factoryNumber,
        jointNumbers: uniqueJoints,
        message: `Зав. № ${acc.factoryNumber} указан в ${acc.lengths.length} стыках при норме до ${acc.endpointsK}. Проверьте нумерацию катушек через дробь.`,
      });
    }

    exactRawM += canonicalLen;
    const bucket = ensureDiameterBucket(acc.diameterMm);
    bucket.exactLengthM += canonicalLen;
    bucket.numberedElementsCount += 1;

    if (acc.categoryGroup === 'pipe') {
      pipesRawM += canonicalLen;
      bucket.pipesLengthM += canonicalLen;
    } else {
      fittingsValvesRawM += canonicalLen;
      bucket.fittingsValvesLengthM += canonicalLen;
    }

    numberedElements.push({
      factoryNumber: acc.factoryNumber,
      parentPipeNumber,
      isSpool: parentPipeNumber !== null,
      elemName: acc.elemName,
      categoryGroup: acc.categoryGroup,
      diameterMm: acc.diameterMm,
      lengthM: roundMeters(canonicalLen),
      mentionsCount: acc.lengths.length,
      endpointsK: acc.endpointsK,
      jointNumbers: uniqueJoints,
      hasLengthConflict,
      conflictingLengthsM: hasLengthConflict ? uniqueLengthsRounded : [],
      hasExcessMentions,
    });
  }

  // Проверка одновременного наличия целой трубы ("4812") и её катушек ("4812/1", "4812/2")
  for (const [parentNum, spools] of parentPipesUsedBySpools.entries()) {
    const parentAcc = numberedMap.get(parentNum);
    if (parentAcc) {
      const parentJoints = Array.from(new Set(parentAcc.jointNumbers)).sort(compareJointNumbers);
      warnings.push({
        kind: 'parent_and_spool_mix',
        severity: 'warning',
        factoryNumber: parentNum,
        jointNumbers: parentJoints,
        message: `На линии одновременно указаны целая труба № ${parentNum} и катушки ${spools
          .sort((a, b) => a.localeCompare(b, 'ru', { numeric: true }))
          .join(', ')}. Проверьте раскрой.`,
      });
    }
  }

  const unnumberedGroups: UnnumberedElementGroupSummary[] = [];
  for (const acc of unnumberedMap.values()) {
    estimatedRawM += acc.lengthSumM;
    const bucket = ensureDiameterBucket(acc.diameterMm);
    bucket.estimatedLengthM += acc.lengthSumM;
    bucket.unnumberedMentionsCount += acc.mentionsCount;

    if (acc.categoryGroup === 'pipe') {
      pipesRawM += acc.lengthSumM;
      bucket.pipesLengthM += acc.lengthSumM;
    } else {
      fittingsValvesRawM += acc.lengthSumM;
      bucket.fittingsValvesLengthM += acc.lengthSumM;
    }

    unnumberedGroups.push({
      key: acc.key,
      elemName: acc.elemName,
      categoryGroup: acc.categoryGroup,
      diameterMm: acc.diameterMm,
      endpointsK: acc.endpointsK,
      mentionsCount: acc.mentionsCount,
      estimatedPieces: roundPieces(acc.mentionsCount / acc.endpointsK),
      totalLengthM: roundMeters(acc.lengthSumM),
      jointNumbers: Array.from(acc.jointNumbers).sort(compareJointNumbers),
    });
  }

  const missingLengthJointNumbers = Array.from(missingLengthJointSet).sort(compareJointNumbers);
  if (missingLengthJointNumbers.length > 0 && (exactRawM > 0 || estimatedRawM > 0)) {
    warnings.push({
      kind: 'missing_lengths',
      severity: 'warning',
      jointNumbers: missingLengthJointNumbers,
      message: `Не указана длина элемента в ${missingLengthJointNumbers.length} стыках: ${missingLengthJointNumbers
        .slice(0, 8)
        .join(', ')}${missingLengthJointNumbers.length > 8 ? '…' : ''}.`,
    });
  }

  const totalRawM = exactRawM + estimatedRawM;
  const exactSharePct =
    totalRawM > 0 ? Math.round((exactRawM / totalRawM) * 100) : 0;

  const byDiameter: DiameterLengthBreakdown[] = Array.from(diameterBuckets.values())
    .map((b) => ({
      diameterMm: b.diameterMm,
      totalLengthM: roundMeters(b.exactLengthM + b.estimatedLengthM),
      pipesLengthM: roundMeters(b.pipesLengthM),
      fittingsValvesLengthM: roundMeters(b.fittingsValvesLengthM),
      exactLengthM: roundMeters(b.exactLengthM),
      estimatedLengthM: roundMeters(b.estimatedLengthM),
      numberedElementsCount: b.numberedElementsCount,
      unnumberedMentionsCount: b.unnumberedMentionsCount,
    }))
    .sort((a, b) => b.diameterMm - a.diameterMm);

  numberedElements.sort((a, b) => {
    if (b.diameterMm !== a.diameterMm) return b.diameterMm - a.diameterMm;
    return a.factoryNumber.localeCompare(b.factoryNumber, 'ru', { numeric: true });
  });

  unnumberedGroups.sort((a, b) => {
    if (b.diameterMm !== a.diameterMm) return b.diameterMm - a.diameterMm;
    return b.totalLengthM - a.totalLengthM;
  });

  return {
    hasData: totalRawM > 0,
    totalLengthM: roundMeters(totalRawM),
    pipesLengthM: roundMeters(pipesRawM),
    fittingsValvesLengthM: roundMeters(fittingsValvesRawM),
    exactLengthM: roundMeters(exactRawM),
    estimatedLengthM: roundMeters(estimatedRawM),
    exactSharePct,
    activeJointsCount,
    excludedCutOutJointsCount,
    excludedAngularJointsCount,
    numberedElementsCount: numberedElements.length,
    missingLengthJointNumbers,
    byDiameter,
    numberedElements,
    unnumberedGroups,
    warnings,
  };
}
