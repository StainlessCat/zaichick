import React from 'react';
import { AlertTriangle } from 'lucide-react';
import {
  FacilityObject,
  InspectorProfile,
  NdtLabRequest,
  ProjectLineItem,
  UserAccount,
  WeldJoint,
} from '../types/welding';
import { RolePermissions } from '../utils/rbac';
import { exportLaboratoryFilteredToXlsx } from '../utils/excelUtils';
import {
  LabCodeReferenceModal,
  LabConclusionsTab,
  LabDeficitTab,
  LabHeader,
  LabJointDraftRow,
  LaboratorySubTab,
  LabRequestModal,
  LabRequestsTab,
  useLaboratoryWorkspace,
} from './laboratory';
import { useAuth, useAppContext } from '../context';

export type { LaboratorySubTab, LabJointDraftRow };

interface LaboratoryViewProps {
  joints?: WeldJoint[];
  lineList?: ProjectLineItem[];
  facilities?: FacilityObject[];
  inspectors: InspectorProfile[];
  currentUser?: UserAccount;
  userPermissions?: RolePermissions;
  selectedObjectName?: string;
  selectedRdCode?: string;
  onSelectObjectName?: (name: string) => void;
  onSelectRdCode?: (rd: string) => void;
  labRequests?: NdtLabRequest[];
  onCreateLabRequest: (newRequest: NdtLabRequest) => Promise<boolean> | boolean | void;
  onAcceptLabRequest: (
    requestId: string,
    inspectorName: string,
    jointUpdates: { jointId: string; patch: Partial<WeldJoint> }[]
  ) => Promise<boolean> | boolean | void;
  onSaveLabConclusions: (
    jointUpdates: { jointId: string; patch: Partial<WeldJoint> }[],
    actionSummary: string,
    relatedRequestId?: string
  ) => Promise<boolean> | boolean | void;
  onDeleteLabRequest?: (requestId: string) => Promise<boolean> | boolean | void;
  onOpenJointPassport: (joint: WeldJoint) => void;
}

