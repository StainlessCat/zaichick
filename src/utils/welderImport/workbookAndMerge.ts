import {
  WelderAdmissionSheet,
  WelderNaksCert,
  WelderProfile,
  WeldingType,
} from '../../types/welding';
import {
  buildAttestationAreaSummary,
  sanitizeSafeHttpUrl,
  syncCertFlatFieldsFromScopeColumns,
  syncLegacyAdmissionSheetFields,
  syncWelderProfileWithCerts,
} from '../weldingLogic';
import {
  MAX_IMPORT_WELDERS,
  SpreadsheetWorkbookInput,
  WelderImportParseResult,
  getField,
  normalizeHeaderKey,
  normalizeImportDateToIso,
  normalizeWeldingMethod,
  parseMethodsList,
  parseOpoGroupsString,
  parseOptionalBoolean,
  parseOptionalNumber,
  parseStringList,
} from './parsers';
import {
  parseAdmissionSheetsSheet,
  parseNaksCertsSheet,
  parseWeldersImportRows,
} from './sheetParsers';

function classifySheetRole(
  sheetName: string,
  rows: Record<string, unknown>[]
): 'welders' | 'naks' | 'admission' | 'unknown' {
  const normName = sheetName.toLowerCase();
  if (normName.includes('накс') || normName.includes('удостоверен')) return 'naks';
  if (normName.includes('допуск')) return 'admission';
  if (normName.includes('сварщик')) return 'welders';

  const first = rows[0];
  if (!first) return 'unknown';
  const keys = Object.keys(first).map(normalizeHeaderKey);
  if (keys.includes('дл') && (keys.includes('способ сварки ксс') || keys.includes('клейма ксс'))) {
    return 'admission';
  }
  if (keys.includes('колонка области') || keys.includes('ø стержня от мм')) {
    return 'naks';
  }
  if (keys.includes('клеймо')) return 'welders';
  return 'unknown';
}

/**
 * Парсит многолистовую книгу Excel (.xlsx) с листами «Сварщики», «Удостоверения НАКС», «Допускные листы КСС»
 * или плоскую однолистовую таблицу.
 */
