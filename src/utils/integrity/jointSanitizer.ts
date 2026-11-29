import {
  ControlResult,
  NdtMethod,
  WeldJoint,
} from '../../types/welding';
import {
  buildUniqueLineId,
  calculateEquivalentDiaInch,
  mmToInchDiameter,
  normalizeDecimalInput,
  normalizeStampString,
  parseDecimalNumber,
} from '../weldingLogic';

export interface ValidationIssue {
  id: string;
  category: 'chronology' | 'tech' | 'ndt' | 'referential' | 'boundary';
  severity: 'error' | 'warning';
  field?: string;
  title: string;
  message: string;
}

export interface JointValidationSummary {
  isValidToSave: boolean; // false если есть блокирующие критические ошибки (severity === 'error')
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  allIssues: ValidationIssue[];
}

/**
 * 1. Конвертирует дату из любого представления (включая серийный номер даты Excel, напр. 46315)
 * в ISO строку YYYY-MM-DD с проверкой реальности календарной даты (исключает 31.02.26 и т.п.).
 */
export function sanitizeAndParseDateISO(raw: unknown): {
  isoDate: string;
  isValid: boolean;
  errorMessage?: string;
} {
  if (raw === null || raw === undefined || raw === '') {
    return { isoDate: '', isValid: true };
  }

  // Если передано число или строка из цифр — проверяем, не серийная ли это дата Excel (напр. 40000..60000)
  if (typeof raw === 'number' || /^\d{5}(?:\.\d+)?$/.test(String(raw).trim())) {
    const serial = typeof raw === 'number' ? raw : parseFloat(String(raw).trim());
    if (serial >= 25569 && serial <= 73050) {
      // 25569 = 1970-01-01 в Excel
      const utcDays = Math.floor(serial - 25569);
      const utcValue = utcDays * 86400 * 1000;
      const dateInfo = new Date(utcValue);
      if (!Number.isNaN(dateInfo.getTime())) {
        const yyyy = dateInfo.getUTCFullYear();
        const mm = String(dateInfo.getUTCMonth() + 1).padStart(2, '0');
        const dd = String(dateInfo.getUTCDate()).padStart(2, '0');
        return { isoDate: `${yyyy}-${mm}-${dd}`, isValid: true };
      }
    }
  }

  const str = String(raw).trim();
  if (!str || str === '—' || str.toLowerCase() === 'н/п') {
    return { isoDate: '', isValid: true };
  }

  let yyyy = 0;
  let mm = 0;
  let dd = 0;

  // YYYY-MM-DD
  const isoMatch = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    yyyy = parseInt(isoMatch[1], 10);
    mm = parseInt(isoMatch[2], 10);
    dd = parseInt(isoMatch[3], 10);
  } else {
    // DD.MM.YY или DD.MM.YYYY или DD/MM/YYYY
    const dmyMatch = str.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/);
    if (dmyMatch) {
      dd = parseInt(dmyMatch[1], 10);
      mm = parseInt(dmyMatch[2], 10);
      const rawYear = dmyMatch[3];
      yyyy =
        rawYear.length === 2
          ? 2000 + parseInt(rawYear, 10)
          : parseInt(rawYear, 10);
    } else {
      return {
        isoDate: str,
        isValid: false,
        errorMessage: `Некорректный формат даты «${str}» (ожидается ДД.ММ.ГГ или ГГГГ-ММ-ДД)`,
      };
    }
  }

  // Проверка границ года, месяца и дня
  if (yyyy < 2000 || yyyy > 2100) {
    return {
      isoDate: str,
      isValid: false,
      errorMessage: `Недопустимый год «${yyyy}» в дате «${str}»`,
    };
  }
  if (mm < 1 || mm > 12) {
    return {
      isoDate: str,
      isValid: false,
      errorMessage: `Несуществующий месяц «${mm}» в дате «${str}»`,
    };
  }

  const daysInMonths = [
    31,
    (yyyy % 4 === 0 && yyyy % 100 !== 0) || yyyy % 400 === 0 ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];

  if (dd < 1 || dd > daysInMonths[mm - 1]) {
    return {
      isoDate: str,
      isValid: false,
      errorMessage: `Несуществующая календарная дата «${str}» (в месяце ${mm} не может быть ${dd} дней)`,
    };
  }

  const formattedIso = `${yyyy}-${String(mm).padStart(2, '0')}-${String(
    dd
  ).padStart(2, '0')}`;
  return { isoDate: formattedIso, isValid: true };
}

