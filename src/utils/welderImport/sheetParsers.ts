import {
  NaksAttestationScopeColumn,
  NaksMaterialScope,
  WelderAdmissionSheet,
  WelderNaksCert,
  WelderProfile,
  WeldingType,
} from '../../types/welding';
import {
  buildAttestationAreaSummary,
  extractCanonicalSteelGroups,
  isRebarDetailTypes,
  sanitizeSafeHttpUrl,
  syncCertFlatFieldsFromScopeColumns,
  syncLegacyAdmissionSheetFields,
  syncWelderProfileWithCerts,
} from '../weldingLogic';
import {
  MAX_IMPORT_ROWS_PER_SHEET,
  MAX_IMPORT_WELDERS,
  WelderImportParseResult,
  getField,
  normalizeImportDateToIso,
  normalizeWeldingMethod,
  parseAdmissionControlResults,
  parseBooleanFlag,
  parseMethodsList,
  parseOpoGroupsString,
  parseOptionalBoolean,
  parseOptionalNumber,
  parseSemicolonOrCommaList,
  parseStringList,
} from './parsers';

export function parseWeldersImportRows(
  rows: Record<string, unknown>[]
): WelderImportParseResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!Array.isArray(rows) || rows.length === 0) {
    return { welders: [], errors: ['Файл не содержит строк данных для импорта.'], warnings };
  }
  if (rows.length > MAX_IMPORT_ROWS_PER_SHEET) {
    return {
      welders: [],
      errors: [`Превышен лимит импорта: не более ${MAX_IMPORT_ROWS_PER_SHEET} строк на лист.`],
      warnings,
    };
  }

  const byStamp = new Map<string, WelderProfile>();

  rows.forEach((row, index) => {
    const rowNum = index + 2;
    const rawStamp = String(
      getField(row, ['клеймо', 'личное клеймо', 'клеймо сварщика', 'stamp']) ?? ''
    ).trim();
    const rawFullName = String(
      getField(row, ['фио', 'фио сварщика', 'ф и о', 'состав бригады', 'fullname', 'full_name']) ?? ''
    ).trim();

    if (!rawStamp && !rawFullName) return;
    if (!rawStamp) {
      errors.push(`Строка ${rowNum}: не указано клеймо сварщика.`);
      return;
    }

    const stampKey = rawStamp.toLowerCase();
    const existing = byStamp.get(stampKey);

    if (!rawFullName && !existing) {
      errors.push(`Строка ${rowNum} (${rawStamp}): не указаны ФИО сварщика.`);
      return;
    }

    const typeRaw = String(getField(row, ['тип', 'type']) ?? '').trim().toLowerCase();
    const isBrigade =
      typeRaw.includes('бригад') || parseBooleanFlag(getField(row, ['isbrigade', 'is_brigade']));
    const brigadeMembers = parseStringList(
      getField(row, ['состав бригады', 'члены бригады', 'brigademembers'])
    );

    const birthDate = normalizeImportDateToIso(
      getField(row, ['дата рождения', 'год рождения', 'birthdate', 'birth_date'])
    );
    const qualificationGrade = String(
      getField(row, ['разряд', 'квалификационный разряд', 'qualificationgrade']) ?? ''
    ).trim();
    const weldingExperience = String(
      getField(row, ['стаж', 'стаж работы', 'стаж работы по сварке', 'weldingexperience']) ?? ''
    ).trim();
    const crewForeman = String(
      getField(row, ['мастер / прораб', 'мастер', 'ответственный мастер / прораб', 'прораб', 'crewforeman']) ?? ''
    ).trim();
    const attestationArea = String(
      getField(row, ['область аттестации', 'attestationarea']) ?? ''
    ).trim();

    const methodsFromCell = parseMethodsList(
      getField(row, ['способы сварки', 'способ сварки', 'способ', 'allowedmethods', 'weldingtype'])
    );
    const steelGroupsFromCell = parseSemicolonOrCommaList(
      getField(row, ['группы сталей', 'группы свариваемых сталей', 'группа стали', 'steelgroups'])
    );

    const minD = parseOptionalNumber(
      getField(row, ['ø от мм', 'ø от', 'диаметр от', 'мин диаметр', 'mindiametermm'])
    );
    const maxD = parseOptionalNumber(
      getField(row, ['ø до мм', 'ø до', 'диаметр до', 'макс диаметр', 'maxdiametermm'])
    );
    const minS = parseOptionalNumber(
      getField(row, ['s от мм', 's от', 'толщина от', 'мин толщина', 'minwallthicknessmm'])
    );
    const maxS = parseOptionalNumber(
      getField(row, ['s до мм', 's до', 'толщина до', 'макс толщина', 'maxwallthicknessmm'])
    );

    const certNumber = String(
      getField(row, [
        'удостоверения накс',
        'основного удостоверения накс',
        'удостоверение накс',
        'накс',
        'certnumber',
      ]) ?? ''
    ).trim();
    const issueDate = normalizeImportDateToIso(
      getField(row, ['выдано', 'дата выдачи', 'issuedate', 'certissuedate'])
    );
    const expiryDate = normalizeImportDateToIso(
      getField(row, ['действует до', 'срок действия', 'срок действия до', 'expirydate', 'certexpirydate'])
    );
    const lastWorkConfirmationDate = normalizeImportDateToIso(
      getField(row, ['отметка о работе', 'дата подтверждения работы', 'lastworkconfirmationdate'])
    );
    const isGazprom = parseBooleanFlag(
      getField(row, ['пао газпром', 'газпром', 'допуск пао газпром', 'isgazpromattested'])
    );
    const opoGroups = parseOpoGroupsString(
      getField(row, ['группы ту опо', 'опо', 'ту опо', 'opogroups'])
    );
    const protocolNumber = String(
      getField(row, ['протокола', 'протокола аттестации', 'protocolnumber']) ?? ''
    ).trim();
    const protocolDate = normalizeImportDateToIso(
      getField(row, ['дата протокола', 'protocoldate'])
    );
    const attestationCenter = String(
      getField(row, ['аттестационный центр', 'ац', 'ац накс', 'attestationcenter']) ?? ''
    ).trim();

    if (issueDate && expiryDate && expiryDate < issueDate) {
      warnings.push(
        `Строка ${rowNum} (${rawStamp}): дата окончания НАКС раньше даты выдачи.`
      );
    }

    let certEntry: WelderNaksCert | null = null;
    if (certNumber) {
      const certMethod = (methodsFromCell[0] || '') as WeldingType;
      if (!certMethod) {
        warnings.push(
          `Строка ${rowNum} (${rawStamp}): не указан способ сварки для удостоверения НАКС ${certNumber}.`
        );
      }
      const materialScopes: NaksMaterialScope[] | undefined =
        steelGroupsFromCell.length > 0
          ? steelGroupsFromCell.map((sg) => {
              const isCombined =
                sg.includes('+') || extractCanonicalSteelGroups(sg).length >= 2;
              return isCombined
                ? { steelGroup: sg }
                : {
                    steelGroup: sg,
                    minDiameterMm: minD,
                    maxDiameterMm: maxD,
                    minWallThicknessMm: minS,
                    maxWallThicknessMm: maxS,
                  };
            })
          : undefined;

      certEntry = {
        weldingType: certMethod,
        certNumber,
        issueDate,
        expiryDate,
        lastWorkConfirmationDate,
        isGazpromAttested: isGazprom,
        opoGroups: opoGroups.length > 0 ? opoGroups : undefined,
        steelGroups: steelGroupsFromCell.length > 0 ? steelGroupsFromCell : undefined,
        materialScopes,
        minDiameterMm: materialScopes ? undefined : minD,
        maxDiameterMm: materialScopes ? undefined : maxD,
        minWallThicknessMm: materialScopes ? undefined : minS,
        maxWallThicknessMm: materialScopes ? undefined : maxS,
        protocolNumber: protocolNumber || undefined,
        protocolDate,
        attestationCenter: attestationCenter || undefined,
      };
    }

    if (!existing) {
      if (byStamp.size >= MAX_IMPORT_WELDERS) {
        errors.push(`Превышен лимит: не более ${MAX_IMPORT_WELDERS} сварщиков за один импорт.`);
        return;
      }
      const profile: WelderProfile = {
        id: `w-imp-${Date.now()}-${index}`,
        stamp: rawStamp,
        isBrigade,
        brigadeMembers: isBrigade ? brigadeMembers : [],
        fullName: rawFullName,
        birthDate: isBrigade ? undefined : birthDate,
        qualificationGrade: isBrigade ? undefined : qualificationGrade || undefined,
        weldingExperience: isBrigade ? undefined : weldingExperience || undefined,
        certNumber: certNumber || '',
        certIssueDate: issueDate,
        certExpiryDate: expiryDate,
        lastWorkConfirmationDate,
        attestationArea: attestationArea || undefined,
        allowedMethods: methodsFromCell,
        steelGroups: steelGroupsFromCell,
        minDiameterMm: minD,
        maxDiameterMm: maxD,
        minWallThicknessMm: minS,
        maxWallThicknessMm: maxS,
        naksCerts: certEntry ? [certEntry] : [],
        admissionSheets: [],
        crewForeman,
      };
      byStamp.set(stampKey, profile);
    } else {
      if (certEntry) {
        const currentCerts = existing.naksCerts || [];
        const dupIdx = currentCerts.findIndex(
          (c) =>
            c.certNumber.trim().toLowerCase() === certEntry!.certNumber.trim().toLowerCase() &&
            c.weldingType === certEntry!.weldingType
        );
        if (dupIdx >= 0) {
          currentCerts[dupIdx] = certEntry;
        } else {
          currentCerts.push(certEntry);
        }
        existing.naksCerts = currentCerts;
      }
      if (methodsFromCell.length > 0) {
        existing.allowedMethods = Array.from(
          new Set([...existing.allowedMethods, ...methodsFromCell])
        );
      }
      if (steelGroupsFromCell.length > 0) {
        existing.steelGroups = Array.from(
          new Set([...(existing.steelGroups || []), ...steelGroupsFromCell])
        );
      }
      if (!existing.crewForeman && crewForeman) existing.crewForeman = crewForeman;
      if (!existing.qualificationGrade && qualificationGrade) {
        existing.qualificationGrade = qualificationGrade;
      }
      if (!existing.weldingExperience && weldingExperience) {
        existing.weldingExperience = weldingExperience;
      }
      if (!existing.birthDate && birthDate) existing.birthDate = birthDate;
      if (!existing.attestationArea && attestationArea) {
        existing.attestationArea = attestationArea;
      }
    }
  });

  const welders = Array.from(byStamp.values()).map((w) => {
    const certs = w.naksCerts || [];
    const autoArea =
      w.attestationArea || (certs.length > 0 ? buildAttestationAreaSummary(certs) : undefined);
    return {
      ...w,
      certNumber: w.certNumber || certs[0]?.certNumber || '',
      certIssueDate: w.certIssueDate || certs[0]?.issueDate,
      certExpiryDate: w.certExpiryDate || certs[0]?.expiryDate,
      lastWorkConfirmationDate:
        w.lastWorkConfirmationDate || certs[0]?.lastWorkConfirmationDate,
      attestationArea: autoArea,
    };
  });

  return { welders, errors, warnings };
}

