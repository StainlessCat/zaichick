import {
  WelderAdmissionSheet,
  WelderProfile,
  WeldingType,
} from '../types/welding';
import {
  formatNumericBoundRange,
  inferElectrodeCoatingFromBrand,
  inferSteelGroupFromGrade,
  normalizeElectrodeCoatingCode,
} from './naksScopeUtils';
import { normalizeDateToISO } from './dates';

/**
 * Слои сварного шва по СТО Газпром 15-1.1-002-2023 (п. 2.7 и п. 4.4 Допускного листа).
 */
export const ADMISSION_SHEET_WELD_LAYERS: ReadonlyArray<{
  code: string;
  label: string;
}> = [
  { code: 'К', label: 'Корневой слой' },
  { code: 'П', label: 'Подварочный слой' },
  { code: 'Зп', label: 'Заполняющие слои' },
  { code: 'О', label: 'Облицовочный слой' },
];

/**
 * Сочетания свариваемых деталей в области распространения КСС (п. 4.2 Допускного листа).
 */
export const ADMISSION_SHEET_ELEMENT_COMBINATIONS: ReadonlyArray<{
  code: string;
  label: string;
}> = [
  { code: 'Т+Т', label: 'Труба + Труба' },
  { code: 'Т+СДТ', label: 'Труба + СДТ' },
  { code: 'СДТ+СДТ', label: 'СДТ + СДТ' },
  { code: 'Т+ЗРА', label: 'Труба + ЗРА / ТПА' },
  { code: 'СДТ+ЗРА', label: 'СДТ + ЗРА / ТПА' },
];

/**
 * Извлекает коды типов покрытия электродов из строки вида «(Б) Ligans SG 52 TP, Nittetsu L-60LT».
 */
export function extractCoatingCodesFromText(raw?: string | null): string[] {
  if (!raw) return [];
  const text = String(raw);
  const found = new Set<string>();
  const parenMatches = text.match(/\(([А-ЯЁA-Z]{1,2})\)/gi) || [];
  for (const m of parenMatches) {
    const inner = normalizeElectrodeCoatingCode(m.slice(1, -1));
    if (['Б', 'Р', 'РЦ', 'Ц', 'А', 'РА', 'РБ'].includes(inner)) {
      found.add(inner);
    }
  }
  if (found.size === 0) {
    const inferred = inferElectrodeCoatingFromBrand(text);
    if (inferred) found.add(inferred);
  }
  return Array.from(found);
}

/**
 * Автоматически рассчитывает область распространения КСС (раздел 4 Допускного листа)
 * на основании параметров заваренного КСС по правилам СТО Газпром 15-1.1-002-2023.
 */
