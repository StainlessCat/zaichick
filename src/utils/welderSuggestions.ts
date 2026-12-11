import {
  WelderAdmissionSheet,
  WelderProfile,
} from '../types/welding';
import {
  deriveWelderAttestationFromCerts,
  formatDateDDMMYY,
  WELDER_QUALIFICATION_GRADES,
} from './weldingLogic';

export interface WelderFieldSuggestions {
  qualificationGrades: string[];
  weldingExperiences: string[];
  attestationCenters: string[];
  attestationAreas: string[];
  opoPointsSuggestions: string[];
}

export interface PreviousAdmissionSheetOption {
  key: string;
  label: string;
  welder: WelderProfile;
  sheet: WelderAdmissionSheet;
}

export interface AdmissionSheetFieldSuggestions {
  objectNames: string[];
  kssMaterialGrades: string[];
  kssDetailTypes: string[];
  kssSeamTypes: string[];
  kssWeldLayers: string[];
  kssJointTypes: string[];
  kssPositions: string[];
  kssElectrodes: string[];
  kssEquipment: string[];
  ntdAndTechCards: string[];
  kssFillerWires: string[];
  controlNtds: string[];
  scopeMaterialsTexts: string[];
  scopeEquipmentTexts: string[];
  approverTitles: string[];
  approverNames: string[];
  contractorRepTitles: string[];
  contractorRepNames: string[];
  pilRepTitles: string[];
  pilRepNames: string[];
  customerSkRepTitles: string[];
  customerSkRepNames: string[];
  previousSheets: PreviousAdmissionSheetOption[];
}

function addNonEmpty(target: Set<string>, value?: string | null): void {
  const clean = String(value || '').trim();
  if (clean && clean !== '-' && clean !== '—') {
    target.add(clean);
  }
}

function toSortedArray(values: Set<string>): string[] {
  return Array.from(values).sort((a, b) => a.localeCompare(b, 'ru'));
}

/**
 * Собирает уникальные ранее введённые значения из справочника сварщиков для автоподстановки.
 */
export function collectWelderFieldSuggestions(
  welders: WelderProfile[]
): WelderFieldSuggestions {
  const qualificationGrades = new Set<string>(WELDER_QUALIFICATION_GRADES);
  const weldingExperiences = new Set<string>();
  const attestationCenters = new Set<string>();
  const attestationAreas = new Set<string>();
  const opoPoints = new Set<string>();

  for (const w of welders) {
    addNonEmpty(qualificationGrades, w.qualificationGrade);
    addNonEmpty(weldingExperiences, w.weldingExperience);
    addNonEmpty(attestationAreas, w.attestationArea);

    for (const cert of w.naksCerts || []) {
      addNonEmpty(attestationCenters, cert.attestationCenter);
      for (const opo of cert.opoGroups || []) {
        const pts = (opo.points || []).map((p) => p.trim()).filter(Boolean).join(', ');
        if (pts) opoPoints.add(pts);
      }
    }
  }

  return {
    qualificationGrades: toSortedArray(qualificationGrades),
    weldingExperiences: toSortedArray(weldingExperiences),
    attestationCenters: toSortedArray(attestationCenters),
    attestationAreas: toSortedArray(attestationAreas),
    opoPointsSuggestions: toSortedArray(opoPoints),
  };
}

/**
 * Подставляет типовые допуски, мастера и структуру удостоверений НАКС из выбранного сварщика,
 * сохраняя личные реквизиты текущего (клеймо, ФИО, дату рождения, номера/даты удостоверений).
 */