export function parseNaksCertsSheet(
  rows: Record<string, unknown>[],
  warnings: string[],
  errors: string[]
): Map<string, { fullName?: string; certs: WelderNaksCert[] }> {
  const result = new Map<string, { fullName?: string; certs: WelderNaksCert[] }>();
  if (rows.length > MAX_IMPORT_ROWS_PER_SHEET) {
    errors.push(`Лист «Удостоверения НАКС» содержит более ${MAX_IMPORT_ROWS_PER_SHEET} строк.`);
    return result;
  }

  interface CertAccumulator {
    cert: WelderNaksCert;
    columns: NaksAttestationScopeColumn[];
  }
  const byStampAndCert = new Map<string, { fullName?: string; certs: Map<string, CertAccumulator> }>();

  rows.forEach((row, index) => {
    const rowNum = index + 2;
    const stamp = String(getField(row, ['клеймо', 'stamp']) ?? '').trim();
    const certNumber = String(
      getField(row, ['удостоверения накс', 'удостоверение накс', 'certnumber']) ?? ''
    ).trim();
    if (!stamp && !certNumber) return;
    if (!stamp || !certNumber) {
      errors.push(`Лист НАКС, строка ${rowNum}: обязательны клеймо и № удостоверения НАКС.`);
      return;
    }

    const stampKey = stamp.toLowerCase();
    const fullName = String(getField(row, ['фио', 'фио сварщика', 'fullname']) ?? '').trim();
    const parsedMethod = normalizeWeldingMethod(
      String(getField(row, ['способ сварки', 'weldingtype']) ?? '')
    );
    if (!parsedMethod) {
      warnings.push(
        `Лист НАКС, строка ${rowNum} (${stamp}): не указан способ сварки для удостоверения ${certNumber}.`
      );
    }
    const method = (parsedMethod || '') as WeldingType;
    const certKey = `${certNumber.toLowerCase()}::${method}`;

    let stampBucket = byStampAndCert.get(stampKey);
    if (!stampBucket) {
      stampBucket = { fullName: fullName || undefined, certs: new Map() };
      byStampAndCert.set(stampKey, stampBucket);
    } else if (!stampBucket.fullName && fullName) {
      stampBucket.fullName = fullName;
    }

    const issueDate = normalizeImportDateToIso(getField(row, ['выдано', 'issuedate']));
    const expiryDate = normalizeImportDateToIso(getField(row, ['действует до', 'expirydate']));
    const lastWorkConfirmationDate = normalizeImportDateToIso(
      getField(row, ['отметка о работе', 'lastworkconfirmationdate'])
    );
    if (issueDate && expiryDate && expiryDate < issueDate) {
      warnings.push(`Лист НАКС, строка ${rowNum} (${stamp}): срок действия меньше даты выдачи.`);
    }

    const colLabel = String(getField(row, ['колонка области', 'label']) ?? '').trim();
    const detailTypes = parseSemicolonOrCommaList(getField(row, ['вид деталей', 'detailtypes']));
    const seamTypes = parseSemicolonOrCommaList(getField(row, ['типы швов', 'виды швов', 'seamtypes']));
    const steelGroups = parseSemicolonOrCommaList(
      getField(row, ['группы сталей', 'группы сталей и допуски', 'steelgroups'])
    );
    const minS = parseOptionalNumber(getField(row, ['s от мм', 's от']));
    const maxS = parseOptionalNumber(getField(row, ['s до мм', 's до']));
    const pipeMinD = parseOptionalNumber(getField(row, ['ø от мм', 'ø от']));
    const pipeMaxD = parseOptionalNumber(getField(row, ['ø до мм', 'ø до']));
    const rodMinD = parseOptionalNumber(getField(row, ['ø стержня от мм', 'ø стержня от']));
    const rodMaxD = parseOptionalNumber(getField(row, ['ø стержня до мм', 'ø стержня до']));
    const jointRootTypes = parseSemicolonOrCommaList(
      getField(row, ['вид соединения', 'корень шва', 'jointroottypes'])
    );
    const weldingPositions = parseSemicolonOrCommaList(
      getField(row, ['положения', 'weldingpositions'])
    );
    const electrodeCoatingTypes = parseSemicolonOrCommaList(
      getField(row, ['покрытия электродов', 'electrodecoatingtypes'])
    );
    const weldingMaterialsText = String(
      getField(row, ['сварочные материалы накс', 'weldingmaterialstext']) ?? ''
    ).trim();
    const rodAxisPositions = parseSemicolonOrCommaList(
      getField(row, ['положение осей стержней', 'rodaxispositions'])
    );
    const rebarJointTypes = parseSemicolonOrCommaList(
      getField(row, ['типы соединений арматуры', 'rebarjointtypes'])
    );

    const isRebarCol =
      rodMinD !== undefined ||
      rodMaxD !== undefined ||
      isRebarDetailTypes(detailTypes) ||
      rodAxisPositions.length > 0 ||
      rebarJointTypes.length > 0;

    const minD = isRebarCol ? rodMinD ?? pipeMinD : pipeMinD;
    const maxD = isRebarCol ? rodMaxD ?? pipeMaxD : pipeMaxD;

    const rawUrl = String(getField(row, ['ссылка проверки накс', 'nakscheckurl']) ?? '').trim();
    const safeUrl = sanitizeSafeHttpUrl(rawUrl);
    if (rawUrl && !safeUrl) {
      warnings.push(
        `Лист НАКС, строка ${rowNum} (${stamp}): небезопасная ссылка проверки отброшена.`
      );
    }

    const opoGroups = parseOpoGroupsString(getField(row, ['группы ту опо', 'опо']));
    const existingAcc = stampBucket.certs.get(certKey);
    if (!existingAcc) {
      const baseCert: WelderNaksCert = {
        weldingType: method,
        certNumber,
        issueDate,
        expiryDate,
        lastWorkConfirmationDate,
        isGazpromAttested: parseBooleanFlag(getField(row, ['пао газпром', 'газпром'])),
        opoGroups: opoGroups.length > 0 ? opoGroups : undefined,
        admissionSheetNumber:
          String(getField(row, ['дл', 'admissionsheetnumber']) ?? '').trim() || undefined,
        admissionSheetDate: normalizeImportDateToIso(getField(row, ['дата дл', 'admissionsheetdate'])),
        protocolNumber: String(getField(row, ['протокола', 'protocolnumber']) ?? '').trim() || undefined,
        protocolDate: normalizeImportDateToIso(getField(row, ['дата протокола', 'protocoldate'])),
        protocolKind: String(getField(row, ['вид аттестации', 'protocolkind']) ?? '').trim() || undefined,
        attestationPlace: String(getField(row, ['место проведения', 'attestationplace']) ?? '').trim() || undefined,
        specialPrepCert: String(getField(row, ['спецподготовка', 'specialprepcert']) ?? '').trim() || undefined,
        attestationComplianceNumber:
          String(getField(row, ['аттестат соответствия', 'attestationcompliancenumber']) ?? '').trim() || undefined,
        attestationComplianceExpiryDate: normalizeImportDateToIso(
          getField(row, ['аттестат соответствия до', 'attestationcomplianceexpirydate'])
        ),
        attestationCenter:
          String(getField(row, ['аттестационный центр', 'attestationcenter']) ?? '').trim() || undefined,
        naksCheckUrl: safeUrl,
      };
      stampBucket.certs.set(certKey, { cert: baseCert, columns: [] });
    }

    const hasScopeContent =
      Boolean(colLabel) ||
      detailTypes.length > 0 ||
      seamTypes.length > 0 ||
      steelGroups.length > 0 ||
      minS !== undefined ||
      maxS !== undefined ||
      minD !== undefined ||
      maxD !== undefined ||
      jointRootTypes.length > 0 ||
      weldingPositions.length > 0 ||
      electrodeCoatingTypes.length > 0 ||
      Boolean(weldingMaterialsText) ||
      rodAxisPositions.length > 0 ||
      rebarJointTypes.length > 0;

    if (hasScopeContent) {
      stampBucket.certs.get(certKey)!.columns.push({
        label: colLabel || undefined,
        weldingType: method,
        detailTypes: detailTypes.length > 0 ? detailTypes : undefined,
        seamTypes: seamTypes.length > 0 ? seamTypes : undefined,
        steelGroups: steelGroups.length > 0 ? steelGroups : undefined,
        electrodeCoatingTypes:
          electrodeCoatingTypes.length > 0 ? electrodeCoatingTypes : undefined,
        weldingMaterialsText: weldingMaterialsText || undefined,
        minWallThicknessMm: minS,
        maxWallThicknessMm: maxS,
        minDiameterMm: minD,
        maxDiameterMm: maxD,
        isRebarDiameter: isRebarCol,
        weldingPositions: weldingPositions.length > 0 ? weldingPositions : undefined,
        jointRootTypes: jointRootTypes.length > 0 ? jointRootTypes : undefined,
        rodAxisPositions: rodAxisPositions.length > 0 ? rodAxisPositions : undefined,
        rebarJointTypes: rebarJointTypes.length > 0 ? rebarJointTypes : undefined,
      });
    }
  });

  for (const [stampKey, bucket] of byStampAndCert.entries()) {
    const finalized: WelderNaksCert[] = [];
    for (const acc of bucket.certs.values()) {
      finalized.push(
        acc.columns.length > 0
          ? syncCertFlatFieldsFromScopeColumns(acc.cert, acc.columns)
          : acc.cert
      );
    }
    result.set(stampKey, { fullName: bucket.fullName, certs: finalized });
  }

  return result;
}

