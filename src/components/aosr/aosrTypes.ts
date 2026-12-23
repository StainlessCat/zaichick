export type AosrWorkMode = 'contractor' | 'subcontractor';

export interface AosrLengthRow {
  id: string;
  diameterLabel: string; // e.g. "325×26" or "325"
  pipesLengthM: string; // чистая длина труб, м (строка для точного ввода)
  constructionLengthM: string; // строительная длина Lстр, м
  autoPipesLengthM: string;
  autoConstructionLengthM: string;
  isManualPipes?: boolean;
  isManualConstruction?: boolean;
}

export interface AosrSignatoryBlock {
  details: string; // должность, организация, ФИО, № НРС, приказ/доверенность, ОГРН/ИНН/адрес
  shortName: string; // Фамилия И.О. для блока подписей
}

export interface AosrOtherSignatory {
  id: string;
  details: string;
  shortName: string;
}

export interface AosrDraft {
  actNumber: string;
  actDate: string; // YYYY-MM-DD
  workMode: AosrWorkMode;

  // Шапка (Объект + 3 организации по Приказу № 344/пр)
  objectTitle: string;
  subObjectTitle: string;
  objectAddress: string;
  customerOrgText: string;
  contractorOrgText: string;
  designerOrgText: string;

  // Представители комиссии (6 блоков по Приказу № 344/пр)
  customerSkRep: AosrSignatoryBlock;
  contractorRep: AosrSignatoryBlock;
  contractorSkRep: AosrSignatoryBlock;
  designerRep: AosrSignatoryBlock;
  subcontractorRep: AosrSignatoryBlock; // используется при workMode === 'subcontractor'
  otherReps: AosrOtherSignatory[];

  // Лицо, выполнившее работы («произвели осмотр работ, выполненных ...»)
  executorOrgName: string;

  // Пункт 1 — работы и длины
  workIntroText: string;
  lengthRows: AosrLengthRow[];
  totalConstructionLengthM: string;
  autoTotalConstructionLengthM: string;
  isManualTotalLength?: boolean;

  // Пункт 2 — проектная/рабочая документация
  rdDocText: string;
  rdSheets: string;
  gipName: string;

  // Пункт 3 — применённые материалы и СМ
  materialsLines: string[];
  registry1Title: string;

  // Пункт 4 — предъявленные документы соответствия
  registry2Title: string;

  // Пункт 5 — даты начала и окончания работ (YYYY-MM-DD)
  startDate: string;
  endDate: string;

  // Пункт 6 — соответствие РД и НТД
  complianceText: string;

  // Пункт 7 — разрешение последующих работ
  nextWorksText: string;

  // Дополнительные сведения (письма о согласовании техрешений / замен МТР)
  additionalLetters: string[];

  // Кол-во экземпляров и Приложения
  copiesCount: number;
  attachmentsLines: string[];
}
