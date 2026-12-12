import { useCallback } from 'react';
import { zaychickApi } from '../../api';
import type { FullSystemBackupPayload } from '../../components/BackupAndResetModal';
import type {
  AuditLogEntry,
  ColumnTemplate,
  FacilityObject,
  LRVItem,
  NdtLabRequest,
  ProjectLineItem,
  ResponsibleForeman,
  TechCardItem,
  TestCircuit,
  UserAccount,
  WelderProfile,
  WeldingMaterialCertificate,
  WeldJoint,
} from '../../types/welding';
import type { FacilityGeoOverride } from '../useServerSync';
import {
  resolveSelectedObjectAfterRestore,
  writeOfflineBackupExtras,
} from '../../utils/offlineBackupHelpers';

export interface UseBackupRestoreActionParams {
  currentUser: UserAccount;
  isDbConnected: boolean;
  isAuthenticated: boolean;
  selectedObjectName: string;
  setSelectedObjectName: React.Dispatch<React.SetStateAction<string>>;
  setSelectedRdCode: React.Dispatch<React.SetStateAction<string>>;
  fetchServerDbState: (silent?: boolean) => Promise<boolean>;
  bumpRevisionMeta: (actionLabel: string, byUser?: string) => void;
  recordUndoSnapshot: (actionLabel: string) => void;
  appendSystemAuditEntry: (
    actionTitle: string,
    entityId: string,
    jointNumber: string,
    beforeSummary: string,
    afterSummary: string,
    comment: string,
    sourceId: string,
    opType?: AuditLogEntry['operationType']
  ) => void;
  setServerFacilities: React.Dispatch<React.SetStateAction<FacilityObject[]>>;
  setJoints: React.Dispatch<React.SetStateAction<WeldJoint[]>>;
  setProjectLineList: React.Dispatch<React.SetStateAction<ProjectLineItem[]>>;
  setLrvCatalog: React.Dispatch<React.SetStateAction<LRVItem[]>>;
  setWelders: React.Dispatch<React.SetStateAction<WelderProfile[]>>;
  setTechCards: React.Dispatch<React.SetStateAction<TechCardItem[]>>;
  setWeldingMaterials: React.Dispatch<React.SetStateAction<WeldingMaterialCertificate[]>>;
  setResponsibleForemen: React.Dispatch<React.SetStateAction<ResponsibleForeman[]>>;
  setTestCircuits: React.Dispatch<React.SetStateAction<TestCircuit[]>>;
  setAuditLogs: React.Dispatch<React.SetStateAction<AuditLogEntry[]>>;
  setLabRequests: React.Dispatch<React.SetStateAction<NdtLabRequest[]>>;
  setUserAccounts: React.Dispatch<React.SetStateAction<UserAccount[]>>;
  setFacilityGeoOverrides: React.Dispatch<
    React.SetStateAction<Record<string, FacilityGeoOverride>>
  >;
  setTemplates: React.Dispatch<React.SetStateAction<ColumnTemplate[]>>;
  setActiveTemplateId: React.Dispatch<React.SetStateAction<string>>;
}

