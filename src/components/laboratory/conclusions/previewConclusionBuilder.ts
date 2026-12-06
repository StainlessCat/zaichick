import type { LabDetailedConclusion } from '../../../types/laboratory';
import type {
  LabConclusionMethodKey,
  ProjectLineItem,
  WeldJoint,
} from '../../../types/welding';
import { evaluateJointSiteNdtProfile } from '../../../utils/laboratoryLogic';
import type { LabMethodDraft } from '../types';

export function buildPreviewConclusionFromJointDraft(params: {
  facilityId: string;
  joint: WeldJoint;
  lineItem?: ProjectLineItem | null;
  method: LabConclusionMethodKey;
  draft: LabMethodDraft;
  autoReportNumber?: string;
}): LabDetailedConclusion {
  const { facilityId, joint, lineItem, method, draft, autoReportNumber } = params;
  const today = new Date().toISOString().slice(0, 10);
  const reportDate = draft.date || (method === 'ВИК' ? joint.vikDate : joint.ndtDate) || today;
  const siteProfile = evaluateJointSiteNdtProfile(joint, lineItem, reportDate);
  const stage: 'primary' | 'repair' | 'duplicate' =
    (joint.repairCount ?? 0) > 0 ? 'repair' : 'primary';

  const result =
    draft.result && draft.result !== 'Не проводился'
      ? draft.result
      : method === 'ВИК' && joint.vikResult && joint.vikResult !== 'Не проводился'
      ? joint.vikResult
      : 'Годен';

  const reportNumber =
    draft.reportNumber?.trim() ||
    autoReportNumber?.trim() ||
    `${method}-${joint.jointNumber}`;

  const inspectorName =
    draft.inspector?.trim() ||
    (method === 'ВИК' ? joint.vikInspector : joint.ndtInspector) ||
    '';

  return {
    id: `preview-${joint.id}-${method}`,
    facilityId,
    jointId: joint.id,
    requestId: null,
    method,
    stage,
    repairSeq: stage === 'repair' ? Math.max(1, joint.repairCount || 1) : 0,
    reportNumber,
    reportDate,
    result,
    isDno: false,
    qualityLevel: siteProfile.qualityLevel,
    controlVolumePct: 100,
    otkCardId: null,
    otkCode: '',
    priorVikNumber: joint.labConclusions?.['ВИК']?.reportNumber || joint.vikReportNumber || '',
    priorVikDate: joint.labConclusions?.['ВИК']?.date || joint.vikDate || '',
    conductedById: null,
    conductedByName: inspectorName,
    conductedByLevel: 'II',
    conductedByCert: '',
    issuedById: null,
    issuedByName: inspectorName,
    issuedByLevel: 'II',
    issuedByCert: '',
    equipmentSnapshot: {
      ambientTempC: joint.ambientTemp || undefined,
    },
    methodParams: {},
    defects: [],
    sketchData: {
      zeroMarkMode: siteProfile.recommendedZeroMark,
      flowDirection: 'right',
      perimeterMm: siteProfile.perimeterMm,
      markers: [],
      photoDocIds: [],
    },
    notes: null,
    recordStatus: 'DRAFT',
    version: 1,
    documents: [],
    docLinks: [],
  };
}
