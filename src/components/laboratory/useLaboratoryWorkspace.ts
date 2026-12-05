import { useEffect, useMemo, useState } from 'react';
import { usePersistentState } from '../../hooks/usePersistentState';
import type { LabRequestMetadata } from '../../types/laboratory';
import {
  FacilityObject,
  InspectorProfile,
  LabConclusionMethodKey,
  LabConclusionsMap,
  NdtLabRequest,
  NdtLabRequestStatus,
  ProjectLineItem,
  UserAccount,
  WeldJoint,
} from '../../types/welding';
import { formatInspectorShortName, RolePermissions } from '../../utils/rbac';
import { buildJointLabMarking, buildLabConclusionNumber } from '../../utils/labMarking';
import {
  buildAcceptIntoWorkJointPatch,
  buildMultiMethodLabConclusionPatch,
  CANONICAL_LAB_METHODS,
  derivePrimaryNdtMethod,
  getRequestMethodsList,
  NdtLineDeficitRow,
  resolveLineLabMethodAvailability,
  suggestNextLabRequestNumber,
} from '../../utils/laboratoryLogic';
import {
  createDraftFromJoint,
  LabJointDraftRow,
  LabMethodDraft,
  LaboratorySubTab,
  RequestModalState,
} from './types';
import type { BatchPresetState } from './LabConclusionsTab';
import { useLabWorkspaceFilters } from './hooks/useLabWorkspaceFilters';

export interface UseLaboratoryWorkspaceParams {
  joints: WeldJoint[];
  lineList: ProjectLineItem[];
  facilities: FacilityObject[];
  inspectors: InspectorProfile[];
  currentUser: UserAccount;
  userPermissions: RolePermissions;
  selectedObjectName: string;
  selectedRdCode: string;
  onSelectRdCode: (rd: string) => void;
  isAuthenticated: boolean;
  labRequests: NdtLabRequest[];
  onCreateLabRequest: (newRequest: NdtLabRequest) => Promise<boolean> | boolean | void;
  onAcceptLabRequest: (
    requestId: string,
    inspectorName: string,
    jointUpdates: { jointId: string; patch: Partial<WeldJoint> }[],
    metadata?: LabRequestMetadata
  ) => Promise<boolean> | boolean | void;
  onSaveLabConclusions: (
    jointUpdates: { jointId: string; patch: Partial<WeldJoint> }[],
    actionSummary: string,
    relatedRequestId?: string
  ) => Promise<boolean> | boolean | void;
  onDeleteLabRequest?: (requestId: string) => Promise<boolean> | boolean | void;
}

