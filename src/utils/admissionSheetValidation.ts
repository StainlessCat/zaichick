import {
  WelderAdmissionSheet,
  WelderProfile,
} from '../types/welding';
import { formatDateDDMMYY, normalizeDateToISO } from './dates';
import {
  doesSteelGroupMatchAllowed,
  formatNumericBoundRange,
  jointKindToSeamCode,
  normalizeElectrodeCoatingCode,
  resolveJointSteelGroupKey,
} from './naksScopeUtils';
import { classifyJointElements } from './pipe/weldingNorms';

export interface AdmissionSheetSelectionContext {
  weldingType?: string | null;
  weldingDate?: string | null;
  objectName?: string | null;
  diameterMm?: number;
  wallThickness?: number;
  elem1WallThickness?: number;
  elem2WallThickness?: number;
  steelGroup?: string | null;
  elem1Material?: string | null;
  elem2Material?: string | null;
  elem1Name?: string | null;
  elem2Name?: string | null;
  jointKind?: string | null;
  weldingPosition?: string | null;
  electrodeCoatingType?: string | null;
}

export interface AdmissionSheetIssueItem {
  code: string;
  field: string;
  title: string;
  message: string;
}

export interface AdmissionSheetValidationResult {
  hasStructuredSheets: boolean;
  matchedSheet: WelderAdmissionSheet | null;
  isDateValid: boolean;
  isMethodValid: boolean;
  isDiameterValid: boolean;
  isThicknessValid: boolean;
  isSteelGroupValid: boolean;
  isPositionValid: boolean;
  isSeamTypeValid: boolean;
  isElementCombinationValid: boolean;
  isCoatingValid: boolean;
  isWallRatioValid: boolean;
  needsInnerRootBackweldDn1000: boolean;
  errors: AdmissionSheetIssueItem[];
  warnings: AdmissionSheetIssueItem[];
}

function doesMethodMatch(sheetMethod: string, jointMethod: string): boolean {
  const sm = (sheetMethod || '').trim().toUpperCase();
  const jm = (jointMethod || '').trim().toUpperCase();
  if (!sm || !jm) return true;
  if (sm === jm) return true;
  if (sm === 'РАД+РД' && (jm === 'РАД' || jm === 'РД')) return true;
  return false;
}

function doesPositionMatch(jointPosRaw: string, scopePositions: string[]): boolean {
  const pos = jointPosRaw.trim().toUpperCase();
  if (!pos || scopePositions.length === 0) return true;
  const allowed = scopePositions.map((p) => p.trim().toUpperCase()).filter(Boolean);
  if (allowed.length === 0) return true;
  if (allowed.includes(pos)) return true;
  // «С» (комбинированное/неповоротный стык) допускается при наличии Н45 или В1+Н1
  if (pos === 'С') {
    return allowed.includes('Н45') || (allowed.includes('В1') && allowed.includes('Н1'));
  }
  // Н45 по СТО Газпром перекрывает все положения кроме В2
  if (pos !== 'В2' && allowed.includes('Н45')) {
    return true;
  }
  return false;
}

function doesObjectMatch(sheetObjRaw?: string, jointObjRaw?: string): 'match' | 'mismatch' | 'unknown' {
  const s = (sheetObjRaw || '').trim().toLowerCase();
  const j = (jointObjRaw || '').trim().toLowerCase();
  if (!s || !j) return 'unknown';
  if (s === j || s.includes(j) || j.includes(s)) return 'match';
  return 'mismatch';
}

/**
 * Преобразует наименования двух свариваемых элементов в канонический код
 * сочетания деталей Допускного листа КСС («Т+Т», «Т+СДТ», «СДТ+СДТ», «Т+ЗРА», «СДТ+ЗРА»).
 */
export function toAdmissionElementComboCode(
  elem1Name?: string | null,
  elem2Name?: string | null
): string | null {
  const n1 = (elem1Name || '').trim();
  const n2 = (elem2Name || '').trim();
  if (!n1 || !n2) return null;
  const combo = classifyJointElements(undefined, n1, undefined, n2);
  switch (combo) {
    case 'Труба+Труба':
      return 'Т+Т';
    case 'Труба+СДТ':
      return 'Т+СДТ';
    case 'СДТ+СДТ':
      return 'СДТ+СДТ';
    case 'Труба+ЗРА':
      return 'Т+ЗРА';
    case 'СДТ+ЗРА':
      return 'СДТ+ЗРА';
    default:
      return null;
  }
}

