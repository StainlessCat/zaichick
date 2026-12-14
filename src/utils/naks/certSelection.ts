import {
  NaksOpoGroupScope,
  WelderNaksCert,
  WelderProfile,
  WeldingType,
} from '../../types/welding';
import { formatDateDDMMYY, normalizeDateToISO } from '../dates';
import {
  WelderCertSelectionContext,
  WorkConfirmationStatusInfo,
  formatDateDDMMYYYY,
  inferElectrodeCoatingFromBrand,
  jointKindToSeamCode,
  normalizeElectrodeCoatingCode,
  requiresGazpromAttestation,
} from './constants';
import {
  canonicalizeSteelGroupKey,
  doesCertMatchWeldingMethod,
  doesSteelGroupMatchAllowed,
  extractCanonicalSteelGroups,
  getCertSteelGroups,
  isRebarColumnHint,
  resolveCertBoundsForSteel,
  resolveJointSteelGroupKey,
} from './steelAndBounds';

export function addSixMonthsISO(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map((n) => parseInt(n, 10));
  if (!y || !m || !d) return isoDate;
  const targetMonthIndex = m - 1 + 6;
  const targetYear = y + Math.floor(targetMonthIndex / 12);
  const targetMonth = targetMonthIndex % 12;
  const maxDayInMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(d, maxDayInMonth);
  const mm = String(targetMonth + 1).padStart(2, '0');
  const dd = String(clampedDay).padStart(2, '0');
  return `${targetYear}-${mm}-${dd}`;
}

/**
 * Проверяет соблюдение требования стр. 4 удостоверения НАКС:
 * подтверждение непрерывности работы сварщика каждые 6 месяцев.
 * Опорная дата: дата последней отметки о работе, либо дата выдачи удостоверения (первые 6 мес.).
 */
