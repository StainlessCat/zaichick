export {
  type WelderQuotaDeficitItem,
  type NdtLineDeficitRow,
  type NdtRdDeficitGroup,
  type NdtDeficitStatementResult,
  type LabConclusionFormInput,
  derivePrimaryNdtMethod,
  matchesPhysicalMethod,
  isJointPassedByMethod,
  isJointInWorkByMethod,
  getActiveLabRequestForJoint,
  calculateLaboratoryDeficitStatement,
} from './laboratory/labDeficit';

export * from './laboratory/labConclusions';
export * from './laboratory/labRequests';
export * from './laboratory/labNtdRules';