/**
 * Подбирает наиболее подходящий Допускной лист КСС сварщика для конкретного стыка
 * с учётом способа сварки, даты сварки, объекта строительства, Ø/S, стали, положения и типа шва.
 */
export function selectBestAdmissionSheet(
  welder: WelderProfile,
  ctx: AdmissionSheetSelectionContext
): WelderAdmissionSheet | null {
  const sheets = welder.admissionSheets || [];
  if (sheets.length === 0) return null;
  if (sheets.length === 1) return sheets[0];

  const weldMethod = (ctx.weldingType || '').trim();
  const weldIso = ctx.weldingDate ? normalizeDateToISO(ctx.weldingDate) : '';
  const diam = Number(ctx.diameterMm) || 0;
  const wall = Number(ctx.wallThickness) || 0;
  const jointSteelKey = resolveJointSteelGroupKey({
    steelGroup: ctx.steelGroup,
    elem1Material: ctx.elem1Material,
    elem2Material: ctx.elem2Material,
  });
  const reqSeam = jointKindToSeamCode(ctx.jointKind);
  const reqPos = (ctx.weldingPosition || '').trim().toUpperCase();
  const reqCombo = toAdmissionElementComboCode(ctx.elem1Name, ctx.elem2Name);
  const reqCoating = normalizeElectrodeCoatingCode(ctx.electrodeCoatingType);

  let best = sheets[0];
  let bestScore = -1e9;
  let bestDateIso = '';

  for (const sheet of sheets) {
    let score = 0;
    const sheetMethod = (sheet.scopeWeldingType || sheet.weldingType || '').trim();
    const sheetIso = sheet.date ? normalizeDateToISO(sheet.date) : '';

    if (weldMethod) {
      if (sheetMethod.toUpperCase() === weldMethod.toUpperCase()) {
        score += 150;
      } else if (doesMethodMatch(sheetMethod, weldMethod)) {
        score += 120;
      } else {
        score -= 120;
      }
    }

    if (weldIso && sheetIso) {
      score += sheetIso <= weldIso ? 60 : -80;
    }

    const objStatus = doesObjectMatch(sheet.objectName, ctx.objectName || undefined);
    if (objStatus === 'match') score += 50;
    else if (objStatus === 'mismatch') score -= 15;

    if (diam > 0 && (sheet.scopeMinDiameterMm !== undefined || sheet.scopeMaxDiameterMm !== undefined)) {
      const dOk =
        (sheet.scopeMinDiameterMm === undefined || diam >= sheet.scopeMinDiameterMm) &&
        (sheet.scopeMaxDiameterMm === undefined || diam <= sheet.scopeMaxDiameterMm);
      score += dOk ? 25 : -25;
    }

    if (wall > 0 && (sheet.scopeMinWallThicknessMm !== undefined || sheet.scopeMaxWallThicknessMm !== undefined)) {
      const sOk =
        (sheet.scopeMinWallThicknessMm === undefined || wall >= sheet.scopeMinWallThicknessMm) &&
        (sheet.scopeMaxWallThicknessMm === undefined || wall <= sheet.scopeMaxWallThicknessMm);
      score += sOk ? 25 : -25;
    }

    if (jointSteelKey && sheet.scopeSteelGroups && sheet.scopeSteelGroups.length > 0) {
      const sgOk = sheet.scopeSteelGroups.some((g) => doesSteelGroupMatchAllowed(jointSteelKey, g));
      score += sgOk ? 25 : -25;
    }

    if (reqPos && sheet.scopePositions && sheet.scopePositions.length > 0) {
      score += doesPositionMatch(reqPos, sheet.scopePositions) ? 15 : -15;
    }

    if (reqSeam && sheet.scopeSeamTypes && sheet.scopeSeamTypes.length > 0) {
      const seamOk = sheet.scopeSeamTypes.map((s) => s.trim().toUpperCase()).includes(reqSeam);
      score += seamOk ? 15 : -15;
    }

    if (reqCombo && sheet.scopeElementCombinations && sheet.scopeElementCombinations.length > 0) {
      const comboOk = sheet.scopeElementCombinations
        .map((c) => c.trim().toUpperCase())
        .includes(reqCombo.toUpperCase());
      score += comboOk ? 10 : -10;
    }

    if (reqCoating && sheet.scopeElectrodeCoatings && sheet.scopeElectrodeCoatings.length > 0) {
      const coatOk = sheet.scopeElectrodeCoatings
        .map((c) => normalizeElectrodeCoatingCode(c))
        .includes(reqCoating);
      score += coatOk ? 10 : -10;
    }

    if (score > bestScore || (score === bestScore && sheetIso > bestDateIso)) {
      bestScore = score;
      best = sheet;
      bestDateIso = sheetIso;
    }
  }

  return best;
}

