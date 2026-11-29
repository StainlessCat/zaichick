import { useCallback } from 'react';
import {
  ApiError,
  computeJointDiffPatch,
  mapConflictDtoToUi,
  zaychickApi,
} from '../api';
import {
  AuditLogEntry,
  FacilityObject,
  OptimisticLockConflictPayload,
  ProjectLineItem,
  UserAccount,
  WeldJoint,
} from '../types/welding';
import {
  ALL_COLUMNS,
  applyBulkUpdateToJoints,
  buildUniqueLineId,
  FIELD_LABELS_MAP,
  formatDateDDMMYY,
} from '../utils/weldingLogic';
import {
  canUserMutateRecord,
  enforceFieldLevelRbacOnJointSave,
  filterBulkPatchByRole,
  getUserRolePermissions,
} from '../utils/rbac';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface UseJointActionsParams {
  currentUser: UserAccount;
  joints: WeldJoint[];
  setJoints: React.Dispatch<React.SetStateAction<WeldJoint[]>>;
  projectLineList: ProjectLineItem[];
  setProjectLineList: React.Dispatch<React.SetStateAction<ProjectLineItem[]>>;
  serverFacilities: FacilityObject[];
  setServerFacilities: React.Dispatch<React.SetStateAction<FacilityObject[]>>;
  derivedFacilities: FacilityObject[];
  selectedJointIds: string[];
  setSelectedJointIds: React.Dispatch<React.SetStateAction<string[]>>;
  setConfirmBulkDeleteJoints: React.Dispatch<React.SetStateAction<boolean>>;
  setAuditLogs: React.Dispatch<React.SetStateAction<AuditLogEntry[]>>;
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
  recordUndoSnapshot: (actionLabel: string) => void;
  passportModalMode: 'create' | 'edit';
  passportBaseJointRef: React.MutableRefObject<WeldJoint | null>;
  setPassportModal: React.Dispatch<
    React.SetStateAction<{
      isOpen: boolean;
      mode: 'create' | 'edit';
      joint: WeldJoint | null;
    }>
  >;
  activeConflict: OptimisticLockConflictPayload | null;
  setActiveConflict: React.Dispatch<
    React.SetStateAction<OptimisticLockConflictPayload | null>
  >;
  isAuthenticated: boolean;
  setIsDbConnected: React.Dispatch<React.SetStateAction<boolean>>;
  setIsDbSyncing: React.Dispatch<React.SetStateAction<boolean>>;
  setIsAuthenticated: React.Dispatch<React.SetStateAction<boolean>>;
  setIsLoginModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setPendingSyncCount: React.Dispatch<React.SetStateAction<number>>;
  setLastSyncError: React.Dispatch<React.SetStateAction<string | null>>;
  setIsServerDbModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isApplyingServerStateRef: React.MutableRefObject<boolean>;
  bumpRevisionMeta: (actionLabel: string, byUser?: string) => void;
}