export function applyWelderTemplate(
  currentForm: WelderProfile,
  sourceWelder: WelderProfile
): WelderProfile {
  const clonedCerts = (sourceWelder.naksCerts || []).map((c) => ({
    weldingType: c.weldingType,
    certNumber: '',
    issueDate: '',
    expiryDate: '',
    isGazpromAttested: Boolean(c.isGazpromAttested),
    minDiameterMm: c.minDiameterMm,
    maxDiameterMm: c.maxDiameterMm,
    minWallThicknessMm: c.minWallThicknessMm,
    maxWallThicknessMm: c.maxWallThicknessMm,
    steelGroups: c.steelGroups ? [...c.steelGroups] : undefined,
    opoGroups: c.opoGroups
      ? c.opoGroups.map((g) => ({ group: g.group, points: [...(g.points || [])] }))
      : undefined,
    materialScopes: c.materialScopes
      ? c.materialScopes.map((ms) => ({ ...ms }))
      : undefined,
    scopeColumns: c.scopeColumns
      ? c.scopeColumns.map((col) => ({
          ...col,
          detailTypes: col.detailTypes ? [...col.detailTypes] : undefined,
          seamTypes: col.seamTypes ? [...col.seamTypes] : undefined,
          steelGroups: col.steelGroups ? [...col.steelGroups] : undefined,
          electrodeCoatingTypes: col.electrodeCoatingTypes
            ? [...col.electrodeCoatingTypes]
            : undefined,
          weldingPositions: col.weldingPositions ? [...col.weldingPositions] : undefined,
          weldingPositionsByDetail: col.weldingPositionsByDetail
            ? Object.fromEntries(
                Object.entries(col.weldingPositionsByDetail).map(([k, v]) => [k, [...v]])
              )
            : undefined,
          jointRootTypes: col.jointRootTypes ? [...col.jointRootTypes] : undefined,
          rodAxisPositions: col.rodAxisPositions ? [...col.rodAxisPositions] : undefined,
          rebarJointTypes: col.rebarJointTypes ? [...col.rebarJointTypes] : undefined,
        }))
      : undefined,
    seamTypes: c.seamTypes ? [...c.seamTypes] : undefined,
    detailTypes: c.detailTypes ? [...c.detailTypes] : undefined,
    jointRootTypes: c.jointRootTypes ? [...c.jointRootTypes] : undefined,
    weldingPositions: c.weldingPositions ? [...c.weldingPositions] : undefined,
    electrodeCoatingTypes: c.electrodeCoatingTypes
      ? [...c.electrodeCoatingTypes]
      : undefined,
    weldingMaterialsText: c.weldingMaterialsText || undefined,
    rodAxisPositions: c.rodAxisPositions ? [...c.rodAxisPositions] : undefined,
    rebarJointTypes: c.rebarJointTypes ? [...c.rebarJointTypes] : undefined,
    protocolNumber: '',
    protocolDate: '',
    protocolKind: c.protocolKind || undefined,
    attestationPlace: c.attestationPlace || undefined,
    specialPrepCert: undefined,
    attestationCenter: c.attestationCenter || '',
    attestationComplianceNumber: c.attestationComplianceNumber || undefined,
    attestationComplianceExpiryDate: c.attestationComplianceExpiryDate || undefined,
  }));

  const nextCerts = clonedCerts.length > 0 ? clonedCerts : currentForm.naksCerts || [];
  const derived =
    clonedCerts.length > 0 ? deriveWelderAttestationFromCerts(clonedCerts) : null;

  return {
    ...currentForm,
    qualificationGrade:
      sourceWelder.qualificationGrade || currentForm.qualificationGrade,
    attestationArea:
      derived?.attestationArea || sourceWelder.attestationArea || currentForm.attestationArea,
    allowedMethods: derived
      ? derived.allowedMethods
      : sourceWelder.allowedMethods && sourceWelder.allowedMethods.length > 0
        ? [...sourceWelder.allowedMethods]
        : currentForm.allowedMethods,
    steelGroups: derived
      ? derived.steelGroups
      : sourceWelder.steelGroups && sourceWelder.steelGroups.length > 0
        ? [...sourceWelder.steelGroups]
        : currentForm.steelGroups,
    minDiameterMm: derived ? derived.minDiameterMm : sourceWelder.minDiameterMm,
    maxDiameterMm: derived ? derived.maxDiameterMm : sourceWelder.maxDiameterMm,
    minWallThicknessMm: derived
      ? derived.minWallThicknessMm
      : sourceWelder.minWallThicknessMm,
    maxWallThicknessMm: derived
      ? derived.maxWallThicknessMm
      : sourceWelder.maxWallThicknessMm,
    naksCerts: nextCerts,
  };
}

/**
 * Собирает уникальные ранее введённые значения из всех допускных листов и списка объектов.
 */
