import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { LabDetailedConclusion, LabDocumentMeta, LabRequestMetadata } from '../types/laboratory';
import {
  FacilityObject,
  InspectorProfile,
  LabConclusionMethodKey,
  NdtLabRequest,
  ProjectLineItem,
  UserAccount,
  WeldJoint,
} from '../types/welding';
import { RolePermissions } from '../utils/rbac';
import { exportLaboratoryFilteredToXlsx } from '../utils/excelUtils';
import {
  LabCodeReferenceModal,
  LabConclusionDrawer,
  LabConclusionPrintModal,
  LabConclusionsTab,
  LabDeficitTab,
  LabDocPreviewModal,
  LabHeader,
  LabJointDraftRow,
  LabJournalTab,
  LabLibraryTab,
  LaboratorySubTab,
  LabRequestModal,
  LabRequestsTab,
  LabResourcesTab,
  useLabConclusionsState,
  useLabDocumentsState,
  useLaboratoryWorkspace,
  useLabResourcesState,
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
    jointUpdates: { jointId: string; patch: Partial<WeldJoint> }[],
    metadata?: LabRequestMetadata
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

  const activeFacility = useMemo(
    () =>
      (selectedObjectName !== 'ALL'
        ? facilities.find((f) => f.name === selectedObjectName)
        : facilities[0]) || facilities[0],
    [facilities, selectedObjectName]
  );
  const activeFacilityId = activeFacility?.id || 'default-facility';
  const activeFacilityName =
    selectedObjectName !== 'ALL' ? selectedObjectName : activeFacility?.name || '';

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

  // Состояние полного цикла ЛНК: ресурсы, библиотека документов, карточки заключений
  const {
    profile,
    personnel,
    equipment,
    otkCards,
    resourcesAlertCount,
    reloadResources,
    saveProfile,
    savePersonnelMember,
    removePersonnelMember,
    saveEquipmentItem,
    removeEquipmentItem,
    saveOtkCard,
    removeOtkCard,
  } = useLabResourcesState({
    facilityId: activeFacilityId,
    facilityName: activeFacilityName,
    facility: activeFacility,
    isAuthenticated: auth.isAuthenticated,
  });

  const {
    documents: libraryDocs,
    loadingDocs,
    reloadDocuments,
    uploadDocument,
    deleteDocument,
  } = useLabDocumentsState({
    facilityId: activeFacilityId,
    isAuthenticated: auth.isAuthenticated,
  });

  const {
    conclusions: detailedConclusions,
    reloadConclusions,
    saveConclusion: saveDetailedConclusion,
    findConclusionForJointMethod,
  } = useLabConclusionsState({
    facilityId: activeFacilityId,
    isAuthenticated: auth.isAuthenticated,
    joints,
    onSaveLabConclusions,
  });

  // Живая синхронизация новых разделов ЛНК по SSE-событиям и при восстановлении бэкапа
  useEffect(() => {
    const onLabSync = (ev: Event) => {
      const detail = (ev as CustomEvent<{ entityType?: string }>).detail;
      if (!detail?.entityType) return;
      if (detail.entityType === 'lab_resource') void reloadResources();
      if (detail.entityType === 'lab_document') void reloadDocuments();
      if (detail.entityType === 'lab_conclusion') void reloadConclusions();
    };
    const onSystemRestored = () => {
      void reloadResources();
      void reloadDocuments();
      void reloadConclusions();
    };
    window.addEventListener('zaychick:lab-sync', onLabSync);
    window.addEventListener('zaychick:system-restored', onSystemRestored);
    return () => {
      window.removeEventListener('zaychick:lab-sync', onLabSync);
      window.removeEventListener('zaychick:system-restored', onSystemRestored);
    };
  }, [reloadConclusions, reloadDocuments, reloadResources]);

  const [drawerState, setDrawerState] = useState<{
    isOpen: boolean;
    joint: WeldJoint | null;
    method: LabConclusionMethodKey;
  }>({ isOpen: false, joint: null, method: 'РК' });

  const [printState, setPrintState] = useState<{
    conclusion: LabDetailedConclusion | null;
    joint: WeldJoint | null;
  }>({ conclusion: null, joint: null });

  const [previewDoc, setPreviewDoc] = useState<LabDocumentMeta | null>(null);

  const activeDrawerLineItem = useMemo(() => {
    if (!drawerState.joint) return null;
    return lineList.find((l) => l.uniqueLineId === drawerState.joint?.uniqueLineId) || null;
  }, [drawerState.joint, lineList]);

  const activePrintLineItem = useMemo(() => {
    if (!printState.joint) return null;
    return lineList.find((l) => l.uniqueLineId === printState.joint?.uniqueLineId) || null;
  }, [lineList, printState.joint]);

  const activeDrawerConclusion = useMemo(() => {
    if (!drawerState.joint) return null;
    const stage: 'primary' | 'repair' | 'duplicate' =
      (drawerState.joint.repairCount ?? 0) > 0 ? 'repair' : 'primary';
    return (
      findConclusionForJointMethod(drawerState.joint.id, drawerState.method, stage) ||
      findConclusionForJointMethod(drawerState.joint.id, drawerState.method, 'primary') ||
      null
    );
  }, [drawerState.joint, drawerState.method, findConclusionForJointMethod]);

  return (
    <div className="space-y-4">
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
        journalCount={detailedConclusions.length}
        libraryCount={libraryDocs.length}
        resourcesAlertCount={resourcesAlertCount}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        statusBanner={statusBanner}
        onDismissStatusBanner={() => setStatusBanner(null)}
        hasActiveFilters={hasActiveFilters}
        onResetAllFilters={handleResetAllFilters}
      />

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

      {activeTab === 'conclusions' && (
        <LabConclusionsTab
          facilityId={activeFacilityId}
          lineList={lineList}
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
          detailedConclusions={detailedConclusions}
          onOpenMethodCard={(joint, method) => setDrawerState({ isOpen: true, joint, method })}
          onPrintFormG={(conclusion, joint) => setPrintState({ conclusion, joint })}
          onPreviewDoc={(doc) => setPreviewDoc(doc)}
        />
      )}

      {activeTab === 'journal' && (
        <LabJournalTab
          facilityId={activeFacilityId}
          facilityName={activeFacilityName}
          conclusions={detailedConclusions}
          joints={joints}
          lineList={lineList}
          profile={profile}
          selectedRdCode={selectedRdCode}
          libraryDocs={libraryDocs}
          canEdit={canProcessNdt}
          onOpenConclusion={(jointId, method) => {
            const j = jointsById.get(jointId);
            if (j) setDrawerState({ isOpen: true, joint: j, method });
          }}
          onPrintFormG={(conc, j) => setPrintState({ conclusion: conc, joint: j })}
          onUploadDoc={uploadDocument}
          onPreviewDoc={(doc) => setPreviewDoc(doc)}
        />
      )}

      {activeTab === 'library' && (
        <LabLibraryTab
          facilityId={activeFacilityId}
          documents={libraryDocs}
          loadingDocs={loadingDocs}
          availableRdCodes={availableRdCodes}
          canEdit={canProcessNdt || canCreateRequest}
          onUploadDocument={uploadDocument}
          onDeleteDocument={deleteDocument}
          onBanner={showBanner}
        />
      )}

      {activeTab === 'resources' && (
        <LabResourcesTab
          facilityId={activeFacilityId}
          profile={profile}
          personnel={personnel}
          equipment={equipment}
          otkCards={otkCards}
          canEdit={canProcessNdt || userPermissions.category === 'admin'}
          onSaveProfile={saveProfile}
          onSavePersonnel={savePersonnelMember}
          onDeletePersonnel={removePersonnelMember}
          onSaveEquipment={saveEquipmentItem}
          onDeleteEquipment={removeEquipmentItem}
          onSaveOtkCard={saveOtkCard}
          onDeleteOtkCard={removeOtkCard}
          onBanner={showBanner}
        />
      )}

      <LabConclusionDrawer
        isOpen={drawerState.isOpen}
        facilityId={activeFacilityId}
        joint={drawerState.joint}
        lineItem={activeDrawerLineItem}
        method={drawerState.method}
        existingConclusion={activeDrawerConclusion}
        requestId={
          activeRequestIdForConclusions !== 'ALL' ? activeRequestIdForConclusions : null
        }
        personnel={personnel}
        inspectors={inspectors}
        equipment={equipment}
        otkCards={otkCards}
        libraryDocs={libraryDocs}
        canEdit={canProcessNdt}
        onSaveConclusion={saveDetailedConclusion}
        onUploadDoc={uploadDocument}
        onPreviewDoc={(doc) => setPreviewDoc(doc)}
        onOpenPrintFormG={(conc) => {
          if (drawerState.joint) setPrintState({ conclusion: conc, joint: drawerState.joint });
        }}
        onClose={() => setDrawerState((p) => ({ ...p, isOpen: false }))}
      />

      <LabConclusionPrintModal
        conclusion={printState.conclusion}
        joint={printState.joint}
        lineItem={activePrintLineItem}
        profile={profile}
        onClose={() => setPrintState({ conclusion: null, joint: null })}
      />

      <LabDocPreviewModal
        isOpen={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        documents={previewDoc ? [previewDoc] : libraryDocs}
        initialDocId={previewDoc?.id}
      />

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

      <LabCodeReferenceModal
        isOpen={isCodeRefOpen}
        onClose={() => setIsCodeRefOpen(false)}
      />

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
