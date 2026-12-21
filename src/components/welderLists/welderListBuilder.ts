import type {
  FacilityObject,
  ProjectLineItem,
  WeldJoint,
  WelderNaksCert,
  WelderProfile,
} from '../../types/welding';
import type { LabPersonnelMember } from '../../types/laboratory';
import {
  cleanPunctuationEdges,
  formatDateShortRu,
  formatRdCodeWithSvokRevision,
  resolveSvokRdTitleForAct,
} from '../incomingControl/print/printFormatters';

export type WelderListFormType = 'GOST_32569_FORM_5' | 'VSN_012_FORM_2_3';

export interface GostForm5Row {
  rowNum: number;
  kind: 'welder' | 'defectoscopist' | 'termist';
  shortName: string;
  specialty: string;
  gradeOrLevel: string;
  personalStamp: string;
  stampNumber: string;
  kssJournal: string;
}

export interface VsnForm23Row {
  rowNum: number;
  fullName: string;
  certDetails: string;
  stampAndOrder: string;
  grade: string;
  admissionMethod: string;
  admissionPlace: string;
  admissionDate: string;
  protocolNumber: string;
}

export interface ManualExtraSpecialist {
  id: string;
  kind: 'defectoscopist' | 'termist';
  fullName: string;
  specialty: string;
  gradeOrLevel: string;
}

export interface WelderListBuildOptions {
  line: ProjectLineItem;
  facility?: FacilityObject;
  joints: WeldJoint[];
  welders: WelderProfile[];
  labPersonnel?: LabPersonnelMember[];
  defaultStampOrderNumber?: string;
  defaultStampOrderDate?: string;
  defaultKssJournalNumber?: string;
  extraSpecialists?: ManualExtraSpecialist[];
}

export interface WelderListHeaderContext {
  ministry: string;
  trust: string;
  smu: string;
  site: string;
  projectName: string;
  objectFullName: string;
  subObjectName: string;
  regionAndAddress: string;
  rdCodeWithRevision: string;
  rdTitle: string;
  lineNumber: string;
}

/**
 * Автоматически определяет форму списка сварщиков по НТД линии:
 * - если в НТД сварки/контроля указан СТО Газпром -> Форма № 2.3 (ВСН 012-88, ч. II);
 * - если указан ГОСТ (напр. ГОСТ 32569-2013) -> Форма 5 (ГОСТ 32569-2013);
 * - по умолчанию -> Форма № 2.3 (ВСН 012-88).
 */
export function detectWelderListFormType(
  line: Pick<ProjectLineItem, 'weldingNtd' | 'controlNtd'>
): WelderListFormType {
  const combined = `${line.weldingNtd || ''} ${line.controlNtd || ''}`.toLowerCase();
  if (combined.includes('сто газпром') || combined.includes('газпром') || combined.includes('всн')) {
    return 'VSN_012_FORM_2_3';
  }
  if (combined.includes('гост')) {
    return 'GOST_32569_FORM_5';
  }
  return 'VSN_012_FORM_2_3';
}

/**
 * Сокращает ФИО до формата «Фамилия И.О.» (включая отчества из 2 слов вида «О.Т.У.»).
 */
export function formatSurnameWithInitials(fullName?: string | null): string {
  const clean = cleanPunctuationEdges(fullName).replace(/\s+/g, ' ');
  if (!clean) return '';
  const tokens = clean.split(' ').filter(Boolean);
  if (tokens.length <= 1) return clean;
  // Уже сокращено (например «Хайдаров О.Т.У.» или «Иванов И.И.»)
  if (tokens.length === 2 && /^[А-ЯЁA-Z]\.(?:[А-ЯЁA-Z]\.)*$/u.test(tokens[1])) {
    return `${tokens[0]} ${tokens[1]}`;
  }
  const surname = tokens[0];
  const initials = tokens
    .slice(1)
    .map((t) => {
      const stripped = t.replace(/\.+$/u, '');
      return stripped ? `${stripped[0].toUpperCase()}.` : '';
    })
    .filter(Boolean)
    .join('');
  return initials ? `${surname} ${initials}` : surname;
}

/**
 * Извлекает базовые способы сварки (напр. «РАД+РД» -> ['РАД', 'РД']).
 */
export function extractBaseWeldingMethods(rawMethod?: string | null): string[] {
  const clean = String(rawMethod || '').trim();
  if (!clean) return [];
  return Array.from(
    new Set(
      clean
        .split(/[+,/;]+/)
        .map((m) => m.trim().toUpperCase())
        .filter(Boolean)
    )
  );
}

