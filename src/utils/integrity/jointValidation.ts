import {
  LRVItem,
  ProjectLineItem,
  TechCardItem,
  WelderProfile,
  WeldingMaterialCertificate,
  WeldJoint,
} from '../../types/welding';
import { validateJointMaterialIncomingControl } from '../jointMaterialValidator';
import {
  buildUniqueLineId,
  checkWorkConfirmationStatus,
  detectLrvElementType,
  formatDateDDMMYY,
  isSecondRepairForbidden,
  normalizeDateToISO,
  normalizeStampString,
  parseDecimalNumber,
  requiresGazpromAttestation,
  selectBestWelderNaksCert,
  validateWelderAdmissionSheetScope,
  validateWelderNaksAttestation,
} from '../weldingLogic';
import { evaluateJointTechCardCompliance } from '../techCardCompliance';
import {
  JointValidationSummary,
  sanitizeAndParseDateISO,
  sanitizeCleanString,
  ValidationIssue,
} from './jointSanitizer';
import {
  computeBasePipeSpoolUsage,
  getLrvAcceptedMeters,
  parseSpoolFactoryNumber,
  resolveEffectivePipeLengthLimitM,
} from '../pipe/pipeSpool';
import {
  findMatchingTechCard,
  getJointTechCardMatchParams,
} from '../pipe/weldingNorms';

export function getMaxWeldEndsForElement(elementName: string): number {
  const cat = detectLrvElementType(elementName);
  switch (cat) {
    case 'Фланец':
    case 'Заглушка':
      return 1;
    case 'Тройник':
      return 3;
    case 'Отвод':
    case 'Переход':
    case 'ЗРА':
    case 'Кран':
    case 'Труба':
    default:
      return 2;
  }
}

/**
 * Определяет класс стали (углеродистая/низколегированная vs коррозионностойкая/нержавеющая)
 */
function getSteelClass(grade: string): 'carbon_low_alloy' | 'stainless' | 'other' {
  const s = (grade || '').toUpperCase().trim();
  if (
    s.includes('Х18') ||
    s.includes('Х17') ||
    s.includes('12Х18Н10Т') ||
    s.includes('08Х18Н10Т') ||
    s.includes('10Х17Н13М2Т') ||
    s.includes('AISI')
  ) {
    return 'stainless';
  }
  if (
    s.includes('09Г2С') ||
    s.includes('20') ||
    s.includes('17Г1С') ||
    s.includes('10Г2ФБЮ') ||
    s.includes('13ХФА') ||
    s.includes('СТ3')
  ) {
    return 'carbon_low_alloy';
  }
  return 'other';
}

/**
 * Полный комплекс проверок паспорта стыка по 5 блокам:
 * - Блок 1: Хронология дат, НАКС, входной контроль СМ, запрет будущих дат
 * - Блок 2: Технология (диапазон Ø и S по ТК, допуск сварщика к методу, разнородные стали, разнотолщинность, остатки по спецификации ЛРВ, длины фасонных деталей)
 * - Блок 3: Логика ВИК, НК, ремонта и проектного % контроля по лайнлисту
 * - Блок 4: Ссылочная целостность и уникальность заводских номеров деталей (количество торцов)
 * - Блок 5: Экстремальные границы значений (D, S < D/2, длина, температуры)
 */