export function checkWorkConfirmationStatus(
  lastWorkConfirmationDate?: string | null,
  issueDate?: string | null,
  referenceDateStr?: string | null
): WorkConfirmationStatusInfo {
  const baseIso =
    normalizeDateToISO(lastWorkConfirmationDate || '') ||
    normalizeDateToISO(issueDate || '');

  if (!baseIso) {
    return {
      status: 'unknown',
      message: 'Дата подтверждения стажа не указана',
      badgeVariant: 'unknown',
    };
  }

  const dueDateIso = addSixMonthsISO(baseIso);
  const refIso = referenceDateStr ? normalizeDateToISO(referenceDateStr) : '';
  const refDate = refIso ? new Date(refIso + 'T00:00:00Z') : new Date();
  if (!refIso) {
    refDate.setUTCHours(0, 0, 0, 0);
  }

  const dueDate = new Date(dueDateIso + 'T00:00:00Z');
  const diffDays = Math.ceil((dueDate.getTime() - refDate.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    const overdue = Math.abs(diffDays);
    return {
      status: 'expired',
      referenceDateIso: baseIso,
      dueDateIso,
      daysRemaining: diffDays,
      message: `Просрочено подтверждение работы на ${overdue} дн. — срок был до ${formatDateDDMMYY(dueDateIso)}`,
      badgeVariant: 'expired',
    };
  }

  if (diffDays <= 30) {
    return {
      status: 'expiring',
      referenceDateIso: baseIso,
      dueDateIso,
      daysRemaining: diffDays,
      message: `Подтверждение работы через ${diffDays} дн. — до ${formatDateDDMMYY(dueDateIso)}`,
      badgeVariant: 'expiring',
    };
  }

  return {
    status: 'valid',
    referenceDateIso: baseIso,
    dueDateIso,
    daysRemaining: diffDays,
    message: `Стаж подтверждён до ${formatDateDDMMYY(dueDateIso)}`,
    badgeVariant: 'valid',
  };
}

/**
 * Подбирает наиболее подходящее удостоверение НАКС сварщика среди всех записей `naksCerts[]`
 * с учётом способа сварки, требований ПАО «Газпром» / ОПО, группы стали, диаметра, толщины и сроков.
 */
export function selectBestWelderNaksCert(
  welder: WelderProfile,
  weldingType?: string | null,
  context?: WelderCertSelectionContext
): WelderNaksCert | undefined {
  const certs = welder.naksCerts || [];
  if (certs.length === 0) return undefined;

  const method = (weldingType || '').trim();
  const candidates = method
    ? certs.filter((c) => doesCertMatchWeldingMethod(c.weldingType, method))
    : certs;

  if (candidates.length === 0) return undefined;
  if (candidates.length === 1) return candidates[0];

  const needsGazprom = requiresGazpromAttestation(context?.ntd);
  const jointSteelKey = resolveJointSteelGroupKey({
    steelGroup: context?.steelGroup,
    elem1Material: context?.elem1Material,
    elem2Material: context?.elem2Material,
  });
  const refIso = context?.weldingDate ? normalizeDateToISO(context.weldingDate) : '';
  const reqSeam = jointKindToSeamCode(context?.jointKind);
  const reqCoating = normalizeElectrodeCoatingCode(context?.electrodeCoatingType);
  const reqPos = (context?.weldingPosition || '').trim().toUpperCase();

  let bestCert = candidates[0];
  let bestScore = -Infinity;

  for (const cert of candidates) {
    let score = 0;

    // 1. Соответствие контуру ПАО «Газпром» / ОПО — главный приоритет
    if (needsGazprom) {
      score += cert.isGazpromAttested ? 120 : -60;
    } else if (context?.ntd) {
      // Для общепромышленных ОПО (ГОСТ 32569 / СП 70 / ОХНВП) предпочитаем общепромышленное ОПО
      score += cert.isGazpromAttested ? 10 : 50;
    }

    // 2. Срок действия на дату сварки (или текущую дату)
    const expIso = normalizeDateToISO(cert.expiryDate || welder.certExpiryDate || '');
    const issIso = normalizeDateToISO(cert.issueDate || welder.certIssueDate || '');
    const effectiveRef = refIso || new Date().toISOString().slice(0, 10);
    if (expIso) {
      score += effectiveRef <= expIso ? 40 : -50;
    }
    if (issIso && effectiveRef < issIso) {
      score -= 40;
    }

    // 3. Группа стали
    if (jointSteelKey) {
      const groups = getCertSteelGroups(cert, welder);
      if (groups.some((g) => doesSteelGroupMatchAllowed(jointSteelKey, g))) {
        score += 35;
      } else if (groups.length > 0) {
        score -= 25;
      }
    }

    // 4. Границы диаметра и толщины
    const bounds = resolveCertBoundsForSteel(cert, welder, jointSteelKey);
    if (context?.diameterMm && context.diameterMm > 0) {
      const dOk =
        (bounds.minDiameterMm == null || context.diameterMm >= bounds.minDiameterMm) &&
        (bounds.maxDiameterMm == null || context.diameterMm <= bounds.maxDiameterMm);
      score += dOk ? 15 : -20;
    }
    if (context?.wallThickness && context.wallThickness > 0) {
      const sOk =
        (bounds.minWallThicknessMm == null ||
          context.wallThickness >= bounds.minWallThicknessMm) &&
        (bounds.maxWallThicknessMm == null ||
          context.wallThickness <= bounds.maxWallThicknessMm);
      score += sOk ? 15 : -20;
    }

    // 5. Вид шва (СШ / УШ), тип покрытия электрода и положение сварки
    const effectiveSeams =
      cert.scopeColumns && cert.scopeColumns.length > 0
        ? cert.scopeColumns.flatMap((col) => col.seamTypes || [])
        : cert.seamTypes || [];
    const effectiveCoatings =
      cert.scopeColumns && cert.scopeColumns.length > 0
        ? cert.scopeColumns.flatMap((col) => col.electrodeCoatingTypes || [])
        : cert.electrodeCoatingTypes || [];
    const effectivePositions =
      cert.scopeColumns && cert.scopeColumns.length > 0
        ? cert.scopeColumns.flatMap((col) => col.weldingPositions || [])
        : cert.weldingPositions || [];

    if (reqSeam && effectiveSeams.length > 0) {
      const hasSeam = effectiveSeams.some((s) => s.trim().toUpperCase() === reqSeam);
      score += hasSeam ? 10 : -15;
    }
    if (reqCoating && effectiveCoatings.length > 0) {
      const hasCoat = effectiveCoatings.some(
        (c) => normalizeElectrodeCoatingCode(c) === reqCoating
      );
      score += hasCoat ? 10 : -15;
    }
    if (reqPos && effectivePositions.length > 0) {
      const hasPos = effectivePositions.some((p) => p.trim().toUpperCase() === reqPos);
      score += hasPos ? 10 : -15;
    }

    // 6. Подтверждение стажа за 6 месяцев
    const workConf = checkWorkConfirmationStatus(
      cert.lastWorkConfirmationDate || welder.lastWorkConfirmationDate,
      cert.issueDate || welder.certIssueDate,
      refIso || undefined
    );
    if (workConf.status === 'valid') score += 10;
    else if (workConf.status === 'expired') score -= 15;

    if (score > bestScore) {
      bestScore = score;
      bestCert = cert;
    }
  }

  return bestCert;
}

/**
 * Форматирует границы диапазона: «от 3,0 и выше», «3,0–20,0», «до 20,0».
 */
export function formatNumericBoundRange(
  minVal?: number,
  maxVal?: number,
  unit = 'мм'
): string {
  if (minVal == null && maxVal == null) return '—';
  if (minVal != null && maxVal == null) return `от ${minVal} ${unit} и выше`;
  if (minVal == null && maxVal != null) return `до ${maxVal} ${unit}`;
  return `${minVal}–${maxVal} ${unit}`;
}

/**
 * Форматирует список групп ТУ ОПО в компактную строку: «НГДО пп. 3, 4; ОХНВП п. 16; СК пп. 1, 3».
 */
export function formatOpoGroups(opoGroups?: NaksOpoGroupScope[]): string {
  if (!opoGroups || opoGroups.length === 0) return '';
  return opoGroups
    .filter((g) => g.group?.trim())
    .map((g) => {
      const pts = (g.points || []).map((p) => p.trim()).filter(Boolean);
      if (pts.length === 0) return g.group.trim();
      const prefix = pts.length > 1 ? 'пп.' : 'п.';
      return `${g.group.trim()} ${prefix} ${pts.join(', ')}`;
    })
    .join('; ');
}

/**
 * Генерирует краткую текстовую сводку области аттестации из структурированных удостоверений НАКС.
 */
export function buildAttestationAreaSummary(certs?: WelderNaksCert[]): string {
  if (!certs || certs.length === 0) return '';
  return certs
    .map((c) => {
      const parts: string[] = [c.weldingType];
      if (c.isGazpromAttested) parts.push('ПАО «Газпром»');
      const opo = formatOpoGroups(c.opoGroups);
      if (opo) parts.push(opo);

      if (c.scopeColumns && c.scopeColumns.length > 0) {
        const colSummaries = c.scopeColumns
          .map((col, idx) => {
            const colParts: string[] = [];
            if (col.detailTypes && col.detailTypes.length > 0) {
              colParts.push(col.detailTypes.join('; '));
            }
            if (col.steelGroups && col.steelGroups.length > 0) {
              colParts.push(col.steelGroups.join('; '));
            }
            if (col.minWallThicknessMm != null || col.maxWallThicknessMm != null) {
              colParts.push(
                col.maxWallThicknessMm == null
                  ? `S≥${col.minWallThicknessMm}`
                  : `S${col.minWallThicknessMm ?? 0}–${col.maxWallThicknessMm}`
              );
            }
            if (col.minDiameterMm != null || col.maxDiameterMm != null) {
              const dPrefix = isRebarColumnHint(col) ? 'Øстерж.' : 'Ø';
              colParts.push(
                col.maxDiameterMm == null
                  ? `${dPrefix}≥${col.minDiameterMm}`
                  : `${dPrefix}${col.minDiameterMm ?? 0}–${col.maxDiameterMm}`
              );
            }
            if (col.seamTypes && col.seamTypes.length > 0) {
              colParts.push(col.seamTypes.join(', '));
            }
            const byDetailEntries = col.weldingPositionsByDetail
              ? Object.entries(col.weldingPositionsByDetail).filter(([, pos]) => pos.length > 0)
              : [];
            if (byDetailEntries.length > 0) {
              colParts.push(
                byDetailEntries.map(([det, pos]) => `${det}: ${pos.join(', ')}`).join('; ')
              );
            } else if (col.weldingPositions && col.weldingPositions.length > 0) {
              colParts.push(col.weldingPositions.join(', '));
            }
            if (col.electrodeCoatingTypes && col.electrodeCoatingTypes.length > 0) {
              colParts.push(`покр. ${col.electrodeCoatingTypes.join(', ')}`);
            }
            if (col.rodAxisPositions && col.rodAxisPositions.length > 0) {
              colParts.push(`оси ${col.rodAxisPositions.join(', ')}`);
            }
            const joined = colParts.join(', ');
            if (!joined) return '';
            return c.scopeColumns!.length > 1
              ? `[Кол.${idx + 1}: ${joined}]`
              : joined;
          })
          .filter(Boolean);
        if (colSummaries.length > 0) {
          parts.push(colSummaries.join(' '));
        }
        return parts.join(' · ');
      }

      if (c.materialScopes && c.materialScopes.length > 0) {
        const scopesText = c.materialScopes
          .filter((s) => s.steelGroup?.trim())
          .map((s) => {
            const detail: string[] = [];
            if (s.minDiameterMm != null || s.maxDiameterMm != null) {
              detail.push(
                s.maxDiameterMm == null
                  ? `Ø≥${s.minDiameterMm}`
                  : `Ø${s.minDiameterMm ?? 0}–${s.maxDiameterMm}`
              );
            }
            if (s.minWallThicknessMm != null || s.maxWallThicknessMm != null) {
              detail.push(
                s.maxWallThicknessMm == null
                  ? `S≥${s.minWallThicknessMm}`
                  : `S${s.minWallThicknessMm ?? 0}–${s.maxWallThicknessMm}`
              );
            }
            return detail.length > 0
              ? `${s.steelGroup} ${detail.join(', ')}`
              : s.steelGroup;
          })
          .join('; ');
        if (scopesText) parts.push(scopesText);
      } else {
        if (c.steelGroups && c.steelGroups.length > 0) {
          parts.push(c.steelGroups.join(', '));
        }
        if (c.minDiameterMm != null || c.maxDiameterMm != null) {
          parts.push(`Ø ${formatNumericBoundRange(c.minDiameterMm, c.maxDiameterMm)}`);
        }
        if (c.minWallThicknessMm != null || c.maxWallThicknessMm != null) {
          parts.push(`S ${formatNumericBoundRange(c.minWallThicknessMm, c.maxWallThicknessMm)}`);
        }
      }
      if (c.seamTypes && c.seamTypes.length > 0) {
        parts.push(c.seamTypes.join(', '));
      }
      if (c.detailTypes && c.detailTypes.length > 0) {
        parts.push(c.detailTypes.join(', '));
      }
      if (c.weldingPositions && c.weldingPositions.length > 0) {
        parts.push(c.weldingPositions.join(', '));
      }
      if (c.electrodeCoatingTypes && c.electrodeCoatingTypes.length > 0) {
        parts.push(`покрытие ${c.electrodeCoatingTypes.join(', ')}`);
      }
      return parts.join(' · ');
    })
    .join(' | ');
}

export interface DerivedWelderAttestationParams {
  allowedMethods: WeldingType[];
  steelGroups: string[];
  minDiameterMm?: number;
  maxDiameterMm?: number;
  minWallThicknessMm?: number;
  maxWallThicknessMm?: number;
  certNumber: string;
  certIssueDate?: string;
  certExpiryDate?: string;
  lastWorkConfirmationDate?: string;
  attestationArea: string;
}

/**
 * Вычисляет сводные параметры аттестации сварщика строго на основе его удостоверений НАКС:
 * способы сварки, группы сталей, общий диапазон Ø и S (с отделением арматурных стержней),
 * реквизиты основного удостоверения и сводку области.
 */
export function deriveWelderAttestationFromCerts(
  certs?: WelderNaksCert[]
): DerivedWelderAttestationParams {
  if (!certs || certs.length === 0) {
    return {
      allowedMethods: [],
      steelGroups: [],
      minDiameterMm: undefined,
      maxDiameterMm: undefined,
      minWallThicknessMm: undefined,
      maxWallThicknessMm: undefined,
      certNumber: '',
      certIssueDate: undefined,
      certExpiryDate: undefined,
      lastWorkConfirmationDate: undefined,
      attestationArea: '',
    };
  }

  const allowedMethods: WeldingType[] = [];
  const seenMethods = new Set<string>();
  const steelGroups: string[] = [];
  const seenSteelKeys = new Set<string>();

  const pipeMinDs: number[] = [];
  const pipeMaxDs: number[] = [];
  let pipeHasOpenMaxD = false;

  const rebarMinDs: number[] = [];
  const rebarMaxDs: number[] = [];
  let rebarHasOpenMaxD = false;

  const minSs: number[] = [];
  const maxSs: number[] = [];
  let hasOpenMaxS = false;

  const pushSteelGroup = (raw?: string | null) => {
    const clean = (raw || '').trim();
    if (!clean) return;
    const key = canonicalizeSteelGroupKey(clean);
    if (key && !seenSteelKeys.has(key)) {
      seenSteelKeys.add(key);
      steelGroups.push(clean);
    }
  };

  const recordDiameter = (minD?: number, maxD?: number, isRebar = false) => {
    if (minD == null && maxD == null) return;
    if (isRebar) {
      if (minD != null) rebarMinDs.push(minD);
      if (maxD != null) rebarMaxDs.push(maxD);
      else if (minD != null) rebarHasOpenMaxD = true;
    } else {
      if (minD != null) pipeMinDs.push(minD);
      if (maxD != null) pipeMaxDs.push(maxD);
      else if (minD != null) pipeHasOpenMaxD = true;
    }
  };

  const recordThickness = (minS?: number, maxS?: number) => {
    if (minS == null && maxS == null) return;
    if (minS != null) minSs.push(minS);
    if (maxS != null) maxSs.push(maxS);
    else if (minS != null) hasOpenMaxS = true;
  };

  for (const cert of certs) {
    if (cert.weldingType && !seenMethods.has(cert.weldingType)) {
      seenMethods.add(cert.weldingType);
      allowedMethods.push(cert.weldingType);
    }

    if (cert.scopeColumns && cert.scopeColumns.length > 0) {
      for (const col of cert.scopeColumns) {
        for (const sg of col.steelGroups || []) {
          pushSteelGroup(sg);
        }
        recordDiameter(col.minDiameterMm, col.maxDiameterMm, isRebarColumnHint(col));
        recordThickness(col.minWallThicknessMm, col.maxWallThicknessMm);
      }
      for (const sg of cert.steelGroups || []) {
        pushSteelGroup(sg);
      }
      continue;
    }

    const scopes = (cert.materialScopes || []).filter((s) =>
      Boolean(s.steelGroup && s.steelGroup.trim())
    );
    for (const sc of scopes) {
      pushSteelGroup(sc.steelGroup);
    }
    for (const sg of cert.steelGroups || []) {
      pushSteelGroup(sg);
    }

    const certIsRebar = isRebarColumnHint(cert);
    const boundedSingleScopes = scopes.filter((sc) => {
      const clean = sc.steelGroup.trim();
      const isCombined =
        clean.includes('+') || extractCanonicalSteelGroups(clean).length >= 2;
      if (isCombined) return false;
      return (
        sc.minDiameterMm != null ||
        sc.maxDiameterMm != null ||
        sc.minWallThicknessMm != null ||
        sc.maxWallThicknessMm != null
      );
    });

    if (boundedSingleScopes.length > 0) {
      for (const sc of boundedSingleScopes) {
        recordDiameter(sc.minDiameterMm, sc.maxDiameterMm, certIsRebar);
        recordThickness(sc.minWallThicknessMm, sc.maxWallThicknessMm);
      }
    } else {
      recordDiameter(cert.minDiameterMm, cert.maxDiameterMm, certIsRebar);
      recordThickness(cert.minWallThicknessMm, cert.maxWallThicknessMm);
    }
  }

  const primary = certs.find((c) => c.certNumber && c.certNumber.trim()) || certs[0];
  const certNumber = primary?.certNumber?.trim() || '';
  const certIssueDate =
    primary?.issueDate || certs.find((c) => c.issueDate)?.issueDate || undefined;
  const certExpiryDate =
    primary?.expiryDate || certs.find((c) => c.expiryDate)?.expiryDate || undefined;
  const lastWorkConfirmationDate =
    primary?.lastWorkConfirmationDate ||
    certs.find((c) => c.lastWorkConfirmationDate)?.lastWorkConfirmationDate ||
    undefined;

  const useRebarFallbackD = pipeMinDs.length === 0 && pipeMaxDs.length === 0;
  const effMinDs = useRebarFallbackD ? rebarMinDs : pipeMinDs;
  const effMaxDs = useRebarFallbackD ? rebarMaxDs : pipeMaxDs;
  const effOpenMaxD = useRebarFallbackD ? rebarHasOpenMaxD : pipeHasOpenMaxD;

  return {
    allowedMethods,
    steelGroups,
    minDiameterMm: effMinDs.length > 0 ? Math.min(...effMinDs) : undefined,
    maxDiameterMm: effOpenMaxD
      ? undefined
      : effMaxDs.length > 0
        ? Math.max(...effMaxDs)
        : undefined,
    minWallThicknessMm: minSs.length > 0 ? Math.min(...minSs) : undefined,
    maxWallThicknessMm: hasOpenMaxS
      ? undefined
      : maxSs.length > 0
        ? Math.max(...maxSs)
        : undefined,
    certNumber,
    certIssueDate,
    certExpiryDate,
    lastWorkConfirmationDate,
    attestationArea: buildAttestationAreaSummary(certs),
  };
}

/**
 * Синхронизирует сводные параметры аттестации в профиле сварщика с его массивом удостоверений НАКС.
 */
export function syncWelderProfileWithCerts(
  profile: WelderProfile,
  options?: { clearWhenEmpty?: boolean }
): WelderProfile {
  if (profile.isBrigade) return profile;
  const certs = profile.naksCerts || [];
  if (certs.length === 0) {
    if (!options?.clearWhenEmpty) return profile;
    return {
      ...profile,
      allowedMethods: [],
      steelGroups: [],
      minDiameterMm: undefined,
      maxDiameterMm: undefined,
      minWallThicknessMm: undefined,
      maxWallThicknessMm: undefined,
      certNumber: '',
      certIssueDate: '',
      certExpiryDate: '',
      lastWorkConfirmationDate: '',
      attestationArea: '',
    };
  }
  const derived = deriveWelderAttestationFromCerts(certs);
  return {
    ...profile,
    allowedMethods: derived.allowedMethods,
    steelGroups: derived.steelGroups,
    minDiameterMm: derived.minDiameterMm,
    maxDiameterMm: derived.maxDiameterMm,
    minWallThicknessMm: derived.minWallThicknessMm,
    maxWallThicknessMm: derived.maxWallThicknessMm,
    certNumber: derived.certNumber,
    certIssueDate: derived.certIssueDate || '',
    certExpiryDate: derived.certExpiryDate || '',
    lastWorkConfirmationDate: derived.lastWorkConfirmationDate || '',
    attestationArea: derived.attestationArea,
  };
}
