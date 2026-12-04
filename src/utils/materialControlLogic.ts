import { LRVItem } from '../types/welding';
import {
  IncomingControlVerdict,
  MaterialBatchAct,
  MaterialControlStatus,
  MaterialItemWithControl,
  MaterialReplacementNotice,
  MaterialWeldingCheckResult,
} from '../types/materialControl';

export const MATERIAL_CONTROL_STATUS_LABELS: Record<MaterialControlStatus, string> = {
  accepted: 'Годен к монтажу',
  partial: 'Частичный допуск',
  rejected: 'Выявлен брак',
  pending: 'Ожидает контроля',
  replaced: 'Заменена по письму',
};

export const INCOMING_CONTROL_VERDICT_LABELS: Record<IncomingControlVerdict, string> = {
  accepted: 'Пройден',
  rejected: 'Не пройден',
  replaced: 'Заменена по письму',
  pending: 'Ожидает контроля',
};

/**
 * Нормализация даты к формату YYYY-MM-DD
 */
export function normalizeDate(dateStr: string): string {
  if (!dateStr) return '';
  const trimmed = dateStr.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  // Обработка ДД.ММ.ГГГГ или ДД.ММ.ГГ
  const parts = trimmed.split('.');
  if (parts.length === 3) {
    const day = parts[0].padStart(2, '0');
    const month = parts[1].padStart(2, '0');
    let year = parts[2];
    if (year.length === 2) year = `20${year}`;
    return `${year}-${month}-${day}`;
  }
  return trimmed;
}

/**
 * Форматирование даты в стандартный вид ДД.ММ.ГГГГ
 */
export function formatDateDisplay(dateStr: string): string {
  if (!dateStr) return '—';
  const iso = normalizeDate(dateStr);
  const parts = iso.split('-');
  if (parts.length === 3) {
    return `${parts[2]}.${parts[1]}.${parts[0]}`;
  }
  return dateStr;
}

/**
 * Пересчёт баланса объёма и сводного статуса входного контроля позиции
 */
export function calculateMaterialControlBalance(
  totalSpecQty: number,
  batches: MaterialBatchAct[]
): {
  controlStatus: MaterialControlStatus;
  acceptedQty: number;
  rejectedQty: number;
  replacedQty: number;
  pendingQty: number;
} {
  let acceptedQty = 0;
  let rejectedQty = 0;
  let replacedQty = 0;

  for (const batch of batches) {
    if (batch.verdict === 'accepted') {
      acceptedQty += batch.quantity;
    } else if (batch.verdict === 'rejected') {
      rejectedQty += batch.quantity;
    } else if (batch.verdict === 'replaced') {
      replacedQty += batch.quantity;
    }
  }

  const processedQty = acceptedQty + rejectedQty + replacedQty;
  const pendingQty = Math.max(0, totalSpecQty - processedQty);

  let controlStatus: MaterialControlStatus = 'pending';

  if (batches.length === 0 || (acceptedQty === 0 && rejectedQty === 0 && replacedQty === 0)) {
    controlStatus = 'pending';
  } else if (rejectedQty > 0) {
    controlStatus = 'rejected';
  } else if (totalSpecQty > 0 && replacedQty >= totalSpecQty && acceptedQty === 0) {
    controlStatus = 'replaced';
  } else if (totalSpecQty > 0 && acceptedQty + replacedQty >= totalSpecQty) {
    controlStatus = 'accepted';
  } else if (totalSpecQty === 0 && acceptedQty > 0) {
    controlStatus = 'accepted';
  } else if (totalSpecQty === 0 && replacedQty > 0) {
    controlStatus = 'replaced';
  } else {
    controlStatus = 'partial';
  }

  return {
    controlStatus,
    acceptedQty,
    rejectedQty,
    replacedQty,
    pendingQty,
  };
}

/**
 * Проверка возможности вовлечения материала в сварку стыка на указанную дату
 */
