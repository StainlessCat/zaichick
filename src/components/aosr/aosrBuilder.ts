import type {
  FacilityObject,
  FacilityOrganizationRequisites,
  LRVItem,
  ProjectLineItem,
  WeldJoint,
  WeldingMaterialCertificate,
} from '../../types/welding';
import type { LineSpecificationItemRecord } from '../../api/lineSpecificationsApi';
import { calculateLineActualLength } from '../../utils/lineLengthCalc';
import { buildInitialLineSpecificationItems } from '../specification/specificationBuilder';
import {
  cleanPunctuationEdges,
  formatRdCodeWithSvokRevision,
} from '../incomingControl/print/printFormatters';
import type { AosrDraft, AosrLengthRow } from './aosrTypes';

const MONTHS_GENITIVE_RU = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];

export function formatAosrDateParts(isoDate?: string | null): {
  day: string;
  month: string;
  year2: string;
  year4: string;
  dotted: string;
  fullRu: string;
} {
  const clean = (isoDate || '').trim();
  let year4 = '';
  let monthNum = '';
  let day = '';

  const isoMatch = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    year4 = isoMatch[1];
    monthNum = isoMatch[2];
    day = isoMatch[3];
  } else {
    const ruMatch = clean.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})/);
    if (ruMatch) {
      day = ruMatch[1].padStart(2, '0');
      monthNum = ruMatch[2].padStart(2, '0');
      year4 = ruMatch[3].length === 2 ? `20${ruMatch[3]}` : ruMatch[3];
    }
  }

  if (!year4 || !monthNum || !day) {
    return {
      day: '___',
      month: '____________',
      year2: '___',
      year4: '20__',
      dotted: '',
      fullRu: '',
    };
  }
  const monthIdx = parseInt(monthNum, 10) - 1;
  const month = MONTHS_GENITIVE_RU[monthIdx] || monthNum;
  return {
    day,
    month,
    year2: year4.slice(-2),
    year4,
    dotted: `${day}.${monthNum}.${year4}`,
    fullRu: `«${day}» ${month} ${year4} г.`,
  };
}

export function formatOrgHeaderLine(org?: FacilityOrganizationRequisites | null): string {
  if (!org) return '';
  const name = cleanPunctuationEdges(org.shortName || org.fullName);
  const parts: string[] = [];
  if (name) parts.push(name);
  if (org.ogrn?.trim()) parts.push(`ОГРН ${org.ogrn.trim()}`);
  if (org.inn?.trim()) parts.push(`ИНН ${org.inn.trim()}`);
  if (org.legalAddress?.trim()) parts.push(org.legalAddress.trim());
  if (org.phone?.trim()) parts.push(`тел. ${org.phone.trim()}`);
  if (org.sroName?.trim()) {
    const sroParts = [org.sroName.trim()];
    if (org.sroOgrn?.trim()) sroParts.push(`ОГРН ${org.sroOgrn.trim()}`);
    if (org.sroInn?.trim()) sroParts.push(`ИНН ${org.sroInn.trim()}`);
    parts.push(sroParts.join(', '));
  }
  return parts.join(', ');
}

export function formatOrgRepLine(
  org?: FacilityOrganizationRequisites | null,
  includeOrgRequisites = false
): { details: string; shortName: string } {
  if (!org) return { details: '', shortName: '' };
  const repName = cleanPunctuationEdges(org.representativeName);
  const pos = cleanPunctuationEdges(org.representativePosition);
  const orgName = cleanPunctuationEdges(org.shortName || org.fullName);
  const order = cleanPunctuationEdges(org.representativeOrder);

  const head = [pos, orgName, repName].filter(Boolean).join(' ');
  const parts: string[] = [];
  if (head) parts.push(head);
  if (order) parts.push(order);

  if (includeOrgRequisites) {
    if (org.ogrn?.trim()) parts.push(`ОГРН ${org.ogrn.trim()}`);
    if (org.inn?.trim()) parts.push(`ИНН ${org.inn.trim()}`);
    if (org.legalAddress?.trim()) parts.push(org.legalAddress.trim());
  }

  return {
    details: parts.join(', '),
    shortName: repName,
  };
}

function formatLenRu(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return '0';
  return Number(val.toFixed(3)).toString().replace('.', ',');
}

function parseLenNumber(raw: string): number {
  const num = parseFloat(String(raw || '').replace(',', '.').trim());
  return Number.isFinite(num) && num > 0 ? num : 0;
}