export function parseAdmissionSheetsSheet(
  rows: Record<string, unknown>[],
  errors: string[]
): Map<string, { stamp: string; fullName?: string; sheets: WelderAdmissionSheet[] }> {
  const result = new Map<
    string,
    { stamp: string; fullName?: string; sheets: WelderAdmissionSheet[] }
  >();
  if (rows.length > MAX_IMPORT_ROWS_PER_SHEET) {
    errors.push(
      `Лист «Допускные листы КСС» содержит более ${MAX_IMPORT_ROWS_PER_SHEET} строк.`
    );
    return result;
  }

  rows.forEach((row, index) => {
    const rowNum = index + 2;
    const stamp = String(getField(row, ['клеймо', 'stamp']) ?? '').trim();
    const number = String(getField(row, ['дл', 'number']) ?? '').trim();
    if (!stamp && !number) return;
    if (!stamp || !number) {
      errors.push(`Лист ДЛ, строка ${rowNum}: обязательны клеймо сварщика и № ДЛ.`);
      return;
    }

    const fullName = String(getField(row, ['фио', 'фио сварщика', 'fullname']) ?? '').trim();
    const stampKey = stamp.toLowerCase();
    const kssMethod = (normalizeWeldingMethod(
      String(getField(row, ['способ сварки ксс', 'способ сварки', 'weldingtype']) ?? '')
    ) || '') as WeldingType;
    const scopeMethod = normalizeWeldingMethod(
      String(getField(row, ['способ в области', 'scopeweldingtype']) ?? '')
    );

    const sheet: WelderAdmissionSheet = {
      id: `dl-imp-${Date.now()}-${index}`,
      number,
      date: normalizeImportDateToIso(getField(row, ['дата оформления', 'date'])),
      objectName: String(getField(row, ['объект строительства', 'objectname']) ?? '').trim() || undefined,
      naksCertNumber:
        String(getField(row, ['удостоверения накс', 'nakscertnumber']) ?? '').trim() || undefined,
      weldingType: kssMethod,
      ntdAndTechCards:
        String(getField(row, ['нд по сварке и тк', 'ntdandtechcards']) ?? '').trim() || undefined,
      kssStamps: String(getField(row, ['клейма ксс', 'kssstamps']) ?? '').trim() || undefined,
      kssMaterialGrade:
        String(
          getField(row, ['сталь ксс', 'группа и марка стали ксс', 'kssmaterialgrade']) ?? ''
        ).trim() || undefined,
      kssDetailType:
        String(getField(row, ['вид деталей ксс', 'kssdetailtype']) ?? '').trim() || undefined,
      kssSeamType:
        String(getField(row, ['тип шва ксс', 'kssseamtype']) ?? '').trim() || undefined,
      kssWeldLayers:
        String(getField(row, ['слой шва ксс', 'kssweldlayers']) ?? '').trim() || undefined,
      kssDiameterMm: parseOptionalNumber(getField(row, ['диаметр ксс мм', 'диаметр ксс'])),
      kssWallThicknessMm: parseOptionalNumber(getField(row, ['толщина ксс мм', 'толщина ксс'])),
      kssJointType:
        String(getField(row, ['тип и вид соединения ксс', 'kssjointtype']) ?? '').trim() || undefined,
      kssPosition:
        String(getField(row, ['положение ксс', 'kssposition']) ?? '').trim() || undefined,
      kssEquipment:
        String(
          getField(row, ['сварочное оборудование ксс', 'сварочное оборудование', 'kssequipment']) ??
            ''
        ).trim() || undefined,
      kssElectrodes:
        String(getField(row, ['электроды ксс', 'электроды см', 'ksselectrodes']) ?? '').trim() ||
        undefined,
      kssFillerWire:
        String(getField(row, ['присадочная проволока ксс', 'kssfillerwire']) ?? '').trim() ||
        undefined,
      kssShieldingGas:
        String(getField(row, ['защитный газ и флюс ксс', 'kssshieldinggas']) ?? '').trim() ||
        undefined,
      kssNotes: String(getField(row, ['примечания ксс', 'kssnotes']) ?? '').trim() || undefined,
      controlNtd: String(getField(row, ['нд по контролю', 'controlntd']) ?? '').trim() || undefined,
      controlResults: parseAdmissionControlResults(getField(row, ['контроль ксс', 'controlresults'])),
      scopeWeldingType: scopeMethod || undefined,
      scopeElementCombinations: parseSemicolonOrCommaList(
        getField(row, ['сочетания деталей', 'scopeelementcombinations'])
      ),
      scopeSeamTypes: parseSemicolonOrCommaList(
        getField(row, ['типы швов в области', 'scopeseamtypes'])
      ),
      scopeWeldLayers: parseSemicolonOrCommaList(
        getField(row, ['слои шва в области', 'scopeweldlayers'])
      ),
      scopeSteelGroups: parseSemicolonOrCommaList(
        getField(row, ['группы сталей в области', 'scopesteelgroups'])
      ),
      scopeMaterialsText:
        String(getField(row, ['сварочные материалы в области', 'scopematerialstext']) ?? '').trim() ||
        undefined,
      scopeElectrodeCoatings: parseSemicolonOrCommaList(
        getField(row, ['покрытия электродов в области', 'scopeelectrodecoatings'])
      ),
      scopeMinWallThicknessMm: parseOptionalNumber(
        getField(row, ['s в области от мм', 's в области от'])
      ),
      scopeMaxWallThicknessMm: parseOptionalNumber(
        getField(row, ['s в области до мм', 's в области до'])
      ),
      scopeMinDiameterMm: parseOptionalNumber(
        getField(row, ['ø в области от мм', 'ø в области от'])
      ),
      scopeMaxDiameterMm: parseOptionalNumber(
        getField(row, ['ø в области до мм', 'ø в области до'])
      ),
      scopePositions: parseSemicolonOrCommaList(
        getField(row, ['положения в области', 'scopepositions'])
      ),
      scopeJointRootTypes: parseSemicolonOrCommaList(
        getField(row, ['вид соединения в области', 'scopejointroottypes'])
      ),
      scopeEquipmentText:
        String(getField(row, ['оборудование в области', 'scopeequipmenttext']) ?? '').trim() ||
        undefined,
      maxWallThicknessRatio: parseOptionalNumber(
        getField(row, ['макс разнотолщинность', 'maxwallthicknessratio'])
      ),
      requireInnerRootBackweldDn1000: parseOptionalBoolean(
        getField(row, ['подварка корня dn1000', 'requireinnerrootbackwelddn1000'])
      ),
      approverTitle:
        String(getField(row, ['утверждающий должность', 'approvertitle']) ?? '').trim() || undefined,
      approverName:
        String(getField(row, ['утверждающий фио', 'approvername']) ?? '').trim() || undefined,
      contractorRepTitle:
        String(getField(row, ['подрядчик должность', 'contractorreptitle']) ?? '').trim() || undefined,
      contractorRepName:
        String(getField(row, ['подрядчик фио', 'contractorrepname']) ?? '').trim() || undefined,
      pilRepTitle:
        String(getField(row, ['пил должность', 'pilreptitle']) ?? '').trim() || undefined,
      pilRepName: String(getField(row, ['пил фио', 'pilrepname']) ?? '').trim() || undefined,
      customerSkRepTitle:
        String(getField(row, ['ск заказчика должность', 'customerskreptitle']) ?? '').trim() ||
        undefined,
      customerSkRepName:
        String(getField(row, ['ск заказчика фио', 'customerskrepname']) ?? '').trim() || undefined,
    };

    const bucket = result.get(stampKey) || {
      stamp,
      fullName: fullName || undefined,
      sheets: [],
    };
    if (!bucket.fullName && fullName) bucket.fullName = fullName;
    bucket.sheets.push(sheet);
    result.set(stampKey, bucket);
  });

  return result;
}