export function verifyMaterialForWelding(
  material: MaterialItemWithControl,
  batchId?: string,
  weldDate?: string
): MaterialWeldingCheckResult {
  // 1. Проверка общего наличия актов
  if (!material.batches || material.batches.length === 0) {
    return {
      isAllowed: false,
      blockReason: 'Материал не имеет утверждённых актов входного контроля',
      availableQuantity: 0,
    };
  }

  // 2. Поиск партии
  const targetBatch = batchId
    ? material.batches.find((b) => b.id === batchId)
    : material.batches.find((b) => b.verdict === 'accepted');

  if (!targetBatch) {
    return {
      isAllowed: false,
      blockReason: 'Не найдена допущенная к монтажу партия материала',
      availableQuantity: 0,
    };
  }

  if (targetBatch.verdict !== 'accepted') {
    const reason =
      targetBatch.verdict === 'rejected'
        ? 'Выбранная партия забракована на входном контроле'
        : 'Партия ожидает входного контроля';
    return {
      isAllowed: false,
      blockReason: reason,
      availableQuantity: 0,
    };
  }

  // 3. Хронологический контроль: дата сварки >= дата акта входного контроля
  if (weldDate && targetBatch.actDate) {
    const normWeld = normalizeDate(weldDate);
    const normAct = normalizeDate(targetBatch.actDate);
    if (normWeld < normAct) {
      return {
        isAllowed: false,
        blockReason: `Дата сварки (${formatDateDisplay(normWeld)}) предшествует дате акта входного контроля № ${targetBatch.actNumber} от ${formatDateDisplay(normAct)}`,
        earliestAllowedDate: targetBatch.actDate,
        availableQuantity: targetBatch.quantity,
      };
    }
  }

  return {
    isAllowed: true,
    earliestAllowedDate: targetBatch.actDate,
    availableQuantity: targetBatch.quantity,
  };
}

/**
 * Расщепление позиции спецификации при частичной отбраковке и согласовании замены
 * Пример: из 20 кранов 1 забракован и заменён на аналог по письму.
 */
export function splitMaterialForPartialReplacement(params: {
  originalMaterial: LRVItem | MaterialItemWithControl;
  rejectedBatchId: string;
  replacedQuantity: number;
  replacementNotice: Omit<MaterialReplacementNotice, 'originalMaterialId' | 'originalMaterialCode' | 'replacedQuantity'>;
  replacementCustomFields: {
    lrvCode: string;
    shortName: string;
    material: string;
    ntd: string;
    manufacturer?: string;
    replacementBatch: Omit<MaterialBatchAct, 'id' | 'materialId' | 'quantity' | 'unit'>;
  };
}): {
  updatedOriginal: MaterialItemWithControl;
  replacementItem: MaterialItemWithControl;
} {
  const { originalMaterial, rejectedBatchId, replacedQuantity, replacementNotice, replacementCustomFields } = params;

  // 1. Обновляем исходную партию: помечаем статус replaced
  const updatedBatches = (originalMaterial.batches || []).map((batch) => {
    if (batch.id === rejectedBatchId) {
      return {
        ...batch,
        verdict: 'replaced' as const,
        replacementLetter: replacementNotice.letterNumber,
        replacementDate: replacementNotice.letterDate,
      };
    }
    return batch;
  });

  const originalBalance = calculateMaterialControlBalance(
    (originalMaterial.totalSpecQty ?? originalMaterial.specQty),
    updatedBatches
  );

  const updatedOriginal: MaterialItemWithControl = {
    ...originalMaterial,

    totalSpecQty: originalMaterial.totalSpecQty ?? originalMaterial.specQty,
    batches: updatedBatches,
    ...originalBalance,
  };

  // 2. Создаем новую дочернюю позицию-аналог для замененного количества
  const replacementItemId = `mat-repl-${Date.now()}`;
  const replacementBatchId = `batch-repl-${Date.now()}`;

  const replacementBatch: MaterialBatchAct = {
    id: replacementBatchId,
    materialId: replacementItemId,
    ...replacementCustomFields.replacementBatch,
    quantity: replacedQuantity,
    unit: originalMaterial.unit,
  };

  const replacementBalance = calculateMaterialControlBalance(replacedQuantity, [replacementBatch]);

  const replacementItem: MaterialItemWithControl = {
    ...originalMaterial,

    id: replacementItemId,
    lrvCode: replacementCustomFields.lrvCode,
    shortName: replacementCustomFields.shortName,
    material: replacementCustomFields.material,
    ntd: replacementCustomFields.ntd,
    manufacturer: replacementCustomFields.manufacturer || originalMaterial.manufacturer,
    specQty: replacedQuantity,
    totalSpecQty: replacedQuantity,
    parentMaterialId: originalMaterial.id,
    batches: [replacementBatch],
    replacementNotice: {
      ...replacementNotice,
      originalMaterialId: originalMaterial.id,
      originalMaterialCode: originalMaterial.lrvCode,
      replacedQuantity,
    },
    ...replacementBalance,
  };

  return {
    updatedOriginal,
    replacementItem,
  };
}