function extractGradeShort(raw?: string | null): string {
  const clean = cleanPunctuationEdges(raw);
  if (!clean) return '';
  const m = clean.match(/\d+/);
  return m ? m[0] : clean;
}

function formatDateRuShortOrRaw(raw?: string | null): string {
  const clean = cleanPunctuationEdges(raw);
  if (!clean) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(clean)) {
    return formatDateShortRu(clean);
  }
  return clean;
}

function formatOrderShortDate(raw?: string | null): string {
  const formatted = formatDateRuShortOrRaw(raw);
  const m = formatted.match(/^(\d{2}\.\d{2})\.(\d{4})$/);
  return m ? `${m[1]}.${m[2].slice(-2)}` : formatted;
}

export function buildWelderListHeaderContext(
  line: ProjectLineItem,
  facility?: FacilityObject
): WelderListHeaderContext {
  const orgs = facility?.organizations;
  const pseudoAct = {
    facilityId: facility?.id || '',
    objectName: line.objectName || facility?.name || '',
  };
  const facilities = facility ? [facility] : [];
  const rdCodeWithRevision = formatRdCodeWithSvokRevision(
    line.rdCode,
    pseudoAct,
    facilities
  );
  const rdTitle = resolveSvokRdTitleForAct(line.rdCode, pseudoAct, facilities);

  const regionParts = [facility?.region, facility?.address]
    .map((v) => cleanPunctuationEdges(v))
    .filter(Boolean);

  return {
    ministry: 'Минэнерго РФ',
    trust: cleanPunctuationEdges(orgs?.customer?.shortName || orgs?.customer?.fullName),
    smu: cleanPunctuationEdges(orgs?.contractor?.shortName || orgs?.contractor?.fullName),
    site: '',
    projectName: cleanPunctuationEdges(facility?.projectName),
    objectFullName: cleanPunctuationEdges(
      facility?.objectFullName || facility?.fullName || line.objectName || facility?.name
    ),
    subObjectName: cleanPunctuationEdges(facility?.subObjectName),
    regionAndAddress: regionParts.join(', '),
    rdCodeWithRevision: rdCodeWithRevision || cleanPunctuationEdges(line.rdCode),
    rdTitle: cleanPunctuationEdges(rdTitle || line.lineName),
    lineNumber: cleanPunctuationEdges(line.lineNumber),
  };
}

interface WelderLineParticipation {
  personalStamp: string;
  profile: WelderProfile | null;
  methods: Set<string>;
  brigadeStamp: string;
}

function collectLineWelders(
  line: ProjectLineItem,
  joints: WeldJoint[],
  welders: WelderProfile[]
): { participations: WelderLineParticipation[]; lineJoints: WeldJoint[] } {
  const lineJoints = joints.filter(
    (j) =>
      (line.uniqueLineId && j.uniqueLineId === line.uniqueLineId) ||
      (j.rdCode === line.rdCode && j.lineNumber === line.lineNumber)
  );

  const profileByStamp = new Map<string, WelderProfile>();
  for (const w of welders) {
    const key = cleanPunctuationEdges(w.stamp).toUpperCase();
    if (key) profileByStamp.set(key, w);
  }

  const byPersonalStamp = new Map<string, WelderLineParticipation>();

  const registerParticipation = (
    rawStamp: string,
    methods: string[],
    explicitBrigadeStamp?: string
  ) => {
    const normStamp = cleanPunctuationEdges(rawStamp).toUpperCase();
    if (!normStamp) return;

    const prof = profileByStamp.get(normStamp) || null;
    if (prof?.isBrigade && prof.brigadeMembers && prof.brigadeMembers.length > 0) {
      for (const memberStamp of prof.brigadeMembers) {
        registerParticipation(memberStamp, methods, prof.stamp);
      }
      return;
    }

    let entry = byPersonalStamp.get(normStamp);
    if (!entry) {
      entry = {
        personalStamp: prof?.stamp || cleanPunctuationEdges(rawStamp),
        profile: prof,
        methods: new Set<string>(),
        brigadeStamp: '',
      };
      byPersonalStamp.set(normStamp, entry);
    }

    const effectiveMethods =
      methods.length > 0
        ? methods
        : prof?.allowedMethods?.length
          ? [prof.allowedMethods[0]]
          : ['РД'];
    for (const m of effectiveMethods) {
      entry.methods.add(m);
    }
    const cleanBrigade = cleanPunctuationEdges(explicitBrigadeStamp);
    if (cleanBrigade && !entry.brigadeStamp) {
      entry.brigadeStamp = cleanBrigade;
    }
  };

  for (const j of lineJoints) {
    const methods = extractBaseWeldingMethods(j.weldingType);
    const jointBrigade = cleanPunctuationEdges(j.brigadeStamp);

    if (Array.isArray(j.welderStampsList) && j.welderStampsList.length > 0) {
      for (const s of j.welderStampsList) {
        registerParticipation(s, methods, jointBrigade);
      }
    } else if (j.welderStamp) {
      const tokens = j.welderStamp
        .split(/[,;/\s]+/)
        .map((t) => t.trim())
        .filter(Boolean);
      for (const t of tokens) {
        registerParticipation(t, methods, jointBrigade);
      }
    }

    if (j.repairWelderStamp) {
      const repairTokens = j.repairWelderStamp
        .split(/[,;/\s]+/)
        .map((t) => t.trim())
        .filter(Boolean);
      for (const t of repairTokens) {
        registerParticipation(t, methods, jointBrigade);
      }
    }
  }

  return {
    participations: Array.from(byPersonalStamp.values()),
    lineJoints,
  };
}