/**
 * Выполняет полную проверку стыка на соответствие области распространения Допускного листа КСС
 * (раздел 4 + сноски ** разнотолщинность и *** подварка корня DN >= 1000 по СТО Газпром).
 */
export function validateWelderAdmissionSheetScope(
  welder: WelderProfile,
  ctx: AdmissionSheetSelectionContext
): AdmissionSheetValidationResult {
  const emptyResult: AdmissionSheetValidationResult = {
    hasStructuredSheets: false,
    matchedSheet: null,
    isDateValid: true,
    isMethodValid: true,
    isDiameterValid: true,
    isThicknessValid: true,
    isSteelGroupValid: true,
    isPositionValid: true,
    isSeamTypeValid: true,
    isElementCombinationValid: true,
    isCoatingValid: true,
    isWallRatioValid: true,
    needsInnerRootBackweldDn1000: false,
    errors: [],
    warnings: [],
  };

  if (!welder.admissionSheets || welder.admissionSheets.length === 0) {
    return emptyResult;
  }

  const sheet = selectBestAdmissionSheet(welder, ctx);
  if (!sheet) return emptyResult;

  const errors: AdmissionSheetIssueItem[] = [];
  const warnings: AdmissionSheetIssueItem[] = [];
  const sheetLabel = `Допускной лист № ${sheet.number || 'б/н'}${
    sheet.date ? ` от ${formatDateDDMMYY(sheet.date)}` : ''
  }`;
  const stamp = welder.stamp;

  let isDateValid = true;
  let isMethodValid = true;
  let isDiameterValid = true;
  let isThicknessValid = true;
  let isSteelGroupValid = true;
  let isPositionValid = true;
  let isSeamTypeValid = true;
  let isElementCombinationValid = true;
  let isCoatingValid = true;
  let isWallRatioValid = true;
  let needsInnerRootBackweldDn1000 = false;

  // 1. Хронология даты Допускного листа (критическая ошибка, как в Блоке 1)
  const weldIso = ctx.weldingDate ? normalizeDateToISO(ctx.weldingDate) : '';
  const sheetIso = sheet.date ? normalizeDateToISO(sheet.date) : '';
  if (weldIso && sheetIso && weldIso < sheetIso) {
    isDateValid = false;
    errors.push({
      code: 'date',
      field: 'welderStamp',
      title: `Сварка раньше даты допускного листа (${stamp})`,
      message: `Дата сварки (${formatDateDDMMYY(weldIso)}) раньше оформления ${sheetLabel.toLowerCase()}.`,
    });
  }

  // 2. Способ сварки по ДЛ
  const sheetMethod = (sheet.scopeWeldingType || sheet.weldingType || '').trim();
  const jointMethod = (ctx.weldingType || '').trim();
  if (jointMethod && sheetMethod && !doesMethodMatch(sheetMethod, jointMethod)) {
    isMethodValid = false;
    warnings.push({
      code: 'method',
      field: 'weldingType',
      title: `Способ сварки не входит в Допускной лист КСС (${stamp})`,
      message: `Для сварщика ${welder.fullName} отсутствует Допускной лист КСС на способ «${jointMethod}» (найден ${sheetLabel} на «${sheetMethod}»).`,
    });
  }

  // 3. Область распространения по наружному диаметру (п. 4.8)
  const diam = Number(ctx.diameterMm) || 0;
  if (diam > 0 && (sheet.scopeMinDiameterMm !== undefined || sheet.scopeMaxDiameterMm !== undefined)) {
    const belowMin = sheet.scopeMinDiameterMm !== undefined && diam < sheet.scopeMinDiameterMm;
    const aboveMax = sheet.scopeMaxDiameterMm !== undefined && diam > sheet.scopeMaxDiameterMm;
    if (belowMin || aboveMax) {
      isDiameterValid = false;
      const rangeStr = formatNumericBoundRange(
        sheet.scopeMinDiameterMm,
        sheet.scopeMaxDiameterMm,
        'Ø'
      );
      warnings.push({
        code: 'diameter',
        field: 'diameterMm',
        title: `Диаметр стыка вне области Допускного листа КСС (${stamp})`,
        message: `${sheetLabel}: диаметр стыка Ø${diam} мм выходит за область распространения КСС (${rangeStr}).`,
      });
    }
  }

  // 4. Область распространения по толщине стенки (п. 4.7) — проверяем обе кромки при разнотолщинности
  const s1 = Number(ctx.elem1WallThickness) || Number(ctx.wallThickness) || 0;
  const s2 = Number(ctx.elem2WallThickness) || Number(ctx.wallThickness) || 0;
  const wallsToCheck = Array.from(new Set([s1, s2].filter((v) => v > 0)));
  if (
    wallsToCheck.length > 0 &&
    (sheet.scopeMinWallThicknessMm !== undefined || sheet.scopeMaxWallThicknessMm !== undefined)
  ) {
    const outOfRange = wallsToCheck.find(
      (w) =>
        (sheet.scopeMinWallThicknessMm !== undefined && w < sheet.scopeMinWallThicknessMm) ||
        (sheet.scopeMaxWallThicknessMm !== undefined && w > sheet.scopeMaxWallThicknessMm)
    );
    if (outOfRange !== undefined) {
      isThicknessValid = false;
      const rangeStr = formatNumericBoundRange(
        sheet.scopeMinWallThicknessMm,
        sheet.scopeMaxWallThicknessMm,
        'S'
      );
      warnings.push({
        code: 'thickness',
        field: 'wallThickness',
        title: `Толщина стенки вне области Допускного листа КСС (${stamp})`,
        message: `${sheetLabel}: толщина стенки S=${outOfRange} мм выходит за область распространения КСС (${rangeStr}).`,
      });
    }
  }

  // 5. Группы свариваемых сталей (п. 4.5)
  const jointSteelKey = resolveJointSteelGroupKey({
    steelGroup: ctx.steelGroup,
    elem1Material: ctx.elem1Material,
    elem2Material: ctx.elem2Material,
  });
  if (jointSteelKey && sheet.scopeSteelGroups && sheet.scopeSteelGroups.length > 0) {
    const matchedSteel = sheet.scopeSteelGroups.some((g) => doesSteelGroupMatchAllowed(jointSteelKey, g));
    if (!matchedSteel) {
      isSteelGroupValid = false;
      warnings.push({
        code: 'steel',
        field: 'welderStamp',
        title: `Группа стали не входит в Допускной лист КСС (${stamp})`,
        message: `${sheetLabel}: группа стали стыка «${jointSteelKey}» не входит в область распространения КСС [${sheet.scopeSteelGroups.join(', ')}].`,
      });
    }
  }

  // 6. Положение при сварке (п. 4.9)
  const reqPos = (ctx.weldingPosition || '').trim().toUpperCase();
  if (reqPos && sheet.scopePositions && sheet.scopePositions.length > 0) {
    if (!doesPositionMatch(reqPos, sheet.scopePositions)) {
      isPositionValid = false;
      warnings.push({
        code: 'position',
        field: 'weldingPosition',
        title: `Положение при сварке не входит в Допускной лист КСС (${stamp})`,
        message: `${sheetLabel}: положение «${reqPos}» не входит в область распространения КСС [${sheet.scopePositions.join(', ')}].`,
      });
    }
  }

  // 7. Вид сварного шва (п. 4.3: СШ / УШ)
  const reqSeam = jointKindToSeamCode(ctx.jointKind);
  if (reqSeam && sheet.scopeSeamTypes && sheet.scopeSeamTypes.length > 0) {
    const allowedSeams = sheet.scopeSeamTypes.map((s) => s.trim().toUpperCase());
    if (!allowedSeams.includes(reqSeam)) {
      isSeamTypeValid = false;
      warnings.push({
        code: 'seam',
        field: 'jointKind',
        title: `Вид шва не входит в Допускной лист КСС (${stamp})`,
        message: `${sheetLabel}: вид шва стыка «${reqSeam}» не входит в область распространения КСС [${sheet.scopeSeamTypes.join(', ')}].`,
      });
    }
  }

  // 8. Сочетание свариваемых деталей (п. 4.2: Т+Т, Т+СДТ, СДТ+СДТ, Т+ЗРА, СДТ+ЗРА)
  const reqCombo = toAdmissionElementComboCode(ctx.elem1Name, ctx.elem2Name);
  if (reqCombo && sheet.scopeElementCombinations && sheet.scopeElementCombinations.length > 0) {
    const allowedCombos = sheet.scopeElementCombinations.map((c) => c.trim().toUpperCase());
    if (!allowedCombos.includes(reqCombo.toUpperCase())) {
      isElementCombinationValid = false;
      warnings.push({
        code: 'elements',
        field: 'elem2Name',
        title: `Сочетание деталей не входит в Допускной лист КСС (${stamp})`,
        message: `${sheetLabel}: сочетание деталей «${reqCombo}» не указано в области распространения КСС [${sheet.scopeElementCombinations.join(', ')}].`,
      });
    }
  }

  // 9. Тип покрытия электрода (п. 4.6)
  const reqCoating = normalizeElectrodeCoatingCode(ctx.electrodeCoatingType);
  if (reqCoating && sheet.scopeElectrodeCoatings && sheet.scopeElectrodeCoatings.length > 0) {
    const allowedCoatings = sheet.scopeElectrodeCoatings.map((c) =>
      normalizeElectrodeCoatingCode(c)
    );
    if (!allowedCoatings.includes(reqCoating)) {
      isCoatingValid = false;
      warnings.push({
        code: 'coating',
        field: 'weldingMaterials',
        title: `Тип покрытия электрода не входит в Допускной лист КСС (${stamp})`,
        message: `${sheetLabel}: тип покрытия «${reqCoating}» не входит в область распространения КСС [${sheet.scopeElectrodeCoatings.join(', ')}].`,
      });
    }
  }

  // 10. Сноска ** — Предельное соотношение толщин стенок разнотолщинных элементов (по умолчанию ≤ 2.0)
  if (s1 > 0 && s2 > 0 && Math.abs(s1 - s2) > 0.01) {
    const maxS = Math.max(s1, s2);
    const minS = Math.min(s1, s2);
    const ratio = maxS / minS;
    const maxAllowedRatio = sheet.maxWallThicknessRatio ?? 2.0;
    if (ratio > maxAllowedRatio + 1e-6) {
      isWallRatioValid = false;
      warnings.push({
        code: 'wall-ratio',
        field: 'elem2WallThickness',
        title: `Превышено соотношение толщин стенок по Допускному листу (${stamp})`,
        message: `${sheetLabel}: отношение толщин стенок Smax/Smin = ${maxS}/${minS} = ${ratio.toFixed(
          2
        )} превышает допустимый предел ≤ ${maxAllowedRatio.toFixed(
          1
        )} по сноске ** СТО Газпром. Требуется переходная катушка или дополнительный КСС.`,
      });
    }

    // 11. Сноска *** — Обязательная подварка корня шва изнутри трубы для разнотолщинных стыков DN ≥ 1000
    if (sheet.requireInnerRootBackweldDn1000 !== false && diam >= 1000) {
      needsInnerRootBackweldDn1000 = true;
      warnings.push({
        code: 'dn1000-backweld',
        field: 'elem2WallThickness',
        title: `Требуется подварка корня шва изнутри трубы для DN ≥ 1000 (${stamp})`,
        message: `${sheetLabel}: для разнотолщинного стыка Ø${diam} мм (${s1} / ${s2} мм, DN ≥ 1000) по сноске *** СТО Газпром обязательна подварка корневого слоя изнутри трубы.`,
      });
    }
  }

  return {
    hasStructuredSheets: true,
    matchedSheet: sheet,
    isDateValid,
    isMethodValid,
    isDiameterValid,
    isThicknessValid,
    isSteelGroupValid,
    isPositionValid,
    isSeamTypeValid,
    isElementCombinationValid,
    isCoatingValid,
    isWallRatioValid,
    needsInnerRootBackweldDn1000,
    errors,
    warnings,
  };
}