export function suggestAdmissionSheetScopeFromKss(
  draft: Partial<WelderAdmissionSheet>
): Partial<WelderAdmissionSheet> {
  const weldingType: WeldingType = draft.weldingType || 'РД';
  const result: Partial<WelderAdmissionSheet> = {
    scopeWeldingType: weldingType,
    maxWallThicknessRatio: draft.maxWallThicknessRatio ?? 2.0,
    requireInnerRootBackweldDn1000: draft.requireInnerRootBackweldDn1000 ?? true,
  };

  // 1. Вид деталей и типы швов
  const seamRaw = (draft.kssSeamType || '').trim().toUpperCase();
  const detailRaw = (draft.kssDetailType || '').trim().toUpperCase();
  if (seamRaw.includes('УШ') || seamRaw.includes('УГЛ')) {
    result.scopeSeamTypes = ['УШ'];
  } else {
    result.scopeSeamTypes = ['СШ'];
  }
  if (detailRaw.includes('Т') || !detailRaw) {
    result.scopeElementCombinations = ['Т+Т', 'Т+СДТ', 'СДТ+СДТ', 'Т+ЗРА'];
  }

  // 2. Слои шва (если выполнен К, Зп, О — распространяется на К, П, Зп, О)
  const layersRaw = (draft.kssWeldLayers || '').toUpperCase();
  const layers: string[] = [];
  if (layersRaw.includes('К')) layers.push('К');
  if (layersRaw.includes('П') && !layersRaw.replace(/ЗП/g, '').includes('П')) {
    // «ЗП» само по себе не означает П, но полный провар К+Зп+О включает подварочный П
  }
  if (layersRaw.includes('К') && (layersRaw.includes('ЗП') || layersRaw.includes('О'))) {
    if (!layers.includes('П')) layers.push('П');
  } else if (layersRaw.replace(/ЗП/g, '').includes('П')) {
    layers.push('П');
  }
  if (layersRaw.includes('ЗП')) layers.push('Зп');
  if (layersRaw.includes('О')) layers.push('О');
  result.scopeWeldLayers = layers.length > 0 ? layers : ['К', 'П', 'Зп', 'О'];

  // 3. Группы сталей по СТО Газпром: 2(М03) распространяется на 1(М01), 2(М03), 1(М01)+2(М03)
  const matRaw = (draft.kssMaterialGrade || '').trim();
  const matUpper = matRaw.toUpperCase();
  const inferredGroup = inferSteelGroupFromGrade(matRaw);
  if (
    matUpper.includes('М03') ||
    matUpper.includes('M03') ||
    inferredGroup === 'М03'
  ) {
    result.scopeSteelGroups = ['1(М01)', '2(М03)', '1(М01)+2(М03)'];
  } else if (
    matUpper.includes('М01') ||
    matUpper.includes('M01') ||
    inferredGroup === 'М01'
  ) {
    result.scopeSteelGroups = ['1(М01)'];
  } else if (
    matUpper.includes('М11') ||
    matUpper.includes('M11') ||
    inferredGroup === 'М11'
  ) {
    result.scopeSteelGroups = ['М11'];
  } else if (inferredGroup) {
    result.scopeSteelGroups = [inferredGroup];
  }

  // 4. Толщина стенки: при S >= 20 -> от 10.0 и выше; при 12 <= S < 20 -> от 0.5*S и выше; при S < 12 -> [0.5*S .. 2*S]
  if (typeof draft.kssWallThicknessMm === 'number' && draft.kssWallThicknessMm > 0) {
    const s = draft.kssWallThicknessMm;
    if (s >= 20) {
      result.scopeMinWallThicknessMm = 10;
      result.scopeMaxWallThicknessMm = undefined;
    } else if (s >= 12) {
      result.scopeMinWallThicknessMm = Math.round(s * 0.5 * 10) / 10;
      result.scopeMaxWallThicknessMm = undefined;
    } else {
      result.scopeMinWallThicknessMm = Math.max(2, Math.round(s * 0.5 * 10) / 10);
      result.scopeMaxWallThicknessMm = Math.round(s * 2 * 10) / 10;
    }
  }

  // 5. Наружный диаметр: от 0.5 * D и выше (для Ø1020 -> от 510 и выше)
  if (typeof draft.kssDiameterMm === 'number' && draft.kssDiameterMm > 0) {
    const d = draft.kssDiameterMm;
    result.scopeMinDiameterMm = Math.round(d * 0.5 * 10) / 10;
    result.scopeMaxDiameterMm = undefined;
  }

  // 6. Положения при сварке (по СТО Газпром: В1 -> В1, Н1; Н45 -> все кроме В2)
  const posRaw = (draft.kssPosition || '').trim().toUpperCase();
  if (posRaw.includes('Н45')) {
    result.scopePositions = ['В1', 'Г', 'Н1', 'Н2', 'Н45', 'П1', 'П2'];
  } else if (posRaw.includes('В1')) {
    result.scopePositions = ['В1', 'Н1'];
  } else if (posRaw.includes('В2')) {
    result.scopePositions = ['В2', 'Н1'];
  } else if (posRaw.includes('П1')) {
    result.scopePositions = ['П1', 'Н1'];
  } else if (posRaw.includes('П2')) {
    result.scopePositions = ['П2', 'Н2'];
  } else if (posRaw.includes('Г')) {
    result.scopePositions = ['Г', 'Н1'];
  } else if (posRaw.includes('Н1')) {
    result.scopePositions = ['Н1'];
  } else if (posRaw.includes('Н2')) {
    result.scopePositions = ['Н2'];
  }

  // 7. Вид соединения / корень шва
  const jointRaw = (draft.kssJointType || '').toLowerCase();
  if (jointRaw.includes('бп')) {
    result.scopeJointRootTypes = ['ос (бп)', 'ос (сп)', 'дс (зк)'];
  } else if (jointRaw.includes('сп')) {
    result.scopeJointRootTypes = ['ос (сп)', 'дс (зк)'];
  } else if (jointRaw.includes('зк')) {
    result.scopeJointRootTypes = ['дс (зк)'];
  }

  // 8. Сварочные материалы и покрытие
  const electrodes = (draft.kssElectrodes || '').trim();
  const coatings = extractCoatingCodesFromText(electrodes);
  if (coatings.length > 0) {
    result.scopeElectrodeCoatings = coatings;
  }
  if (electrodes) {
    result.scopeMaterialsText = `${electrodes} и другие аналоги, внесённые в реестр ПАО «Газпром», в соответствии с Перечнем №1 МТР по сварочному производству`;
  }

  // 9. Сварочное оборудование
  const equip = (draft.kssEquipment || '').trim();
  if (equip) {
    result.scopeEquipmentText = `${equip} и другие аналоги, внесённые в реестр ПАО «Газпром», в соответствии с Перечнем №1 МТР по сварочному производству`;
  }

  return result;
}

/**
 * Формирует компактную сводку области распространения Допускного листа для отображения в таблицах.
 */
