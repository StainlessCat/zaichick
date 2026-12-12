import {
  ElementCombination,
  NaksOpoGroupScope,
  TechCardApprovalStatus,
  TechCardDocumentType,
  TechCardItem,
  WelderProfile,
  WeldJoint,
} from '../types/welding';
import { getTechCardElementCombinations } from './weldingTechUtils';
import { classifyJointElements } from './pipe/weldingNorms';
import { validatePreheatTemperature } from './pipe/pipeGeometry';
import { findWelderByStamp, normalizeStampString } from './weldersDirectory';

export const ELEMENT_COMBINATION_OPTIONS: Array<{
  value: ElementCombination;
  label: string;
}> = [
  { value: 'Труба+Труба', label: 'Труба + Труба' },
  { value: 'Труба+СДТ', label: 'Труба + СДТ' },
  { value: 'СДТ+СДТ', label: 'СДТ + СДТ' },
  { value: 'Труба+ЗРА', label: 'Труба + ЗРА' },
  { value: 'СДТ+ЗРА', label: 'СДТ + ЗРА' },
];

export const TECH_CARD_APPROVAL_STATUS_OPTIONS: TechCardApprovalStatus[] = [
  'Черновик',
  'На согласовании',
  'Утверждена',
  'Архив',
];

export const TECH_CARD_DOC_TYPE_LABELS: Record<TechCardDocumentType, string> = {
  TECH_CARD_SCAN: 'Скан ТК',
  APPROVAL_SHEET: 'Лист согласования',
  APPENDIX: 'Приложение',
  OTHER: 'Прочее',
};

export const MAX_TECH_CARD_SCAN_MB = 25;
export const MAX_TECH_CARD_SCAN_BYTES = MAX_TECH_CARD_SCAN_MB * 1024 * 1024;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isTechCardPersistedUuid(id: string | undefined | null): boolean {
  return Boolean(id && UUID_RE.test(id.trim()));
}

const ALLOWED_SCAN_EXTS = ['.pdf', '.jpg', '.jpeg', '.png', '.webp'];

export function validateTechCardScanFileClient(file: File): string | null {
  if (!file || file.size === 0) {
    return 'Выбран пустой файл.';
  }
  if (file.size > MAX_TECH_CARD_SCAN_BYTES) {
    return `Размер файла превышает лимит ${MAX_TECH_CARD_SCAN_MB} МБ.`;
  }
  const lower = file.name.toLowerCase();
  const hasAllowedExt = ALLOWED_SCAN_EXTS.some((ext) => lower.endsWith(ext));
  const allowedMimes = new Set([
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
  ]);
  if (!hasAllowedExt && !allowedMimes.has(file.type)) {
    return 'Поддерживаются только файлы PDF, JPG, PNG и WebP.';
  }
  return null;
}

export interface TechCardAdvisoryWarning {
  id: string;
  code:
    | 'approval_status'
    | 'element_combination'
    | 'wall_thickness'
    | 'preheat_corridor'
    | 'extreme_cold'
    | 'opo_naks'
    | 'min_welders';
  title: string;
  message: string;
}

export interface TechCardRegimeReminder {
  id: string;
  label: string;
  value: string;
  emphasis?: 'normal' | 'warning';
}

export interface TechCardComplianceSummary {
  techCard: TechCardItem | null;
  warnings: TechCardAdvisoryWarning[];
  reminders: TechCardRegimeReminder[];
  isExtremeColdTriggered: boolean;
}

function parseTempNumber(raw: string | number | undefined | null): number | null {
  if (raw === undefined || raw === null) return null;
  const cleaned = String(raw).trim().replace(',', '.');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isNaN(n) ? null : n;
}

function formatOpoScopeList(groups: NaksOpoGroupScope[]): string {
  return groups
    .filter((g) => g.group)
    .map((g) =>
      g.points && g.points.length > 0 ? `${g.group} п. ${g.points.join(', ')}` : g.group
    )
    .join('; ');
}

function welderHasRequiredOpo(
  welder: WelderProfile,
  requiredGroups: NaksOpoGroupScope[],
  weldingType: string
): boolean {
  const certs = welder.naksCerts || [];
  if (certs.length === 0) return false;
  const matchingCerts = certs.filter(
    (c) =>
      !weldingType ||
      c.weldingType === weldingType ||
      (weldingType === 'РАД+РД' && (c.weldingType === 'РАД' || c.weldingType === 'РД'))
  );
  const pool = matchingCerts.length > 0 ? matchingCerts : certs;

  return requiredGroups.every((req) => {
    const reqGroup = req.group.trim().toUpperCase();
    const reqPoints = (req.points || []).map((p) => p.trim()).filter(Boolean);
    return pool.some((cert) => {
      const certOpo = cert.opoGroups || [];
      return certOpo.some((cg) => {
        if ((cg.group || '').trim().toUpperCase() !== reqGroup) return false;
        if (reqPoints.length === 0) return true;
        const cgPoints = (cg.points || []).map((p) => p.trim());
        return reqPoints.every((rp) => cgPoints.includes(rp));
      });
    });
  });
}

