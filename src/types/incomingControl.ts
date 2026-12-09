import type { LrvUnit, RecordStatus } from './welding';

export type IncomingControlFormType = 'FORM_2_1' | 'FORM_3_3';

export type IncomingControlDocScope = 'LIBRARY' | 'ACT_LOCAL';

export type IncomingControlDocType =
  | 'SIGNED_ACT'
  | 'FACTORY_CERT'
  | 'NAKS_CERT'
  | 'STS_ACT'
  | 'LETTER'
  | 'SPEC_EXCERPT'
  | 'OTHER';

export const IC_FORM_TYPE_LABELS: Record<IncomingControlFormType, string> = {
  FORM_2_1: 'Форма № 2.1 · СП 392.1325800.2018',
  FORM_3_3: 'Форма № 3.3 · ВСН 012-88 Ч. II',
};

export const IC_FORM_SHORT_LABELS: Record<IncomingControlFormType, string> = {
  FORM_2_1: 'Форма № 2.1',
  FORM_3_3: 'Форма № 3.3',
};

export const IC_DOC_TYPE_LABELS: Record<IncomingControlDocType, string> = {
  SIGNED_ACT: 'Скан подписанного акта ВК',
  FACTORY_CERT: 'Сертификат или паспорт качества',
  NAKS_CERT: 'Свидетельство НАКС на материалы',
  STS_ACT: 'Акт проверки СТС',
  LETTER: 'Письмо завода или Заказчика',
  SPEC_EXCERPT: 'Выписка из спецификации СО',
  OTHER: 'Прочее приложение',
};

export type IncomingControlInspectionMode = 'Сплошной' | 'Выборочный';

export const IC_INSPECTION_OPTIONS: readonly IncomingControlInspectionMode[] = [
  'Сплошной',
  'Выборочный',
] as const;

export interface SupportingDocEntry {
  id: string;
  title: string;
  number: string;
  date?: string;
}

export interface IncomingControlHeaderDefaults {
  orgMinistry: string;
  orgTrust: string;
  orgSmu: string;
  orgSite: string;
  constructionProject: string;
  constructionObject: string;
  pipelineBinding: string;
}

export const EMPTY_IC_HEADER_DEFAULTS: IncomingControlHeaderDefaults = {
  orgMinistry: '',
  orgTrust: '',
  orgSmu: '',
  orgSite: '',
  constructionProject: '',
  constructionObject: '',
  pipelineBinding: '',
};

export interface CommissionMember {
  roleLabel: string;
  organization: string;
  position: string;
  fullName: string;
}

export interface ResponsiblePerson {
  id: string;
  facilityId: string;
  organization: string;
  position: string;
  fullName: string;
  roleLabel?: string;
  createdById?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface IncomingControlDocumentMeta {
  id: string;
  facilityId: string;
  scope: IncomingControlDocScope;
  docType: IncomingControlDocType;
  docNumber?: string;
  docDate?: string;
  issuer?: string;
  title?: string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  sha256Hash: string;
  notes?: string;
  uploadedById?: string | null;
  uploadedByName?: string;
  linkedActsCount: number;
  createdAt?: string;
  /** Local object URL fallback when operating offline/demo without PostgreSQL server. */
  localDataUrl?: string;
}

export interface IncomingControlActItem {
  id: string;
  actId?: string;
  lrvItemId?: string | null;
  lrvCode: string;
  rdCode: string;
  productName: string;
  geometry?: string;
  quantity: number;
  unit: LrvUnit;
  secondaryQtyNote?: string;
  certificateTitle?: string;
  certificateNumber: string;
  certificateDate?: string;
  manufacturingNtd: string;
  manufacturingNtd2?: string;
  manufacturer?: string;
  heatNumber?: string;
  batchNumber?: string;
  bundleNumber?: string;
  serialNumbers: string[];
  verdict: 'accepted' | 'rejected';
  rejectionReason?: string;
  notes?: string;
  sortOrder: number;
}

export interface IncomingControlAct {
  id: string;
  facilityId: string;
  objectName: string;
  actNumber: string;
  actDate: string;
  formType: IncomingControlFormType;
  inspectionType: string;
  rdCode?: string;
  orgMinistry?: string;
  orgTrust?: string;
  orgSmu?: string;
  orgSite?: string;
  constructionProject?: string;
  constructionObject?: string;
  pipelineBinding?: string;
  supportingDocs: SupportingDocEntry[];
  supplierName?: string;
  contractOrWaybill?: string;
  /** Legacy nullable fields retained for compatibility with historical rows */
  otkCodes?: string;
  rdSpecRef?: string;
  commissionMembers: CommissionMember[];
  conclusionText?: string;
  notes?: string;
  recordStatus: RecordStatus;
  createdById?: string | null;
  createdByName?: string;
  version: number;
  items: IncomingControlActItem[];
  documents: IncomingControlDocumentMeta[];
  createdAt?: string;
  updatedAt?: string;
}

export interface LrvLinkedIncomingControlSummary {
  actId: string;
  actNumber: string;
  actDate: string;
  formType: IncomingControlFormType;
  recordStatus: RecordStatus;
  objectName: string;
  documents: IncomingControlDocumentMeta[];
}

export interface CommissionTemplate {
  id: string;
  facilityId: string;
  name: string;
  isDefault: boolean;
  members: CommissionMember[];
  createdById?: string | null;
  createdAt?: string;
  updatedAt?: string;
}