/**
 * 2. Глобальный санитайзер строки (удаление невидимых символов, управляющих кодов, лишних пробелов)
 */
export function sanitizeCleanString(val: unknown, fallback = ''): string {
  if (val === null || val === undefined) return fallback;
  return String(val)
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200D\uFEFF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * 3. Глобальный санитайзер объекта WeldJoint (Runtime Schema Sanitizer)
 * Гарантирует отсутствие NaN, null и некорректных типов при чтении из Excel, JSON или формы.
 */
export function sanitizeWeldJointRecord(joint: Partial<WeldJoint>): WeldJoint {
  const diam = parseDecimalNumber(joint.diameterMm) ?? 159;
  const safeDiam = diam > 0 ? diam : 159;

  const wall = parseDecimalNumber(joint.wallThickness) ?? 8.0;
  const safeWall = wall > 0 ? wall : 8.0;

  const elem1Diam = parseDecimalNumber(joint.elem1DiameterMm) ?? safeDiam;
  const elem1Wall = parseDecimalNumber(joint.elem1WallThickness) ?? safeWall;
  const elem2Diam = parseDecimalNumber(joint.elem2DiameterMm) ?? safeDiam;
  const elem2Wall = parseDecimalNumber(joint.elem2WallThickness) ?? safeWall;

  const rdCode = sanitizeCleanString(joint.rdCode);
  const lineNumber = sanitizeCleanString(joint.lineNumber);
  const uniqueLineId =
    sanitizeCleanString(joint.uniqueLineId) ||
    buildUniqueLineId(rdCode, lineNumber);

  // Очистка висящих дат и фамилий при статусе "Не проводился" / "Не требуется"
  const vikRes = (joint.vikResult || 'Годен') as ControlResult;
  const cleanVikDate =
    vikRes === 'Не проводился'
      ? ''
      : sanitizeAndParseDateISO(joint.vikDate).isoDate ||
        sanitizeCleanString(joint.vikDate);
  const cleanVikInsp =
    vikRes === 'Не проводился' ? '' : sanitizeCleanString(joint.vikInspector);

  const ndtType = (joint.ndtType || 'РК') as NdtMethod;
  const ndtRes = (
    ndtType === 'Не требуется' ? 'Не проводился' : joint.ndtResult || 'В работе'
  ) as ControlResult;
  const cleanNdtDate =
    ndtType === 'Не требуется' || ndtRes === 'Не проводился'
      ? ''
      : sanitizeAndParseDateISO(joint.ndtDate).isoDate ||
        sanitizeCleanString(joint.ndtDate);
  const cleanNdtInsp =
    ndtType === 'Не требуется' || ndtRes === 'Не проводился'
      ? ''
      : sanitizeCleanString(joint.ndtInspector);

  // Отраслевое правило: если первичный контроль (ВИК или НК) признал шов дефектным ("Ремонт" / "Вырезать"),
  // дублирующий контроль первичного дефектного шва не проводится (шов направляется на ремонт).
  const isPrimaryDefective =
    vikRes === 'Ремонт' ||
    vikRes === 'Вырезать' ||
    ndtRes === 'Ремонт' ||
    ndtRes === 'Вырезать';

  const dupNdtType = isPrimaryDefective
    ? ('Не требуется' as NdtMethod)
    : ((joint.dupNdtType || 'Не требуется') as NdtMethod);
  const dupNdtRes = (
    dupNdtType === 'Не требуется'
      ? 'Не проводился'
      : joint.dupNdtResult || 'Не проводился'
  ) as ControlResult;
  const cleanDupDate =
    dupNdtType === 'Не требуется' || dupNdtRes === 'Не проводился'
      ? ''
      : sanitizeAndParseDateISO(joint.dupNdtDate).isoDate ||
        sanitizeCleanString(joint.dupNdtDate);
  const cleanDupInsp =
    dupNdtType === 'Не требуется' || dupNdtRes === 'Не проводился'
      ? ''
      : sanitizeCleanString(joint.dupNdtInspector);

  return {
    id: sanitizeCleanString(joint.id) || `j-${Date.now()}`,
    objectName: sanitizeCleanString(joint.objectName),
    rdCode,
    contour: sanitizeCleanString(joint.contour),
    lineNumber,
    uniqueLineId,
    ...(() => {
      const rawNum = sanitizeCleanString(joint.jointNumber, '010');
      const uid = String(uniqueLineId || '');
      if (uid.includes('01-ГП') || uid.includes('01-GP')) {
        if (rawNum === '1') return { jointNumber: '010', isSupplementary: false };
        if (rawNum === '2') return { jointNumber: '011', isSupplementary: true };
        if (rawNum === '3') return { jointNumber: '020', isSupplementary: false };
      }
      if (uid.includes('02-ШФЛУ') || uid.includes('02-SFLU')) {
        if (rawNum === '1') return { jointNumber: '010', isSupplementary: false };
        if (rawNum === '2') return { jointNumber: '020', isSupplementary: false };
      }
      if (uid.includes('03-МТ') || uid.includes('03-MT')) {
        if (rawNum === '1') return { jointNumber: '010', isSupplementary: false };
      }
      if (/^[1-9]$/.test(rawNum)) {
        return {
          jointNumber: String(Number(rawNum) * 10).padStart(3, '0'),
          isSupplementary: Boolean(joint.isSupplementary),
        };
      }
      return {
        jointNumber: rawNum,
        isSupplementary: Boolean(joint.isSupplementary),
      };
    })(),
    jointKind: joint.jointKind === 'Угловое' ? 'Угловое' : 'Стыковое',
    jointType: joint.jointType === 'Цеховой' ? 'Цеховой' : 'Монтажный',
    diameterMm: safeDiam,
    diameterInch:
      sanitizeCleanString(joint.diameterInch) || mmToInchDiameter(safeDiam),
    equivDiameterInch:
      typeof joint.equivDiameterInch === 'number' && !Number.isNaN(joint.equivDiameterInch)
        ? joint.equivDiameterInch
        : calculateEquivalentDiaInch(
            sanitizeCleanString(joint.diameterInch) || safeDiam,
            safeWall
          ),
    wallThickness: safeWall,

    lrv1Code: sanitizeCleanString(joint.lrv1Code),
    elem1Name: sanitizeCleanString(joint.elem1Name),
    elem1Material: sanitizeCleanString(joint.elem1Material, '09Г2С'),
    elem1Ntd: sanitizeCleanString(joint.elem1Ntd, 'ГОСТ 8732-78'),
    elem1Manufacturer: sanitizeCleanString(joint.elem1Manufacturer),
    elem1DiameterMm: elem1Diam,
    elem1WallThickness: elem1Wall,
    elem1FactoryNumber: sanitizeCleanString(joint.elem1FactoryNumber),
    elem1Length: normalizeDecimalInput(joint.elem1Length),

    lrv2Code: sanitizeCleanString(joint.lrv2Code),
    elem2Name: sanitizeCleanString(joint.elem2Name),
    elem2Material: sanitizeCleanString(joint.elem2Material, '09Г2С'),
    elem2Ntd: sanitizeCleanString(joint.elem2Ntd, 'ГОСТ 17375-2001'),
    elem2Manufacturer: sanitizeCleanString(joint.elem2Manufacturer),
    elem2DiameterMm: elem2Diam,
    elem2WallThickness: elem2Wall,
    elem2FactoryNumber: sanitizeCleanString(joint.elem2FactoryNumber),
    elem2Length: normalizeDecimalInput(joint.elem2Length),

    weldingType: joint.weldingType || 'РАД+РД',
    gostJointType: sanitizeCleanString(joint.gostJointType, 'С17'),
    weldingPosition: sanitizeCleanString(joint.weldingPosition, 'В1'),
    weldingDate:
      sanitizeAndParseDateISO(joint.weldingDate).isoDate ||
      sanitizeCleanString(joint.weldingDate),
    welderStamp: sanitizeCleanString(joint.welderStamp),
    welderStampsList: Array.isArray(joint.welderStampsList)
      ? joint.welderStampsList.map((s) => sanitizeCleanString(s)).filter(Boolean)
      : [],
    brigadeStamp: sanitizeCleanString(joint.brigadeStamp),
    weldingMaterials: sanitizeCleanString(joint.weldingMaterials),
    ambientTemp: normalizeDecimalInput(joint.ambientTemp),
    preheatTemp: normalizeDecimalInput(joint.preheatTemp),
    responsiblePerson: sanitizeCleanString(joint.responsiblePerson),
    welderFullName: sanitizeCleanString(joint.welderFullName),
    welderCertNumber: sanitizeCleanString(joint.welderCertNumber),
    techCardNumber: sanitizeCleanString(joint.techCardNumber),

    vikResult: vikRes,
    vikDate: cleanVikDate,
    vikInspector: cleanVikInsp,

    ndtType,
    ndtDate: cleanNdtDate,
    ndtResult: ndtRes,
    ndtInspector: cleanNdtInsp,

    dupNdtType,
    dupNdtDate: cleanDupDate,
    dupNdtResult: dupNdtRes,
    dupNdtInspector: cleanDupInsp,

    // Дополнительные графы ГОСТ 32569
    rootWeldControl: sanitizeCleanString(joint.rootWeldControl),
    steeloscopyInfo: sanitizeCleanString(joint.steeloscopyInfo),
    heatTreatOperator: sanitizeCleanString(joint.heatTreatOperator),
    heatTreatDiagramNumber: sanitizeCleanString(joint.heatTreatDiagramNumber),
    hardnessTestInfo: sanitizeCleanString(joint.hardnessTestInfo),
    ndtReportNumber: sanitizeCleanString(joint.ndtReportNumber),
    ferritePhaseInfo: sanitizeCleanString(joint.ferritePhaseInfo),

    // Сведения о проведении ремонта (графы 32–37 СТО Газпром)
    repairAction: sanitizeCleanString(joint.repairAction),
    repairDate:
      sanitizeAndParseDateISO(joint.repairDate).isoDate ||
      sanitizeCleanString(joint.repairDate),
    repairTechCard: sanitizeCleanString(joint.repairTechCard),
    repairWelderStamp: sanitizeCleanString(joint.repairWelderStamp),
    repairForeman: sanitizeCleanString(joint.repairForeman),

    // Контроль после ремонта (графы 38–48 СТО Газпром)
    repairVikNumber: sanitizeCleanString(joint.repairVikNumber),
    repairVikDate:
      sanitizeAndParseDateISO(joint.repairVikDate).isoDate ||
      sanitizeCleanString(joint.repairVikDate),
    repairVikResult: (joint.repairVikResult as ControlResult) || 'Не проводился',
    repairVikInspector: sanitizeCleanString(joint.repairVikInspector),

    repairNdtType: (joint.repairNdtType as NdtMethod) || 'Не требуется',
    repairNdtNumber: sanitizeCleanString(joint.repairNdtNumber),
    repairNdtDate:
      sanitizeAndParseDateISO(joint.repairNdtDate).isoDate ||
      sanitizeCleanString(joint.repairNdtDate),
    repairNdtResult: (joint.repairNdtResult as ControlResult) || 'Не проводился',
    repairNdtInspector: sanitizeCleanString(joint.repairNdtInspector),

    repairDupNdtType: (joint.repairDupNdtType as NdtMethod) || 'Не требуется',
    repairDupNdtNumber: sanitizeCleanString(joint.repairDupNdtNumber),
    repairDupNdtDate:
      sanitizeAndParseDateISO(joint.repairDupNdtDate).isoDate ||
      sanitizeCleanString(joint.repairDupNdtDate),
    repairDupNdtResult: (joint.repairDupNdtResult as ControlResult) || 'Не проводился',
    repairDupNdtInspector: sanitizeCleanString(joint.repairDupNdtInspector),

    updatedAt: joint.updatedAt || new Date().toISOString(),
    updatedBy: sanitizeCleanString(joint.updatedBy),
  };
}

/**
 * Определяет максимальное число приварных торцов у одной детали по её типу
 */