export function collectAdmissionSheetSuggestions(
  welders: WelderProfile[],
  facilityNames: string[] = []
): AdmissionSheetFieldSuggestions {
  const objectNames = new Set<string>(facilityNames.filter((n) => Boolean(n && n.trim())));
  const kssMaterialGrades = new Set<string>();
  const kssDetailTypes = new Set<string>();
  const kssSeamTypes = new Set<string>();
  const kssWeldLayers = new Set<string>();
  const kssJointTypes = new Set<string>();
  const kssPositions = new Set<string>();
  const kssElectrodes = new Set<string>();
  const kssEquipment = new Set<string>();
  const ntdAndTechCards = new Set<string>();
  const kssFillerWires = new Set<string>();
  const controlNtds = new Set<string>();
  const scopeMaterialsTexts = new Set<string>();
  const scopeEquipmentTexts = new Set<string>();
  const approverTitles = new Set<string>();
  const approverNames = new Set<string>();
  const contractorRepTitles = new Set<string>();
  const contractorRepNames = new Set<string>();
  const pilRepTitles = new Set<string>();
  const pilRepNames = new Set<string>();
  const customerSkRepTitles = new Set<string>();
  const customerSkRepNames = new Set<string>();
  const previousSheets: PreviousAdmissionSheetOption[] = [];

  for (const welder of welders) {
    for (const sheet of welder.admissionSheets || []) {
      addNonEmpty(objectNames, sheet.objectName);
      addNonEmpty(kssMaterialGrades, sheet.kssMaterialGrade);
      addNonEmpty(kssDetailTypes, sheet.kssDetailType);
      addNonEmpty(kssSeamTypes, sheet.kssSeamType);
      addNonEmpty(kssWeldLayers, sheet.kssWeldLayers);
      addNonEmpty(kssJointTypes, sheet.kssJointType);
      addNonEmpty(kssPositions, sheet.kssPosition);
      addNonEmpty(kssElectrodes, sheet.kssElectrodes);
      addNonEmpty(kssEquipment, sheet.kssEquipment);
      addNonEmpty(ntdAndTechCards, sheet.ntdAndTechCards);
      addNonEmpty(kssFillerWires, sheet.kssFillerWire);
      addNonEmpty(controlNtds, sheet.controlNtd);
      addNonEmpty(scopeMaterialsTexts, sheet.scopeMaterialsText);
      addNonEmpty(scopeEquipmentTexts, sheet.scopeEquipmentText);
      addNonEmpty(approverTitles, sheet.approverTitle);
      addNonEmpty(approverNames, sheet.approverName);
      addNonEmpty(contractorRepTitles, sheet.contractorRepTitle);
      addNonEmpty(contractorRepNames, sheet.contractorRepName);
      addNonEmpty(pilRepTitles, sheet.pilRepTitle);
      addNonEmpty(pilRepNames, sheet.pilRepName);
      addNonEmpty(customerSkRepTitles, sheet.customerSkRepTitle);
      addNonEmpty(customerSkRepNames, sheet.customerSkRepName);

      const dims =
        sheet.kssDiameterMm != null
          ? `Ø${sheet.kssDiameterMm}${sheet.kssWallThicknessMm != null ? `×${sheet.kssWallThicknessMm}` : ''}`
          : '';
      const datePart = sheet.date ? `от ${formatDateDDMMYY(sheet.date)}` : '';
      const label = [
        `№ ${sheet.number || 'б/н'}`,
        datePart,
        `· ${welder.stamp}`,
        sheet.weldingType,
        dims,
        sheet.kssMaterialGrade || '',
      ]
        .filter(Boolean)
        .join(' ');

      previousSheets.push({
        key: `${welder.stamp}::${sheet.id}`,
        label,
        welder,
        sheet,
      });
    }
  }

  previousSheets.sort((a, b) => (b.sheet.date || '').localeCompare(a.sheet.date || ''));

  return {
    objectNames: toSortedArray(objectNames),
    kssMaterialGrades: toSortedArray(kssMaterialGrades),
    kssDetailTypes: toSortedArray(kssDetailTypes),
    kssSeamTypes: toSortedArray(kssSeamTypes),
    kssWeldLayers: toSortedArray(kssWeldLayers),
    kssJointTypes: toSortedArray(kssJointTypes),
    kssPositions: toSortedArray(kssPositions),
    kssElectrodes: toSortedArray(kssElectrodes),
    kssEquipment: toSortedArray(kssEquipment),
    ntdAndTechCards: toSortedArray(ntdAndTechCards),
    kssFillerWires: toSortedArray(kssFillerWires),
    controlNtds: toSortedArray(controlNtds),
    scopeMaterialsTexts: toSortedArray(scopeMaterialsTexts),
    scopeEquipmentTexts: toSortedArray(scopeEquipmentTexts),
    approverTitles: toSortedArray(approverTitles),
    approverNames: toSortedArray(approverNames),
    contractorRepTitles: toSortedArray(contractorRepTitles),
    contractorRepNames: toSortedArray(contractorRepNames),
    pilRepTitles: toSortedArray(pilRepTitles),
    pilRepNames: toSortedArray(pilRepNames),
    customerSkRepTitles: toSortedArray(customerSkRepTitles),
    customerSkRepNames: toSortedArray(customerSkRepNames),
    previousSheets,
  };
}