function collectLineDefectoscopists(
  lineJoints: WeldJoint[],
  labPersonnel: LabPersonnelMember[] = []
): Array<{ fullName: string; certLevel: string }> {
  const personnelByNorm = new Map<string, LabPersonnelMember>();
  for (const p of labPersonnel) {
    const full = cleanPunctuationEdges(p.fullName).toLowerCase();
    const short = formatSurnameWithInitials(p.fullName).toLowerCase();
    if (full) personnelByNorm.set(full, p);
    if (short) personnelByNorm.set(short, p);
  }

  const seen = new Set<string>();
  const result: Array<{ fullName: string; certLevel: string }> = [];

  for (const j of lineJoints) {
    const map = j.labConclusions;
    if (!map) continue;
    for (const entry of Object.values(map)) {
      const rawInspector = cleanPunctuationEdges(entry?.inspector);
      if (!rawInspector) continue;
      const key = formatSurnameWithInitials(rawInspector).toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      const matched =
        personnelByNorm.get(rawInspector.toLowerCase()) || personnelByNorm.get(key);
      result.push({
        fullName: matched?.fullName || rawInspector,
        certLevel: cleanPunctuationEdges(matched?.certLevel) || 'II уровень',
      });
    }
  }

  return result;
}

/**
 * Формирует строки Формы 5 по ГОСТ 32569-2013:
 * - если сварщик варил несколькими способами -> по отдельной строке на каждый способ;
 * - графа 5 «Личное клеймо» -> личное клеймо сварщика;
 * - графа 6 «Номер клейма» -> бригадное клеймо (если указано в паспорте стыка), иначе дубль личного;
 * - после сварщиков автоматически добавляются дефектоскописты из ЛНК и ручные операторы-термисты.
 */
export function buildGostForm5Rows(options: WelderListBuildOptions): GostForm5Row[] {
  const { participations, lineJoints } = collectLineWelders(
    options.line,
    options.joints,
    options.welders
  );

  const rows: GostForm5Row[] = [];
  const defaultKss = cleanPunctuationEdges(options.defaultKssJournalNumber);

  for (const p of participations) {
    const methods = Array.from(p.methods);
    const shortName = formatSurnameWithInitials(p.profile?.fullName || p.personalStamp);
    const grade = extractGradeShort(p.profile?.qualificationGrade);
    const personalStamp = p.personalStamp;
    const stampNumber = p.brigadeStamp || p.personalStamp;
    const kssJournal =
      cleanPunctuationEdges(p.profile?.kssJournalNumber) || defaultKss || '-';

    for (const method of methods) {
      rows.push({
        rowNum: rows.length + 1,
        kind: 'welder',
        shortName,
        specialty: `Сварщик ${method}`,
        gradeOrLevel: grade,
        personalStamp,
        stampNumber,
        kssJournal,
      });
    }
  }

  const defectoscopists = collectLineDefectoscopists(lineJoints, options.labPersonnel);
  for (const d of defectoscopists) {
    rows.push({
      rowNum: rows.length + 1,
      kind: 'defectoscopist',
      shortName: formatSurnameWithInitials(d.fullName),
      specialty: 'дефектоскопист',
      gradeOrLevel: d.certLevel,
      personalStamp: '-',
      stampNumber: '-',
      kssJournal: '-',
    });
  }

  for (const extra of options.extraSpecialists || []) {
    const cleanName = cleanPunctuationEdges(extra.fullName);
    if (!cleanName) continue;
    rows.push({
      rowNum: rows.length + 1,
      kind: extra.kind,
      shortName: formatSurnameWithInitials(cleanName),
      specialty:
        cleanPunctuationEdges(extra.specialty) ||
        (extra.kind === 'termist' ? 'оператор-термист' : 'дефектоскопист'),
      gradeOrLevel: cleanPunctuationEdges(extra.gradeOrLevel) || '-',
      personalStamp: '-',
      stampNumber: '-',
      kssJournal: '-',
    });
  }

  return rows;
}