export function formatAosrWorkPoint1Text(draft: Pick<
  AosrDraft,
  'workIntroText' | 'lengthRows' | 'totalConstructionLengthM'
>): string {
  const segments = draft.lengthRows
    .filter((r) => r.diameterLabel.trim() || parseLenNumber(r.pipesLengthM) > 0 || parseLenNumber(r.constructionLengthM) > 0)
    .map((r) => {
      const d = r.diameterLabel.trim();
      const pLen = r.pipesLengthM.trim();
      const cLen = r.constructionLengthM.trim();
      if (d && pLen && cLen) {
        return `Ø${d} — ${pLen} м (Lстр — ${cLen} м)`;
      }
      if (d && cLen) {
        return `Ø${d} (Lстр — ${cLen} м)`;
      }
      if (d && pLen) {
        return `Ø${d} — ${pLen} м`;
      }
      return '';
    })
    .filter(Boolean);

  const intro = draft.workIntroText.trim();
  const totalStr = draft.totalConstructionLengthM.trim();
  const totalPart = totalStr ? `Общая строительная длина Lстр = ${totalStr} м.` : '';

  return [
    intro ? (intro.endsWith('.') ? intro : `${intro}.`) : '',
    segments.length > 0 ? `${segments.join('; ')}.` : '',
    totalPart,
  ]
    .filter(Boolean)
    .join(' ');
}

export function recomputeAosrTotalLength(rows: AosrLengthRow[]): string {
  const sum = rows.reduce((acc, r) => acc + parseLenNumber(r.constructionLengthM), 0);
  return sum > 0 ? formatLenRu(sum) : '';
}

const KNOWN_NTD_FULL_TITLES: Record<string, string> = {
  'СТО Газпром 15-1.1-002-2023':
    'СТО Газпром 15-1.1-002-2023 «Сварка и неразрушающий контроль сварных соединений. Технологии сварки промысловых и магистральных трубопроводов»',
  'СТО Газпром 15-1.3-004-2023':
    'СТО Газпром 15-1.3-004-2023 «Неразрушающий контроль сварных соединений при строительстве и ремонте промысловых и магистральных газопроводов»',
  'ГОСТ 32569-2013':
    'ГОСТ 32569-2013 «Трубопроводы технологические стальные. Требования к устройству и эксплуатации на взрывопожароопасных и химически опасных производствах»',
};

function expandNtdTitle(ntdRaw?: string | null): string {
  const clean = cleanPunctuationEdges(ntdRaw);
  if (!clean) return '';
  for (const [key, full] of Object.entries(KNOWN_NTD_FULL_TITLES)) {
    if (clean.toLowerCase().startsWith(key.toLowerCase())) {
      return full;
    }
  }
  return clean;
}