export function parseWeldersImportWorkbook(
  workbook: SpreadsheetWorkbookInput,
  existingWelders: WelderProfile[] = []
): WelderImportParseResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!workbook.sheetNames || workbook.sheetNames.length === 0) {
    return parseWeldersImportRows(workbook.rows);
  }

  let weldersSheetRows: Record<string, unknown>[] | null = null;
  let naksSheetRows: Record<string, unknown>[] | null = null;
  let admissionSheetRows: Record<string, unknown>[] | null = null;

  for (const name of workbook.sheetNames) {
    const rows = workbook.sheets[name] || [];
    const role = classifySheetRole(name, rows);
    if (role === 'welders' && !weldersSheetRows) weldersSheetRows = rows;
    else if (role === 'naks' && !naksSheetRows) naksSheetRows = rows;
    else if (role === 'admission' && !admissionSheetRows) admissionSheetRows = rows;
  }

  // Однолистовый классический шаблон / CSV
  if (!naksSheetRows && !admissionSheetRows) {
    return parseWeldersImportRows(weldersSheetRows || workbook.rows);
  }

  const existingByStamp = new Map<string, WelderProfile>();
  for (const w of existingWelders) {
    existingByStamp.set(w.stamp.trim().toLowerCase(), w);
  }

  const byStamp = new Map<string, WelderProfile>();
  if (weldersSheetRows && weldersSheetRows.length > 0) {
    const baseRes = parseWeldersImportRows(weldersSheetRows);
    errors.push(...baseRes.errors);
    warnings.push(...baseRes.warnings);
    for (const w of baseRes.welders) {
      byStamp.set(w.stamp.trim().toLowerCase(), w);
    }
  }

  if (naksSheetRows && naksSheetRows.length > 0) {
    const naksByStamp = parseNaksCertsSheet(naksSheetRows, warnings, errors);
    for (const [stampKey, bucket] of naksByStamp.entries()) {
      let target = byStamp.get(stampKey);
      if (!target) {
        const ref = existingByStamp.get(stampKey);
        const firstRow = naksSheetRows.find(
          (r) => String(getField(r, ['клеймо', 'stamp']) ?? '').trim().toLowerCase() === stampKey
        );
        const rawStamp = String(getField(firstRow || {}, ['клеймо', 'stamp']) ?? '').trim();
        const resolvedName = bucket.fullName || ref?.fullName || '';
        if (!resolvedName) {
          errors.push(
            `Лист НАКС (${rawStamp || stampKey}): не найдено ФИО сварщика ни в файле, ни в справочнике.`
          );
          continue;
        }
        target = {
          ...(ref || {}),
          id: ref?.id || `w-imp-naks-${Date.now()}-${byStamp.size}`,
          stamp: ref?.stamp || rawStamp,
          fullName: resolvedName,
          certNumber: '',
          allowedMethods: ref?.allowedMethods || [],
          steelGroups: ref?.steelGroups || [],
          naksCerts: [],
          admissionSheets: ref?.admissionSheets ? [...ref.admissionSheets] : [],
          crewForeman: ref?.crewForeman || '',
        };
        byStamp.set(stampKey, target);
      }
      target.naksCerts = bucket.certs;
      if (!target.isBrigade && bucket.certs.length > 0) {
        byStamp.set(stampKey, syncWelderProfileWithCerts(target));
      }
    }
  }

  if (admissionSheetRows && admissionSheetRows.length > 0) {
    const dlByStamp = parseAdmissionSheetsSheet(admissionSheetRows, errors);
    for (const [stampKey, bucket] of dlByStamp.entries()) {
      let target = byStamp.get(stampKey);
      if (!target) {
        const ref = existingByStamp.get(stampKey);
        const resolvedName = bucket.fullName || ref?.fullName || '';
        if (!resolvedName) {
          errors.push(
            `Лист ДЛ (${bucket.stamp}): не найдено ФИО сварщика ни в файле, ни в справочнике.`
          );
          continue;
        }
        target = {
          ...(ref || {}),
          id: ref?.id || `w-imp-dl-${Date.now()}-${byStamp.size}`,
          stamp: ref?.stamp || bucket.stamp,
          fullName: resolvedName,
          certNumber: ref?.certNumber || '',
          allowedMethods: ref?.allowedMethods || [],
          steelGroups: ref?.steelGroups || [],
          naksCerts: ref?.naksCerts ? [...ref.naksCerts] : [],
          admissionSheets: [],
          crewForeman: ref?.crewForeman || '',
        };
        byStamp.set(stampKey, target);
      }
      target.admissionSheets = bucket.sheets;
    }
  }

  const finalized = Array.from(byStamp.values()).map((w) =>
    syncLegacyAdmissionSheetFields(
      !w.isBrigade && (w.naksCerts?.length ?? 0) > 0 ? syncWelderProfileWithCerts(w) : w
    )
  );

  if (finalized.length === 0 && errors.length === 0) {
    errors.push('Книга Excel не содержит данных для импорта сварщиков или допускных листов.');
  }

  return { welders: finalized, errors, warnings };
}

/**
 * Парсинг и валидация JSON-файла экспорта сварщиков.
 */