function findMatchingNaksCerts(
  profile: WelderProfile | null,
  method: string
): WelderNaksCert[] {
  if (!profile) return [];
  const certs = profile.naksCerts || [];
  const matched = certs.filter((c) => {
    const certMethods = extractBaseWeldingMethods(c.weldingType);
    return certMethods.includes(method);
  });
  if (matched.length > 0) return matched;
  if (profile.certNumber?.trim()) {
    return [
      {
        weldingType: method as WelderNaksCert['weldingType'],
        certNumber: profile.certNumber.trim(),
        issueDate: profile.certIssueDate,
        expiryDate: profile.certExpiryDate,
      },
    ];
  }
  return [];
}

/**
 * Формирует строки Формы № 2.3 по ВСН 012-88 (Часть II):
 * - включает только сварщиков и только те удостоверения НАКС, способы которых применялись на линии;
 * - в графе 4 добавляет приказ о присвоении клейма (из карточки сварщика или общий по умолчанию);
 * - в графе 9 подставляет № протокола, а если пусто — № удостоверения НАКС.
 */
export function buildVsnForm23Rows(options: WelderListBuildOptions): VsnForm23Row[] {
  const { participations } = collectLineWelders(
    options.line,
    options.joints,
    options.welders
  );

  const rows: VsnForm23Row[] = [];
  const defOrderNo = cleanPunctuationEdges(options.defaultStampOrderNumber);
  const defOrderDate = cleanPunctuationEdges(options.defaultStampOrderDate);

  for (const p of participations) {
    const fullName = cleanPunctuationEdges(p.profile?.fullName) || p.personalStamp;
    const grade = extractGradeShort(p.profile?.qualificationGrade);

    const orderNo = cleanPunctuationEdges(p.profile?.stampOrderNumber) || defOrderNo;
    const orderDate = formatOrderShortDate(p.profile?.stampOrderDate || defOrderDate);
    const orderText = orderNo
      ? `, приказ №\u00A0${orderNo}${orderDate ? ` от ${orderDate}` : ''}`
      : '';
    const stampAndOrder = `${p.personalStamp}${orderText}`;

    const methods = Array.from(p.methods);
    const seenCertMethod = new Set<string>();

    for (const method of methods) {
      const certs = findMatchingNaksCerts(p.profile, method);
      if (certs.length === 0) {
        rows.push({
          rowNum: rows.length + 1,
          fullName,
          certDetails: method,
          stampAndOrder,
          grade,
          admissionMethod: method,
          admissionPlace: '',
          admissionDate: '',
          protocolNumber: '',
        });
        continue;
      }

      for (const cert of certs) {
        const dedupKey = `${cert.certNumber.trim().toLowerCase()}::${method}`;
        if (seenCertMethod.has(dedupKey)) continue;
        seenCertMethod.add(dedupKey);

        const issueDateFormatted = formatDateRuShortOrRaw(cert.issueDate);
        const center = cleanPunctuationEdges(cert.attestationCenter);
        const opoNames = (cert.opoGroups || [])
          .map((g) => cleanPunctuationEdges(g.group))
          .filter(Boolean);
        const opoPart = opoNames.length > 0 ? `, ${Array.from(new Set(opoNames)).join(', ')}` : '';

        const line1 = [
          cleanPunctuationEdges(cert.certNumber),
          issueDateFormatted ? `от ${issueDateFormatted}` : '',
        ]
          .filter(Boolean)
          .join(' ');
        const line2 = [center, `${method}${opoPart}`].filter(Boolean).join(', ');
        const certDetails = [line1, line2].filter(Boolean).join('\n');

        const protocolNumber =
          cleanPunctuationEdges(cert.protocolNumber) ||
          cleanPunctuationEdges(cert.certNumber);

        rows.push({
          rowNum: rows.length + 1,
          fullName,
          certDetails,
          stampAndOrder,
          grade,
          admissionMethod: method,
          admissionPlace: center,
          admissionDate: issueDateFormatted,
          protocolNumber,
        });
      }
    }
  }

  return rows;
}