export function validateWeldJointComprehensive(params: {
  joint: WeldJoint;
  allJoints: WeldJoint[];
  projectLineList: ProjectLineItem[];
  lrvCatalog: LRVItem[];
  welders: WelderProfile[];
  techCards: TechCardItem[];
  weldingMaterials: WeldingMaterialCertificate[];
  maxAllowedYear?: number;
}): JointValidationSummary {
  const {
    joint,
    allJoints,
    projectLineList,
    lrvCatalog,
    welders,
    techCards,
    weldingMaterials,
    maxAllowedYear = 2027,
  } = params;

  const issues: ValidationIssue[] = [];

  const elem1Diam = joint.elem1DiameterMm ?? joint.diameterMm;
  const elem2Diam = joint.elem2DiameterMm ?? joint.diameterMm;
  const elem1Wall = joint.elem1WallThickness ?? joint.wallThickness;
  const elem2Wall = joint.elem2WallThickness ?? joint.wallThickness;

  // =========================================================================
  // БЛОК 5: ОГРАНИЧЕНИЕ ЭКСТРЕМАЛЬНЫХ ЗНАЧЕНИЙ (BOUNDARY CHECKS)
  // =========================================================================
  if (!joint.diameterMm || joint.diameterMm < 10 || joint.diameterMm > 2520) {
    issues.push({
      id: 'bnd-diam-range',
      category: 'boundary',
      severity: 'error',
      field: 'diameterMm',
      title: 'Недопустимый диаметр стыка',
      message: `Диаметр стыка (${joint.diameterMm} мм) выходит за допустимые пределы (10…2520 мм).`,
    });
  }

  if (
    !joint.wallThickness ||
    joint.wallThickness < 1.0 ||
    joint.wallThickness > 150.0
  ) {
    issues.push({
      id: 'bnd-wall-range',
      category: 'boundary',
      severity: 'error',
      field: 'wallThickness',
      title: 'Недопустимая толщина стенки',
      message: `Толщина стенки (${joint.wallThickness} мм) должна быть в диапазоне от 1.0 до 150.0 мм.`,
    });
  } else if (joint.wallThickness >= joint.diameterMm / 2) {
    issues.push({
      id: 'bnd-wall-vs-diam',
      category: 'boundary',
      severity: 'error',
      field: 'wallThickness',
      title: 'Физически невозможная геометрия трубы',
      message: `Толщина стенки (${joint.wallThickness} мм) не может быть больше или равна половине наружного диаметра (${joint.diameterMm / 2} мм).`,
    });
  }

  // Проверка длин элементов 1 и 2
  const len1Num = parseDecimalNumber(joint.elem1Length);
  if (joint.elem1Length && String(joint.elem1Length).trim() !== '') {
    if (len1Num === undefined || len1Num <= 0 || len1Num > 36.0) {
      issues.push({
        id: 'bnd-len1',
        category: 'boundary',
        severity: 'error',
        field: 'elem1Length',
        title: 'Некорректная длина Элемента 1',
        message: `Длина Элемента 1 («${joint.elem1Length}» м) должна быть числом от 0.01 до 36.0 м.`,
      });
    }
  }

  const len2Num = parseDecimalNumber(joint.elem2Length);
  if (joint.elem2Length && String(joint.elem2Length).trim() !== '') {
    if (len2Num === undefined || len2Num <= 0 || len2Num > 36.0) {
      issues.push({
        id: 'bnd-len2',
        category: 'boundary',
        severity: 'error',
        field: 'elem2Length',
        title: 'Некорректная длина Элемента 2',
        message: `Длина Элемента 2 («${joint.elem2Length}» м) должна быть числом от 0.01 до 36.0 м.`,
      });
    }
  }

  // Проверка температуры воздуха и подогрева
  const ambNum = parseDecimalNumber(joint.ambientTemp);
  if (
    joint.ambientTemp &&
    ambNum !== undefined &&
    (ambNum < -65 || ambNum > 60)
  ) {
    issues.push({
      id: 'bnd-amb-temp',
      category: 'boundary',
      severity: 'error',
      field: 'ambientTemp',
      title: 'Экстремальная температура воздуха',
      message: `Температура окружающего воздуха (${ambNum} °C) выходит за пределы климатических норм (-65…+60 °C).`,
    });
  }

  const preheatNum = parseDecimalNumber(joint.preheatTemp);
  if (
    joint.preheatTemp &&
    String(joint.preheatTemp).trim() !== '' &&
    String(joint.preheatTemp).toLowerCase() !== 'н/п'
  ) {
    if (preheatNum === undefined || preheatNum < 0 || preheatNum > 450) {
      issues.push({
        id: 'bnd-preheat-temp',
        category: 'boundary',
        severity: 'error',
        field: 'preheatTemp',
        title: 'Недопустимая температура подогрева',
        message: `Температура подогрева («${joint.preheatTemp}» °C) должна находиться в пределах от 0 до +450 °C.`,
      });
    }
  }

  // =========================================================================
  // БЛОК 1: ХРОНОЛОГИЯ ДАТ, УДОСТОВЕРЕНИЯ НАКС И ВХОДНОЙ КОНТРОЛЬ СМ
  // =========================================================================
  const weldDateInfo = sanitizeAndParseDateISO(joint.weldingDate);
  const vikDateInfo = sanitizeAndParseDateISO(joint.vikDate);
  const ndtDateInfo = sanitizeAndParseDateISO(joint.ndtDate);
  const dupDateInfo = sanitizeAndParseDateISO(joint.dupNdtDate);

  if (!weldDateInfo.isValid && weldDateInfo.errorMessage) {
    issues.push({
      id: 'chr-invalid-weld-date',
      category: 'chronology',
      severity: 'error',
      field: 'weldingDate',
      title: 'Ошибка в дате сварки',
      message: weldDateInfo.errorMessage,
    });
  }
  if (!vikDateInfo.isValid && vikDateInfo.errorMessage) {
    issues.push({
      id: 'chr-invalid-vik-date',
      category: 'chronology',
      severity: 'error',
      field: 'vikDate',
      title: 'Ошибка в дате ВИК',
      message: vikDateInfo.errorMessage,
    });
  }
  if (!ndtDateInfo.isValid && ndtDateInfo.errorMessage) {
    issues.push({
      id: 'chr-invalid-ndt-date',
      category: 'chronology',
      severity: 'error',
      field: 'ndtDate',
      title: 'Ошибка в дате НК',
      message: ndtDateInfo.errorMessage,
    });
  }

  const wIso = weldDateInfo.isoDate;
  const vIso = vikDateInfo.isoDate;
  const nIso = ndtDateInfo.isoDate;
  const dIso = dupDateInfo.isoDate;

  // Запрет дат из далекого будущего
  for (const [label, iso] of [
    ['Дата сварки', wIso],
    ['Дата ВИК', vIso],
    ['Дата НК', nIso],
    ['Дата дублирующего НК', dIso],
  ]) {
    if (iso && parseInt(iso.slice(0, 4), 10) > maxAllowedYear) {
      issues.push({
        id: `chr-future-${label}`,
        category: 'chronology',
        severity: 'warning',
        title: 'Подозрительная дата из будущего',
        message: `${label} (${formatDateDDMMYY(iso)}) превышает допустимый горизонт планирования (${maxAllowedYear} г.). Проверьте на опечатку.`,
      });
    }
  }

  // Последовательность: Сварка <= ВИК <= НК <= Дублирующий НК
  if (wIso && vIso && joint.vikResult !== 'Не проводился' && vIso < wIso) {
    issues.push({
      id: 'chr-vik-before-weld',
      category: 'chronology',
      severity: 'warning',
      field: 'vikDate',
      title: 'Нарушение хронологии: ВИК раньше сварки',
      message: `Дата ВИК (${formatDateDDMMYY(vIso)}) не может быть раньше даты сварки стыка (${formatDateDDMMYY(wIso)}).`,
    });
  }

  if (
    vIso &&
    nIso &&
    joint.ndtType !== 'Не требуется' &&
    joint.ndtResult !== 'Не проводился' &&
    nIso < vIso
  ) {
    issues.push({
      id: 'chr-ndt-before-vik',
      category: 'chronology',
      severity: 'warning',
      field: 'ndtDate',
      title: 'Нарушение хронологии: НК раньше ВИК',
      message: `Дата проведения НК (${formatDateDDMMYY(nIso)}) раньше даты визуально-измерительного контроля ВИК (${formatDateDDMMYY(vIso)}).`,
    });
  } else if (
    wIso &&
    nIso &&
    joint.ndtType !== 'Не требуется' &&
    joint.ndtResult !== 'Не проводился' &&
    nIso < wIso
  ) {
    issues.push({
      id: 'chr-ndt-before-weld',
      category: 'chronology',
      severity: 'warning',
      field: 'ndtDate',
      title: 'Нарушение хронологии: НК раньше сварки',
      message: `Дата проведения НК (${formatDateDDMMYY(nIso)}) раньше даты сварки (${formatDateDDMMYY(wIso)}).`,
    });
  }

  if (
    nIso &&
    dIso &&
    joint.dupNdtType !== 'Не требуется' &&
    joint.dupNdtResult !== 'Не проводился' &&
    dIso < nIso
  ) {
    issues.push({
      id: 'chr-dup-before-ndt',
      category: 'chronology',
      severity: 'warning',
      field: 'dupNdtDate',
      title: 'Нарушение хронологии: Дублирующий НК раньше первичного НК',
      message: `Дата дублирующего контроля (${formatDateDDMMYY(dIso)}) не может быть раньше первичного контроля (${formatDateDDMMYY(nIso)}).`,
    });
  }

  // Проверка удостоверений НАКС и допускных листов сварщиков на дату сварки
  const activeStamps =
    joint.welderStampsList && joint.welderStampsList.length > 0
      ? joint.welderStampsList
      : joint.welderStamp
      ? joint.welderStamp
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

  const matchedLineForNaks = projectLineList.find(
    (l) =>
      (joint.uniqueLineId && l.uniqueLineId === joint.uniqueLineId) ||
      (joint.lineNumber && l.lineNumber === joint.lineNumber)
  );
  const selectedTcForNaks = techCards.find((tc) => tc.number === joint.techCardNumber);
  const effectiveNtdForNaks = selectedTcForNaks?.ntd || matchedLineForNaks?.weldingNtd || '';
  const matchedMaterialForNaks = weldingMaterials.find(
    (m) => m.brandAndDiameter === joint.weldingMaterials
  );
  const effectiveJointKindForNaks = joint.jointKind || selectedTcForNaks?.jointKind;

  for (const stamp of activeStamps) {
    const welder = welders.find(
      (w) => normalizeStampString(w.stamp) === normalizeStampString(stamp)
    );
    if (!welder) continue;

    const specificCert = selectBestWelderNaksCert(welder, joint.weldingType, {
      ntd: effectiveNtdForNaks,
      steelGroup: selectedTcForNaks?.steelGroup,
      elem1Material: joint.elem1Material,
      elem2Material: joint.elem2Material,
      diameterMm: Number(joint.diameterMm) || 0,
      wallThickness: Number(joint.wallThickness) || 0,
      weldingDate: wIso || undefined,
      jointKind: effectiveJointKindForNaks,
      electrodeCoatingType: matchedMaterialForNaks?.electrodeCoatingType,
    });
    const activeCertNum = specificCert?.certNumber || welder.certNumber;
    const activeExpDate = specificCert?.expiryDate || welder.certExpiryDate;
    const activeIssDate = specificCert?.issueDate || welder.certIssueDate;
    const activeAdmDate = specificCert?.admissionSheetDate || welder.admissionSheetDate;
    const activeAdmNum = specificCert?.admissionSheetNumber || welder.admissionSheetNumber;
    const activeConfDate =
      specificCert?.lastWorkConfirmationDate || welder.lastWorkConfirmationDate;

    if (wIso && activeExpDate) {
      const expIso = normalizeDateToISO(activeExpDate);
      if (expIso && wIso > expIso) {
        issues.push({
          id: `chr-naks-expired-${stamp}`,
          category: 'chronology',
          severity: 'error',
          field: 'welderStamp',
          title: `Истек срок удостоверения НАКС (${welder.stamp})`,
          message: `На дату сварки (${formatDateDDMMYY(wIso)}) срок действия удостоверения НАКС № ${activeCertNum} у сварщика ${welder.fullName} истек (${formatDateDDMMYY(expIso)}).`,
        });
      }
    }

    if (wIso && activeIssDate) {
      const issIso = normalizeDateToISO(activeIssDate);
      if (issIso && wIso < issIso) {
        issues.push({
          id: `chr-naks-not-issued-${stamp}`,
          category: 'chronology',
          severity: 'error',
          field: 'welderStamp',
          title: `Дата сварки раньше выдачи НАКС (${welder.stamp})`,
          message: `Дата сварки (${formatDateDDMMYY(wIso)}) раньше даты выдачи удостоверения НАКС № ${activeCertNum} (${formatDateDDMMYY(issIso)}).`,
        });
      }
    }

    const admSheetCheck = validateWelderAdmissionSheetScope(welder, {
      weldingType: joint.weldingType,
      weldingDate: wIso || undefined,
      objectName: joint.objectName,
      diameterMm: Number(joint.diameterMm) || 0,
      wallThickness: Number(joint.wallThickness) || 0,
      elem1WallThickness: elem1Wall,
      elem2WallThickness: elem2Wall,
      steelGroup: selectedTcForNaks?.steelGroup,
      elem1Material: joint.elem1Material,
      elem2Material: joint.elem2Material,
      elem1Name: joint.elem1Name,
      elem2Name: joint.elem2Name,
      jointKind: effectiveJointKindForNaks,
      weldingPosition: joint.weldingPosition,
      electrodeCoatingType: matchedMaterialForNaks?.electrodeCoatingType,
    });

    if (admSheetCheck.hasStructuredSheets) {
      for (const err of admSheetCheck.errors) {
        issues.push({
          id: `chr-admission-sheet-${err.code}-${stamp}`,
          category: 'chronology',
          severity: 'error',
          field: err.field,
          title: err.title,
          message: err.message,
        });
      }
      for (const warn of admSheetCheck.warnings) {
        issues.push({
          id: `tech-adm-${warn.code}-${stamp}`,
          category: 'tech',
          severity: 'warning',
          field: warn.field,
          title: warn.title,
          message: warn.message,
        });
      }
    } else if (wIso && activeAdmDate) {
      const admIso = normalizeDateToISO(activeAdmDate);
      if (admIso && wIso < admIso) {
        issues.push({
          id: `chr-admission-sheet-${stamp}`,
          category: 'chronology',
          severity: 'error',
          field: 'welderStamp',
          title: `Сварка раньше даты допускного листа (${welder.stamp})`,
          message: `Дата сварки (${formatDateDDMMYY(wIso)}) раньше оформления допускного листа № ${activeAdmNum || 'б/н'} от ${formatDateDDMMYY(admIso)}.`,
        });
      }
    }

    if (wIso && activeConfDate) {
      const confStatus = checkWorkConfirmationStatus(activeConfDate, activeIssDate, wIso);
      if (confStatus.status === 'expired') {
        issues.push({
          id: `chr-naks-work-conf-${stamp}`,
          category: 'chronology',
          severity: 'warning',
          field: 'welderStamp',
          title: `Просрочено подтверждение работы 6 мес. (${welder.stamp})`,
          message: `Удостоверение НАКС № ${activeCertNum}: ${confStatus.message}.`,
        });
      }
    }

    // Блок 2.2: Проверка допуска сварщика к способу сварки
    if (
      welder.allowedMethods &&
      welder.allowedMethods.length > 0 &&
      joint.weldingType &&
      !(welder.allowedMethods as string[]).includes(joint.weldingType)
    ) {
      issues.push({
        id: `tech-welder-method-${stamp}`,
        category: 'tech',
        severity: 'error',
        field: 'weldingType',
        title: `Способ сварки не входит в допуск НАКС (${welder.stamp})`,
        message: `Сварщик ${welder.fullName} (${welder.stamp}) аттестован на [${welder.allowedMethods.join(', ')}], но для стыка указан вид сварки «${joint.weldingType}».`,
      });
    }

    // Блок 2.3: Проверка области аттестации НАКС (контур Газпром/ОПО, группы сталей, открытые границы Ø/S, вид шва, покрытие)
    const naksScopeCheck = validateWelderNaksAttestation(welder, {
      diameterMm: Number(joint.diameterMm) || 0,
      wallThickness: Number(joint.wallThickness) || 0,
      steelGroup: selectedTcForNaks?.steelGroup,
      elem1Material: joint.elem1Material,
      elem2Material: joint.elem2Material,
      weldingType: joint.weldingType,
      ntd: effectiveNtdForNaks,
      weldingDate: wIso || undefined,
      jointKind: effectiveJointKindForNaks,
      electrodeCoatingType: matchedMaterialForNaks?.electrodeCoatingType,
    });
    if (
      !naksScopeCheck.isContourValid ||
      !naksScopeCheck.isDiameterValid ||
      !naksScopeCheck.isThicknessValid ||
      !naksScopeCheck.isSteelGroupValid ||
      !naksScopeCheck.isSeamTypeValid ||
      !naksScopeCheck.isCoatingTypeValid ||
      !naksScopeCheck.isPositionValid
    ) {
      for (let wi = 0; wi < naksScopeCheck.warnings.length; wi++) {
        const wMsg = naksScopeCheck.warnings[wi];
        if (wMsg.includes('6-месячное подтверждение') || wMsg.includes('Способ сварки')) continue;
        issues.push({
          id: `tech-naks-scope-${stamp}-${wi}`,
          category: 'tech',
          severity: 'warning',
          field: wMsg.includes('покрытия электрода') ? 'weldingMaterials' : 'welderStamp',
          title: `Несоответствие области аттестации НАКС (${welder.stamp})`,
          message: wMsg,
        });
      }
    }
  }

  // Проверка входного контроля элементов стыка (трубы, фасонные детали, ЗРА)
  if (lrvCatalog && lrvCatalog.length > 0) {
    const materialIssues = validateJointMaterialIncomingControl(joint, lrvCatalog);
    issues.push(...materialIssues);
  }

  // Проверка даты входного контроля (ВК) и статуса сварочных материалов
  const matchedMaterial = weldingMaterials.find(
    (m) => m.brandAndDiameter === joint.weldingMaterials
  );
  if (matchedMaterial) {
    if (matchedMaterial.status === 'На испытании') {
      issues.push({
        id: 'chr-mat-testing',
        category: 'chronology',
        severity: 'warning',
        field: 'weldingMaterials',
        title: 'Сварочный материал находится «На испытании»',
        message: `Партия сварочных материалов «${matchedMaterial.brandAndDiameter}» (серт. ${matchedMaterial.certificateNumber}) имеет статус «На испытании» и еще не допущена в производство.`,
      });
    }
    if (wIso && matchedMaterial.incomingControlDate) {
      const vkIso = normalizeDateToISO(matchedMaterial.incomingControlDate);
      if (vkIso && wIso < vkIso) {
        issues.push({
          id: 'chr-mat-vk-date',
          category: 'chronology',
          severity: 'warning',
          field: 'weldingMaterials',
          title: 'Сварка раньше даты входного контроля СМ',
          message: `Дата сварки стыка (${formatDateDDMMYY(wIso)}) раньше даты акта входного контроля сварочных материалов № ${matchedMaterial.incomingControlAct} от ${formatDateDDMMYY(vkIso)}.`,
        });
      }
    }
    if (requiresGazpromAttestation(effectiveNtdForNaks)) {
      const directoryTracksGazprom = weldingMaterials.some(
        (m) => Boolean(m.isGazpromApproved) || Boolean(m.gazpromRegistryNumber?.trim())
      );
      if (
        directoryTracksGazprom &&
        !matchedMaterial.isGazpromApproved &&
        !matchedMaterial.gazpromRegistryNumber?.trim()
      ) {
        issues.push({
          id: 'tech-mat-gazprom-registry',
          category: 'tech',
          severity: 'warning',
          field: 'weldingMaterials',
          title: 'Сварочный материал не отмечен в Реестре ПАО «Газпром»',
          message: `Для НТД «${effectiveNtdForNaks}» требуются сварочные материалы из Реестра ПАО «Газпром». У материала «${matchedMaterial.brandAndDiameter}» отсутствует отметка о включении в Реестр.`,
        });
      }
    }
  }

  // =========================================================================
  // БЛОК 2: ТЕХНОЛОГИЧЕСКИЙ И НОРМАТИВНЫЙ КОНТРОЛЬ (ТК, ЛРВ, СТАЛИ, ГЕОМЕТРИЯ)
  // =========================================================================
  const selectedTc = techCards.find((tc) => tc.number === joint.techCardNumber);
  if (selectedTc) {
    // 2.1 Попадание диаметра в диапазон ТК
    if (
      joint.diameterMm < selectedTc.minDiameterMm ||
      joint.diameterMm > selectedTc.maxDiameterMm
    ) {
      issues.push({
        id: 'tech-tc-diam-range',
        category: 'tech',
        severity: 'warning',
        field: 'techCardNumber',
        title: 'Диаметр стыка не соответствует техкарте (ТК)',
        message: `Диаметр стыка Ø${joint.diameterMm} мм выходит за рабочий диапазон техкарты ${selectedTc.number} (Ø${selectedTc.minDiameterMm}…${selectedTc.maxDiameterMm} мм).`,
      });
    }

    // Попадание толщин стенок обеих сторон (S1 / S2 и Sn макс) в диапазон ТК
    const sMin = selectedTc.minWallThicknessMm;
    const sMax = selectedTc.maxWallThicknessMm;
    const snMax =
      selectedTc.maxJoinedWallThicknessMm !== null &&
      selectedTc.maxJoinedWallThicknessMm !== undefined
        ? Math.max(sMax, selectedTc.maxJoinedWallThicknessMm)
        : sMax;
    const minSideWall = Math.min(elem1Wall, elem2Wall);
    const maxSideWall = Math.max(elem1Wall, elem2Wall);
    if (minSideWall < sMin || minSideWall > sMax || maxSideWall > snMax) {
      const rangeLabel =
        selectedTc.maxJoinedWallThicknessMm && selectedTc.maxJoinedWallThicknessMm > sMax
          ? `${sMin}…${sMax} мм, Sn макс ≤ ${selectedTc.maxJoinedWallThicknessMm} мм`
          : `${sMin}…${sMax} мм`;
      issues.push({
        id: 'tech-tc-wall-range',
        category: 'tech',
        severity: 'warning',
        field: 'techCardNumber',
        title: 'Толщины стенок не соответствуют техкарте',
        message: `Фактические толщины S1=${elem1Wall} мм / S2=${elem2Wall} мм выходят за диапазон техкарты ${selectedTc.number}: ${rangeLabel}.`,
      });
    }

    // Расширенные неблокирующие предупреждения по ТК: статус, сочетание, подогрев, зимний порог, ОПО НАКС
    const tcCompliance = evaluateJointTechCardCompliance({
      joint,
      techCard: selectedTc,
      welders,
    });
    for (const w of tcCompliance.warnings) {
      if (w.code === 'wall_thickness') continue;
      issues.push({
        id: `tech-${w.id}`,
        category: 'tech',
        severity: 'warning',
        field:
          w.code === 'preheat_corridor'
            ? 'preheatTemp'
            : w.code === 'extreme_cold'
              ? 'ambientTemp'
              : w.code === 'opo_naks'
                ? 'welderStamp'
                : 'techCardNumber',
        title: w.title,
        message: w.message,
      });
    }

    // Соответствие марки стали элемента группе сталей ТК
    const tcSteelUpper = selectedTc.steelGroup.toUpperCase();
    const mat1Upper = (joint.elem1Material || '').toUpperCase().trim();
    const mat2Upper = (joint.elem2Material || '').toUpperCase().trim();
    if (
      mat1Upper &&
      !tcSteelUpper.includes(mat1Upper) &&
      getSteelClass(mat1Upper) === 'stainless' &&
      !tcSteelUpper.includes('12Х18') &&
      !tcSteelUpper.includes('М11')
    ) {
      issues.push({
        id: 'tech-tc-steel-mismatch',
        category: 'tech',
        severity: 'warning',
        field: 'techCardNumber',
        title: 'Марка стали не соответствует группе сталей ТК',
        message: `Сталь элемента (${joint.elem1Material} / ${joint.elem2Material}) не входит в область применения техкарты ${selectedTc.number} (${selectedTc.steelGroup}).`,
      });
    }
  } else {
    const matchParams = getJointTechCardMatchParams(joint);
    const hasRelevantParams =
      matchParams.diameterMm > 0 &&
      Boolean(
        joint.elem1Name?.trim() ||
          joint.elem2Name?.trim() ||
          joint.weldingType?.trim() ||
          joint.weldingDate?.trim()
      );
    if (hasRelevantParams) {
      const matchedTc = findMatchingTechCard(techCards, matchParams);
      if (!matchedTc) {
        issues.push({
          id: 'tech-no-matching-tc',
          category: 'tech',
          severity: 'warning',
          field: 'techCardNumber',
          title: 'Подходящая технологическая карта не найдена',
          message:
            techCards.length === 0
              ? 'В справочнике не найдено ни одной технологической карты. Добавьте подходящую ТК в разделе «Технология и персонал».'
              : `Для параметров стыка (Ø${matchParams.diameterMm} мм${
                  matchParams.wallThicknessMm > 0
                    ? `, S=${matchParams.wallThicknessMm} мм`
                    : ''
                }${
                  matchParams.elementCombination
                    ? `, ${matchParams.elementCombination}`
                    : ''
                }${
                  matchParams.weldingType ? `, ${matchParams.weldingType}` : ''
                }) не найдено подходящей технологической карты.`,
        });
      }
    }
  }

  // 2.3 Контроль свариваемости разнородных сталей
  const class1 = getSteelClass(joint.elem1Material);
  const class2 = getSteelClass(joint.elem2Material);
  if (
    class1 !== 'other' &&
    class2 !== 'other' &&
    class1 !== class2
  ) {
    issues.push({
      id: 'tech-dissimilar-steels',
      category: 'tech',
      severity: 'warning',
      field: 'elem2Material',
      title: 'Сварка разнородных сталей (углеродистая + нержавеющая)',
      message: `Элемент 1 (${joint.elem1Material}) и Элемент 2 (${joint.elem2Material}) относятся к разным структурным классам сталей. Требуется специальная ТК и переходные аустенитные сварочные материалы (напр. ЦЛ-11 / ОЗЛ-6).`,
    });
  }

  // 2.4 Проверка разнотолщинности свариваемых элементов
  const wallDiff = Math.abs(elem1Wall - elem2Wall);
  if (wallDiff > 1.5) {
    issues.push({
      id: 'tech-wall-diff',
      category: 'tech',
      severity: 'warning',
      field: 'elem2WallThickness',
      title: `Разнотолщинность элементов (ΔS = ${wallDiff.toFixed(1)} мм)`,
      message: `Толщины стенок Элемента 1 (${elem1Wall} мм) и Элемента 2 (${elem2Wall} мм) отличаются на ${wallDiff.toFixed(1)} мм. По ГОСТ 16037-80 и СТО Газпром требуется специальная коническая разделка/проточка более толстой кромки под углом ≤ 15°.`,
    });
  }

  // 2.5 Контроль остатков материалов по спецификации ЛРВ и актам ВК (с приоритетом по шифру РД стыка)
  const findLrvForElem = (code?: string | null) => {
    if (!code) return undefined;
    return (
      lrvCatalog.find((i) => i.lrvCode === code && i.rdCode === joint.rdCode) ||
      lrvCatalog.find((i) => i.lrvCode === code)
    );
  };

  for (const [elemIdx, code, lenNum, curFac] of [
    [1, joint.lrv1Code, len1Num, joint.elem1FactoryNumber] as const,
    [2, joint.lrv2Code, len2Num, joint.elem2FactoryNumber] as const,
  ]) {
    if (!code) continue;
    const lrvItem = findLrvForElem(code);
    if (!lrvItem) continue;

    const avkAcceptedMeters = getLrvAcceptedMeters(lrvItem);
    const tracksMeters = lrvItem.unit === 'м' || (avkAcceptedMeters !== null && avkAcceptedMeters > 0);
    if (tracksMeters && lenNum !== undefined && lenNum > 0) {
      // Считаем суммарный расход метров по данному коду ЛРВ, не дублируя один и тот же серийный номер (катушку)
      const bySerial = new Map<string, number>();
      let unnumberedMeters = 0;

      const addMeterUsage = (facRaw: string | undefined, slotLen: number | undefined, preferIncoming: boolean) => {
        if (!slotLen || slotLen <= 0) return;
        const cleanFac = sanitizeCleanString(facRaw);
        if (cleanFac && cleanFac !== '—' && cleanFac.toLowerCase() !== 'б/н') {
          const key = cleanFac.toLowerCase();
          const prev = bySerial.get(key);
          if (prev === undefined || (preferIncoming ? slotLen > 0 : slotLen > prev)) {
            bySerial.set(key, preferIncoming ? slotLen : Math.max(prev ?? 0, slotLen));
          }
        } else {
          unnumberedMeters += slotLen;
        }
      };

      for (const other of allJoints) {
        if (other.id === joint.id) continue;
        if (lrvItem.rdCode && other.rdCode && other.rdCode !== lrvItem.rdCode) {
          continue;
        }
        if (other.lrv1Code === code) {
          addMeterUsage(other.elem1FactoryNumber, parseDecimalNumber(other.elem1Length), false);
        }
        if (other.lrv2Code === code) {
          addMeterUsage(other.elem2FactoryNumber, parseDecimalNumber(other.elem2Length), false);
        }
      }
      addMeterUsage(curFac, lenNum, true);

      const usedMeters =
        unnumberedMeters + Array.from(bySerial.values()).reduce((sum, m) => sum + m, 0);

      if (lrvItem.unit === 'м' && lrvItem.specQty > 0 && usedMeters > lrvItem.specQty + 1e-6) {
        issues.push({
          id: `tech-lrv-overuse-m-${elemIdx}`,
          category: 'tech',
          severity: 'warning',
          field: elemIdx === 1 ? 'elem1Length' : 'elem2Length',
          title: `Превышение лимита по спецификации ЛРВ (${code})`,
          message: `Суммарная длина труб по коду ${code} во всех стыках (${lrvItem.rdCode}) составляет ${usedMeters.toFixed(2)} м, что превышает объем по спецификации (${lrvItem.specQty} м).`,
        });
      }
      if (avkAcceptedMeters !== null && avkAcceptedMeters > 0 && usedMeters > avkAcceptedMeters + 1e-6) {
        issues.push({
          id: `tech-lrv-overuse-avk-m-${elemIdx}`,
          category: 'tech',
          severity: 'warning',
          field: elemIdx === 1 ? 'elem1Length' : 'elem2Length',
          title: `Превышен допущенный по акту ВК объём (${code})`,
          message: `Суммарный расход труб по коду ${code} составляет ${usedMeters.toFixed(2)} м, что превышает допущенный по акту входного контроля объём (${avkAcceptedMeters.toFixed(2)} м).`,
        });
      }
    }
  }

  // 2.6 Проверка корректности длин для фасонных деталей и труб (> 12 м / АВК / ЛРВ, < 2D, сумма катушек)
  for (const [elemIdx, name, lenNum, elemDiamMm, facNum, lrvCode] of [
    [1, joint.elem1Name, len1Num, elem1Diam, joint.elem1FactoryNumber, joint.lrv1Code] as const,
    [2, joint.elem2Name, len2Num, elem2Diam, joint.elem2FactoryNumber, joint.lrv2Code] as const,
  ]) {
    if (!name) continue;
    const cat = detectLrvElementType(name);
    if (
      lenNum !== undefined &&
      (cat === 'Отвод' ||
        cat === 'Фланец' ||
        cat === 'Заглушка' ||
        cat === 'Тройник' ||
        cat === 'Переход') &&
      lenNum > 2.5
    ) {
      issues.push({
        id: `tech-fitting-length-${elemIdx}`,
        category: 'tech',
        severity: 'warning',
        field: elemIdx === 1 ? 'elem1Length' : 'elem2Length',
        title: `Нетипично большая длина для фасонной детали (${cat})`,
        message: `Для Элемента ${elemIdx} «${name}» указана длина ${lenNum} м (как для трубы). Проверьте, нет ли опечатки в строительной длине детали.`,
      });
    }

    if (cat === 'Труба') {
      const cleanFac = sanitizeCleanString(facNum);
      const lrvItem = findLrvForElem(lrvCode);
      const pipeLimit = resolveEffectivePipeLengthLimitM({
        lrvItem,
        baseFactoryNumber: cleanFac,
      });

      if (lenNum !== undefined && lenNum > 0) {
        if (lenNum > pipeLimit.maxLengthM + 1e-6) {
          const limitLabel =
            pipeLimit.limitSource === 'normative'
              ? '12 м'
              : `${pipeLimit.maxLengthM.toFixed(2)} м (${
                  pipeLimit.limitSource === 'lrv_spec'
                    ? 'база материалов'
                    : 'акт входного контроля'
                })`;
          issues.push({
            id: `tech-pipe-length-max-${elemIdx}`,
            category: 'tech',
            severity: 'warning',
            field: elemIdx === 1 ? 'elem1Length' : 'elem2Length',
            title:
              pipeLimit.limitSource === 'normative'
                ? `Превышена максимальная длина трубы (> 12 м)`
                : `Длина трубы превышает доступную по ${
                    pipeLimit.limitSource === 'lrv_spec' ? 'базе материалов' : 'акту ВК'
                  }`,
            message: `Для трубы Элемента ${elemIdx} «${name}» указана длина ${lenNum} м, что превышает допустимую длину ${limitLabel}.`,
          });
        }
        if (elemDiamMm > 0) {
          const minPipeLenM = 2 * (elemDiamMm / 1000);
          if (lenNum < minPipeLenM - 1e-6) {
            issues.push({
              id: `tech-pipe-length-min-${elemIdx}`,
              category: 'tech',
              severity: 'warning',
              field: elemIdx === 1 ? 'elem1Length' : 'elem2Length',
              title: `Длина трубы меньше двух диаметров (< 2D)`,
              message: `Длина трубы Элемента ${elemIdx} (${lenNum} м) меньше минимально допустимых двух диаметров (${minPipeLenM.toFixed(2)} м при Ø${elemDiamMm} мм).`,
            });
          }
        }
      }

      if (cleanFac && cleanFac !== '—' && cleanFac.toLowerCase() !== 'б/н') {
        const parsedSpool = parseSpoolFactoryNumber(cleanFac);
        const usage = computeBasePipeSpoolUsage(
          parsedSpool.baseFactoryNumber,
          joint,
          allJoints,
          undefined,
          pipeLimit.maxLengthM
        );
        if (usage.totalLengthM > pipeLimit.maxLengthM + 1e-6) {
          const limitSuffix =
            pipeLimit.limitSource === 'normative'
              ? '12 м'
              : `${pipeLimit.maxLengthM.toFixed(2)} м (${
                  pipeLimit.limitSource === 'lrv_spec'
                    ? 'база материалов'
                    : 'акт входного контроля'
                })`;
          issues.push({
            id: `tech-pipe-spool-length-${elemIdx}`,
            category: 'tech',
            severity: 'warning',
            field: elemIdx === 1 ? 'elem1Length' : 'elem2Length',
            title: `Превышена общая длина катушек по трубе № ${parsedSpool.baseFactoryNumber}`,
            message: `Суммарная длина катушек по базовому заводскому номеру трубы «${parsedSpool.baseFactoryNumber}» составляет ${usage.totalLengthM.toFixed(2)} м, что превышает ${limitSuffix}.`,
          });
        }
      }
    }
  }

  // 2.7 Предупреждение о незаполненном поле ответственного лица
  if (!sanitizeCleanString(joint.responsiblePerson)) {
    issues.push({
      id: 'tech-responsible-person-empty',
      category: 'tech',
      severity: 'warning',
      field: 'responsiblePerson',
      title: 'Не указано ответственное лицо',
      message: 'В паспорте стыка не назначен ответственный мастер или прораб.',
    });
  }

  // =========================================================================
  // БЛОК 3: КОНТРОЛЬ ЛОГИКИ НК, ВИК И РЕМОНТА
  // =========================================================================
  // 3.1 Запрет положительного НК при браке или отсутствии ВИК
  if (
    joint.ndtType !== 'Не требуется' &&
    joint.ndtResult === 'Годен' &&
    joint.vikResult !== 'Годен'
  ) {
    issues.push({
      id: 'ndt-valid-without-vik',
      category: 'ndt',
      severity: 'error',
      field: 'ndtResult',
      title: 'Положительный НК без годного ВИК',
      message: `По физическому контролю (${joint.ndtType}) выставлено заключение «Годен», однако по ВИК статус «${joint.vikResult}». По нормам НК допускается только после успешного ВИК.`,
    });
  }

  // 3.2 Обязательность дублирующего контроля после ремонта
  if (
    (joint.vikResult === 'Ремонт' || joint.ndtResult === 'Ремонт') &&
    (joint.dupNdtType === 'Не требуется' || joint.dupNdtResult === 'Не проводился')
  ) {
    issues.push({
      id: 'ndt-repair-needs-dup',
      category: 'ndt',
      severity: 'warning',
      field: 'dupNdtResult',
      title: 'Требуется дублирующий контроль после ремонта',
      message: `По стыку назначен «Ремонт». Для закрытия стыка необходимо указать вид и результат дублирующего контроля в объеме 100%.`,
    });
  }

  // 3.3 Правило 1 ремонта: запрет второго ремонта (СТО Газпром 15-1.1-002-2023, ГОСТ 32569-2013)
  if (isSecondRepairForbidden(joint)) {
    if (joint.repairAction !== 'Вырезано') {
      issues.push({
        id: 'ndt-second-repair-forbidden',
        category: 'ndt',
        severity: 'error',
        field: 'repairAction',
        title: 'Запрет повторного ремонта сварного соединения (Правило 1 ремонта)',
        message:
          'Стык уже подвергался ремонту и не прошёл повторный контроль качества. Согласно нормативным требованиям (СТО Газпром 15-1.1-002-2023 п. 11.4, ГОСТ 32569-2013 п. 12.5.3, СП 86.13330) повторный ремонт шва категорически запрещён. Соединение подлежит вырезу катушки (статус «Вырезать» / действие «Вырезано»).',
      });
    }
  }

  // 3.4 Контроль проектного процента НК по лайнлисту
  const matchedLine = projectLineList.find(
    (l) => l.uniqueLineId === joint.uniqueLineId
  );
  if (matchedLine) {
    const requires100Pct =
      matchedLine.rkPercent === 100 ||
      matchedLine.uzkPercent === 100 ||
      matchedLine.pvkPercent === 100;
    if (requires100Pct && joint.ndtType === 'Не требуется') {
      issues.push({
        id: 'ndt-linelist-100pct',
        category: 'ndt',
        severity: 'warning',
        field: 'ndtType',
        title: 'Нарушение проектного объема НК по лайнлисту',
        message: `По лайнлисту для линии «${matchedLine.lineNumber}» предусмотрен 100% неразрушающий контроль (РК: ${matchedLine.rkPercent}%, УЗК: ${matchedLine.uzkPercent}%), но в паспорте стыка выбрано «Не требуется».`,
      });
    }
  }

  // =========================================================================
  // БЛОК 4: ССЫЛОЧНАЯ ЦЕЛОСТНОСТЬ И УНИКАЛЬНОСТЬ ЗАВОДСКИХ НОМЕРОВ ДЕТАЛЕЙ
  // =========================================================================

  // 4.1 Контроль уникальности номера стыка в пределах технологической линии
  const targetLineKey = (
    joint.uniqueLineId ||
    buildUniqueLineId(joint.rdCode, joint.lineNumber) ||
    `${joint.rdCode || ''}__${joint.lineNumber || ''}`
  ).trim().toLowerCase();

  const candidateNumberNorm = (joint.jointNumber || '').trim().toLowerCase();

  if (candidateNumberNorm) {
    const duplicate = allJoints.find((j) => {
      if (j.id === joint.id) return false;
      const jLineKey = (
        j.uniqueLineId ||
        buildUniqueLineId(j.rdCode, j.lineNumber) ||
        `${j.rdCode || ''}__${j.lineNumber || ''}`
      ).trim().toLowerCase();
      if (jLineKey !== targetLineKey) return false;
      return (j.jointNumber || '').trim().toLowerCase() === candidateNumberNorm;
    });

    if (duplicate) {
      issues.push({
        id: `ref-duplicate-joint-number-${duplicate.id}`,
        category: 'referential',
        severity: 'error',
        field: 'jointNumber',
        title: 'Дубликат номера стыка на линии',
        message: `Стык с номером «${joint.jointNumber}» уже зарегистрирован на линии «${joint.lineNumber || joint.uniqueLineId}» (ID: ${duplicate.id}). Дублирование номеров стыков категорически запрещено нормативными правилами.`,
      });
    }
  }
  for (const [elemIdx, facNum, elemName] of [
    [1, joint.elem1FactoryNumber, joint.elem1Name] as const,
    [2, joint.elem2FactoryNumber, joint.elem2Name] as const,
  ]) {
    const cleanFac = sanitizeCleanString(facNum);
    if (!cleanFac || cleanFac === '—' || cleanFac.toLowerCase() === 'б/н') {
      continue;
    }

    const maxEnds = getMaxWeldEndsForElement(elemName);
    const usedInJoints: string[] = [];

    // Проверяем сколько раз этот заводской номер уже приварен в других стыках
    for (const other of allJoints) {
      if (other.id === joint.id) continue;
      const f1 = sanitizeCleanString(other.elem1FactoryNumber);
      const f2 = sanitizeCleanString(other.elem2FactoryNumber);
      if (
        f1.toLowerCase() === cleanFac.toLowerCase() ||
        f2.toLowerCase() === cleanFac.toLowerCase()
      ) {
        usedInJoints.push(`№${other.jointNumber} (${other.lineNumber})`);
      }
    }

    if (usedInJoints.length >= maxEnds) {
      const cat = detectLrvElementType(elemName);
      issues.push({
        id: `ref-factory-num-ends-${elemIdx}`,
        category: 'referential',
        severity: 'warning',
        field: elemIdx === 1 ? 'elem1FactoryNumber' : 'elem2FactoryNumber',
        title: `Исчерпано число свариваемых торцов детали (${cleanFac})`,
        message: `Деталь «${elemName}» (${cat}, макс. торцов: ${maxEnds}) с заводским № «${cleanFac}» уже приварена в стыках: ${usedInJoints.join(', ')}.`,
      });
    }
  }

  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');

  return {
    isValidToSave: errors.length === 0,
    errors,
    warnings,
    allIssues: issues,
  };
}

