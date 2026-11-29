import { useCallback } from 'react';
import {
  ApiError,
  computeJointDiffPatch,
  mapConflictDtoToUi,
  zaychickApi,
} from '../api';
import {
  AuditLogEntry,
  OptimisticLockConflictPayload,
  UserAccount,
  WeldJoint,
} from '../types/welding';

export interface UseJointConflictActionsParams {
  currentUser: UserAccount;
  joints: WeldJoint[];
  isApplyingServerStateRef: React.MutableRefObject<boolean>;
  setJoints: React.Dispatch<React.SetStateAction<WeldJoint[]>>;
  activeConflict: OptimisticLockConflictPayload | null;
  setActiveConflict: React.Dispatch<
    React.SetStateAction<OptimisticLockConflictPayload | null>
  >;
  passportBaseJointRef: React.MutableRefObject<WeldJoint | null>;
  setPassportModal: React.Dispatch<
    React.SetStateAction<{
      isOpen: boolean;
      mode: 'create' | 'edit';
      joint: WeldJoint | null;
    }>
  >;
  setIsDbSyncing: React.Dispatch<React.SetStateAction<boolean>>;
  appendSystemAuditEntry: (
    operationLabel: string,
    lineId: string,
    jointNum: string,
    fieldLabel: string,
    oldVal: string,
    newVal: string,
    jointId?: string,
    opType?: AuditLogEntry['operationType']
  ) => void;
  commitServerJointToState: (committed: WeldJoint, actionLabel: string) => void;
  notifyError: (msg: string) => void;
  setIsServerDbModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  handleApiFailure: (
    err: unknown,
    fallbackJoint?: WeldJoint,
    baseSnapshot?: WeldJoint | null
  ) => void;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function useJointConflictActions({
  currentUser,
  joints,
  isApplyingServerStateRef,
  setJoints,
  activeConflict,
  setActiveConflict,
  passportBaseJointRef,
  setPassportModal,
  setIsDbSyncing,
  appendSystemAuditEntry,
  commitServerJointToState,
  notifyError,
  setIsServerDbModalOpen,
  handleApiFailure,
}: UseJointConflictActionsParams) {
  const handleAcceptServerConflictVersion = useCallback(
    (serverJoint: WeldJoint) => {
      isApplyingServerStateRef.current = true;
      setJoints((prev) =>
        prev.map((j) => (j.id === serverJoint.id ? serverJoint : j))
      );
      appendSystemAuditEntry(
        'Редактирование',
        serverJoint.uniqueLineId,
        serverJoint.jointNumber,
        'Разрешение конфликта блокировки (OCC): принята версия PostgreSQL',
        `Локальная правка v${activeConflict?.expectedVersion ?? 1}`,
        `Серверная версия v${
          serverJoint.version ?? activeConflict?.actualServerVersion ?? 2
        } (${serverJoint.updatedBy})`,
        serverJoint.id
      );
      setActiveConflict(null);
      window.setTimeout(() => {
        isApplyingServerStateRef.current = false;
      }, 60);
    },
    [
      activeConflict?.actualServerVersion,
      activeConflict?.expectedVersion,
      appendSystemAuditEntry,
      isApplyingServerStateRef,
      setActiveConflict,
      setJoints,
    ]
  );

  const handleApplyAutoMergeConflict = useCallback(
    async (mergedJoint: WeldJoint) => {
      const conflictSnap = activeConflict;
      if (!conflictSnap) return;
      try {
        setIsDbSyncing(true);
        const patch = computeJointDiffPatch(
          conflictSnap.serverRecord as WeldJoint,
          mergedJoint
        );
        const committed = await zaychickApi.updateJoint(
          mergedJoint.id,
          patch,
          conflictSnap.actualServerVersion
        );
        commitServerJointToState(
          committed,
          `Auto-Merge OCC стыка № ${committed.jointNumber}`
        );
        setActiveConflict(null);
      } catch (err) {
        handleApiFailure(err, mergedJoint, conflictSnap.serverRecord as WeldJoint);
      } finally {
        setIsDbSyncing(false);
      }
    },
    [
      activeConflict,
      commitServerJointToState,
      handleApiFailure,
      setActiveConflict,
      setIsDbSyncing,
    ]
  );

  const handleForceClientConflictOverwrite = useCallback(
    async (clientJoint: WeldJoint) => {
      const conflictSnap = activeConflict;
      if (!conflictSnap) return;
      try {
        setIsDbSyncing(true);
        const patch = computeJointDiffPatch(
          conflictSnap.serverRecord as WeldJoint,
          clientJoint
        );
        const committed = await zaychickApi.updateJoint(
          clientJoint.id,
          patch,
          conflictSnap.actualServerVersion
        );
        commitServerJointToState(
          committed,
          `Перезапись OCC стыка № ${committed.jointNumber}`
        );
        setActiveConflict(null);
      } catch (err) {
        handleApiFailure(err, clientJoint, conflictSnap.serverRecord as WeldJoint);
      } finally {
        setIsDbSyncing(false);
      }
    },
    [
      activeConflict,
      commitServerJointToState,
      handleApiFailure,
      setActiveConflict,
      setIsDbSyncing,
    ]
  );

  const handleTriggerSimulatedConflict = useCallback(
    async (jointId: string) => {
      const targetJoint = joints.find((j) => j.id === jointId) || joints[0];
      if (!targetJoint) return;

      const baseSnapshot: WeldJoint = {
        ...targetJoint,
        version: targetJoint.version ?? 1,
      };
      const staleVersion = baseSnapshot.version ?? 1;

      if (!UUID_RE.test(baseSnapshot.id)) {
        notifyError(
          'Стенд OCC 409 работает с записями, сохранёнными в PostgreSQL. Войдите в систему и выберите серверный стык.'
        );
        return;
      }

      try {
        setIsDbSyncing(true);
        // 1. Фиксируем фоновую правку на сервере, чтобы увеличить version до staleVersion + 1
        const backgroundPatch: Partial<WeldJoint> = {
          vikResult: baseSnapshot.vikResult === 'Годен' ? 'Ремонт' : 'Годен',
          ndtReportNumber: `УЗК-OCC-${new Date().toISOString().slice(11, 19)}`,
        };
        const updatedServerJoint = await zaychickApi.updateJoint(
          baseSnapshot.id,
          backgroundPatch,
          staleVersion
        );
        commitServerJointToState(
          updatedServerJoint,
          `OCC-тест: фоновая правка стыка № ${updatedServerJoint.jointNumber}`
        );

        // 2. Отправляем конкурирующую правку со старым version -> сервер гарантированно вернёт HTTP 409 Conflict
        const competingClientJoint: WeldJoint = {
          ...baseSnapshot,
          preheatTemp: baseSnapshot.preheatTemp === '150' ? '180' : '150',
          updatedBy: currentUser.fullName,
          updatedAt: new Date().toISOString(),
        };
        try {
          await zaychickApi.updateJoint(
            baseSnapshot.id,
            { preheatTemp: competingClientJoint.preheatTemp },
            staleVersion
          );
        } catch (err) {
          if (err instanceof ApiError && err.status === 409 && err.conflict) {
            setIsServerDbModalOpen(false);
            setActiveConflict(
              mapConflictDtoToUi(err.conflict, competingClientJoint, baseSnapshot)
            );
            return;
          }
          throw err;
        }
      } catch (err) {
        handleApiFailure(err);
      } finally {
        setIsDbSyncing(false);
      }
    },
    [
      commitServerJointToState,
      currentUser.fullName,
      handleApiFailure,
      joints,
      notifyError,
      setActiveConflict,
      setIsDbSyncing,
      setIsServerDbModalOpen,
    ]
  );


  return {
    handleAcceptServerConflictVersion,
    handleApplyAutoMergeConflict,
    handleForceClientConflictOverwrite,
    handleTriggerSimulatedConflict,
  };
}
