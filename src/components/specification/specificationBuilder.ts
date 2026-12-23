import type {
  FacilityObject,
  LRVItem,
  ProjectLineItem,
  WeldJoint,
} from '../../types/welding';
import type {
  LineSpecSectionNo,
  LineSpecificationItemRecord,
} from '../../api/lineSpecificationsApi';
import {
  cleanPunctuationEdges,
  formatRdCodeWithSvokRevision,
} from '../incomingControl/print/printFormatters';
import { resolveLrvDisplayFullName } from '../../utils/lrvMaterialHelpers';

/**
 * Классифицирует элемент ЛРВ в один из 3 блоков Формы 1 ГОСТ 32569-2013:
 * 1 — Сведения о трубопроводах (только трубы)
 * 2 — Фасонные детали, фланцы, арматура и другие соединения (участвуют в сварке / арматура)
 * 3 — Крепёжные детали, прокладки, опоры, пробки, заземление (не участвуют в сварке)
 */
export function classifyLrvSection(item: Pick<LRVItem, 'masterSubcategory' | 'shortName' | 'fullName' | 'category'>): LineSpecSectionNo {
  const cat = String(item.category || '').trim().toLowerCase();
  const sub = String(item.masterSubcategory || '').trim().toLowerCase();
  const title = `${item.shortName || ''} ${item.fullName || ''}`.trim().toLowerCase();

  if (
    cat === 'труба' ||
    sub === 'tube' ||
    sub === 'труба' ||
    /^труб[аы](?:$|\s|[,.;(])/u.test(title)
  ) {
    return 1;
  }
  if (
    cat === 'отвод' ||
    cat === 'переход' ||
    cat === 'тройник' ||
    cat === 'зра' ||
    cat === 'кран' ||
    cat === 'фланец' ||
    cat === 'заглушка' ||
    cat === 'штуцер' ||
    cat === 'бобышка' ||
    sub === 'sdt' ||
    sub === 'zra' ||
    sub === 'flange' ||
    sub === 'weldolet' ||
    /(?:^|[\s,.;(-])(отвод|тройник|переход|фланец|заглушк|клапан|кран|задвижк|вентил|компенсатор|бобышк|штуцер|муфт|патрубок|днищ|затвор)/u.test(
      title
    )
  ) {
    return 2;
  }
  return 3;
}

/**
 * Форматирует PN в МПа с автоматическим расчётом (кгс/см²):
 * «12,5» -> «12,5 (125)», «16» -> «16,0 (160)».
 */
export function formatPnMpaWithKgf(raw?: string | null): string {
  const clean = cleanPunctuationEdges(raw);
  if (!clean) return '';
  if (/\([^)]*\)/.test(clean)) return clean;
  const numMatch = clean.replace(',', '.').match(/\d+(?:\.\d+)?/);
  if (!numMatch) return clean;
  const val = parseFloat(numMatch[0]);
  if (!Number.isFinite(val) || val <= 0) return clean;
  const mpaStr = val.toFixed(1).replace('.', ',');
  const kgf = Math.round(val * 10);
  return `${mpaStr} (${kgf})`;
}

/**
 * Форматирует количество трубы в метрах с 3 знаками после запятой (напр. «21,675 м»).
 */
export function formatPipeMetersRu(meters: number): string {
  if (!Number.isFinite(meters) || meters <= 0) return '0,000 м';
  return `${meters.toFixed(3).replace('.', ',')} м`;
}

function formatNumberClean(n?: number | null): string {
  if (n === undefined || n === null || !Number.isFinite(n) || n <= 0) return '';
  return String(Number(n.toFixed(2))).replace('.', ',');
}

export function formatLrvPipeSize(item: Pick<LRVItem, 'diameterMm' | 'wallThickness'>): string {
  const d = formatNumberClean(item.diameterMm);
  const s = formatNumberClean(item.wallThickness);
  if (d && s) return `${d}×${s}`;
  return d;
}

export function formatLrvDnSize(item: Pick<LRVItem, 'dn1' | 'dn2' | 'diameterMm' | 'diameterMm2'>): string {
  const d1 = formatNumberClean(item.dn1) || formatNumberClean(item.diameterMm);
  const d2 = formatNumberClean(item.dn2) || formatNumberClean(item.diameterMm2);
  if (d1 && d2 && d2 !== d1) return `${d1}×${d2}`;
  return d1;
}

export function formatLrvMaterialNtd(item: Pick<LRVItem, 'material' | 'ntd'>): string {
  return [cleanPunctuationEdges(item.material), cleanPunctuationEdges(item.ntd)]
    .filter(Boolean)
    .join(', ');
}

function parseLengthMeters(raw?: string | null): number {
  const clean = String(raw || '').replace(',', '.').trim();
  if (!clean) return 0;
  const m = clean.match(/\d+(?:\.\d+)?/);
  if (!m) return 0;
  const val = parseFloat(m[0]);
  return Number.isFinite(val) && val > 0 ? val : 0;
}

function estimateJointEndsPerPiece(
  item: Pick<LRVItem, 'category' | 'masterSubcategory' | 'shortName' | 'fullName'>
): number {
  const cat = String(item.category || '').trim().toLowerCase();
  const sub = String(item.masterSubcategory || '').trim().toLowerCase();
  const title = `${item.shortName || ''} ${item.fullName || ''}`.toLowerCase();
  if (cat === 'тройник' || sub === 'тройник' || /(?:^|[\s,.;(-])тройник/u.test(title)) return 3;
  if (
    cat === 'фланец' ||
    cat === 'заглушка' ||
    sub === 'фланец' ||
    sub === 'заглушка' ||
    /(?:^|[\s,.;(-])(фланец|заглушк|днищ)/u.test(title)
  ) {
    return 1;
  }
  return 2;
}

export function buildSpecificationItemFromLrv(
  lrv: LRVItem,
  sectionNo: LineSpecSectionNo,
  positionNumber: string,
  quantityText?: string,
  sortOrder = 0
): LineSpecificationItemRecord {
  const name = cleanPunctuationEdges(resolveLrvDisplayFullName(lrv));
  const sizeText =
    sectionNo === 1
      ? formatLrvPipeSize(lrv)
      : sectionNo === 2
        ? formatLrvDnSize(lrv)
        : '';
  const pnText = sectionNo === 2 ? formatPnMpaWithKgf(lrv.pnMpa) : '';
  const materialNtd = formatLrvMaterialNtd(lrv);
  const fallbackQty =
    sectionNo === 1
      ? formatPipeMetersRu(Number(lrv.specQty || 0))
      : `${lrv.specQty || 1} ${lrv.unit || 'шт'}`;

  return {
    id: `spec-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    sectionNo,
    positionNumber,
    lrvCode: lrv.lrvCode,
    name,
    sizeText,
    pnText,
    materialNtd,
    quantityText: quantityText || fallbackQty,
    sortOrder,
  };
}

/**
 * Автоматически формирует стартовый черновик Спецификации Формы 1 (ГОСТ 32569-2013)
 * по фактическим стыкам линии с защитой от двойного счёта деталей и труб.
 */
export function buildInitialLineSpecificationItems(params: {
  line: ProjectLineItem;
  joints: WeldJoint[];
  lrvCatalog: LRVItem[];
}): LineSpecificationItemRecord[] {
  const { line, joints, lrvCatalog } = params;
  const lineJoints = joints.filter(
    (j) =>
      (line.uniqueLineId && j.uniqueLineId === line.uniqueLineId) ||
      (j.rdCode === line.rdCode && j.lineNumber === line.lineNumber)
  );

  const lrvByCode = new Map<string, LRVItem>();
  for (const item of lrvCatalog) {
    if (line.rdCode && item.rdCode && item.rdCode !== line.rdCode) continue;
    const key = cleanPunctuationEdges(item.lrvCode).toUpperCase();
    if (key) lrvByCode.set(key, item);
  }
  // Фолбэк по всему каталогу, если код ЛРВ указан без совпадения шифра РД
  for (const item of lrvCatalog) {
    const key = cleanPunctuationEdges(item.lrvCode).toUpperCase();
    if (key && !lrvByCode.has(key)) lrvByCode.set(key, item);
  }

  interface Agg {
    lrvCode: string;
    lrv?: LRVItem;
    fallbackName: string;
    fallbackMaterial: string;
    fallbackNtd: string;
    fallbackDiameter: number;
    fallbackWall: number;
    mentions: number;
    uniqueFactoryNumbers: Set<string>;
    lengthSumMeters: number;
    seenLengthKeys: Set<string>;
  }

  const aggs = new Map<string, Agg>();

  const recordElement = (
    rawCode: string,
    name: string,
    material: string,
    ntd: string,
    diameterMm: number,
    wallThickness: number,
    factoryNo?: string,
    lengthStr?: string
  ) => {
    const code = cleanPunctuationEdges(rawCode);
    const cleanName = cleanPunctuationEdges(name);
    const key = (code || cleanName).toUpperCase();
    if (!key) return;

    let agg = aggs.get(key);
    if (!agg) {
      agg = {
        lrvCode: code,
        lrv: code ? lrvByCode.get(code.toUpperCase()) : undefined,
        fallbackName: cleanName || code,
        fallbackMaterial: cleanPunctuationEdges(material),
        fallbackNtd: cleanPunctuationEdges(ntd),
        fallbackDiameter: diameterMm,
        fallbackWall: wallThickness,
        mentions: 0,
        uniqueFactoryNumbers: new Set<string>(),
        lengthSumMeters: 0,
        seenLengthKeys: new Set<string>(),
      };
      aggs.set(key, agg);
    }

    agg.mentions += 1;
    const fNo = cleanPunctuationEdges(factoryNo);
    if (fNo) agg.uniqueFactoryNumbers.add(fNo.toLowerCase());

    const lenM = parseLengthMeters(lengthStr);
    if (lenM > 0) {
      // Дедупликация длины по заводскому номеру (если указан)
      const lenKey = fNo ? `${fNo.toLowerCase()}::${lenM}` : `m-${agg.mentions}-${lenM}`;
      if (!agg.seenLengthKeys.has(lenKey)) {
        agg.seenLengthKeys.add(lenKey);
        agg.lengthSumMeters += lenM;
      }
    }
  };

  for (const j of lineJoints) {
    recordElement(
      j.lrv1Code,
      j.elem1Name,
      j.elem1Material,
      j.elem1Ntd,
      j.elem1DiameterMm || j.diameterMm,
      j.elem1WallThickness || j.wallThickness,
      j.elem1FactoryNumber || j.elem1SerialNumber,
      j.elem1Length
    );
    recordElement(
      j.lrv2Code,
      j.elem2Name,
      j.elem2Material,
      j.elem2Ntd,
      j.elem2DiameterMm || j.diameterMm,
      j.elem2WallThickness || j.wallThickness,
      j.elem2FactoryNumber || j.elem2SerialNumber,
      j.elem2Length
    );
  }

  const sec1: LineSpecificationItemRecord[] = [];
  const sec2: LineSpecificationItemRecord[] = [];

  for (const agg of aggs.values()) {
    const pseudoLrv = agg.lrv || {
      shortName: agg.fallbackName,
      fullName: agg.fallbackName,
      diameterMm: agg.fallbackDiameter,
      wallThickness: agg.fallbackWall,
      material: agg.fallbackMaterial,
      ntd: agg.fallbackNtd,
    };
    const sectionNo = classifyLrvSection(pseudoLrv) === 1 ? 1 : 2;

    if (sectionNo === 1) {
      const meters =
        agg.lengthSumMeters > 0
          ? agg.lengthSumMeters
          : Number(agg.lrv?.specQty || 0);
      sec1.push({
        id: `auto-1-${agg.lrvCode || agg.fallbackName}-${sec1.length}`,
        sectionNo: 1,
        positionNumber: '',
        lrvCode: agg.lrvCode || undefined,
        name: cleanPunctuationEdges(
          agg.lrv ? resolveLrvDisplayFullName(agg.lrv) : agg.fallbackName
        ),
        sizeText: formatLrvPipeSize(pseudoLrv),
        pnText: '',
        materialNtd: formatLrvMaterialNtd(pseudoLrv),
        quantityText: formatPipeMetersRu(meters),
        sortOrder: 0,
      });
    } else {
      const ends = estimateJointEndsPerPiece(pseudoLrv);
      const qtyPieces =
        agg.uniqueFactoryNumbers.size > 0
          ? agg.uniqueFactoryNumbers.size
          : Math.max(1, Math.ceil(agg.mentions / ends));
      sec2.push({
        id: `auto-2-${agg.lrvCode || agg.fallbackName}-${sec2.length}`,
        sectionNo: 2,
        positionNumber: '',
        lrvCode: agg.lrvCode || undefined,
        name: cleanPunctuationEdges(
          agg.lrv ? resolveLrvDisplayFullName(agg.lrv) : agg.fallbackName
        ),
        sizeText: formatLrvDnSize({
          dn1: agg.lrv?.dn1,
          dn2: agg.lrv?.dn2,
          diameterMm: pseudoLrv.diameterMm,
          diameterMm2: agg.lrv?.diameterMm2,
        }),
        pnText: formatPnMpaWithKgf(agg.lrv?.pnMpa),
        materialNtd: formatLrvMaterialNtd(pseudoLrv),
        quantityText: `${qtyPieces} ${agg.lrv?.unit || 'шт'}`,
        sortOrder: 0,
      });
    }
  }

  return renumberSpecificationItems([...sec1, ...sec2]);
}

/**
 * Сквозная перенумерация позиций 1..N в порядке Блок 1 -> Блок 2 -> Блок 3.
 */
export function renumberSpecificationItems(
  items: LineSpecificationItemRecord[]
): LineSpecificationItemRecord[] {
  const ordered = [
    ...items.filter((i) => i.sectionNo === 1),
    ...items.filter((i) => i.sectionNo === 2),
    ...items.filter((i) => i.sectionNo === 3),
  ];
  return ordered.map((item, idx) => ({
    ...item,
    positionNumber: String(idx + 1),
    sortOrder: idx,
  }));
}

export function buildSpecificationLineLabel(
  line: ProjectLineItem,
  facility?: FacilityObject
): string {
  const rdWithRev = formatRdCodeWithSvokRevision(
    line.rdCode,
    { facilityId: facility?.id || '', objectName: line.objectName || facility?.name || '' },
    facility ? [facility] : []
  );
  return `${rdWithRev || line.rdCode} линии ${line.lineNumber}`;
}