export function useLaboratoryWorkspace({
  joints,
  lineList,
  facilities,
  inspectors,
  currentUser,
  userPermissions,
  selectedObjectName,
  selectedRdCode,
  onSelectRdCode,
  isAuthenticated,
  labRequests,
  onCreateLabRequest,
  onAcceptLabRequest,
  onSaveLabConclusions,
  onDeleteLabRequest,
}: UseLaboratoryWorkspaceParams) {
  const [activeTab, setActiveTab] = usePersistentState<LaboratorySubTab>(
    'laboratory:activeTab',
    'deficit'
  );
  const [isCodeRefOpen, setIsCodeRefOpen] = useState(false);
  const [searchQuery, setSearchQuery] = usePersistentState('laboratory:searchQuery', '');
  const [onlyDeficitLines, setOnlyDeficitLines] = usePersistentState(
    'laboratory:onlyDeficitLines',
    false
  );
  const [expandedRdCodes, setExpandedRdCodes] = usePersistentState<Record<string, boolean>>(
    'laboratory:expandedRdCodes',
    {}
  );
  const [requestStatusFilter, setRequestStatusFilter] = usePersistentState<
    'ALL' | NdtLabRequestStatus
  >('laboratory:requestStatusFilter', 'ALL');
  const [activeRequestIdForConclusions, setActiveRequestIdForConclusions] =
    usePersistentState<string>('laboratory:activeRequestIdForConclusions', 'ALL');
  const [conclusionLineFilter, setConclusionLineFilter] = usePersistentState<string>(
    'laboratory:conclusionLineFilter',
    'ALL'
  );
  const [conclusionStateFilter, setConclusionStateFilter] = usePersistentState<
    'ALL' | 'PENDING' | 'COMPLETED'
  >('laboratory:conclusionStateFilter', 'ALL');

  const [pendingDeleteRequest, setPendingDeleteRequest] =
    useState<NdtLabRequest | null>(null);

  const [requestModalState, setRequestModalState] = useState<RequestModalState>({
    isOpen: false,
    lineRow: null,
    selectedJointIds: [],
    controlStage: 'Первичный ВИК и НК',
    requestedMethod: 'РК',
    requestedMethods: ['ВИК', 'РК'],
    ptoEngineerName: currentUser.fullName || 'Инженер ПТО',
    notes: '',
    metadata: {},
  });

  const defaultInspectorName = useMemo(() => {
    const shortCurrent = formatInspectorShortName(currentUser.fullName);
    if (
      shortCurrent &&
      inspectors.some((i) => i.fullName.toLowerCase() === shortCurrent.toLowerCase())
    ) {
      return shortCurrent;
    }
    return inspectors[0]?.fullName || shortCurrent || '';
  }, [currentUser.fullName, inspectors]);

  const canCreateRequest =
    isAuthenticated &&
    (userPermissions.canCreateOrDeleteJoints ||
      userPermissions.category === 'admin' ||
      userPermissions.category === 'pto');

  const canProcessNdt =
    isAuthenticated &&
    (userPermissions.canEditNdtFields ||
      userPermissions.category === 'admin' ||
      userPermissions.category === 'ndt');

  const [selectedInspectorForAccept, setSelectedInspectorForAccept] =
    useState<string>(defaultInspectorName);

  useEffect(() => {
    setSelectedInspectorForAccept(defaultInspectorName);
  }, [defaultInspectorName]);

  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const showBanner = (type: 'success' | 'error', message: string) => {
    setStatusBanner({ type, message });
    window.setTimeout(() => {
      setStatusBanner((prev) => (prev?.message === message ? null : prev));
    }, 6000);
  };

  const [draftRows, setDraftRows] = useState<Record<string, LabJointDraftRow>>({});
  const [selectedConclusionJointIds, setSelectedConclusionJointIds] = useState<string[]>([]);

  const [batchPreset, setBatchPreset] = useState<BatchPresetState>({
    stage: 'Первичный ВИК и НК',
    ndtMethod: 'РК',
    selectedMethods: ['ВИК', 'РК'],
    baseReportNumber: '',
    autoIncrementNumber: true,
    ndtDate: new Date().toISOString().slice(0, 10),
    ndtResult: 'Годен',
    inspectorName: defaultInspectorName,
  });

  const {
    deficitStatement,
    jointsById,
    filteredRdGroups,
    scopedRequests,
    filteredRequests,
    requestCounts,
    activeRequestObj,
    effectiveConclusionStage,
    conclusionTargetJoints,
    availableRdCodes,
  } = useLabWorkspaceFilters({
    joints,
    lineList,
    facilities,
    selectedObjectName,
    selectedRdCode,
    labRequests,
    searchQuery,
    onlyDeficitLines,
    requestStatusFilter,
    activeRequestIdForConclusions,
    conclusionLineFilter,
    conclusionStateFilter,
    batchStage: batchPreset.stage,
  });

  useEffect(() => {
    setExpandedRdCodes((prev) => {
      const next = { ...prev };
      for (const g of deficitStatement.rdGroups) {
        if (next[g.rdCode] === undefined) {
          next[g.rdCode] = true;
        }
      }
      return next;
    });
  }, [deficitStatement.rdGroups, setExpandedRdCodes]);

  useEffect(() => {
    if (activeRequestObj) {
      setBatchPreset((prev) => ({
        ...prev,
        stage: activeRequestObj.controlStage,
        ndtMethod: activeRequestObj.requestedMethod,
        selectedMethods: getRequestMethodsList(activeRequestObj),
        inspectorName: activeRequestObj.acceptedBy || defaultInspectorName,
      }));
    }
  }, [activeRequestObj, defaultInspectorName]);

  useEffect(() => {
    const visibleIds = new Set(conclusionTargetJoints.map((j) => j.id));
    setSelectedConclusionJointIds((prev) => {
      const next = prev.filter((id) => visibleIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [conclusionTargetJoints]);

  useEffect(() => {
    if (
      activeRequestIdForConclusions !== 'ALL' &&
      !scopedRequests.some((r) => r.id === activeRequestIdForConclusions)
    ) {
      setActiveRequestIdForConclusions('ALL');
    }
  }, [activeRequestIdForConclusions, scopedRequests, setActiveRequestIdForConclusions]);

  const handleOpenCreateRequestModal = (lineRow?: NdtLineDeficitRow) => {
    const targetRow =
      lineRow ||
      deficitStatement.allLineRows.find((r) => r.candidateJoints.length > 0) ||
      deficitStatement.allLineRows[0] ||
      null;

    if (!targetRow) {
      showBanner('error', 'В выбранном контуре нет сваренных стыков для подачи заявки в ЛНК.');
      return;
    }

    const neededCount = Math.max(
      targetRow.rkDeficit,
      targetRow.uzkDeficit,
      targetRow.pvkDeficit,
      targetRow.vikDeficit,
      targetRow.candidateJoints.length
    );

    const pool =
      targetRow.candidateJoints.length > 0
        ? targetRow.candidateJoints
        : targetRow.allWeldedJoints;

    const initialSelected = pool
      .slice(0, Math.max(1, neededCount))
      .map((j) => j.id);

    const resolvedRequired = resolveLineLabMethodAvailability(targetRow).requiredMethods;
    const initialMethods: LabConclusionMethodKey[] =
      resolvedRequired.length > 0 ? resolvedRequired : ['ВИК', 'РК'];

    setRequestModalState({
      isOpen: true,
      lineRow: targetRow,
      selectedJointIds: initialSelected,
      controlStage:
        targetRow.inRepairCount > 0
          ? 'Повторный НК после ремонта'
          : targetRow.vikDeficit > 0
          ? 'Первичный ВИК и НК'
          : 'Физический НК (РК/УЗК/ПВК)',
      requestedMethod: derivePrimaryNdtMethod(initialMethods),
      requestedMethods: initialMethods,
      ptoEngineerName: currentUser.fullName?.trim() || 'Инженер ПТО',
      notes: `Контроль сваренных стыков линии ${targetRow.lineNumber} · РК ${targetRow.rkPlanPct}%, УЗК ${targetRow.uzkPlanPct}%, ПВК ${targetRow.pvkPlanPct}%`,
      metadata: {
        qualityLevel: targetRow.qualityLevel || 'А',
      },
    });
  };

  const handleSubmitNewRequest = async () => {
    const {
      lineRow,
      selectedJointIds,
      controlStage,
      requestedMethods,
      ptoEngineerName,
      notes,
      metadata,
    } = requestModalState;

    if (!lineRow || selectedJointIds.length === 0) {
      showBanner('error', 'Выберите хотя бы один сваренный стык для включения в заявку на НК.');
      return;
    }

    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10);
    const timeStr = now.toTimeString().slice(0, 5);
    const reqNumber = suggestNextLabRequestNumber(labRequests);

    const generatedId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : '';

    const normalizedMethods: LabConclusionMethodKey[] =
      requestedMethods.length > 0 ? requestedMethods : ['ВИК', 'РК'];
    const canonicalNdtMethod = derivePrimaryNdtMethod(normalizedMethods);

    const newReq: NdtLabRequest = {
      id: generatedId,
      requestNumber: reqNumber,
      createdAt: `${dateStr} ${timeStr}`,
      createdDate: dateStr,
      createdBy: ptoEngineerName.trim() || 'Инженер ПТО',
      objectName: lineRow.objectName,
      rdCode: lineRow.rdCode,
      lineNumber: lineRow.lineNumber,
      uniqueLineId: lineRow.uniqueLineId,
      contour: lineRow.contour,
      controlStage,
      requestedMethod: canonicalNdtMethod,
      requestedMethods: normalizedMethods,
      jointIds: selectedJointIds,
      status: 'Подана ПТО',
      notes: notes.trim(),
      metadata,
    };

    try {
      const ok = await Promise.resolve(onCreateLabRequest(newReq));
      if (ok !== false) {
        setRequestModalState((prev) => ({ ...prev, isOpen: false }));
        setActiveTab('requests');
        showBanner(
          'success',
          `Заявка № ${reqNumber} на ${selectedJointIds.length} ст., методы ${normalizedMethods.join('+')} передана в Лабораторию НК.`
        );
      } else {
        showBanner(
          'error',
          `Ошибка регистрации заявки № ${reqNumber} на сервере. Заявка не сохранена.`
        );
      }
    } catch (err: unknown) {
      showBanner(
        'error',
        `Сбой при регистрации заявки на сервере: ${(err instanceof Error ? err.message : String(err)) || String(err)}`
      );
    }
  };

  const handleAcceptRequestClick = async (req: NdtLabRequest, readiness?: LabRequestMetadata) => {
    const inspector = selectedInspectorForAccept.trim() || defaultInspectorName;
    const updates: { jointId: string; patch: Partial<WeldJoint> }[] = [];

    for (const jId of req.jointIds) {
      const joint = jointsById.get(jId);
      if (!joint) continue;
      const patch = buildAcceptIntoWorkJointPatch(joint, req, inspector);
      updates.push({ jointId: jId, patch });
    }

    try {
      const ok = await Promise.resolve(onAcceptLabRequest(req.id, inspector, updates, readiness));
      if (ok !== false) {
        showBanner(
          'success',
          `Заявка № ${req.requestNumber} принята в работу · ${inspector}. Статус ${updates.length} стыков обновлён на «В работе».`
        );
      } else {
        showBanner(
          'error',
          `Сервер отклонил приём заявки № ${req.requestNumber} в работу. Проверьте права доступа.`
        );
      }
    } catch (err: unknown) {
      showBanner(
        'error',
        `Сбой приёмки заявки на сервере: ${(err instanceof Error ? err.message : String(err)) || String(err)}`
      );
    }
  };

  const handleOpenRequestInConclusions = (req: NdtLabRequest) => {
    setActiveRequestIdForConclusions(req.id);
    setConclusionLineFilter('ALL');
    setConclusionStateFilter('ALL');
    setActiveTab('conclusions');
  };

  const getRowDraft = (joint: WeldJoint): LabJointDraftRow => {
    const existing = draftRows[joint.id];
    if (existing && (existing.isDirty || existing.stage === effectiveConclusionStage)) {
      return existing;
    }
    const defaultInsp =
      activeRequestObj?.acceptedBy || batchPreset.inspectorName || defaultInspectorName;
    const created = createDraftFromJoint(joint, effectiveConclusionStage, defaultInsp);
    if (activeRequestObj?.requestedMethod) {
      created.ndtMethod = activeRequestObj.requestedMethod;
    }
    return created;
  };

  const updateRowDraft = (joint: WeldJoint, patch: Partial<LabJointDraftRow>) => {
    setDraftRows((prev) => {
      const current = prev[joint.id] || getRowDraft(joint);
      return {
        ...prev,
        [joint.id]: { ...current, ...patch, isDirty: true },
      };
    });
  };

  const updateMethodDraft = (
    joint: WeldJoint,
    method: LabConclusionMethodKey,
    patch: Partial<LabMethodDraft>
  ) => {
    setDraftRows((prev) => {
      const current = prev[joint.id] || getRowDraft(joint);
      return {
        ...prev,
        [joint.id]: {
          ...current,
          methods: {
            ...current.methods,
            [method]: { ...current.methods[method], ...patch },
          },
          isDirty: true,
        },
      };
    });
  };

  const handleCommitSingleJointConclusion = (joint: WeldJoint) => {
    const row = getRowDraft(joint);
    const conclusionsPayload: LabConclusionsMap = {};
    for (const m of CANONICAL_LAB_METHODS) {
      const mDraft = row.methods[m];
      if (!mDraft) continue;
      if (mDraft.result !== 'Не проводился' || mDraft.reportNumber.trim()) {
        conclusionsPayload[m] = {
          reportNumber: mDraft.reportNumber.trim(),
          date: mDraft.date,
          result: mDraft.result,
          inspector: mDraft.inspector || defaultInspectorName,
        };
      }
    }

    const res = buildMultiMethodLabConclusionPatch(joint, row.stage, conclusionsPayload);
    if (!res.ok) {
      showBanner('error', res.error || 'Ошибка проверки реквизитов заключения ЛНК.');
      return;
    }

    Promise.resolve(
      onSaveLabConclusions(
        [{ jointId: joint.id, patch: res.patch }],
        `Оформлены заключения ЛНК по стыку № ${joint.jointNumber}`,
        activeRequestObj?.id
      )
    )
      .then((ok) => {
        if (ok !== false) {
          setDraftRows((prev) => {
            const next = { ...prev };
            delete next[joint.id];
            return next;
          });
          showBanner(
            'success',
            `Заключения по стыку № ${joint.jointNumber} сохранены и синхронизированы.`
          );
        } else {
          showBanner('error', `Сервер отклонил сохранение заключений по стыку № ${joint.jointNumber}.`);
        }
      })
      .catch(() => {
        showBanner('error', `Сетевая ошибка при отправке заключений по стыку № ${joint.jointNumber}.`);
      });
  };

  const handleApplyBatchConclusions = () => {
    if (selectedConclusionJointIds.length === 0) {
      showBanner('error', 'Отметьте в таблице стыки, для которых нужно заполнить заключения.');
      return;
    }

    const selectedSet = new Set(selectedConclusionJointIds);
    const targetJoints = conclusionTargetJoints.filter((j) => selectedSet.has(j.id));

    if (targetJoints.length === 0) {
      showBanner('error', 'Нет выбранных стыков для пакетного оформления заключений.');
      return;
    }

    const stageMode: 'primary' | 'repair' | 'duplicate' =
      batchPreset.stage === 'Повторный НК после ремонта'
        ? 'repair'
        : batchPreset.stage === 'Дублирующий контроль'
        ? 'duplicate'
        : 'primary';

    const updates: { jointId: string; patch: Partial<WeldJoint> }[] = [];

    for (const joint of targetJoints) {
      const lineRow = deficitStatement.allLineRows.find(
        (r) => r.uniqueLineId === joint.uniqueLineId
      );
      const avail = resolveLineLabMethodAvailability(
        lineRow,
        activeRequestObj ? getRequestMethodsList(activeRequestObj) : undefined
      );
      const { marking, isComplete } = buildJointLabMarking(joint);
      const effectiveDate =
        batchPreset.ndtDate && joint.weldingDate && batchPreset.ndtDate < joint.weldingDate
          ? joint.weldingDate
          : batchPreset.ndtDate;

      const row = getRowDraft(joint);
      const conclusionsPayload: LabConclusionsMap = { ...row.methods };

      for (const m of batchPreset.selectedMethods) {
        if (avail.methods[m].disabled) continue;
        const autoNum = isComplete
          ? buildLabConclusionNumber(m, marking, stageMode, (joint.repairCount ?? 0) + 1)
          : `${m}-${joint.jointNumber}`;
        conclusionsPayload[m] = {
          reportNumber: row.methods[m]?.reportNumber?.trim() || autoNum,
          date: effectiveDate,
          result: batchPreset.ndtResult,
          inspector: batchPreset.inspectorName || defaultInspectorName,
        };
      }

      const built = buildMultiMethodLabConclusionPatch(joint, batchPreset.stage, conclusionsPayload);
      if (!built.ok) {
        showBanner('error', built.error || 'Ошибка пакетного оформления заключений.');
        return;
      }
      updates.push({ jointId: joint.id, patch: built.patch });
    }

    const methodsLabel = batchPreset.selectedMethods.join('+');
    Promise.resolve(
      onSaveLabConclusions(
        updates,
        `Пакетное оформление заключений ЛНК: ${updates.length} ст., ${methodsLabel}`,
        activeRequestObj?.id
      )
    )
      .then((ok) => {
        if (ok !== false) {
          setDraftRows({});
          setSelectedConclusionJointIds([]);
          showBanner(
            'success',
            `Оформлено ${updates.length} заключений ЛНК · ${methodsLabel} — «${batchPreset.ndtResult}».`
          );
        } else {
          showBanner('error', 'Сервер отклонил сохранение пакета заключений.');
        }
      })
      .catch(() => {
        showBanner('error', 'Сетевая ошибка при передаче пакета заключений на сервер.');
      });
  };

  const dirtyJointsCount = useMemo(
    () => conclusionTargetJoints.filter((j) => draftRows[j.id]?.isDirty).length,
    [conclusionTargetJoints, draftRows]
  );

  const handleSaveAllDirtyRows = () => {
    const dirtyJoints = conclusionTargetJoints.filter((j) => draftRows[j.id]?.isDirty);
    if (dirtyJoints.length === 0) return;

    const updates: { jointId: string; patch: Partial<WeldJoint> }[] = [];
    for (const joint of dirtyJoints) {
      const row = getRowDraft(joint);
      const conclusionsPayload: LabConclusionsMap = {};
      for (const m of CANONICAL_LAB_METHODS) {
        const mDraft = row.methods[m];
        if (!mDraft) continue;
        if (mDraft.result !== 'Не проводился' || mDraft.reportNumber.trim()) {
          conclusionsPayload[m] = {
            reportNumber: mDraft.reportNumber.trim(),
            date: mDraft.date,
            result: mDraft.result,
            inspector: mDraft.inspector || defaultInspectorName,
          };
        }
      }
      const built = buildMultiMethodLabConclusionPatch(joint, row.stage, conclusionsPayload);
      if (!built.ok) {
        showBanner('error', built.error || 'Ошибка проверки строки ведомости.');
        return;
      }
      updates.push({ jointId: joint.id, patch: built.patch });
    }

    Promise.resolve(
      onSaveLabConclusions(
        updates,
        `Сохранение ведомости заключений ЛНК (${updates.length} ст.)`,
        activeRequestObj?.id
      )
    )
      .then((ok) => {
        if (ok !== false) {
          setDraftRows({});
          showBanner(
            'success',
            `Сохранено ${updates.length} заключений в ведомости Лаборатории НК. Результаты синхронизированы со всеми разделами.`
          );
        } else {
          showBanner('error', 'Сервер отклонил сохранение отредактированных строк ведомости.');
        }
      })
      .catch(() => {
        showBanner('error', 'Сетевая ошибка при отправке отредактированных строк на сервер.');
      });
  };

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
      (selectedRdCode && selectedRdCode !== 'ALL') ||
      onlyDeficitLines ||
      requestStatusFilter !== 'ALL' ||
      activeRequestIdForConclusions !== 'ALL' ||
      conclusionLineFilter !== 'ALL' ||
      conclusionStateFilter !== 'ALL'
  );

  const handleResetAllFilters = () => {
    setSearchQuery('');
    onSelectRdCode('ALL');
    setOnlyDeficitLines(false);
    setRequestStatusFilter('ALL');
    setActiveRequestIdForConclusions('ALL');
    setConclusionLineFilter('ALL');
    setConclusionStateFilter('ALL');
  };

  const handleConfirmDeleteRequest = () => {
    if (!pendingDeleteRequest || !onDeleteLabRequest) return;
    const req = pendingDeleteRequest;
    setPendingDeleteRequest(null);
    Promise.resolve(onDeleteLabRequest(req.id))
      .then((ok) => {
        if (ok !== false) {
          showBanner('success', `Заявка № ${req.requestNumber} удалена.`);
        } else {
          showBanner('error', `Ошибка при удалении заявки № ${req.requestNumber}.`);
        }
      })
      .catch(() => {
        showBanner('error', `Сетевая ошибка при удалении заявки № ${req.requestNumber}.`);
      });
  };

  return {
    activeTab,
    setActiveTab,
    isCodeRefOpen,
    setIsCodeRefOpen,
    searchQuery,
    setSearchQuery,
    onlyDeficitLines,
    setOnlyDeficitLines,
    expandedRdCodes,
    setExpandedRdCodes,
    requestStatusFilter,
    setRequestStatusFilter,
    activeRequestIdForConclusions,
    setActiveRequestIdForConclusions,
    conclusionLineFilter,
    setConclusionLineFilter,
    conclusionStateFilter,
    setConclusionStateFilter,
    pendingDeleteRequest,
    setPendingDeleteRequest,
    requestModalState,
    setRequestModalState,
    selectedInspectorForAccept,
    setSelectedInspectorForAccept,
    batchPreset,
    setBatchPreset,
    selectedConclusionJointIds,
    setSelectedConclusionJointIds,
    statusBanner,
    setStatusBanner,
    showBanner,
    canCreateRequest,
    canProcessNdt,
    availableRdCodes,
    deficitStatement,
    filteredRdGroups,
    scopedRequests,
    filteredRequests,
    requestCounts,
    jointsById,
    conclusionTargetJoints,
    dirtyJointsCount,
    hasActiveFilters,
    handleResetAllFilters,
    getRowDraft,
    updateRowDraft,
    updateMethodDraft,
    handleOpenCreateRequestModal,
    handleSubmitNewRequest,
    handleAcceptRequestClick,
    handleOpenRequestInConclusions,
    handleCommitSingleJointConclusion,
    handleApplyBatchConclusions,
    handleSaveAllDirtyRows,
    handleConfirmDeleteRequest,
  };
}