export interface EffectiveLrvFields {
  isSubstituted: boolean;
  effective: {
    lrvCode: string;
    shortName: string;
    fullName?: string;
    material: string;
    ntd: string;
    manufacturer?: string;
    diameterMm: number;
    wallThickness: number;
  };
  projectBaseline: {
    lrvCode: string;
    shortName: string;
    fullName?: string;
    material: string;
    ntd: string;
    manufacturer?: string;
    diameterMm: number;
    wallThickness: number;
  };
  notice?: MaterialReplacementNotice;
}

/**
 * Разрешает приоритетные реквизиты позиции ЛРВ с учётом замены на непроектный материал.
 * Исходные проектные поля на самом LRVItem остаются нетронутыми и доступны в projectBaseline.
 */
export function resolveEffectiveLrvFields(item: LRVItem): EffectiveLrvFields {
  const projectBaseline = {
    lrvCode: item.lrvCode,
    shortName: item.shortName,
    fullName: item.fullName,
    material: item.material,
    ntd: item.ntd,
    manufacturer: item.manufacturer,
    diameterMm: item.diameterMm,
    wallThickness: item.wallThickness,
  };

  const notice = item.replacementNotice;
  const isSubstituted = Boolean(
    notice &&
      notice.isNonProjectSubstitution &&
      notice.isActive !== false &&
      (notice.replacementShortName ||
        notice.replacementMaterial ||
        notice.replacementNtd ||
        notice.replacementLrvCode ||
        notice.replacementManufacturer ||
        notice.replacementDiameterMm ||
        notice.replacementWallThickness)
  );

  if (!isSubstituted || !notice) {
    return {
      isSubstituted: false,
      effective: { ...projectBaseline },
      projectBaseline,
      notice,
    };
  }

  return {
    isSubstituted: true,
    effective: {
      lrvCode: notice.replacementLrvCode?.trim() || item.lrvCode,
      shortName: notice.replacementShortName?.trim() || item.shortName,
      fullName: notice.replacementFullName?.trim() || item.fullName,
      material: notice.replacementMaterial?.trim() || item.material,
      ntd: notice.replacementNtd?.trim() || item.ntd,
      manufacturer: notice.replacementManufacturer?.trim() || item.manufacturer,
      diameterMm:
        notice.replacementDiameterMm !== undefined && notice.replacementDiameterMm > 0
          ? notice.replacementDiameterMm
          : item.diameterMm,
      wallThickness:
        notice.replacementWallThickness !== undefined && notice.replacementWallThickness > 0
          ? notice.replacementWallThickness
          : item.wallThickness,
    },
    projectBaseline,
    notice,
  };
}

export interface NonProjectSubstitutionInput {
  letterNumber: string;
  letterDate: string;
  approvedBy: string;
  reason: string;
  replacementLrvCode?: string;
  replacementShortName?: string;
  replacementFullName?: string;
  replacementMaterial?: string;
  replacementNtd?: string;
  replacementManufacturer?: string;
  replacementDiameterMm?: number;
  replacementWallThickness?: number;
}

/**
 * Применяет непроектную замену поверх проектной позиции ЛРВ без перезаписи базовых проектных полей.
 */
export function applyNonProjectSubstitution(
  item: LRVItem,
  input: NonProjectSubstitutionInput
): LRVItem {
  return {
    ...item,
    replacementLetter: input.letterNumber.trim(),
    replacementDate: input.letterDate.trim(),
    replacementNotice: {
      letterNumber: input.letterNumber.trim(),
      letterDate: input.letterDate.trim(),
      approvedBy: input.approvedBy.trim(),
      originalMaterialId: item.id,
      originalMaterialCode: item.lrvCode,
      replacedQuantity: item.totalSpecQty ?? item.specQty ?? 0,
      reason: input.reason.trim(),
      isActive: true,
      isNonProjectSubstitution: true,
      replacementLrvCode: input.replacementLrvCode?.trim() || undefined,
      replacementShortName: input.replacementShortName?.trim() || undefined,
      replacementFullName: input.replacementFullName?.trim() || undefined,
      replacementMaterial: input.replacementMaterial?.trim() || undefined,
      replacementNtd: input.replacementNtd?.trim() || undefined,
      replacementManufacturer: input.replacementManufacturer?.trim() || undefined,
      replacementDiameterMm:
        input.replacementDiameterMm && input.replacementDiameterMm > 0
          ? input.replacementDiameterMm
          : undefined,
      replacementWallThickness:
        input.replacementWallThickness && input.replacementWallThickness > 0
          ? input.replacementWallThickness
          : undefined,
    },
  };
}

/**
 * Отключает активную замену на непроектный материал и возвращает приоритет исходным проектным данным.
 */
export function clearNonProjectSubstitution(item: LRVItem): LRVItem {
  return {
    ...item,
    replacementNotice: undefined,
  };
}

