import {
  NaksAttestationScopeColumn,
  NaksMaterialScope,
  WelderNaksCert,
  WeldingType,
} from '../types/welding';
import {
  canonicalizeSteelGroupKey,
  extractCanonicalSteelGroups,
  formatNumericBoundRange,
} from './naksScopeUtils';

export const NAKS_ROD_AXIS_POSITIONS: ReadonlyArray<{ code: string; label: string }> = [
  { code: 'В', label: 'Вертикальное' },
  { code: 'Г', label: 'Горизонтальное' },
  { code: 'Н', label: 'Наклонное' },
];

export const NAKS_REBAR_JOINT_TYPES: ReadonlyArray<{ code: string; label: string }> = [
  { code: 'С21-Рн', label: 'Стыковое на подкладке (ГОСТ 14098)' },
  { code: 'С23-Рэ', label: 'Стыковое без подкладки многослойное (ГОСТ 14098)' },
  { code: 'Н1-Рш', label: 'Нахлёсточное швами по краям (ГОСТ 14098)' },
  { code: 'К3-Рп', label: 'Крестообразное / накладка (ГОСТ 14098)' },
  { code: 'Т12-Рз', label: 'Тавровое внахлёстку с закладной (ГОСТ 14098)' },
];

export const NAKS_ATTESTATION_KINDS: readonly string[] = [
  'Первичная',
  'Периодическая',
  'Дополнительная',
  'Внеочередная',
];

const REBAR_DETAIL_CODES = new Set(['С', 'Л+С', 'С+С', 'П']);
const PIPE_OR_PLATE_DETAIL_CODES = new Set(['Т', 'Л', 'Л+Т']);