export function buildDefaultAosrDraft(params: {
  facility?: FacilityObject | null;
  line: ProjectLineItem;
  joints: WeldJoint[];
  lrvCatalog: LRVItem[];
  weldingMaterials?: WeldingMaterialCertificate[];
  specItems?: LineSpecificationItemRecord[] | null;
}): AosrDraft {
  const { facility, line, joints, lrvCatalog, specItems } = params;

  const lineJoints = joints.filter(
    (j) =>
      (line.uniqueLineId && j.uniqueLineId === line.uniqueLineId) ||
      (j.rdCode === line.rdCode && j.lineNumber === line.lineNumber)
  );

  // 1. Номер акта и дата
  const rdSuffix = (line.rdCode || '').split('.').pop()?.trim() || line.rdCode || '';
  const actNumber = [rdSuffix, line.lineNumber].filter(Boolean).join('-');
  const todayIso = new Date().toISOString().slice(0, 10);

  // 2. Длины по диаметрам из расчёта перечня линий (calculateLineActualLength)
  const lrvByCodeMap = new Map<string, LRVItem>();
  for (const item of lrvCatalog) {
    const k = (item.lrvCode || '').trim().toUpperCase();
    if (k && !lrvByCodeMap.has(k)) lrvByCodeMap.set(k, item);
  }
  const lengthSummary = calculateLineActualLength(lineJoints, lrvByCodeMap);
  const wallByDiameter = new Map<number, number>();
  for (const j of lineJoints) {
    if (j.diameterMm > 0 && j.wallThickness > 0 && !wallByDiameter.has(j.diameterMm)) {
      wallByDiameter.set(j.diameterMm, j.wallThickness);
    }
  }

  const lengthRows: AosrLengthRow[] = lengthSummary.byDiameter.map((b, idx) => {
    const wt = wallByDiameter.get(b.diameterMm);
    const dStr = String(b.diameterMm).replace('.', ',');
    const diameterLabel = wt ? `${dStr}×${String(wt).replace('.', ',')}` : dStr;
    const autoPipes = formatLenRu(b.pipesLengthM);
    const autoConstr = formatLenRu(b.totalLengthM);
    return {
      id: `len-${idx}-${b.diameterMm}`,
      diameterLabel,
      pipesLengthM: autoPipes,
      constructionLengthM: autoConstr,
      autoPipesLengthM: autoPipes,
      autoConstructionLengthM: autoConstr,
      isManualPipes: false,
      isManualConstruction: false,
    };
  });

  const autoTotalConstr =
    lengthSummary.totalLengthM > 0 ? formatLenRu(lengthSummary.totalLengthM) : '';

  // 3. Пункт 1 — заголовок работ
  const productPart = line.product?.trim() ? ` «${line.product.trim()}»` : '';
  const workIntroText = `Монтаж технологического трубопровода линии ${line.lineNumber}${productPart}`;

  // 4. Организации и представители из Паспорта объекта
  const orgs = facility?.organizations;
  const contractorName = cleanPunctuationEdges(
    orgs?.contractor?.shortName || orgs?.contractor?.fullName
  );
  const workMode = 'contractor' as const;

  const svokEntry = facility?.rdCodes?.find(
    (r) => r.code.trim().toLowerCase() === (line.rdCode || '').trim().toLowerCase()
  );
  const rdWithRev = formatRdCodeWithSvokRevision(
    line.rdCode,
    { facilityId: facility?.id || '', objectName: line.objectName },
    facility ? [facility] : []
  );

  // 5. Пункт 3 — материалы из Спецификации линии + сварочные материалы стыков
  const effectiveSpecItems =
    specItems && specItems.length > 0
      ? specItems
      : buildInitialLineSpecificationItems({ line, joints: lineJoints, lrvCatalog });

  // Собираем заводские номера ЗРА по lrvCode на этой линии
  const factoryNumsByLrv = new Map<string, Set<string>>();
  for (const j of lineJoints) {
    const addFn = (code?: string, fn?: string) => {
      const k = (code || '').trim().toUpperCase();
      const v = (fn || '').trim();
      if (!k || !v) return;
      if (!factoryNumsByLrv.has(k)) factoryNumsByLrv.set(k, new Set());
      factoryNumsByLrv.get(k)!.add(v);
    };
    addFn(j.lrv1Code, j.elem1FactoryNumber);
    addFn(j.lrv2Code, j.elem2FactoryNumber);
  }

  const materialsLines: string[] = [];
  for (const it of effectiveSpecItems) {
    const codeKey = (it.lrvCode || '').trim().toUpperCase();
    const lrv = codeKey
      ? lrvCatalog.find((c) => c.lrvCode.trim().toUpperCase() === codeKey)
      : undefined;
    const isZra = lrv?.category === 'ЗРА' || lrv?.masterSubcategory === 'zra';
    const fns = isZra && codeKey ? Array.from(factoryNumsByLrv.get(codeKey) || []) : [];
    const fnPart = fns.length > 0 ? ` зав. № ${fns.join(', ')}` : '';
    const qtyPart = it.quantityText?.trim() ? ` — ${it.quantityText.trim()}` : '';
    const lineText = `${it.name}${fnPart}${qtyPart}`.trim();
    if (lineText) materialsLines.push(lineText);
  }

  // Сварочные материалы из стыков линии
  const seenConsumables = new Set<string>();
  for (const j of lineJoints) {
    const raw = (j.weldingMaterials || '').trim();
    if (!raw) continue;
    for (const part of raw.split(/[;/\n]+/).map((s) => s.trim()).filter(Boolean)) {
      const key = part.toLowerCase();
      if (!seenConsumables.has(key)) {
        seenConsumables.add(key);
        materialsLines.push(part);
      }
    }
  }

  // 6. Даты начала/окончания работ (п. 5) — min/max дата сварки по стыкам линии
  const weldDates = lineJoints
    .map((j) => {
      const raw = (j.weldingDate || '').trim();
      const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
      const ru = raw.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})/);
      if (ru) {
        const y = ru[3].length === 2 ? `20${ru[3]}` : ru[3];
        return `${y}-${ru[2].padStart(2, '0')}-${ru[1].padStart(2, '0')}`;
      }
      return '';
    })
    .filter(Boolean)
    .sort();
  const startDate = weldDates[0] || '';
  const endDate = weldDates[weldDates.length - 1] || '';

  // 7. Пункт 6 — соответствие РД и НТД
  const ntdList = Array.from(
    new Set(
      [expandNtdTitle(line.weldingNtd), expandNtdTitle(line.controlNtd)].filter(Boolean)
    )
  );
  const subTitlePart = svokEntry?.title?.trim() ? ` «${svokEntry.title.trim()}»` : '';
  const complianceParts = [
    `${rdWithRev}${subTitlePart}`.trim(),
    ...ntdList,
  ].filter(Boolean);

  // 8. Дополнительные сведения — письма замены МТР по задействованным ЛРВ
  const usedLrvCodes = new Set<string>();
  for (const j of lineJoints) {
    if (j.lrv1Code) usedLrvCodes.add(j.lrv1Code.trim().toUpperCase());
    if (j.lrv2Code) usedLrvCodes.add(j.lrv2Code.trim().toUpperCase());
  }
  const additionalLetters: string[] = [];
  const seenLetters = new Set<string>();
  for (const item of lrvCatalog) {
    if (!usedLrvCodes.has(item.lrvCode.trim().toUpperCase())) continue;
    const letter = (item.replacementLetter || item.replacementNotice?.letterNumber || '').trim();
    const lDate = (item.replacementDate || item.replacementNotice?.letterDate || '').trim();
    if (letter) {
      const dateStr = lDate ? ` от ${formatAosrDateParts(lDate).dotted || lDate}` : '';
      const entry = `Письмо о согласовании замены МТР № ${letter}${dateStr}`;
      if (!seenLetters.has(entry.toLowerCase())) {
        seenLetters.add(entry.toLowerCase());
        additionalLetters.push(entry);
      }
    }
  }

  // 9. Реестры № 1 и № 2
  const dateRu = formatAosrDateParts(todayIso).dotted;
  const regSuffix = `${actNumber ? `№ ${actNumber}` : '№ ___'}${dateRu ? ` от ${dateRu} г.` : ''}`;
  const registry1Title = `Реестр № 1 применяемых материалов к АОСР ${regSuffix}`;
  const registry2Title = `Реестр № 2 приложенных документов к АОСР ${regSuffix}`;

  const customerSk = formatOrgRepLine(orgs?.customerSk || orgs?.customer, true);
  const contractorRep = formatOrgRepLine(orgs?.contractor, false);
  const designerRep = formatOrgRepLine(orgs?.designer, true);

  return {
    actNumber,
    actDate: todayIso,
    workMode,
    objectTitle: cleanPunctuationEdges(facility?.fullName || facility?.name || line.objectName),
    subObjectTitle: cleanPunctuationEdges(svokEntry?.subObjectName || svokEntry?.title || ''),
    objectAddress: cleanPunctuationEdges(facility?.address || ''),
    customerOrgText: formatOrgHeaderLine(orgs?.customer),
    contractorOrgText: formatOrgHeaderLine(orgs?.contractor),
    designerOrgText: formatOrgHeaderLine(orgs?.designer),
    customerSkRep: customerSk,
    contractorRep,
    contractorSkRep: { details: '', shortName: '' },
    designerRep,
    subcontractorRep: {
      details: '',
      shortName: '',
    },
    otherReps: [],
    executorOrgName: contractorName,
    workIntroText,
    lengthRows,
    totalConstructionLengthM: autoTotalConstr,
    autoTotalConstructionLengthM: autoTotalConstr,
    isManualTotalLength: false,
    rdDocText: rdWithRev,
    rdSheets: '',
    gipName: '',
    materialsLines,
    registry1Title,
    registry2Title,
    startDate,
    endDate,
    complianceText: complianceParts.join('; '),
    nextWorksText: `Испытание трубопровода линии ${line.lineNumber}, подготовка поверхности трубопровода к антикоррозийной защите.`,
    additionalLetters,
    copiesCount: 3,
    attachmentsLines: [registry1Title, registry2Title],
  };
}