/**
 * Копирует повторяемые параметры объекта, КСС, области распространения и подписантов
 * из ранее оформленного допускного листа, не затирая номер/дату, сварщика, удостоверение и клейма КСС.
 */
export function applyAdmissionSheetTemplate(
  currentForm: WelderAdmissionSheet,
  sourceSheet: WelderAdmissionSheet
): WelderAdmissionSheet {
  return {
    ...currentForm,
    objectName: sourceSheet.objectName ?? currentForm.objectName,
    weldingType: sourceSheet.weldingType || currentForm.weldingType,
    ntdAndTechCards: sourceSheet.ntdAndTechCards,
    kssMaterialGrade: sourceSheet.kssMaterialGrade,
    kssDetailType: sourceSheet.kssDetailType,
    kssSeamType: sourceSheet.kssSeamType,
    kssWeldLayers: sourceSheet.kssWeldLayers,
    kssDiameterMm: sourceSheet.kssDiameterMm,
    kssWallThicknessMm: sourceSheet.kssWallThicknessMm,
    kssJointType: sourceSheet.kssJointType,
    kssPosition: sourceSheet.kssPosition,
    kssEquipment: sourceSheet.kssEquipment,
    kssElectrodes: sourceSheet.kssElectrodes,
    kssFillerWire: sourceSheet.kssFillerWire,
    kssShieldingGas: sourceSheet.kssShieldingGas,
    kssNotes: sourceSheet.kssNotes,
    controlNtd: sourceSheet.controlNtd,
    scopeWeldingType: sourceSheet.scopeWeldingType,
    scopeElementCombinations: sourceSheet.scopeElementCombinations
      ? [...sourceSheet.scopeElementCombinations]
      : undefined,
    scopeSeamTypes: sourceSheet.scopeSeamTypes
      ? [...sourceSheet.scopeSeamTypes]
      : undefined,
    scopeWeldLayers: sourceSheet.scopeWeldLayers
      ? [...sourceSheet.scopeWeldLayers]
      : undefined,
    scopeSteelGroups: sourceSheet.scopeSteelGroups
      ? [...sourceSheet.scopeSteelGroups]
      : undefined,
    scopeMaterialsText: sourceSheet.scopeMaterialsText,
    scopeElectrodeCoatings: sourceSheet.scopeElectrodeCoatings
      ? [...sourceSheet.scopeElectrodeCoatings]
      : undefined,
    scopeMinWallThicknessMm: sourceSheet.scopeMinWallThicknessMm,
    scopeMaxWallThicknessMm: sourceSheet.scopeMaxWallThicknessMm,
    scopeMinDiameterMm: sourceSheet.scopeMinDiameterMm,
    scopeMaxDiameterMm: sourceSheet.scopeMaxDiameterMm,
    scopePositions: sourceSheet.scopePositions
      ? [...sourceSheet.scopePositions]
      : undefined,
    scopeJointRootTypes: sourceSheet.scopeJointRootTypes
      ? [...sourceSheet.scopeJointRootTypes]
      : undefined,
    scopeEquipmentText: sourceSheet.scopeEquipmentText,
    maxWallThicknessRatio: sourceSheet.maxWallThicknessRatio,
    requireInnerRootBackweldDn1000: sourceSheet.requireInnerRootBackweldDn1000,
    approverTitle: sourceSheet.approverTitle,
    approverName: sourceSheet.approverName,
    contractorRepTitle: sourceSheet.contractorRepTitle,
    contractorRepName: sourceSheet.contractorRepName,
    pilRepTitle: sourceSheet.pilRepTitle,
    pilRepName: sourceSheet.pilRepName,
    customerSkRepTitle: sourceSheet.customerSkRepTitle,
    customerSkRepName: sourceSheet.customerSkRepName,
  };
}