export function parseWeldersImportJson(text: string): WelderImportParseResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { welders: [], errors: ['Некорректный формат JSON-файла.'], warnings };
  }

  const rawList = Array.isArray(parsed)
    ? parsed
    : parsed &&
        typeof parsed === 'object' &&
        Array.isArray((parsed as { welders?: unknown }).welders)
      ? (parsed as { welders: unknown[] }).welders
      : null;

  if (!rawList) {
    return { welders: [], errors: ['В JSON не найден массив записей сварщиков.'], warnings };
  }
  if (rawList.length === 0) {
    return { welders: [], errors: ['Файл JSON не содержит записей сварщиков.'], warnings };
  }
  if (rawList.length > MAX_IMPORT_WELDERS) {
    return {
      welders: [],
      errors: [`Превышен лимит импорта: не более ${MAX_IMPORT_WELDERS} записей за один файл.`],
      warnings,
    };
  }

  const welders: WelderProfile[] = [];
  const seenStamps = new Set<string>();

  rawList.forEach((item, idx) => {
    if (!item || typeof item !== 'object') {
      errors.push(`Запись №${idx + 1}: некорректная структура объекта.`);
      return;
    }
    const rec = item as Partial<WelderProfile>;
    const stamp = String(rec.stamp || '').trim();
    const fullName = String(rec.fullName || '').trim();
    if (!stamp || !fullName) {
      errors.push(`Запись №${idx + 1}: обязательны клеймо и ФИО сварщика.`);
      return;
    }
    const stampKey = stamp.toLowerCase();
    if (seenStamps.has(stampKey)) {
      warnings.push(`Клеймо «${stamp}» дублируется в файле — оставлена первая запись.`);
      return;
    }
    seenStamps.add(stampKey);

    const methods = Array.isArray(rec.allowedMethods)
      ? rec.allowedMethods
          .map((m) => normalizeWeldingMethod(String(m)))
          .filter((m): m is WeldingType => Boolean(m))
      : [];

    const certs: WelderNaksCert[] = Array.isArray(rec.naksCerts)
      ? rec.naksCerts
          .filter((c): c is WelderNaksCert => Boolean(c && typeof c === 'object' && c.certNumber))
          .map((c) => {
            const normalizedCert: WelderNaksCert = {
              ...c,
              weldingType: normalizeWeldingMethod(String(c.weldingType)) || 'РД',
              certNumber: String(c.certNumber).trim(),
              issueDate: normalizeImportDateToIso(c.issueDate) || c.issueDate,
              expiryDate: normalizeImportDateToIso(c.expiryDate) || c.expiryDate,
              lastWorkConfirmationDate:
                normalizeImportDateToIso(c.lastWorkConfirmationDate) ||
                c.lastWorkConfirmationDate,
              admissionSheetDate:
                normalizeImportDateToIso(c.admissionSheetDate) || c.admissionSheetDate,
              protocolDate: normalizeImportDateToIso(c.protocolDate) || c.protocolDate,
              attestationComplianceExpiryDate:
                normalizeImportDateToIso(c.attestationComplianceExpiryDate) ||
                c.attestationComplianceExpiryDate,
              naksCheckUrl: undefined,
            };
            return normalizedCert.scopeColumns && normalizedCert.scopeColumns.length > 0
              ? syncCertFlatFieldsFromScopeColumns(normalizedCert, normalizedCert.scopeColumns)
              : normalizedCert;
          })
      : [];

    const sheets: WelderAdmissionSheet[] = Array.isArray(rec.admissionSheets)
      ? rec.admissionSheets
          .filter(
            (s): s is WelderAdmissionSheet =>
              Boolean(s && typeof s === 'object' && s.number)
          )
          .map((s, sIdx) => ({
            ...s,
            id: s.id || `as-imp-${Date.now()}-${idx}-${sIdx}`,
            number: String(s.number).trim(),
            date: normalizeImportDateToIso(s.date) || s.date,
            weldingType: normalizeWeldingMethod(String(s.weldingType)) || 'РД',
            controlResults: Array.isArray(s.controlResults) ? s.controlResults : [],
          }))
      : [];

    const baseProfile: WelderProfile = {
      id: `w-json-${Date.now()}-${idx}`,
      stamp,
      isBrigade: Boolean(rec.isBrigade),
      brigadeMembers: Array.isArray(rec.brigadeMembers)
        ? rec.brigadeMembers.map((m) => String(m).trim()).filter(Boolean)
        : [],
      fullName,
      birthDate: normalizeImportDateToIso(rec.birthDate) || rec.birthDate || undefined,
      qualificationGrade: rec.qualificationGrade?.trim() || undefined,
      weldingExperience: rec.weldingExperience?.trim() || undefined,
      certNumber: String(rec.certNumber || certs[0]?.certNumber || '').trim(),
      certIssueDate: normalizeImportDateToIso(rec.certIssueDate) || certs[0]?.issueDate,
      certExpiryDate: normalizeImportDateToIso(rec.certExpiryDate) || certs[0]?.expiryDate,
      lastWorkConfirmationDate:
        normalizeImportDateToIso(rec.lastWorkConfirmationDate) ||
        certs[0]?.lastWorkConfirmationDate,
      attestationArea:
        rec.attestationArea?.trim() ||
        (certs.length > 0 ? buildAttestationAreaSummary(certs) : undefined),
      allowedMethods: methods.length > 0 ? methods : ['РАД', 'РД', 'РАД+РД'],
      steelGroups: Array.isArray(rec.steelGroups)
        ? rec.steelGroups.map((s) => String(s).trim()).filter(Boolean)
        : ['М01'],
      minDiameterMm: parseOptionalNumber(rec.minDiameterMm),
      maxDiameterMm: parseOptionalNumber(rec.maxDiameterMm),
      minWallThicknessMm: parseOptionalNumber(rec.minWallThicknessMm),
      maxWallThicknessMm: parseOptionalNumber(rec.maxWallThicknessMm),
      naksCerts: certs,
      admissionSheets: sheets,
      crewForeman: String(rec.crewForeman || '').trim(),
    };

    const synced =
      !baseProfile.isBrigade && certs.length > 0
        ? syncWelderProfileWithCerts(baseProfile)
        : baseProfile;
    welders.push(syncLegacyAdmissionSheetFields(synced));
  });

  return { welders, errors, warnings };
}