export function useJointActions(params: UseJointActionsParams) {
  const {
    currentUser,
    joints,
    setJoints,
    projectLineList,
    setProjectLineList,
    serverFacilities,
    setServerFacilities,
    derivedFacilities,
    selectedJointIds,
    setSelectedJointIds,
    setConfirmBulkDeleteJoints,
    setAuditLogs,
    appendSystemAuditEntry,
    recordUndoSnapshot,
    passportModalMode,
    passportBaseJointRef,
    setPassportModal,
    activeConflict,
    setActiveConflict,
    isAuthenticated,
    setIsDbConnected,
    setIsDbSyncing,
    setIsAuthenticated,
    setIsLoginModalOpen,
    setPendingSyncCount,
    setLastSyncError,
    setIsServerDbModalOpen,
    isApplyingServerStateRef,
    bumpRevisionMeta,
  } = params;

  const userPermissions = getUserRolePermissions(currentUser);

  const ensureLineIdForJoint = useCallback(
    async (joint: WeldJoint): Promise<string> => {
      if (joint.lineId && UUID_RE.test(joint.lineId)) {
        return joint.lineId;
      }
      const existingLine = projectLineList.find(
        (l) =>
          (joint.uniqueLineId && l.uniqueLineId === joint.uniqueLineId) ||
          (l.rdCode === joint.rdCode && l.lineNumber === joint.lineNumber)
      );
      if (existingLine && UUID_RE.test(existingLine.id)) {
        return existingLine.id;
      }

      if (!userPermissions.canEditLineList) {
        throw new Error(
          'Добавление новых объектов, шифров РД и линий доступно только администратору отдела ПТО.'
        );
      }

      const objectName =
        joint.objectName ||
        existingLine?.objectName ||
        derivedFacilities[0]?.name ||
        'Объект строительства';
      let facilityId = existingLine?.facilityId;
      if (!facilityId || !UUID_RE.test(facilityId)) {
        const matchedFac =
          serverFacilities.find((f) => f.name === objectName && UUID_RE.test(f.id)) ||
          derivedFacilities.find((f) => f.name === objectName && UUID_RE.test(f.id));
        if (matchedFac) {
          facilityId = matchedFac.id;
        } else {
          const createdFac = await zaychickApi.createFacility({ name: objectName });
          setServerFacilities((prev) =>
            prev.some((f) => f.id === createdFac.id) ? prev : [...prev, createdFac]
          );
          facilityId = createdFac.id;
        }
      }

      const linePayload: ProjectLineItem = existingLine || {
        id: `line-auto-${Date.now()}`,
        facilityId,
        objectName,
        rdCode: joint.rdCode || 'РД-01',
        lineNumber: joint.lineNumber || '1',
        uniqueLineId:
          joint.uniqueLineId ||
          buildUniqueLineId(joint.rdCode || 'РД-01', joint.lineNumber || '1'),
        lineName: joint.lineNumber || '1',
        product: '',
        testContour: joint.contour || '',
        weldingNtd: 'СТО Газпром 15-1.1-002-2023',
        controlNtd: 'СТО Газпром 15-1.1-002-2023',
        qualityLevel: 'B',
        pipelineCategory: 'II',
        workingPressure: '',
        workingTemperature: '',
        rkPercent: 100,
        uzkPercent: 0,
        pvkPercent: 0,
        testDate: '',
      };
      const createdLine = await zaychickApi.createLine(linePayload, facilityId);
      setProjectLineList((prev) =>
        prev.some((l) => l.id === createdLine.id) ? prev : [createdLine, ...prev]
      );
      return createdLine.id;
    },
    [
      derivedFacilities,
      projectLineList,
      serverFacilities,
      setProjectLineList,
      setServerFacilities,
    ]
  );

  const notifyError = useCallback(
    (msg: string) => {
      setLastSyncError(msg);
    },
    [setLastSyncError]
  );

  const handleApiFailure = useCallback(
    (
      err: unknown,
      fallbackJoint?: WeldJoint,
      baseSnapshot?: WeldJoint | null
    ): void => {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          setIsAuthenticated(false);
          setIsLoginModalOpen(true);
          notifyError(
            'Срок действия сессии истёк: сессия не активна или завершена. Выполните повторный вход в систему.'
          );
          return;
        }
        if (err.status === 409 && err.conflict && fallbackJoint) {
          setActiveConflict(
            mapConflictDtoToUi(err.conflict, fallbackJoint, baseSnapshot)
          );
          return;
        }
        if (err.status === 409) {
          notifyError(`Ошибка уникальности / конфликта версий: ${err.message}`);
          return;
        }
        if (err.status === 403) {
          notifyError(
            `Недостаточно прав (RBAC): у вашей учётной записи нет прав для выполнения этой операции (${err.message})`
          );
          return;
        }
        if (err.status === 422) {
          notifyError(`Отказ сервера (нарушение доменных правил): ${err.message}`);
          return;
        }
        notifyError(`Ошибка сервера PostgreSQL HTTP ${err.status}: ${err.message}`);
        return;
      }

      const msg =
        err instanceof Error ? err.message : 'Сетевой сбой при обращении к серверу';
      setIsDbConnected(false);
      setPendingSyncCount((c) => c + 1);
      setLastSyncError(
        `Сервер FastAPI недоступен (${msg}). Проверьте запуск backend на порту 8000.`
      );
    },
    [
      notifyError,
      setActiveConflict,
      setIsAuthenticated,
      setIsDbConnected,
      setIsLoginModalOpen,
      setLastSyncError,
      setPendingSyncCount,
    ]
  );

  const commitServerJointToState = useCallback(
    (committed: WeldJoint, actionLabel: string) => {
      isApplyingServerStateRef.current = true;
      setJoints((prev) =>
        prev.some((j) => j.id === committed.id)
          ? prev.map((j) => (j.id === committed.id ? committed : j))
          : [committed, ...prev]
      );
      setIsDbConnected(true);
      setPendingSyncCount(0);
      setLastSyncError(null);
      bumpRevisionMeta(actionLabel, currentUser.fullName);
      window.setTimeout(() => {
        isApplyingServerStateRef.current = false;
      }, 60);
    },
    [
      bumpRevisionMeta,
      currentUser.fullName,
      isApplyingServerStateRef,
      setIsDbConnected,
      setJoints,
      setLastSyncError,
      setPendingSyncCount,
    ]
  );

  const handleSaveJointFromPassport = useCallback(
    async (
      rawSavedJoint: WeldJoint,
      isSupplementary: boolean,
      usedCrossRdLrv: boolean
    ) => {
      if (!isAuthenticated || !currentUser.login) {
        setIsLoginModalOpen(true);
        notifyError('Сохранение невозможно: требуется авторизация на сервере FastAPI.');
        return;
      }
      const existing = joints.find((j) => j.id === rawSavedJoint.id);
      if (!existing && !userPermissions.canCreateOrDeleteJoints) {
        return;
      }
      if (existing) {
        const editCheck = canUserMutateRecord(
          currentUser,
          existing,
          ['PTO', 'PIL'],
          'edit',
          false
        );
        if (!editCheck.allowed) {
          notifyError(editCheck.reason || 'Редактирование данного стыка запрещено.');
          return;
        }
      }
      const savedJoint = enforceFieldLevelRbacOnJointSave(
        existing,
        rawSavedJoint,
        currentUser
      );
      recordUndoSnapshot(
        `Сохранение паспорта стыка № ${savedJoint.jointNumber}`
      );
      const baseSnapshot = passportBaseJointRef.current || existing || null;
      const expectedVersion =
        passportModalMode === 'create' || !existing
          ? null
          : baseSnapshot?.version ?? existing.version ?? 1;

      try {
        setIsDbSyncing(true);
        let committed: WeldJoint;
        if (!existing || !UUID_RE.test(savedJoint.id)) {
          const lineId = await ensureLineIdForJoint(savedJoint);
          committed = await zaychickApi.createJoint(
            { ...savedJoint, isSupplementary },
            lineId
          );
        } else {
          const patch = computeJointDiffPatch(existing, {
            ...savedJoint,
            isSupplementary,
          });
          const keysToSend =
            Object.keys(patch).length > 0
              ? patch
              : ({ weldingDate: savedJoint.weldingDate } as Partial<WeldJoint>);
          committed = await zaychickApi.updateJoint(
            savedJoint.id,
            keysToSend,
            expectedVersion ?? 1
          );
        }

        commitServerJointToState(
          committed,
          `Сохранение стыка № ${committed.jointNumber}`
        );

        const logs = userPermissions.canViewAuditLogs
          ? await zaychickApi.listAuditLogs(1, 150).catch(() => null)
          : null;
        if (logs) {
          setAuditLogs(logs);
        } else if (!existing && usedCrossRdLrv) {
          appendSystemAuditEntry(
            'Создание стыка',
            committed.uniqueLineId,
            committed.jointNumber,
            'Заимствование ЛРВ из другого шифра РД',
            committed.rdCode,
            `ЛРВ ${committed.lrv1Code} / ${committed.lrv2Code}`,
            committed.id
          );
        }
      } catch (err) {
        handleApiFailure(err, { ...savedJoint, isSupplementary }, baseSnapshot);
      } finally {
        setIsDbSyncing(false);
      }
    },
    [
      appendSystemAuditEntry,
      commitServerJointToState,
      currentUser,
      ensureLineIdForJoint,
      handleApiFailure,
      isAuthenticated,
      joints,
      notifyError,
      passportBaseJointRef,
      passportModalMode,
      recordUndoSnapshot,
      setAuditLogs,
      setIsDbSyncing,
      setIsLoginModalOpen,
      userPermissions.canCreateOrDeleteJoints,
    ]
  );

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

  const handleDeleteJointFromPassport = useCallback(
    async (jointToDelete: WeldJoint) => {
      if (!isAuthenticated || !currentUser.login) {
        setIsLoginModalOpen(true);
        notifyError('Удаление невозможно: требуется авторизация на сервере FastAPI.');
        return;
      }
      const deleteCheck = canUserMutateRecord(
        currentUser,
        jointToDelete,
        ['PTO'],
        'delete',
        false
      );
      if (!deleteCheck.allowed) {
        notifyError(deleteCheck.reason || 'Удаление данного стыка запрещено.');
        return;
      }
      recordUndoSnapshot(`Удаление стыка № ${jointToDelete.jointNumber}`);
      try {
        if (UUID_RE.test(jointToDelete.id)) {
          setIsDbSyncing(true);
          await zaychickApi.deleteJoint(jointToDelete.id);
        }
        setJoints((prev) => prev.filter((j) => j.id !== jointToDelete.id));
        setSelectedJointIds((prev) =>
          prev.filter((id) => id !== jointToDelete.id)
        );
        bumpRevisionMeta(`Удалён стык № ${jointToDelete.jointNumber}`);
      } catch (err) {
        handleApiFailure(err);
      } finally {
        setIsDbSyncing(false);
      }
    },
    [
      bumpRevisionMeta,
      currentUser.login,
      handleApiFailure,
      isAuthenticated,
      notifyError,
      recordUndoSnapshot,
      setIsDbSyncing,
      setIsLoginModalOpen,
      setJoints,
      setSelectedJointIds,
    ]
  );

  const handleImportJoints = useCallback(
    async (newJoints: WeldJoint[], sourceFileName: string) => {
      if (!isAuthenticated || !currentUser.login) {
        setIsLoginModalOpen(true);
        notifyError('Импорт невозможен: требуется авторизация на сервере FastAPI.');
        return;
      }
      recordUndoSnapshot(`Импорт стыков из Excel (${newJoints.length} шт.)`);
      const createdJoints: WeldJoint[] = [];
      const errors: string[] = [];
      try {
        setIsDbSyncing(true);
        for (const item of newJoints) {
          try {
            const lineId = await ensureLineIdForJoint(item);
            const created = await zaychickApi.createJoint(item, lineId);
            createdJoints.push(created);
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Ошибка импорта';
            errors.push(`Стык № ${item.jointNumber} (${item.uniqueLineId}): ${msg}`);
          }
        }
        if (createdJoints.length > 0) {
          isApplyingServerStateRef.current = true;
          setJoints((prev) => [...createdJoints, ...prev]);
          bumpRevisionMeta(
            `Импорт из «${sourceFileName}» (${createdJoints.length} шт.)`,
            currentUser.fullName
          );
          if (userPermissions.canViewAuditLogs) {
            const logs = await zaychickApi.listAuditLogs(1, 150).catch(() => null);
            if (logs) setAuditLogs(logs);
          }
          window.setTimeout(() => {
            isApplyingServerStateRef.current = false;
          }, 60);
        }
        if (errors.length > 0) {
          notifyError(
            `Импортировано ${createdJoints.length} из ${newJoints.length} стыков. Ошибки валидации: ${errors
              .slice(0, 4)
              .join(' | ')}`
          );
        }
      } finally {
        setIsDbSyncing(false);
      }
    },
    [
      bumpRevisionMeta,
      currentUser.fullName,
      currentUser.login,
      ensureLineIdForJoint,
      isApplyingServerStateRef,
      isAuthenticated,
      notifyError,
      recordUndoSnapshot,
      setAuditLogs,
      setIsDbSyncing,
      setIsLoginModalOpen,
      setJoints,
    ]
  );

  const handleApplyBulkUpdate = useCallback(
    async (rawPatch: Partial<WeldJoint>) => {
      if (!isAuthenticated || !currentUser.login) {
        setIsLoginModalOpen(true);
        notifyError('Массовое редактирование невозможно: требуется авторизация на сервере FastAPI.');
        return;
      }
      const patch = filterBulkPatchByRole(rawPatch, currentUser);
      if (Object.keys(patch).length === 0 || selectedJointIds.length === 0) return;

      const allSelected = joints.filter((j) => selectedJointIds.includes(j.id));
      const blockedRecords = allSelected.filter(
        (j) => !canUserMutateRecord(currentUser, j, ['PTO', 'PIL'], 'edit', false).allowed
      );
      const selectedRecords = allSelected.filter(
        (j) => canUserMutateRecord(currentUser, j, ['PTO', 'PIL'], 'edit', false).allowed
      );
      if (selectedRecords.length === 0) {
        const firstReason =
          blockedRecords.length > 0
            ? canUserMutateRecord(currentUser, blockedRecords[0], ['PTO', 'PIL'], 'edit', false).reason
            : undefined;
        notifyError(
          firstReason ||
            'Выбранные стыки недоступны для массового редактирования (проверены или закрыты).'
        );
        return;
      }
      if (blockedRecords.length > 0) {
        notifyError(
          `Пропущено защищённых записей: ${blockedRecords.length}. Обновлено: ${selectedRecords.length}.`
        );
      }
      const allowedSelectedIds = selectedRecords.map((j) => j.id);
      recordUndoSnapshot(
        `Массовое редактирование (${selectedRecords.length} ст.)`
      );

      const serverItems = selectedRecords.filter((j) => UUID_RE.test(j.id));
      if (serverItems.length > 0) {
        try {
          setIsDbSyncing(true);
          const updatedFromServer = await zaychickApi.bulkUpdateJoints(
            serverItems.map((j) => ({
              id: j.id,
              patch,
              version: j.version ?? 1,
            }))
          );
          const updatedMap = new Map(updatedFromServer.map((u) => [u.id, u]));
          isApplyingServerStateRef.current = true;
          setJoints((prev) => prev.map((j) => updatedMap.get(j.id) || j));
          setSelectedJointIds([]);
          bumpRevisionMeta(`Массовое редактирование (${updatedFromServer.length} ст.)`);
          if (userPermissions.canViewAuditLogs) {
            const logs = await zaychickApi.listAuditLogs(1, 150).catch(() => null);
            if (logs) setAuditLogs(logs);
          }
          window.setTimeout(() => {
            isApplyingServerStateRef.current = false;
          }, 60);
        } catch (err) {
          handleApiFailure(err);
        } finally {
          setIsDbSyncing(false);
        }
        return;
      }

      const { updatedJoints, auditEntries } = applyBulkUpdateToJoints(
        joints,
        allowedSelectedIds,
        patch,
        currentUser,
        FIELD_LABELS_MAP
      );
      setJoints(updatedJoints);
      if (auditEntries.length > 0) {
        setAuditLogs((prev) => [...auditEntries, ...prev]);
      }
      setSelectedJointIds([]);
    },
    [
      bumpRevisionMeta,
      currentUser,
      handleApiFailure,
      isApplyingServerStateRef,
      isAuthenticated,
      joints,
      notifyError,
      recordUndoSnapshot,
      selectedJointIds,
      setAuditLogs,
      setIsDbSyncing,
      setIsLoginModalOpen,
      setJoints,
      setSelectedJointIds,
    ]
  );

  const handleInlineUpdateJoint = useCallback(
    async (jointId: string, patch: Partial<WeldJoint>): Promise<boolean> => {
      if (!isAuthenticated || !currentUser.login) {
        setIsLoginModalOpen(true);
        notifyError('?????????? ??????????: ????????? ??????????? ?? ??????? FastAPI.');
        return false;
      }
      const existing = joints.find((j) => j.id === jointId);
      if (!existing) return false;

      const editCheck = canUserMutateRecord(
        currentUser,
        existing,
        ['PTO', 'PIL'],
        'edit',
        false
      );
      if (!editCheck.allowed) {
        notifyError(editCheck.reason || '?????????????? ??????? ????? ?????????.');
        return false;
      }

      const rbacChecked = enforceFieldLevelRbacOnJointSave(
        existing,
        { ...existing, ...patch },
        currentUser
      );
      const diffPatch = computeJointDiffPatch(existing, rbacChecked);
      if (Object.keys(diffPatch).length === 0) {
        return true;
      }

      recordUndoSnapshot(`??????? ?????????????? ????? ? ${existing.jointNumber}`);

      if (UUID_RE.test(existing.id)) {
        try {
          setIsDbSyncing(true);
          const committed = await zaychickApi.updateJoint(
            existing.id,
            diffPatch,
            existing.version ?? 1
          );
          isApplyingServerStateRef.current = true;
          setJoints((prev) => prev.map((j) => (j.id === committed.id ? committed : j)));
          bumpRevisionMeta(`??????? ?????????????? ????? ? ${committed.jointNumber}`);
          if (userPermissions.canViewAuditLogs) {
            const logs = await zaychickApi.listAuditLogs(1, 150).catch(() => null);
            if (logs) setAuditLogs(logs);
          }
          window.setTimeout(() => {
            isApplyingServerStateRef.current = false;
          }, 60);
          return true;
        } catch (err) {
          handleApiFailure(err);
          return false;
        } finally {
          setIsDbSyncing(false);
        }
      }

      const { updatedJoints, auditEntries } = applyBulkUpdateToJoints(
        joints,
        [existing.id],
        diffPatch,
        currentUser,
        FIELD_LABELS_MAP
      );
      setJoints(updatedJoints);
      if (auditEntries.length > 0) {
        setAuditLogs((prev) => [...auditEntries, ...prev]);
      }
      return true;
    },
    [
      bumpRevisionMeta,
      currentUser,
      handleApiFailure,
      isApplyingServerStateRef,
      isAuthenticated,
      joints,
      notifyError,
      recordUndoSnapshot,
      setAuditLogs,
      setIsDbSyncing,
      setIsLoginModalOpen,
      setJoints,
      userPermissions.canViewAuditLogs,
    ]
  );

  const handleBulkDeleteSelectedJoints = useCallback(async () => {
    if (!isAuthenticated || !currentUser.login) {
      setIsLoginModalOpen(true);
      notifyError('Массовое удаление невозможно: требуется авторизация на сервере FastAPI.');
      return;
    }
    if (selectedJointIds.length === 0) return;
    const idSet = new Set(selectedJointIds);
    const candidateJoints = joints.filter((j) => idSet.has(j.id));
    if (candidateJoints.length === 0) return;

    const forbidden = candidateJoints.filter(
      (j) => !canUserMutateRecord(currentUser, j, ['PTO'], 'delete', false).allowed
    );
    const removedJoints = candidateJoints.filter(
      (j) => canUserMutateRecord(currentUser, j, ['PTO'], 'delete', false).allowed
    );
    if (removedJoints.length === 0) {
      const reason =
        canUserMutateRecord(currentUser, forbidden[0], ['PTO'], 'delete', false).reason ||
        'Удаление выбранных стыков запрещено правами доступа или статусом записи.';
      notifyError(reason);
      setConfirmBulkDeleteJoints(false);
      return;
    }
    if (forbidden.length > 0) {
      notifyError(
        `Пропущено ${forbidden.length} защищённых или чужих стыков. Удалено: ${removedJoints.length}.`
      );
    }
    const removableIdSet = new Set(removedJoints.map((j) => j.id));

    recordUndoSnapshot(`Массовое удаление стыков (${removedJoints.length} шт.)`);
    try {
      setIsDbSyncing(true);
      for (const j of removedJoints) {
        if (UUID_RE.test(j.id)) {
          await zaychickApi.deleteJoint(j.id);
        }
      }
      setJoints((prev) => prev.filter((j) => !removableIdSet.has(j.id)));
      setSelectedJointIds([]);
      setConfirmBulkDeleteJoints(false);
      bumpRevisionMeta(`Удалено стыков: ${removedJoints.length}`);
      if (userPermissions.canViewAuditLogs) {
        const logs = await zaychickApi.listAuditLogs(1, 150).catch(() => null);
        if (logs) setAuditLogs(logs);
      }
    } catch (err) {
      handleApiFailure(err);
    } finally {
      setIsDbSyncing(false);
    }
  }, [
    bumpRevisionMeta,
    currentUser.login,
    handleApiFailure,
    isAuthenticated,
    joints,
    notifyError,
    recordUndoSnapshot,
    selectedJointIds,
    setAuditLogs,
    setConfirmBulkDeleteJoints,
    setIsDbSyncing,
    setIsLoginModalOpen,
    setJoints,
    setSelectedJointIds,
  ]);

  const handleBatchUpdateJointsFromLab = useCallback(
    async (
      updates: { jointId: string; patch: Partial<WeldJoint> }[],
      actionLabel: string
    ) => {
      if (updates.length === 0) return;

      recordUndoSnapshot(actionLabel);

      const patchById = new Map<string, Partial<WeldJoint>>();
      for (const u of updates) {
        patchById.set(u.jointId, u.patch);
      }

      const nowIso = new Date().toISOString();
      const actorLogin = currentUser.login || 'lnk_inspector';
      const actorName = currentUser.fullName || 'Специалист ЛНК';
      const actorRole = currentUser.role || 'Специалист ЛНК';

      const newAuditEntries: AuditLogEntry[] = [];

      setJoints((prevJoints) =>
        prevJoints.map((j) => {
          const rawPatch = patchById.get(j.id);
          if (!rawPatch) return j;

          for (const [k, newVal] of Object.entries(rawPatch)) {
            const oldVal = (j as unknown as Record<string, unknown>)[k];
            if (String(oldVal ?? '') !== String(newVal ?? '')) {
              newAuditEntries.push({
                id: `aud-lab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                timestamp: nowIso,
                userLogin: actorLogin,
                userFullName: actorName,
                userRole: actorRole,
                jointId: j.id,
                jointNumber: j.jointNumber,
                uniqueLineId: j.uniqueLineId,
                rdCode: j.rdCode,
                fieldKey: k,
                fieldLabel:
                  FIELD_LABELS_MAP[k as keyof typeof FIELD_LABELS_MAP] || k,
                oldValue: String(oldVal ?? '—'),
                newValue: String(newVal ?? '—'),
                operationType: updates.length > 1 ? 'bulk_edit' : 'single_edit',
              });
            }
          }

          return {
            ...j,
            ...rawPatch,
            updatedAt: nowIso,
            updatedBy: actorName,
          };
        })
      );

      if (newAuditEntries.length > 0) {
        setAuditLogs((prev) => [...newAuditEntries, ...prev]);
      }

      bumpRevisionMeta(actionLabel, actorName);

      // Если пользователь авторизован на сервере и стыки имеют серверные UUID — синхронизируем с СУБД
      if (isAuthenticated && currentUser.login) {
        const serverBatch = updates
          .map((u) => {
            const existing = joints.find((j) => j.id === u.jointId);
            if (!existing || !UUID_RE.test(existing.id)) return null;
            return {
              id: existing.id,
              patch: u.patch,
              version: existing.version ?? 1,
            };
          })
          .filter(
            (
              item
            ): item is { id: string; patch: Partial<WeldJoint>; version: number } =>
              Boolean(item)
          );

        if (serverBatch.length > 0) {
          try {
            setIsDbSyncing(true);
            const updatedFromServer = await zaychickApi.bulkUpdateJoints(
              serverBatch
            );
            const updatedMap = new Map(updatedFromServer.map((u) => [u.id, u]));
            isApplyingServerStateRef.current = true;
            setJoints((prev) => prev.map((j) => updatedMap.get(j.id) || j));
            if (userPermissions.canViewAuditLogs) {
              const logs = await zaychickApi.listAuditLogs(1, 150).catch(() => null);
              if (logs) setAuditLogs(logs);
            }
            window.setTimeout(() => {
              isApplyingServerStateRef.current = false;
            }, 60);
          } catch (err) {
            handleApiFailure(err);
            throw err;
          } finally {
            setIsDbSyncing(false);
          }
        }
      }
    },
    [
      bumpRevisionMeta,
      currentUser.fullName,
      currentUser.login,
      currentUser.role,
      handleApiFailure,
      isApplyingServerStateRef,
      isAuthenticated,
      joints,
      recordUndoSnapshot,
      setAuditLogs,
      setIsDbSyncing,
      setJoints,
    ]
  );

  // Unused imports guard for helpers available if callers inspect formatted audit fields
  void ALL_COLUMNS;
  void formatDateDDMMYY;

  return {
    handleSaveJointFromPassport,
    handleAcceptServerConflictVersion,
    handleApplyAutoMergeConflict,
    handleForceClientConflictOverwrite,
    handleTriggerSimulatedConflict,
    handleDeleteJointFromPassport,
    handleImportJoints,
    handleApplyBulkUpdate,
    handleInlineUpdateJoint,
    handleBulkDeleteSelectedJoints,
    handleBatchUpdateJointsFromLab,
  };
}