export function formatAdmissionSheetScopeSummary(sheet: WelderAdmissionSheet): string {
  const parts: string[] = [];
  const method = sheet.scopeWeldingType || sheet.weldingType;
  if (method) parts.push(method);

  const dRange = formatNumericBoundRange(
    sheet.scopeMinDiameterMm,
    sheet.scopeMaxDiameterMm,
    'Ø'
  );
  if (dRange) parts.push(dRange);

  const sRange = formatNumericBoundRange(
    sheet.scopeMinWallThicknessMm,
    sheet.scopeMaxWallThicknessMm,
    'S'
  );
  if (sRange) parts.push(sRange);

  if (sheet.scopeSteelGroups && sheet.scopeSteelGroups.length > 0) {
    parts.push(sheet.scopeSteelGroups.join(', '));
  }
  if (sheet.scopePositions && sheet.scopePositions.length > 0) {
    parts.push(sheet.scopePositions.join(', '));
  }
  if (sheet.scopeSeamTypes && sheet.scopeSeamTypes.length > 0) {
    parts.push(sheet.scopeSeamTypes.join(', '));
  }
  return parts.join(' · ');
}

/**
 * Синхронизирует устаревшие одиночные поля admissionSheetNumber / admissionSheetDate на профиле сварщика
 * из самого актуального (последнего по дате) допускного листа в массиве admissionSheets.
 */
export function syncLegacyAdmissionSheetFields(welder: WelderProfile): WelderProfile {
  const sheets = welder.admissionSheets || [];
  if (sheets.length === 0) return welder;

  const sorted = [...sheets].sort((a, b) => {
    const da = normalizeDateToISO(a.date || '') || '';
    const db = normalizeDateToISO(b.date || '') || '';
    return db.localeCompare(da);
  });
  const latest = sorted[0];
  return {
    ...welder,
    admissionSheetNumber: latest.number || welder.admissionSheetNumber,
    admissionSheetDate: latest.date || welder.admissionSheetDate,
  };
}

/**
 * Создаёт заготовку нового Допускного листа с предзаполнением данных из карточки сварщика и объекта.
 */
export function createEmptyAdmissionSheet(
  welder?: WelderProfile,
  defaultObjectName = ''
): WelderAdmissionSheet {
  const preferredCert =
    (welder?.naksCerts || []).find((c) => c.isGazpromAttested) ||
    (welder?.naksCerts || [])[0];

  return {
    id: `dl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    number: '',
    date: new Date().toISOString().slice(0, 10),
    objectName: defaultObjectName,
    naksCertNumber: preferredCert?.certNumber || welder?.certNumber || '',
    weldingType: preferredCert?.weldingType || welder?.allowedMethods?.[0] || 'РД',
    ntdAndTechCards:
      'СТО Газпром 15-1.1-002-2023 изм. 1; СТО Газпром 15-1.5-006-2023 изм. 1',
    kssStamps: '',
    kssMaterialGrade: '',
    kssDetailType: 'Т',
    kssSeamType: 'СШ',
    kssWeldLayers: 'К, Зп, О',
    kssDiameterMm: undefined,
    kssWallThicknessMm: undefined,
    kssJointType: 'С; ос(бп)',
    kssPosition: 'В1',
    kssEquipment: '',
    kssElectrodes: '',
    kssFillerWire: '',
    kssShieldingGas: '',
    kssNotes: '',
    controlNtd: 'СТО Газпром 15-1.3-004-2023 изм. 1',
    controlResults: [
      {
        kssStamp: 'ДС-1',
        vikResult: 'удовлетворительно',
        rkResult: 'удовлетворительно',
        uzkResult: 'удовлетворительно',
      },
    ],
    scopeWeldingType: preferredCert?.weldingType || welder?.allowedMethods?.[0] || 'РД',
    scopeElementCombinations: ['Т+Т', 'Т+СДТ', 'СДТ+СДТ', 'Т+ЗРА'],
    scopeSeamTypes: ['СШ'],
    scopeWeldLayers: ['К', 'П', 'Зп', 'О'],
    scopeSteelGroups: [],
    scopeMaterialsText: '',
    scopeElectrodeCoatings: [],
    scopeMinWallThicknessMm: undefined,
    scopeMaxWallThicknessMm: undefined,
    scopeMinDiameterMm: undefined,
    scopeMaxDiameterMm: undefined,
    scopePositions: [],
    scopeJointRootTypes: ['ос (бп)', 'ос (сп)', 'дс (зк)'],
    scopeEquipmentText: '',
    maxWallThicknessRatio: 2.0,
    requireInnerRootBackweldDn1000: true,
    approverTitle: '',
    approverName: '',
    contractorRepTitle: '',
    contractorRepName: '',
    pilRepTitle: '',
    pilRepName: '',
    customerSkRepTitle: '',
    customerSkRepName: '',
  };
}