function upsertAdmissionSheets(
  existingSheets: WelderAdmissionSheet[] = [],
  importedSheets: WelderAdmissionSheet[] = []
): WelderAdmissionSheet[] {
  if (importedSheets.length === 0) return existingSheets;
  const next = existingSheets.map((s) => ({ ...s }));
  for (const imp of importedSheets) {
    const key = imp.number.trim().toLowerCase();
    const idx = next.findIndex((s) => s.number.trim().toLowerCase() === key);
    if (idx >= 0) {
      next[idx] = { ...imp, id: next[idx].id || imp.id };
    } else {
      next.push(imp);
    }
  }
  return next;
}

/**
 * Объединяет импортируемого сварщика с существующей записью в БД,
 * сохраняя id, version, сканы и существующие допускные листы при дозагрузке.
 */
export function mergeImportedWelder(
  existing: WelderProfile | undefined,
  imported: WelderProfile
): WelderProfile {
  if (!existing) return imported;

  const isAdmissionOnlyImport =
    (imported.admissionSheets?.length ?? 0) > 0 &&
    (imported.naksCerts?.length ?? 0) === 0 &&
    !imported.certNumber;

  const mergedSheets = upsertAdmissionSheets(
    existing.admissionSheets || [],
    imported.admissionSheets || []
  );

  if (isAdmissionOnlyImport) {
    return syncLegacyAdmissionSheetFields({
      ...existing,
      admissionSheets: mergedSheets,
    });
  }

  return syncLegacyAdmissionSheetFields({
    ...existing,
    ...imported,
    id: existing.id,
    version: existing.version,
    documents: existing.documents,
    naksCerts:
      imported.naksCerts && imported.naksCerts.length > 0
        ? imported.naksCerts
        : existing.naksCerts || [],
    admissionSheets: mergedSheets,
    crewForeman: imported.crewForeman || existing.crewForeman,
    birthDate: imported.birthDate || existing.birthDate,
    qualificationGrade: imported.qualificationGrade || existing.qualificationGrade,
    weldingExperience: imported.weldingExperience || existing.weldingExperience,
  });
}