/**
 * Подсчитывает фактическое количество уникальных сварщиков на стыке
 * с учётом личных клейм и раскрытия состава бригадных клейм (без двойного счёта).
 */
export function countActualJointWelders(
  joint: Pick<WeldJoint, 'welderStamp' | 'welderStampsList' | 'brigadeStamp'>,
  welders: WelderProfile[] = []
): { count: number; stamps: string[] } {
  const rawTokens: string[] = [];
  if (Array.isArray(joint.welderStampsList)) {
    rawTokens.push(...joint.welderStampsList);
  }
  if (joint.welderStamp) {
    rawTokens.push(...joint.welderStamp.split(/[,;/\s]+/));
  }
  if (joint.brigadeStamp) {
    rawTokens.push(...joint.brigadeStamp.split(/[,;/\s]+/));
  }

  const distinctNormToDisplay = new Map<string, string>();
  const addStamp = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    const norm = normalizeStampString(clean);
    if (norm && !distinctNormToDisplay.has(norm)) {
      distinctNormToDisplay.set(norm, clean);
    }
  };

  for (const token of rawTokens) {
    const clean = (token || '').trim();
    if (!clean) continue;
    const matched = welders.length > 0 ? findWelderByStamp(welders, clean, true) : undefined;
    if (matched?.isBrigade && Array.isArray(matched.brigadeMembers) && matched.brigadeMembers.length > 0) {
      for (const member of matched.brigadeMembers) {
        addStamp(member);
      }
    } else {
      addStamp(clean);
    }
  }

  const stamps = Array.from(distinctNormToDisplay.values());
  return { count: stamps.length, stamps };
}

/**
 * Рассчитывает неблокирующие предупреждения и технологические подсказки
 * по выбранной технологической карте для Паспорта стыка и Лайнлиста.
 */