export const LaboratoryView: React.FC<LaboratoryViewProps> = (props) => {
  const auth = useAuth();
  const app = useAppContext();

  const joints = props.joints ?? app.joints;
  const lineList = props.lineList ?? app.projectLineList;
  const facilities = props.facilities ?? app.derivedFacilities;
  const currentUser = props.currentUser ?? auth.currentUser;
  const userPermissions = props.userPermissions ?? auth.userPermissions;
  const selectedObjectName = props.selectedObjectName ?? app.selectedObjectName;
  const selectedRdCode = props.selectedRdCode ?? app.selectedRdCode;
  const onSelectRdCode = props.onSelectRdCode ?? app.setSelectedRdCode;
  const labRequests = props.labRequests ?? app.labRequests;

  const {
    inspectors,
    onCreateLabRequest,
    onAcceptLabRequest,
    onSaveLabConclusions,
    onDeleteLabRequest,
    onOpenJointPassport,
  } = props;

  const {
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
  } = useLaboratoryWorkspace({
    joints,
    lineList,
    facilities,
    inspectors,
    currentUser,
    userPermissions,
    selectedObjectName,
    selectedRdCode,
    onSelectRdCode,
    isAuthenticated: auth.isAuthenticated,
    labRequests,
    onCreateLabRequest,
    onAcceptLabRequest,
    onSaveLabConclusions,
    onDeleteLabRequest,
  });

  return (
    <div className="space-y-4">
      {/* Шапка раздела и сводная статистика */}
      <LabHeader
        selectedRdCode={selectedRdCode}
        onSelectRdCode={onSelectRdCode}
        availableRdCodes={availableRdCodes}
        onExportExcel={() => {
          try {
            const visibleDeficitLines = filteredRdGroups.flatMap((g) => g.lines);
            exportLaboratoryFilteredToXlsx({
              deficitLines: visibleDeficitLines,
              requests: filteredRequests,
              joints: conclusionTargetJoints,
            });
            showBanner('success', 'Отчёт Лаборатории НК выгружен в Excel.');
          } catch (err: unknown) {
            showBanner(
              'error',
              `Ошибка выгрузки в Excel: ${(err instanceof Error ? err.message : String(err)) || 'Повторите попытку'}`
            );
          }
        }}
        onOpenCodeReference={() => setIsCodeRefOpen(true)}
        canCreateRequest={canCreateRequest}
        onOpenCreateRequest={() => {
          const firstLine =
            deficitStatement.allLineRows.find((r) => r.hasDeficit && r.candidateJoints.length > 0) ||
            deficitStatement.allLineRows.find((r) => r.allWeldedJoints.length > 0);
          if (firstLine) {
            handleOpenCreateRequestModal(firstLine);
          } else {
            showBanner('error', 'Нет сваренных стыков для создания заявки в ЛНК.');
          }
        }}
        deficitStatement={deficitStatement}
        requestCounts={requestCounts}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onlyDeficitLines={onlyDeficitLines}
        setOnlyDeficitLines={setOnlyDeficitLines}
        conclusionsCount={conclusionTargetJoints.length}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        statusBanner={statusBanner}
        onDismissStatusBanner={() => setStatusBanner(null)}
        hasActiveFilters={hasActiveFilters}
        onResetAllFilters={handleResetAllFilters}
      />

      {/* Вкладка 1: Дефицитная ведомость */}
      {activeTab === 'deficit' && (
        <LabDeficitTab
          filteredRdGroups={filteredRdGroups}
          expandedRdCodes={expandedRdCodes}
          setExpandedRdCodes={setExpandedRdCodes}
          onOpenCreateRequestModal={handleOpenCreateRequestModal}
          canCreateRequest={canCreateRequest}
          labRequests={scopedRequests}
          onOpenJointPassport={onOpenJointPassport}
        />
      )}

      {/* Вкладка 2: Реестр заявок от инженера ПТО */}
      {activeTab === 'requests' && (
        <LabRequestsTab
          filteredRequests={filteredRequests}
          requestCounts={requestCounts}
          requestStatusFilter={requestStatusFilter}
          setRequestStatusFilter={setRequestStatusFilter}
          jointsById={jointsById}
          canCreateRequest={canCreateRequest}
          canDeleteRequest={
            auth.isAuthenticated &&
            (userPermissions.category === 'admin' ||
              userPermissions.canCreateOrDeleteJoints ||
              userPermissions.category === 'pto')
          }
          canAcceptRequest={canProcessNdt}
          inspectors={inspectors}
          selectedInspectorForAccept={selectedInspectorForAccept}
          setSelectedInspectorForAccept={setSelectedInspectorForAccept}
          onOpenCreateRequestModal={() => handleOpenCreateRequestModal()}
          onAcceptRequestClick={handleAcceptRequestClick}
          onDeleteRequestClick={
            onDeleteLabRequest ? (req) => setPendingDeleteRequest(req) : undefined
          }
          onOpenRequestInConclusions={handleOpenRequestInConclusions}
          onOpenJointPassport={onOpenJointPassport}
        />
      )}

      {/* Вкладка 3: Оформление и выдача заключений НК */}
      {activeTab === 'conclusions' && (
        <LabConclusionsTab
          activeRequestIdForConclusions={activeRequestIdForConclusions}
          setActiveRequestIdForConclusions={setActiveRequestIdForConclusions}
          conclusionLineFilter={conclusionLineFilter}
          setConclusionLineFilter={setConclusionLineFilter}
          conclusionStateFilter={conclusionStateFilter}
          setConclusionStateFilter={setConclusionStateFilter}
          labRequests={scopedRequests}
          deficitAllLineRows={deficitStatement.allLineRows}
          dirtyJointsCount={dirtyJointsCount}
          onSaveAllDirtyRows={handleSaveAllDirtyRows}
          batchPreset={batchPreset}
          setBatchPreset={setBatchPreset}
          onApplyBatchConclusions={handleApplyBatchConclusions}
          conclusionTargetJoints={conclusionTargetJoints}
          selectedConclusionJointIds={selectedConclusionJointIds}
          setSelectedConclusionJointIds={setSelectedConclusionJointIds}
          getRowDraft={getRowDraft}
          updateRowDraft={updateRowDraft}
          updateMethodDraft={updateMethodDraft}
          onCommitSingleJointConclusion={handleCommitSingleJointConclusion}
          onOpenJointPassport={onOpenJointPassport}
          inspectors={inspectors}
          joints={joints}
          canProcessNdt={canProcessNdt}
        />
      )}

      {/* Модальное окно создания заявки от ПТО */}
      <LabRequestModal
        isOpen={requestModalState.isOpen}
        requestModalState={requestModalState}
        setRequestModalState={setRequestModalState}
        deficitStatement={deficitStatement}
        labRequests={labRequests}
        onOpenCreateRequestModal={handleOpenCreateRequestModal}
        onSubmitNewRequest={handleSubmitNewRequest}
        onClose={() => setRequestModalState((prev) => ({ ...prev, isOpen: false }))}
      />

      {/* Справочник кодов маркировки */}
      <LabCodeReferenceModal
        isOpen={isCodeRefOpen}
        onClose={() => setIsCodeRefOpen(false)}
      />

      {/* Встроенное подтверждение удаления заявки в ЛНК */}
      {pendingDeleteRequest && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px]"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="lab-delete-dialog-title"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 bg-rose-700 text-white flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <h3 id="lab-delete-dialog-title" className="text-sm font-bold">
                Удаление заявки в ЛНК
              </h3>
            </div>
            <div className="p-5 text-xs text-slate-700 space-y-2">
              <p>
                Удалить заявку{' '}
                <strong className="font-mono text-slate-900">
                  {pendingDeleteRequest.requestNumber}
                </strong>{' '}
                по линии{' '}
                <strong className="font-mono text-slate-900">
                  {pendingDeleteRequest.lineNumber}
                </strong>
                ?
              </p>
              <p className="text-slate-500">
                Связанные с заявкой стыки останутся в реестре без удаления истории контроля.
              </p>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDeleteRequest(null)}
                className="px-4 py-2 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteRequest}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                Удалить заявку
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