function uniqueNonEmpty(items: Array<string | undefined | null>): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of items) {
    const clean = String(raw || '').trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

export function isRebarDetailTypes(detailTypes?: string[]): boolean {
  if (!detailTypes || detailTypes.length === 0) return false;
  const normalized = detailTypes.map((d) => d.trim().toUpperCase()).filter(Boolean);
  const hasRebar = normalized.some((d) => REBAR_DETAIL_CODES.has(d));
  const hasPipeOrPlate = normalized.some((d) => PIPE_OR_PLATE_DETAIL_CODES.has(d));
  return hasRebar && !hasPipeOrPlate;
}

export function isRebarScopeColumn(col?: NaksAttestationScopeColumn): boolean {
  if (!col) return false;
  if (col.isRebarDiameter) return true;
  if (isRebarDetailTypes(col.detailTypes)) return true;
  if ((col.rodAxisPositions?.length ?? 0) > 0) return true;
  if ((col.rebarJointTypes?.length ?? 0) > 0) return true;
  return false;
}

export function createPipeScopeColumn(
  weldingType?: WeldingType
): NaksAttestationScopeColumn {
  return {
    ...(weldingType ? { weldingType } : {}),
    isRebarDiameter: false,
  };
}

export function createRebarScopeColumn(
  weldingType?: WeldingType
): NaksAttestationScopeColumn {
  return {
    ...(weldingType ? { weldingType } : {}),
    isRebarDiameter: true,
  };
}

/**
 * Возвращает колонки таблицы «Область распространения аттестации» (стр. 3 бланка НАКС).
 * Если scopeColumns ещё не заданы — синтезирует колонку из плоских полей удостоверения.
 */
export function getCertScopeColumns(
  cert?: WelderNaksCert
): NaksAttestationScopeColumn[] {
  if (!cert) return [];
  if (cert.scopeColumns && cert.scopeColumns.length > 0) {
    return cert.scopeColumns;
  }

  const singleBoundedScope = (cert.materialScopes || []).find(
    (ms) =>
      ms.minWallThicknessMm != null ||
      ms.maxWallThicknessMm != null ||
      ms.minDiameterMm != null ||
      ms.maxDiameterMm != null
  );

  const steels = uniqueNonEmpty([
    ...(cert.materialScopes || []).map((s) => s.steelGroup),
    ...(cert.steelGroups || []),
  ]);

  const hasAny =
    steels.length > 0 ||
    (cert.detailTypes?.length ?? 0) > 0 ||
    (cert.seamTypes?.length ?? 0) > 0 ||
    (cert.electrodeCoatingTypes?.length ?? 0) > 0 ||
    Boolean(cert.weldingMaterialsText?.trim()) ||
    cert.minWallThicknessMm != null ||
    cert.maxWallThicknessMm != null ||
    cert.minDiameterMm != null ||
    cert.maxDiameterMm != null ||
    (cert.weldingPositions?.length ?? 0) > 0 ||
    (cert.jointRootTypes?.length ?? 0) > 0 ||
    (cert.rodAxisPositions?.length ?? 0) > 0 ||
    (cert.rebarJointTypes?.length ?? 0) > 0;

  if (!hasAny) return [];

  const rebar =
    isRebarDetailTypes(cert.detailTypes) ||
    (cert.rodAxisPositions?.length ?? 0) > 0 ||
    (cert.rebarJointTypes?.length ?? 0) > 0;

  return [
    {
      label: rebar ? 'Арматура и СК' : 'Основная область',
      weldingType: cert.weldingType,
      detailTypes: cert.detailTypes ? [...cert.detailTypes] : undefined,
      seamTypes: cert.seamTypes ? [...cert.seamTypes] : undefined,
      steelGroups: steels.length > 0 ? steels : undefined,
      electrodeCoatingTypes: cert.electrodeCoatingTypes
        ? [...cert.electrodeCoatingTypes]
        : undefined,
      weldingMaterialsText: cert.weldingMaterialsText?.trim() || undefined,
      minWallThicknessMm: cert.minWallThicknessMm ?? singleBoundedScope?.minWallThicknessMm,
      maxWallThicknessMm: cert.maxWallThicknessMm ?? singleBoundedScope?.maxWallThicknessMm,
      minDiameterMm: cert.minDiameterMm ?? singleBoundedScope?.minDiameterMm,
      maxDiameterMm: cert.maxDiameterMm ?? singleBoundedScope?.maxDiameterMm,
      isRebarDiameter: rebar,
      weldingPositions: cert.weldingPositions ? [...cert.weldingPositions] : undefined,
      weldingPositionsByDetail: undefined,
      jointRootTypes: cert.jointRootTypes ? [...cert.jointRootTypes] : undefined,
      rodAxisPositions: cert.rodAxisPositions ? [...cert.rodAxisPositions] : undefined,
      rebarJointTypes: cert.rebarJointTypes ? [...cert.rebarJointTypes] : undefined,
    },
  ];
}

function cleanPositionsByDetail(
  raw: Record<string, string[]> | undefined,
  allowedDetails: string[]
): Record<string, string[]> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const allowedSet = allowedDetails.length > 0 ? new Set(allowedDetails) : null;
  const cleaned: Record<string, string[]> = {};
  for (const [detailKey, posList] of Object.entries(raw)) {
    const cleanKey = String(detailKey || '').trim();
    if (!cleanKey) continue;
    if (allowedSet && !allowedSet.has(cleanKey)) continue;
    const vals = uniqueNonEmpty(Array.isArray(posList) ? posList : []);
    if (vals.length > 0) {
      cleaned[cleanKey] = vals;
    }
  }
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

/**
 * Очищает и синхронизирует плоские поля удостоверения НАКС на основе многоколоночной таблицы стр. 3.
 */
export function syncCertFlatFieldsFromScopeColumns(
  cert: WelderNaksCert,
  columns: NaksAttestationScopeColumn[]
): WelderNaksCert {
  const cleanedCols: NaksAttestationScopeColumn[] = columns.map((col) => {
    const details = uniqueNonEmpty(col.detailTypes || []);
    const seams = uniqueNonEmpty(col.seamTypes || []);
    const steels = uniqueNonEmpty(col.steelGroups || []);
    const coatings = uniqueNonEmpty(col.electrodeCoatingTypes || []);
    const positionsByDetail = cleanPositionsByDetail(col.weldingPositionsByDetail, details);
    const flatPositionsFromDetails = positionsByDetail
      ? uniqueNonEmpty(Object.values(positionsByDetail).flat())
      : [];
    const positions =
      flatPositionsFromDetails.length > 0
        ? flatPositionsFromDetails
        : col.weldingPositionsByDetail !== undefined && details.length > 0
          ? []
          : uniqueNonEmpty(col.weldingPositions || []);
    const roots = uniqueNonEmpty(col.jointRootTypes || []);
    const rodAxes = uniqueNonEmpty(col.rodAxisPositions || []);
    const rebarJoints = uniqueNonEmpty(col.rebarJointTypes || []);
    const rebarFlag =
      Boolean(col.isRebarDiameter) ||
      isRebarDetailTypes(details) ||
      rodAxes.length > 0 ||
      rebarJoints.length > 0;

    return {
      label: col.label?.trim() || undefined,
      weldingType: col.weldingType || cert.weldingType,
      detailTypes: details.length > 0 ? details : undefined,
      seamTypes: seams.length > 0 ? seams : undefined,
      steelGroups: steels.length > 0 ? steels : undefined,
      electrodeCoatingTypes: coatings.length > 0 ? coatings : undefined,
      weldingMaterialsText: col.weldingMaterialsText?.trim() || undefined,
      minWallThicknessMm: col.minWallThicknessMm,
      maxWallThicknessMm: col.maxWallThicknessMm,
      minDiameterMm: col.minDiameterMm,
      maxDiameterMm: col.maxDiameterMm,
      isRebarDiameter: rebarFlag,
      weldingPositions: positions.length > 0 ? positions : undefined,
      weldingPositionsByDetail: positionsByDetail,
      jointRootTypes: roots.length > 0 ? roots : undefined,
      rodAxisPositions: rodAxes.length > 0 ? rodAxes : undefined,
      rebarJointTypes: rebarJoints.length > 0 ? rebarJoints : undefined,
    };
  });

  if (cleanedCols.length === 0) {
    return {
      ...cert,
      scopeColumns: undefined,
    };
  }

  const allSteels: string[] = [];
  const seenSteelKeys = new Set<string>();
  const materialScopes: NaksMaterialScope[] = [];

  for (const col of cleanedCols) {
    for (const sg of col.steelGroups || []) {
      const key = canonicalizeSteelGroupKey(sg);
      if (key && !seenSteelKeys.has(key)) {
        seenSteelKeys.add(key);
        allSteels.push(sg);
      }
      const hasBounds =
        col.minWallThicknessMm != null ||
        col.maxWallThicknessMm != null ||
        col.minDiameterMm != null ||
        col.maxDiameterMm != null;
      const isCombined = sg.includes('+') || extractCanonicalSteelGroups(sg).length >= 2;
      if (!materialScopes.some((ms) => canonicalizeSteelGroupKey(ms.steelGroup) === key)) {
        materialScopes.push(
          isCombined && !hasBounds
            ? { steelGroup: sg }
            : {
                steelGroup: sg,
                minWallThicknessMm: col.minWallThicknessMm,
                maxWallThicknessMm: col.maxWallThicknessMm,
                minDiameterMm: col.minDiameterMm,
                maxDiameterMm: col.maxDiameterMm,
              }
        );
      }
    }
  }

  const detailTypes = uniqueNonEmpty(cleanedCols.flatMap((c) => c.detailTypes || []));
  const seamTypes = uniqueNonEmpty(cleanedCols.flatMap((c) => c.seamTypes || []));
  const electrodeCoatingTypes = uniqueNonEmpty(
    cleanedCols.flatMap((c) => c.electrodeCoatingTypes || [])
  );
  const weldingPositions = uniqueNonEmpty(
    cleanedCols.flatMap((c) => c.weldingPositions || [])
  );
  const jointRootTypes = uniqueNonEmpty(cleanedCols.flatMap((c) => c.jointRootTypes || []));
  const rodAxisPositions = uniqueNonEmpty(
    cleanedCols.flatMap((c) => c.rodAxisPositions || [])
  );
  const rebarJointTypes = uniqueNonEmpty(
    cleanedCols.flatMap((c) => c.rebarJointTypes || [])
  );
  const materialsTexts = uniqueNonEmpty(cleanedCols.map((c) => c.weldingMaterialsText));

  // Для плоских Ø выбираем неарматурные (трубы/листы) колонки, чтобы Ø стержней не занижал мин. Ø трубы
  const nonRebarCols = cleanedCols.filter((c) => !isRebarScopeColumn(c));
  const diameterSourceCols = nonRebarCols.length > 0 ? nonRebarCols : cleanedCols;

  const minDs = diameterSourceCols
    .map((c) => c.minDiameterMm)
    .filter((v): v is number => v != null);
  const maxDs = diameterSourceCols
    .map((c) => c.maxDiameterMm)
    .filter((v): v is number => v != null);
  const hasOpenMaxD = diameterSourceCols.some(
    (c) => c.minDiameterMm != null && c.maxDiameterMm == null
  );

  const minSs = cleanedCols
    .map((c) => c.minWallThicknessMm)
    .filter((v): v is number => v != null);
  const maxSs = cleanedCols
    .map((c) => c.maxWallThicknessMm)
    .filter((v): v is number => v != null);
  const hasOpenMaxS = cleanedCols.some(
    (c) => c.minWallThicknessMm != null && c.maxWallThicknessMm == null
  );

  return {
    ...cert,
    scopeColumns: cleanedCols,
    steelGroups: allSteels.length > 0 ? allSteels : undefined,
    materialScopes: materialScopes.length > 0 ? materialScopes : undefined,
    detailTypes: detailTypes.length > 0 ? detailTypes : undefined,
    seamTypes: seamTypes.length > 0 ? seamTypes : undefined,
    electrodeCoatingTypes:
      electrodeCoatingTypes.length > 0 ? electrodeCoatingTypes : undefined,
    weldingMaterialsText:
      materialsTexts.length > 0 ? materialsTexts.join('; ') : undefined,
    weldingPositions: weldingPositions.length > 0 ? weldingPositions : undefined,
    jointRootTypes: jointRootTypes.length > 0 ? jointRootTypes : undefined,
    rodAxisPositions: rodAxisPositions.length > 0 ? rodAxisPositions : undefined,
    rebarJointTypes: rebarJointTypes.length > 0 ? rebarJointTypes : undefined,
    minDiameterMm: minDs.length > 0 ? Math.min(...minDs) : undefined,
    maxDiameterMm: hasOpenMaxD
      ? undefined
      : maxDs.length > 0
        ? Math.max(...maxDs)
        : undefined,
    minWallThicknessMm: minSs.length > 0 ? Math.min(...minSs) : undefined,
    maxWallThicknessMm: hasOpenMaxS
      ? undefined
      : maxSs.length > 0
        ? Math.max(...maxSs)
        : undefined,
  };
}

/**
 * Форматирует одну колонку области распространения НАКС в компактную читаемую строку.
 */
export function formatScopeColumnSummary(col: NaksAttestationScopeColumn): string {
  const parts: string[] = [];
  if (col.detailTypes && col.detailTypes.length > 0) {
    parts.push(col.detailTypes.join('; '));
  }
  if (col.steelGroups && col.steelGroups.length > 0) {
    parts.push(col.steelGroups.join('; '));
  }
  if (col.minWallThicknessMm != null || col.maxWallThicknessMm != null) {
    parts.push(
      `S ${formatNumericBoundRange(col.minWallThicknessMm, col.maxWallThicknessMm)}`
    );
  }
  if (col.minDiameterMm != null || col.maxDiameterMm != null) {
    const prefix = isRebarScopeColumn(col) ? 'Ø стерж.' : 'Ø';
    parts.push(
      `${prefix} ${formatNumericBoundRange(col.minDiameterMm, col.maxDiameterMm)}`
    );
  }
  if (col.seamTypes && col.seamTypes.length > 0) {
    parts.push(col.seamTypes.join(', '));
  }
  const byDetailEntries = col.weldingPositionsByDetail
    ? Object.entries(col.weldingPositionsByDetail).filter(([, pos]) => pos.length > 0)
    : [];
  if (byDetailEntries.length > 0) {
    parts.push(byDetailEntries.map(([det, pos]) => `${det}: ${pos.join(', ')}`).join('; '));
  } else if (col.weldingPositions && col.weldingPositions.length > 0) {
    parts.push(col.weldingPositions.join(', '));
  }
  if (col.electrodeCoatingTypes && col.electrodeCoatingTypes.length > 0) {
    parts.push(`покр. ${col.electrodeCoatingTypes.join(', ')}`);
  }
  if (col.rodAxisPositions && col.rodAxisPositions.length > 0) {
    parts.push(`оси ${col.rodAxisPositions.join(', ')}`);
  }
  if (col.rebarJointTypes && col.rebarJointTypes.length > 0) {
    parts.push(col.rebarJointTypes.join(', '));
  }
  return parts.join(' · ');
}
