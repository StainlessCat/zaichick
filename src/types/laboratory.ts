import type { ControlResult, LabConclusionMethodKey, RecordStatus } from './welding';

export type LabEquipmentCategory =
  | 'ВИК_КОМПЛЕКТ'
  | 'ИИИ_АППАРАТ'
  | 'ДЕФЕКТОСКОП_УЗК'
  | 'ПЭП'
  | 'ОБРАЗЕЦ_НО'
  | 'РАСХОДНИКИ_РНК'
  | 'РАСХОДНИКИ_ПВК'
  | 'ОБОРУДОВАНИЕ_МПК';

export type LabDocumentScope = 'LIBRARY' | 'CONCLUSION_LOCAL';

export type LabDocumentType =
  | 'CONCLUSION_SCAN'
  | 'JOURNAL_SCAN'
  | 'DEFECT_SKETCH'
  | 'RAW_NDT_ARCHIVE'
  | 'LAB_RESOURCE_DOC'
  | 'OTHER';

export type LabDocLinkRole =
  | 'SIGNED_SCAN'
  | 'DEFECT_SKETCH'
  | 'RAW_FILE'
  | 'RESOURCE_CERT';

export interface LabRequestMetadata {
  objectBuildingName?: string;
  controlReason?: string;
  otkCode?: string;
  qualityLevel?: string;
  siteReadinessConfirmed?: boolean;
  siteReadinessNotes?: string;
  scaffoldingReady?: boolean;
  surfaceCleaned?: boolean;
  xraySafetyZoneReady?: boolean;
}

export interface LabProfile {
  id: string;
  facilityId: string;
  labName: string;
  attestationNumber: string;
  attestationValidUntil?: string | null;
  labHead: string;
  customerName: string;
  contractorName: string;
  defaultNtd: string;
  notes?: string | null;
  version: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface LabPersonnelMember {
  id: string;
  facilityId: string;
  fullName: string;
  certLevel: string;
  certNumber: string;
  certExpiry?: string | null;
  experienceYears: number;
  allowedMethods: LabConclusionMethodKey[];
  canConduct: boolean;
  canIssueConclusion: boolean;
  isActive: boolean;
  notes?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface LabEquipmentItem {
  id: string;
  facilityId: string;
  category: LabEquipmentCategory;
  method: LabConclusionMethodKey;
  name: string;
  serialOrBatch: string;
  params: Record<string, string | number | boolean>;
  calibrationDate?: string | null;
  validUntil?: string | null;
  tempRange?: string | null;
  isActive: boolean;
  notes?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface LabOtkCard {
  id: string;
  facilityId: string;
  otkCode: string;
  title: string;
  method: LabConclusionMethodKey;
  qualityLevel: string;
  minDiameterMm?: number | null;
  maxDiameterMm?: number | null;
  minWallMm?: number | null;
  maxWallMm?: number | null;
  steelGroups?: string | null;
  weldingType?: string | null;
  edgePrep?: string | null;
  sensitivitySpec?: string | null;
  defaultEquipmentIds: string[];
  notes?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface LabDefectEntry {
  id: string;
  sectionCode?: string;
  clockPos: string;
  defectCode: string;
  defectName: string;
  dimensionsMm: string;
  coordinatesMm?: string;
  amplitudeOrDepth?: string;
  sensitivityMm?: string;
  verdict: 'Годен' | 'Ремонт' | 'Вырезать';
  notes?: string;
}

export interface LabSketchMarker {
  id: string;
  hourPos: number; // 0..12
  lengthMm: number;
  kind: 'defect' | 'repair' | 'cutout';
  label: string;
  repairZoneExtraMm?: number; // +100 мм на сторону
}

export interface LabSketchData {
  zeroMarkMode: '12h' | '3h';
  flowDirection: 'right' | 'left';
  perimeterMm: number;
  markers: LabSketchMarker[];
  photoDocIds: string[];
  notes?: string;
}

export interface LabDocumentMeta {
  id: string;
  facilityId: string;
  scope: LabDocumentScope;
  docType: LabDocumentType;
  docNumber?: string | null;
  docDate?: string | null;
  method?: LabConclusionMethodKey | null;
  jointMarking?: string | null;
  rdCode?: string | null;
  issuer?: string | null;
  title?: string | null;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  sha256Hash: string;
  notes?: string | null;
  uploadedById?: string | null;
  uploadedByName?: string | null;
  linkedConclusionsCount: number;
  createdAt?: string | null;
  localDataUrl?: string;
}

export interface LabConclusionDocLink {
  id: string;
  documentId: string;
  role: LabDocLinkRole;
  sortOrder: number;
  document?: LabDocumentMeta | null;
}

export interface LabEquipmentSnapshot {
  deviceName?: string;
  deviceSerial?: string;
  deviceValidUntil?: string;
  radiationSource?: string;
  filmType?: string;
  screens?: string;
  protectiveScreens?: string;
  exposureParams?: string;
  focalDistanceMm?: string;
  probeSpec?: string;
  couplingAgent?: string;
  calibrationBlock?: string;
  iqBlock?: string;
  sensitivityLevel?: string;
  penetrantKit?: string;
  magnetizerSpec?: string;
  magneticSuspension?: string;
  luxLevel?: string;
  vikKit?: string;
  surfaceTempC?: string;
  ambientTempC?: string;
  extraNotes?: string;
}

export interface LabDetailedConclusion {
  id: string;
  facilityId: string;
  jointId: string;
  requestId?: string | null;
  method: LabConclusionMethodKey;
  stage: 'primary' | 'repair' | 'duplicate';
  repairSeq: number;
  reportNumber: string;
  reportDate: string;
  result: ControlResult;
  isDno: boolean;
  qualityLevel: string;
  controlVolumePct: number;
  otkCardId?: string | null;
  otkCode?: string | null;
  priorVikNumber?: string | null;
  priorVikDate?: string | null;
  conductedById?: string | null;
  conductedByName: string;
  conductedByLevel: string;
  conductedByCert: string;
  issuedById?: string | null;
  issuedByName: string;
  issuedByLevel: string;
  issuedByCert: string;
  equipmentSnapshot: LabEquipmentSnapshot;
  methodParams: Record<string, string | number | boolean>;
  defects: LabDefectEntry[];
  sketchData: LabSketchData;
  notes?: string | null;
  recordStatus: RecordStatus;
  createdById?: string | null;
  version: number;
  createdAt?: string | null;
  updatedAt?: string | null;
  documents: LabDocumentMeta[];
  docLinks: LabConclusionDocLink[];
}