export function evaluateJointTechCardCompliance(params: {
  joint: Pick<
    WeldJoint,
    | 'techCardNumber'
    | 'weldingType'
    | 'jointKind'
    | 'diameterMm'
    | 'wallThickness'
    | 'elem1Name'
    | 'elem2Name'
    | 'elem1WallThickness'
    | 'elem2WallThickness'
    | 'ambientTemp'
    | 'preheatTemp'
    | 'weldingDate'
    | 'welderStamp'
    | 'welderStampsList'
  > & { brigadeStamp?: string };
  techCard?: TechCardItem;
  welders?: WelderProfile[];
}): TechCardComplianceSummary {
  const { joint, techCard, welders = [] } = params;
  if (!techCard) {
    return {
      techCard: null,
      warnings: [],
      reminders: [],
      isExtremeColdTriggered: false,
    };
  }

  const warnings: TechCardAdvisoryWarning[] = [];
  const reminders: TechCardRegimeReminder[] = [];
  let isExtremeColdTriggered = false;

  // 1. Статус утверждения ТК
  if (techCard.approvalStatus && techCard.approvalStatus !== 'Утверждена') {
    warnings.push({
      id: 'tc-approval-status',
      code: 'approval_status',
      title: `ТК имеет статус «${techCard.approvalStatus}»`,
      message: `Технологическая карта ${techCard.number} не находится в статусе «Утверждена».`,
    });
  }

  // 2. Сочетание элементов
  if (joint.elem1Name?.trim() && joint.elem2Name?.trim()) {
    const actualComb = classifyJointElements(
      undefined,
      joint.elem1Name,
      undefined,
      joint.elem2Name
    );
    const allowedCombs = getTechCardElementCombinations(techCard);
    if (!allowedCombs.includes(actualComb)) {
      warnings.push({
        id: 'tc-element-comb',
        code: 'element_combination',
        title: 'Несовпадение сочетания элементов',
        message: `Стык относится к типу «${actualComb}», а ${techCard.number} охватывает: ${allowedCombs.join(', ')}.`,
      });
    }
  }

  // 3. Проверка толщин стенок обеих сторон S1 / S2 и Sn max (разностенность)
  const s1 = Number(joint.elem1WallThickness ?? joint.wallThickness) || 0;
  const s2 = Number(joint.elem2WallThickness ?? joint.wallThickness) || 0;
  if (s1 > 0 || s2 > 0) {
    const hasPerElemWalls =
      techCard.elem1MinWallThicknessMm != null ||
      techCard.elem1MaxWallThicknessMm != null ||
      techCard.elem2MinWallThicknessMm != null ||
      techCard.elem2MaxWallThicknessMm != null;

    if (hasPerElemWalls) {
      const e1Min = techCard.elem1MinWallThicknessMm ?? techCard.minWallThicknessMm ?? 0;
      const e1Max = techCard.elem1MaxWallThicknessMm ?? techCard.maxWallThicknessMm ?? 999;
      const e2Min = techCard.elem2MinWallThicknessMm ?? techCard.minWallThicknessMm ?? 0;
      const e2Max =
        techCard.elem2MaxWallThicknessMm ??
        techCard.maxJoinedWallThicknessMm ??
        techCard.maxWallThicknessMm ??
        999;
      const fitsDirect =
        (s1 <= 0 || (s1 >= e1Min && s1 <= e1Max)) &&
        (s2 <= 0 || (s2 >= e2Min && s2 <= e2Max));
      const fitsSwapped =
        (s1 <= 0 || (s1 >= e2Min && s1 <= e2Max)) &&
        (s2 <= 0 || (s2 >= e1Min && s2 <= e1Max));
      if (!fitsDirect && !fitsSwapped) {
        warnings.push({
          id: 'tc-wall-asymmetric',
          code: 'wall_thickness',
          title: 'Толщины стенок выходят за диапазон ТК',
          message: `Фактические толщины S1=${s1} мм / S2=${s2} мм выходят за область ${techCard.number}: Эл.1 ${e1Min}–${e1Max} мм, Эл.2 ${e2Min}–${e2Max} мм.`,
        });
      }
    } else {
      const sMin = techCard.minWallThicknessMm ?? 0;
      const sMax = techCard.maxWallThicknessMm ?? 999;
      const snMax =
        techCard.maxJoinedWallThicknessMm !== null &&
        techCard.maxJoinedWallThicknessMm !== undefined
          ? Math.max(sMax, techCard.maxJoinedWallThicknessMm)
          : sMax;
      const minSide = s1 > 0 && s2 > 0 ? Math.min(s1, s2) : Math.max(s1, s2);
      const maxSide = Math.max(s1, s2);

      if (minSide < sMin || minSide > sMax || maxSide > snMax) {
        const rangeText =
          techCard.maxJoinedWallThicknessMm && techCard.maxJoinedWallThicknessMm > sMax
            ? `${sMin}–${sMax} мм, Sn макс ≤ ${techCard.maxJoinedWallThicknessMm} мм`
            : `${sMin}–${sMax} мм`;
        warnings.push({
          id: 'tc-wall-asymmetric',
          code: 'wall_thickness',
          title: 'Толщины стенок выходят за диапазон ТК',
          message: `Фактические толщины S1=${s1} мм / S2=${s2} мм выходят за область ${techCard.number}: ${rangeText}.`,
        });
      }
    }
  }

  // 4. Коридор температуры подогрева (только если дата сварки или температура подогрева заданы)
  if (joint.weldingDate || (joint.preheatTemp && String(joint.preheatTemp).trim())) {
    const preheatCheck = validatePreheatTemperature(
      joint.preheatTemp,
      joint.ambientTemp,
      techCard
    );
    if (!preheatCheck.isValid) {
      warnings.push({
        id: 'tc-preheat-corridor',
        code: 'preheat_corridor',
        title: preheatCheck.isOverheated
          ? 'Превышен верхний предел подогрева'
          : 'Режим подогрева не соответствует ТК',
        message: preheatCheck.message,
      });
    }
  }

  // 5. Зимний / экстремально холодный режим по T возд.
  const tw = techCard.thermalWeatherRegime;
  const ambientC = parseTempNumber(joint.ambientTemp);
  if (
    tw &&
    tw.extremeColdThresholdC !== null &&
    tw.extremeColdThresholdC !== undefined &&
    ambientC !== null &&
    ambientC <= tw.extremeColdThresholdC
  ) {
    isExtremeColdTriggered = true;
    const coldDetails = tw.extremeColdNotes?.trim()
      ? ` ${tw.extremeColdNotes.trim()}`
      : ' Требуются утеплённая палатка, морозостойкое оборудование и обязательный подогрев перед облицовочным слоем.';
    warnings.push({
      id: 'tc-extreme-cold',
      code: 'extreme_cold',
      title: `Зимний режим сварки ≤ ${tw.extremeColdThresholdC} °C`,
      message: `T возд. ${ambientC} °C ниже порога ${tw.extremeColdThresholdC} °C по ${techCard.number}.${coldDetails}`,
    });
  }

  // 6. Проверка требуемых пунктов ОПО НАКС по ТК
  const reqOpo = (techCard.requiredOpoGroups || []).filter((g) => g.group && g.group.trim());
  if (reqOpo.length > 0 && welders.length > 0) {
    const rawStamps = [
      ...(Array.isArray(joint.welderStampsList) ? joint.welderStampsList : []),
      ...(joint.welderStamp ? joint.welderStamp.split(/[,;/\s]+/) : []),
    ]
      .map((s) => s.trim())
      .filter(Boolean);
    const uniqueStamps = Array.from(new Set(rawStamps));
    const missingOpoWelders: string[] = [];

    for (const st of uniqueStamps) {
      const profile = findWelderByStamp(welders, st, false);
      if (profile && !welderHasRequiredOpo(profile, reqOpo, joint.weldingType || techCard.weldingType)) {
        missingOpoWelders.push(`${profile.stamp} · ${profile.fullName}`);
      }
    }

    if (missingOpoWelders.length > 0) {
      warnings.push({
        id: 'tc-opo-naks',
        code: 'opo_naks',
        title: 'Не подтверждены пункты ОПО НАКС по ТК',
        message: `${techCard.number} требует ${formatOpoScopeList(reqOpo)}. Проверьте удостоверение НАКС: ${missingOpoWelders.join('; ')}.`,
      });
    }
  }

  // 6.1. Проверка минимального количества сварщиков на стык по ТК
  if (techCard.minWeldersCount != null && techCard.minWeldersCount >= 1) {
    const actualWelders = countActualJointWelders(joint, welders);
    const hasWeldingStarted = Boolean(
      (joint.weldingDate && String(joint.weldingDate).trim()) || actualWelders.count > 0
    );
    if (hasWeldingStarted && actualWelders.count < techCard.minWeldersCount) {
      warnings.push({
        id: 'tc-min-welders',
        code: 'min_welders',
        title: 'Недостаточно сварщиков на стык',
        message: `По ${techCard.number} требуется не менее ${techCard.minWeldersCount} сварщиков, указано: ${actualWelders.count}.`,
      });
    }
  }

  // 7. Справочные памятки и режимы для Паспорта стыка
  if (techCard.isSpecialProcess) {
    reminders.push({
      id: 'rem-special',
      label: 'Категория',
      value: 'Особо ответственный процесс',
      emphasis: 'warning',
    });
  }

  const ip = techCard.interruptionPolicy;
  if (ip) {
    if (ip.mode === 'continuous_only') {
      reminders.push({
        id: 'rem-interruption',
        label: 'Непрерывность',
        value: ip.notes?.trim() || 'Запрет перерыва сварки до полного заполнения стыка',
        emphasis: 'warning',
      });
    } else {
      const parts: string[] = [];
      if (ip.minFillFraction) parts.push(`заполнено ≥ ${ip.minFillFraction}`);
      if (ip.maxPauseHours) parts.push(`до ${ip.maxPauseHours} ч`);
      if (ip.requireInsulationDuringPause) parts.push('укрытие термопоясом');
      if (ip.requireReheatBeforeResume) parts.push('подогрев перед продолжением');
      if (parts.length > 0) {
        reminders.push({
          id: 'rem-interruption',
          label: 'Перерыв сварки',
          value: `Допустим: ${parts.join(', ')}`,
          emphasis: 'normal',
        });
      }
    }
  }

  if (tw) {
    if (
      (tw.interpassMinTempC !== null && tw.interpassMinTempC !== undefined) ||
      (tw.interpassMaxTempC !== null && tw.interpassMaxTempC !== undefined)
    ) {
      const minText =
        tw.interpassMinTempC !== null && tw.interpassMinTempC !== undefined
          ? `+${tw.interpassMinTempC}`
          : '—';
      const maxText =
        tw.interpassMaxTempC !== null && tw.interpassMaxTempC !== undefined
          ? `+${tw.interpassMaxTempC}`
          : '—';
      reminders.push({
        id: 'rem-interpass',
        label: 'Межслойная T',
        value: `${minText}…${maxText} °C`,
        emphasis: 'normal',
      });
    }

    const weatherParts: string[] = [];
    if (tw.windShelterThresholdMs !== null && tw.windShelterThresholdMs !== undefined) {
      weatherParts.push(`ветер > ${tw.windShelterThresholdMs} м/с`);
    }
    if (tw.shelterOnPrecipitation) {
      weatherParts.push('осадки');
    }
    if (weatherParts.length > 0) {
      reminders.push({
        id: 'rem-weather',
        label: 'Укрытие / палатка',
        value: `Обязательно при: ${weatherParts.join(', ')}`,
        emphasis: 'normal',
      });
    }

    if (tw.insulationBeltRequired) {
      const coolText =
        tw.insulationCoolToAmbientDeltaC !== null &&
        tw.insulationCoolToAmbientDeltaC !== undefined
          ? `до T возд. + ${tw.insulationCoolToAmbientDeltaC} °C`
          : 'до полного остывания';
      reminders.push({
        id: 'rem-insulation',
        label: 'Охлаждение',
        value: `Теплоизолирующий пояс ${coolText}`,
        emphasis: 'normal',
      });
    }
  }

  if (techCard.steelStrengthClass || techCard.maxCarbonEquivalent) {
    const steelParts: string[] = [];
    if (techCard.steelStrengthClass) steelParts.push(techCard.steelStrengthClass);
    if (techCard.maxCarbonEquivalent) steelParts.push(`Cэкв ≤ ${techCard.maxCarbonEquivalent}%`);
    reminders.push({
      id: 'rem-steel',
      label: 'Стали',
      value: steelParts.join(' · '),
      emphasis: 'normal',
    });
  }

  if (reqOpo.length > 0 || techCard.requiredSupervisorLevel) {
    const qualParts: string[] = [];
    if (reqOpo.length > 0) qualParts.push(`ОПО: ${formatOpoScopeList(reqOpo)}`);
    if (techCard.requiredSupervisorLevel) qualParts.push(`ИТР: ${techCard.requiredSupervisorLevel}`);
    reminders.push({
      id: 'rem-qual',
      label: 'Аттестация',
      value: qualParts.join(' · '),
      emphasis: 'normal',
    });
  }

  if (techCard.minWeldersCount != null && techCard.minWeldersCount >= 1) {
    reminders.push({
      id: 'rem-min-welders',
      label: 'Мин. сварщиков',
      value: `≥ ${techCard.minWeldersCount} чел.`,
      emphasis: 'normal',
    });
  }

  const layerParts: string[] = [];
  if (techCard.rootPassMaterials?.trim() || techCard.rootPassElectrodeDiameterMm != null) {
    const diam =
      techCard.rootPassElectrodeDiameterMm != null
        ? ` Ø${techCard.rootPassElectrodeDiameterMm} мм`
        : '';
    layerParts.push(`Корень: ${techCard.rootPassMaterials?.trim() || '—'}${diam}`);
  }
  if (techCard.fillPassMaterials?.trim() || techCard.fillPassElectrodeDiameterMm != null) {
    const diam =
      techCard.fillPassElectrodeDiameterMm != null
        ? ` Ø${techCard.fillPassElectrodeDiameterMm} мм`
        : '';
    layerParts.push(`Заполнение: ${techCard.fillPassMaterials?.trim() || '—'}${diam}`);
  }
  if (techCard.capPassMaterials?.trim() || techCard.capPassElectrodeDiameterMm != null) {
    const diam =
      techCard.capPassElectrodeDiameterMm != null
        ? ` Ø${techCard.capPassElectrodeDiameterMm} мм`
        : '';
    layerParts.push(`Облицовка: ${techCard.capPassMaterials?.trim() || '—'}${diam}`);
  }
  if (layerParts.length > 0) {
    reminders.push({
      id: 'rem-layer-materials',
      label: 'Материалы по слоям',
      value: layerParts.join(' · '),
      emphasis: 'normal',
    });
  }

  if (
    techCard.minElectrodeDiameterMm != null ||
    techCard.maxElectrodeDiameterMm != null
  ) {
    const minEl = techCard.minElectrodeDiameterMm;
    const maxEl = techCard.maxElectrodeDiameterMm;
    const elText =
      minEl != null && maxEl != null
        ? `Ø ${minEl}–${maxEl} мм`
        : minEl != null
          ? `от Ø ${minEl} мм`
          : `до Ø ${maxEl} мм`;
    reminders.push({
      id: 'rem-electrode-diameter',
      label: 'Электроды',
      value: elText,
      emphasis: 'normal',
    });
  }

  return {
    techCard,
    warnings,
    reminders,
    isExtremeColdTriggered,
  };
}