export function useBackupRestoreAction({
  currentUser,
  isDbConnected,
  isAuthenticated,
  selectedObjectName,
  setSelectedObjectName,
  setSelectedRdCode,
  fetchServerDbState,
  bumpRevisionMeta,
  recordUndoSnapshot,
  appendSystemAuditEntry,
  setServerFacilities,
  setJoints,
  setProjectLineList,
  setLrvCatalog,
  setWelders,
  setTechCards,
  setWeldingMaterials,
  setResponsibleForemen,
  setTestCircuits,
  setAuditLogs,
  setLabRequests,
  setUserAccounts,
  setFacilityGeoOverrides,
  setTemplates,
  setActiveTemplateId,
}: UseBackupRestoreActionParams) {
  return useCallback(
    async (payload: FullSystemBackupPayload): Promise<void> => {
      const data = payload.data;
      if (isDbConnected && isAuthenticated) {
        await zaychickApi.restoreFullBackup(payload as unknown as Record<string, unknown>);
        const synced = await fetchServerDbState(false);
        if (!synced) {
          throw new Error(
            'Данные загружены на сервер, но не удалось обновить рабочую сессию.'
          );
        }
        const nextSelectedObject = resolveSelectedObjectAfterRestore(
          selectedObjectName,
          data
        );
        if (nextSelectedObject !== selectedObjectName) {
          setSelectedObjectName(nextSelectedObject);
          setSelectedRdCode('ALL');
        }
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('zaychick:system-restored'));
        }
        bumpRevisionMeta('Восстановление БД из резервной копии', currentUser.fullName);
        return;
      }

      recordUndoSnapshot('Восстановление представления из JSON-бэкапа');
      if (Array.isArray(data.facilities) && data.facilities.length > 0) {
        setServerFacilities(data.facilities);
      }
      if (Array.isArray(data.joints)) setJoints(data.joints);
      if (Array.isArray(data.projectLineList)) setProjectLineList(data.projectLineList);
      if (Array.isArray(data.lrvCatalog)) setLrvCatalog(data.lrvCatalog);
      if (Array.isArray(data.welders)) setWelders(data.welders);
      if (Array.isArray(data.techCards)) setTechCards(data.techCards);
      if (Array.isArray(data.weldingMaterials)) setWeldingMaterials(data.weldingMaterials);
      if (Array.isArray(data.responsibleForemen)) {
        setResponsibleForemen(data.responsibleForemen);
      }
      if (Array.isArray(data.testCircuits)) {
        setTestCircuits(data.testCircuits);
      }
      if (Array.isArray(data.auditLogs)) setAuditLogs(data.auditLogs);
      if (Array.isArray(data.labRequests)) setLabRequests(data.labRequests);
      if (Array.isArray(data.userAccounts) && data.userAccounts.length > 0 && !isAuthenticated) {
        setUserAccounts(data.userAccounts);
      }
      if (data.facilityGeoOverrides && typeof data.facilityGeoOverrides === 'object') {
        setFacilityGeoOverrides(data.facilityGeoOverrides);
      }
      if (Array.isArray(data.templates) && data.templates.length > 0) {
        setTemplates(data.templates);
      }
      if (data.activeTemplateId) setActiveTemplateId(data.activeTemplateId);

      writeOfflineBackupExtras(data);
      const nextSelectedObject = resolveSelectedObjectAfterRestore(
        selectedObjectName,
        data
      );
      if (nextSelectedObject !== selectedObjectName) {
        setSelectedObjectName(nextSelectedObject);
        setSelectedRdCode('ALL');
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('zaychick:system-restored'));
      }

      appendSystemAuditEntry(
        'Восстановление базы данных из резервной копии',
        'СИСТЕМА',
        `${data.joints?.length || 0} ст.`,
        'Резервная копия',
        'Текущее состояние',
        `Восстановлено: ${data.joints?.length || 0} стыков, ${data.projectLineList?.length || 0} линий, ${data.lrvCatalog?.length || 0} ЛРВ, ${data.incomingControl?.acts?.length || 0} актов ВК`,
        'backup-restore',
        'bulk_edit'
      );
      bumpRevisionMeta('Восстановление БД из резервной копии', currentUser.fullName);
    },
    [
      appendSystemAuditEntry,
      bumpRevisionMeta,
      currentUser.fullName,
      fetchServerDbState,
      isAuthenticated,
      isDbConnected,
      recordUndoSnapshot,
      selectedObjectName,
      setActiveTemplateId,
      setAuditLogs,
      setFacilityGeoOverrides,
      setJoints,
      setLabRequests,
      setLrvCatalog,
      setProjectLineList,
      setResponsibleForemen,
      setSelectedObjectName,
      setSelectedRdCode,
      setServerFacilities,
      setTechCards,
      setTemplates,
      setTestCircuits,
      setUserAccounts,
      setWelders,
      setWeldingMaterials,
    ]
  );
}