/**
 * Блок 4.1: Проверка ссылочной целостности перед удалением записей из справочников
 * (Лайнлист, Каталог ЛРВ, Сварщики, Техкарты)
 */
export function checkReferentialIntegrityBeforeDelete(params: {
  entityType: 'line' | 'lrv' | 'welder' | 'techCard' | 'material';
  identifier: string;
  allJoints: WeldJoint[];
}): { canDelete: boolean; dependentJointsCount: number; message: string } {
  const { entityType, identifier, allJoints } = params;
  const cleanId = sanitizeCleanString(identifier).toLowerCase();

  let matched: WeldJoint[] = [];

  if (entityType === 'line') {
    matched = allJoints.filter(
      (j) =>
        j.uniqueLineId.toLowerCase() === cleanId ||
        j.lineNumber.toLowerCase() === cleanId
    );
  } else if (entityType === 'lrv') {
    matched = allJoints.filter(
      (j) =>
        j.lrv1Code.toLowerCase() === cleanId ||
        j.lrv2Code.toLowerCase() === cleanId
    );
  } else if (entityType === 'welder') {
    matched = allJoints.filter(
      (j) =>
        normalizeStampString(j.welderStamp) === normalizeStampString(identifier) ||
        (j.welderStampsList || []).some(
          (s) => normalizeStampString(s) === normalizeStampString(identifier)
        )
    );
  } else if (entityType === 'techCard') {
    matched = allJoints.filter(
      (j) => j.techCardNumber.toLowerCase() === cleanId
    );
  } else if (entityType === 'material') {
    matched = allJoints.filter(
      (j) => j.weldingMaterials.toLowerCase() === cleanId
    );
  }

  if (matched.length === 0) {
    return {
      canDelete: true,
      dependentJointsCount: 0,
      message: 'Запись не используется в реестре стыков и может быть безопасно удалена.',
    };
  }

  const sampleList = matched
    .slice(0, 5)
    .map((j) => `№${j.jointNumber} (${j.lineNumber})`)
    .join(', ');

  return {
    canDelete: false,
    dependentJointsCount: matched.length,
    message: `Запись «${identifier}» используется в ${matched.length} стыках реестра (${sampleList}${
      matched.length > 5 ? ' и др.' : ''
    }). Удаление заблокировано для сохранения целостности журналов.`,
  };
}
