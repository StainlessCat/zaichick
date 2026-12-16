import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ShieldAlert, X } from 'lucide-react';
import {
  ANONYMOUS_USER,
  ColumnTemplate,
  NdtLabRequest,
  WeldJoint,
} from './types/welding';
import { getUserRolePermissions, resolveUserDepartment } from './utils/rbac';
import { CommandPaletteModal } from './components/layout/CommandPaletteModal';
import { useGlobalHotkeys } from './hooks/useGlobalHotkeys';
import type { CommandPaletteItem } from './utils/commandPaletteSearch';
import { exportAllJointsToFile } from './utils/excelUtils';
import { syncLabRequestStatusWithJoints } from './utils/laboratoryLogic';
import {
  useAppState,
  useDirectoryActions,
  useJointActions,
  useServerSync,
  useTestCircuitActions,
  useLabRequestActions,
} from './hooks';
import { buildSeedTestCircuitsFromJoints } from './utils/testCircuitCalc';
import { useRegistryFilters } from './hooks/useRegistryFilters';
import { clearAllSectionFilters } from './hooks/usePersistentState';
import { useAppAdminAndStatusActions } from './hooks/appState/useAppAdminAndStatusActions';
import {
  AppHeader,
  AppMainContent,
  AppModalsContainer,
} from './components/layout';
import { zaychickApi } from './api';
import { AppProvider, AuthProvider, SyncStatusProvider } from './context';
import { useBackupRestoreAction } from './hooks/appState/useBackupRestoreAction';
import {
  readOfflineBackupExtras,
} from './utils/offlineBackupHelpers';

export const App: React.FC = () => {
  const appState = useAppState();

  const {
    userAccounts,
    setUserAccounts,
    currentUser,
    setCurrentUser,
    serverFacilities,
    setServerFacilities,
    isLoginModalOpen,
    setIsLoginModalOpen,
    loginModalInitialMode,
    setLoginModalInitialMode,
    activeSection,
    setActiveSection,
    selectedObjectName,
    setSelectedObjectName,
    selectedRdCode,
    setSelectedRdCode,
    joints,
    setJoints,
    projectLineList,
    setProjectLineList,
    testCircuits,
    setTestCircuits,
    lrvCatalog,
    setLrvCatalog,
    auditLogs,
    setAuditLogs,
    welders,
    setWelders,
    techCards,
    setTechCards,
    weldingMaterials,
    setWeldingMaterials,
    responsibleForemen,
    setResponsibleForemen,
    facilityGeoOverrides,
    setFacilityGeoOverrides,
    locationModalFacilityName,
    setLocationModalFacilityName,
    locationModalInitialTab,
    openFacilityLocationModal,
    undoStack,
    setUndoStack,
    redoStack,
    setRedoStack,
    recordUndoSnapshot,
    handleUndo,
    handleRedo,
    appendSystemAuditEntry,
    templates,
    setTemplates,
    activeTemplateId,
    setActiveTemplateId,
    columnOrder,
    setColumnOrder,
    visibleColumns,
    setVisibleColumns,
    isColumnsModalOpen,
    setIsColumnsModalOpen,
    columnWidths,
    handleResetColumnWidths,
    handleColumnAutoFit,
    handleColumnResizeStart,
    siteWeather,
    derivedFacilities,
    dynamicInspectors,
    currentFacility,
    activeLocationFacility,
    activeColumnDefs,
    handleSaveFacilityLocation: handleSaveFacilityLocationLocal,
    handleBulkUpdateJointsTemperaturesFromStation,
    handleCreateStandaloneObject: handleCreateStandaloneObjectLocal,
  } = appState;

  const LAB_REQUESTS_STORAGE_KEY = 'zaychick_lab_requests_v1';
  const [labRequests, setLabRequests] = useState<NdtLabRequest[]>(() => {
    try {
      const raw = window.localStorage.getItem(LAB_REQUESTS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed as NdtLabRequest[];
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });

  const {
    serverDbMeta,
    bumpRevisionMeta,
    isDbConnected,
    setIsDbConnected,
    isDbSyncing,
    setIsDbSyncing,
    isAuthenticated,
    setIsAuthenticated,
    pendingSyncCount,
    setPendingSyncCount,
    lastSyncError,
    setLastSyncError,
    sessionExpiredNotice,
    clearSessionExpiredNotice,
    triggerImmediateSync,
    isServerDbModalOpen,
    setIsServerDbModalOpen,
    activeConflict,
    setActiveConflict,
    isApplyingServerStateRef,
    fetchServerDbState,
  } = useServerSync({
    currentUser,
    setCurrentUser,
    setIsLoginModalOpen,
    setLoginModalInitialMode,
    setServerFacilities,
    setJoints,
    setProjectLineList,
    setLrvCatalog,
    setWelders,
    setTechCards,
    setWeldingMaterials,
    setResponsibleForemen,
    setUserAccounts,
    setAuditLogs,
    setTemplates,
    setLabRequests,
    setFacilityGeoOverrides,
    setTestCircuits,
    selectedObjectName,
    setSelectedObjectName,
  });

  const [backupModalState, setBackupModalState] = useState<{
    isOpen: boolean;
    initialTab: 'backup';
  }>({
    isOpen: false,
    initialTab: 'backup',
  });

  const handleHeaderLogoClick = useCallback(() => {
    setActiveSection('readiness');
  }, [setActiveSection]);

  useEffect(() => {
    const canViewAudit =
      isAuthenticated && getUserRolePermissions(currentUser).canViewAuditLogs;
    if (activeSection === 'audit_log' && !canViewAudit) {
      setActiveSection('readiness');
    }
  }, [activeSection, currentUser, isAuthenticated, setActiveSection]);

  const [confirmBulkDeleteJoints, setConfirmBulkDeleteJoints] = useState(false);
  const [pendingDraftExportFormat, setPendingDraftExportFormat] = useState<'xlsx' | 'csv' | null>(null);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);

  const handleToggleCommandPalette = useCallback(() => {
    setIsCommandPaletteOpen((prev) => !prev);
  }, []);

  useGlobalHotkeys({ onToggleCommandPalette: handleToggleCommandPalette });

  useEffect(() => {
    try {
      window.localStorage.setItem(
        LAB_REQUESTS_STORAGE_KEY,
        JSON.stringify(labRequests)
      );
    } catch {
      // ignore storage errors
    }
  }, [labRequests]);

  useEffect(() => {
    const jointsById = new Map<string, WeldJoint>(
      joints.map((j) => [j.id, j])
    );
    setLabRequests((prev) => {
      let changed = false;
      const next = prev.map((req) => {
        const synced = syncLabRequestStatusWithJoints(req, jointsById);
        if (synced !== req) changed = true;
        return synced;
      });
      return changed ? next : prev;
    });
  }, [joints]);

  // Горячие клавиши Ctrl+Z (Undo), Ctrl+Y / Ctrl+Shift+Z (Redo) и секретная консоль автора
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (isInput) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  const filters = useRegistryFilters({
    joints,
    selectedObjectName,
    selectedRdCode,
    labRequests,
    testCircuits,
    welders,
    techCards,
    visibleColumns,
    setVisibleColumns,
    setColumnOrder,
    setIsColumnsModalOpen,
  });

  const passportBaseJointRef = useRef<WeldJoint | null>(null);
  useEffect(() => {
    if (filters.passportModal.isOpen && filters.passportModal.joint) {
      passportBaseJointRef.current = { ...filters.passportModal.joint };
    } else if (!filters.passportModal.isOpen) {
      passportBaseJointRef.current = null;
    }
  }, [filters.passportModal.isOpen, filters.passportModal.joint]);

  const handleApplyTemplate = useCallback(
    (tpl: ColumnTemplate) => {
      setColumnOrder(tpl.columnOrder);
      setVisibleColumns(tpl.visibleColumns);
      setActiveTemplateId(tpl.id);
    },
    [setActiveTemplateId, setColumnOrder, setVisibleColumns]
  );

  const dirActions = useDirectoryActions({
    currentUser,
    setCurrentUser,
    userAccounts,
    setUserAccounts,
    joints,
    setJoints,
    projectLineList,
    setProjectLineList,
    lrvCatalog,
    setLrvCatalog,
    welders,
    setWelders,
    techCards,
    setTechCards,
    weldingMaterials,
    setWeldingMaterials,
    responsibleForemen,
    setResponsibleForemen,
    serverFacilities,
    setServerFacilities,
    derivedFacilities,
    auditLogs,
    setAuditLogs,
    templates,
    setTemplates,
    activeTemplateId,
    setActiveTemplateId,
    columnOrder,
    visibleColumns,
    columnWidths,
    selectedObjectName,
    setSelectedObjectName,
    selectedRdCode,
    setSelectedRdCode,
    setSelectedJointIds: filters.setSelectedJointIds,
    recordUndoSnapshot,
    appendSystemAuditEntry,
    handleApplyTemplate,
    initialColumnTemplates: templates,
    handleSaveFacilityLocationLocal,
    setFacilityGeoOverrides,
    setLabRequests,
    handleCreateStandaloneObjectLocal,
    isAuthenticated,
    setIsDbSyncing,
    setIsAuthenticated,
    setIsLoginModalOpen,
    setLastSyncError,
    bumpRevisionMeta,
  });

  const jointActions = useJointActions({
    currentUser,
    joints,
    setJoints,
    projectLineList,
    setProjectLineList,
    serverFacilities,
    setServerFacilities,
    derivedFacilities,
    selectedJointIds: filters.selectedJointIds,
    setSelectedJointIds: filters.setSelectedJointIds,
    setConfirmBulkDeleteJoints,
    setAuditLogs,
    appendSystemAuditEntry,
    recordUndoSnapshot,
    passportModalMode: filters.passportModal.mode,
    passportBaseJointRef,
    setPassportModal: filters.setPassportModal,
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
  });

  const testCircuitActions = useTestCircuitActions({
    currentUser,
    isDbConnected,
    isAuthenticated,
    serverFacilities,
    testCircuits,
    setTestCircuits,
    joints,
    setJoints,
    projectLineList,
    bumpRevisionMeta,
    appendSystemAuditEntry,
  });

  const userPermissions = getUserRolePermissions(currentUser);

  const [isLoadingDemoDataset, setIsLoadingDemoDataset] = useState(false);

  const handleLoadKharasaveyDemo = useCallback(async () => {
    setIsLoadingDemoDataset(true);
    try {
      const { loadKharasaveyDemoData } = await import('./data/seedData');
      const demoData = await loadKharasaveyDemoData();
      recordUndoSnapshot('Загрузка демонстрационного массива Харасавэй (1271 стык)');
      setJoints((prev) => {
        const existingIds = new Set(prev.map((j) => j.id));
        return [...prev, ...demoData.joints.filter((j) => !existingIds.has(j.id))];
      });
      setLrvCatalog((prev) => {
        const existingCodes = new Set(prev.map((l) => l.lrvCode));
        return [...prev, ...demoData.lrvCatalog.filter((l) => !existingCodes.has(l.lrvCode))];
      });
      setProjectLineList((prev) => {
        const existingIds = new Set(prev.map((l) => l.uniqueLineId));
        return [...prev, ...demoData.projectLineList.filter((l) => !existingIds.has(l.uniqueLineId))];
      });
      appendSystemAuditEntry(
        'Загрузка демонстрационного массива УКПГ-1С',
        'УКПГ-1С:ALL',
        `${demoData.joints.length} ст.`,
        'Демонстрационные данные',
        '—',
        `Загружено ${demoData.joints.length} стыков и ${demoData.projectLineList.length} линий проекта УКПГ-1С`,
        'demo-load',
        'bulk_edit'
      );
      bumpRevisionMeta('Загружен демо-массив Харасавэй (1271 стык)', currentUser.fullName);
    } catch (err) {
      console.error('Ошибка подгрузки демо-датасета Харасавэй:', err);
    } finally {
      setIsLoadingDemoDataset(false);
    }
  }, [
    appendSystemAuditEntry,
    bumpRevisionMeta,
    currentUser.fullName,
    recordUndoSnapshot,
    setJoints,
    setLrvCatalog,
    setProjectLineList,
  ]);

  const handleRestoreFullBackup = useBackupRestoreAction({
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
  });

  const {
    handleSaveManagedUser,
    handlePurgeProject,
    handleChangeJointStatus,
    handleChangeLineStatus,
  } = useAppAdminAndStatusActions({
    currentUser,
    isDbConnected,
    isAuthenticated,
    userAccounts,
    derivedFacilities,
    joints,
    projectLineList,
    lrvCatalog,
    labRequests,
    testCircuits,
    selectedObjectName,
    setSelectedObjectName,
    setSelectedRdCode,
    setUserAccounts,
    setCurrentUser,
    setProjectLineList,
    setJoints,
    setLrvCatalog,
    setTestCircuits,
    setLabRequests,
    setAuditLogs,
    setIsDbSyncing,
    setLastSyncError,
    setSelectedJointIds: filters.setSelectedJointIds,
    setPassportModal: filters.setPassportModal,
    appendSystemAuditEntry,
    bumpRevisionMeta,
    fetchServerDbState,
    recordUndoSnapshot,
  });
  const handleAuthorRestoreDemoSeed = useCallback(async (): Promise<boolean> => {
    try {
      if (isAuthenticated) {
        try {
          await zaychickApi.restoreBaselineSeed();
          await fetchServerDbState(false);
          return true;
        } catch (serverErr) {
          console.warn('Серверный сброс не удался, применяем локальный fallback:', serverErr);
        }
      }
      const demoData = await import('./data/seedData');
      setJoints(demoData.INITIAL_JOINTS);
      setProjectLineList(demoData.INITIAL_PROJECT_LINELIST);
      setTestCircuits(
        buildSeedTestCircuitsFromJoints(
          demoData.INITIAL_JOINTS,
          demoData.INITIAL_PROJECT_LINELIST
        )
      );
      setLrvCatalog(demoData.INITIAL_LRV_CATALOG);
      setWelders(demoData.WELDERS_DIRECTORY);
      setTechCards(demoData.INITIAL_TECH_CARDS);
      setWeldingMaterials(demoData.INITIAL_WELDING_MATERIALS);
      setAuditLogs(demoData.INITIAL_AUDIT_LOGS);
      setTemplates(demoData.INITIAL_COLUMN_TEMPLATES);
      setActiveTemplateId(demoData.INITIAL_COLUMN_TEMPLATES[0].id);
      setUndoStack([]);
      setRedoStack([]);
      filters.setSelectedJointIds([]);

      appendSystemAuditEntry(
        'Восстановление эталонного демонстрационного массива (Seed Data)',
        'СИСТЕМА',
        `${demoData.INITIAL_JOINTS.length} ст.`,
        'Эталонный Seed',
        '—',
        `Восстановлены эталонные объекты строительства, лайнлист и стыки`,
        'seed-restore',
        'bulk_edit'
      );
      bumpRevisionMeta('Восстановление эталонного демонстрационного массива', currentUser.fullName);
      return true;
    } catch (err) {
      console.error('Ошибка восстановления эталонного массива:', err);
      return false;
    }
  }, [
    appendSystemAuditEntry,
    bumpRevisionMeta,
    currentUser.fullName,
    filters,
    setActiveTemplateId,
    setAuditLogs,
    setJoints,
    setLrvCatalog,
    setProjectLineList,
    setTestCircuits,
    setRedoStack,
    setTechCards,
    setTemplates,
    setUndoStack,
    setWelders,
    setWeldingMaterials,
  ]);

  const {
    handleCreateLabRequest,
    handleAcceptLabRequest,
    handleSaveLabConclusions,
    handleDeleteLabRequest,
  } = useLabRequestActions({
    isAuthenticated,
    currentUser,
    labRequests,
    setLabRequests,
    joints,
    jointActions,
    setLastSyncError,
    appendSystemAuditEntry,
    bumpRevisionMeta,
    recordUndoSnapshot,
  });

  const [isSessionsModalOpen, setIsSessionsModalOpen] = useState(false);

  const handleLogout = useCallback(async () => {
    await zaychickApi.logout(false).catch(() => {});
    clearAllSectionFilters();
    setIsSessionsModalOpen(false);
    setIsAuthenticated(false);
    setCurrentUser(ANONYMOUS_USER);
    setLoginModalInitialMode('login');
    setIsLoginModalOpen(true);
  }, [setCurrentUser, setIsAuthenticated, setIsLoginModalOpen, setLoginModalInitialMode]);

  const handleLogoutAllDevices = useCallback(async () => {
    await zaychickApi.logout(true).catch(() => {});
    clearAllSectionFilters();
    setIsSessionsModalOpen(false);
    setIsAuthenticated(false);
    setCurrentUser(ANONYMOUS_USER);
    setLoginModalInitialMode('login');
    setIsLoginModalOpen(true);
  }, [setCurrentUser, setIsAuthenticated, setIsLoginModalOpen, setLoginModalInitialMode]);

  const sanitizedBackupUsers = useMemo(
    () =>
      userAccounts.map(({ password: _password, passwordSalt: _salt, ...publicUser }) => publicUser),
    [userAccounts]
  );

  const commandPaletteContext = useMemo(() => {
    const perms = getUserRolePermissions(currentUser);
    return {
      department: resolveUserDepartment(currentUser),
      canAccessIncomingControl: isAuthenticated && perms.canAccessIncomingControlSection,
      canViewAuditLogs: isAuthenticated && perms.canViewAuditLogs,
      canCreateJoint: isAuthenticated && perms.canCreateOrDeleteJoints,
      selectedObjectName,
      joints,
      projectLineList,
      welders,
      lrvCatalog,
    };
  }, [
    currentUser,
    isAuthenticated,
    selectedObjectName,
    joints,
    projectLineList,
    welders,
    lrvCatalog,
  ]);

  const handleCommandPaletteSelect = useCallback(
    (item: CommandPaletteItem) => {
      switch (item.action.type) {
        case 'section':
          setActiveSection(item.action.section);
          break;
        case 'joint':
          setActiveSection('registry');
          filters.handleOpenEditPassport(item.action.joint);
          break;
        case 'line':
          setActiveSection('project_linelist');
          break;
        case 'welder':
          setActiveSection('welding_tech');
          break;
        case 'lrv':
          setActiveSection('lrv_catalog');
          break;
        case 'create_joint':
          setActiveSection('registry');
          filters.handleOpenCreatePassport();
          break;
        case 'open_settings':
          window.dispatchEvent(new CustomEvent('ligatura:open-settings'));
          break;
        case 'open_facility_location':
          if (selectedObjectName && selectedObjectName !== 'ALL') {
            openFacilityLocationModal(selectedObjectName, 'passport');
          }
          break;
      }
    },
    [filters, openFacilityLocationModal, selectedObjectName, setActiveSection]
  );

  return (
    <AuthProvider
      currentUser={currentUser}
      setCurrentUser={setCurrentUser}
      userAccounts={userAccounts}
      setUserAccounts={setUserAccounts}
      isAuthenticated={isAuthenticated}
      isLoginModalOpen={isLoginModalOpen}
      setIsLoginModalOpen={setIsLoginModalOpen}
      loginModalInitialMode={loginModalInitialMode}
      setLoginModalInitialMode={setLoginModalInitialMode}
      sessionExpiredNotice={sessionExpiredNotice}
      clearSessionExpiredNotice={clearSessionExpiredNotice}
      isSessionsModalOpen={isSessionsModalOpen}
      setIsSessionsModalOpen={setIsSessionsModalOpen}
      onLogout={handleLogout}
      onLogoutAllDevices={handleLogoutAllDevices}
    >
      <SyncStatusProvider
        isDbConnected={isDbConnected}
        isDbSyncing={isDbSyncing}
        pendingSyncCount={pendingSyncCount}
        lastSyncError={lastSyncError}
        serverDbMeta={serverDbMeta}
        onTriggerSync={triggerImmediateSync}
      >
        <AppProvider
          activeSection={activeSection}
          setActiveSection={setActiveSection}
          selectedObjectName={selectedObjectName}
          setSelectedObjectName={setSelectedObjectName}
          selectedRdCode={selectedRdCode}
          setSelectedRdCode={setSelectedRdCode}
          joints={joints}
          setJoints={setJoints}
          projectLineList={projectLineList}
          setProjectLineList={setProjectLineList}
          lrvCatalog={lrvCatalog}
          setLrvCatalog={setLrvCatalog}
          welders={welders}
          setWelders={setWelders}
          techCards={techCards}
          setTechCards={setTechCards}
          weldingMaterials={weldingMaterials}
          setWeldingMaterials={setWeldingMaterials}
          responsibleForemen={responsibleForemen}
          setResponsibleForemen={setResponsibleForemen}
          facilityGeoOverrides={facilityGeoOverrides}
          setFacilityGeoOverrides={setFacilityGeoOverrides}
          auditLogs={auditLogs}
          setAuditLogs={setAuditLogs}
          labRequests={labRequests}
          setLabRequests={setLabRequests}
          testCircuits={testCircuits}
          setTestCircuits={setTestCircuits}
          derivedFacilities={derivedFacilities}
          undoStack={undoStack}
          redoStack={redoStack}
          canUndo={undoStack.length > 0}
          canRedo={redoStack.length > 0}
          handleUndo={handleUndo}
          handleRedo={handleRedo}
          recordUndoSnapshot={recordUndoSnapshot}
          appendSystemAuditEntry={appendSystemAuditEntry}
        >
        <div className="min-h-screen flex flex-col bg-[#f4f7fb] text-slate-900">
      <AppHeader
        onLogoClick={handleHeaderLogoClick}
        isAuthenticated={isAuthenticated}
        onOpenServerDbModal={() => setIsServerDbModalOpen(true)}
        onOpenPasswordChangeModal={() => {
          setLoginModalInitialMode('change_password');
          setIsLoginModalOpen(true);
        }}
        onOpenSessionsModal={() => setIsSessionsModalOpen(true)}
        onExportAllJoints={(fmt) => {
          if (!isDbConnected || pendingSyncCount > 0) {
            setPendingDraftExportFormat(fmt);
            return;
          }
          void exportAllJointsToFile(joints, fmt, {
            isDraftUnsynced: false,
            unsyncedCount: 0,
            rdCode: selectedRdCode,
          });
        }}
        onOpenFacilityLocation={(objName: string, tab?: 'passport' | 'weather') =>
          openFacilityLocationModal(objName, tab ?? 'passport')
        }
        onOpenBackupModal={() =>
          setBackupModalState({ isOpen: true, initialTab: 'backup' })
        }
        onDeleteObject={dirActions.handleDeleteObject}
        onCreateObject={dirActions.handleCreateStandaloneObject}
        onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
      />

      {!isAuthenticated && (
        <div className="bg-slate-100 border-b border-slate-200 text-slate-800 px-4 py-2 text-xs font-medium flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldAlert className="w-4 h-4 shrink-0 text-[#1e3799]" />
            <span className="truncate sm:whitespace-normal">
              {isDbConnected
                ? 'Режим просмотра: только чтение. Для внесения изменений и сохранения в базу выполните вход.'
                : 'Нет подключения к серверу. Работа доступна в автономном режиме просмотра.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setLoginModalInitialMode('login');
              setIsLoginModalOpen(true);
            }}
            className="h-7 px-3 rounded-md bg-[#1e3799] text-white hover:bg-[#15276e] text-xs font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            Войти в систему
          </button>
        </div>
      )}

      {lastSyncError && (
        <div
          role="alert"
          className="bg-rose-50 border-b border-rose-200 text-rose-900 px-4 py-2 text-xs font-semibold flex items-center justify-between gap-3 shadow-2xs no-print"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
            <span className="truncate">{lastSyncError}</span>
          </div>
          <button
            type="button"
            onClick={() => setLastSyncError(null)}
            aria-label="Скрыть уведомление об ошибке"
            className="p-1 rounded hover:bg-rose-100 text-rose-700 hover:text-rose-950 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <AppMainContent
        scopedJoints={filters.scopedJoints}
        filteredAndSortedJoints={filters.filteredAndSortedJoints}
        dynamicInspectors={dynamicInspectors}
        isLoadingDemoDataset={isLoadingDemoDataset}
        onLoadKharasaveyDemo={handleLoadKharasaveyDemo}
        globalSearch={filters.globalSearch}
        onGlobalSearchChange={filters.setGlobalSearch}
        quickFilter={filters.quickFilter}
        onQuickFilterChange={filters.setQuickFilter}
        quickFilterCounts={filters.quickFilterCounts}
        duplicateJointIds={filters.duplicateJointIds}
        selectedJointIds={filters.selectedJointIds}
        onToggleSelectRow={filters.toggleSelectRow}
        onToggleSelectAll={filters.toggleSelectAllVisible}
        onClearSelection={filters.handleClearSelection}
        weldingDateFrom={filters.weldingDateFrom}
        weldingDateTo={filters.weldingDateTo}
        onWeldingDateFromChange={filters.handleWeldingDateFromChange}
        onWeldingDateToChange={filters.handleWeldingDateToChange}
        onResetDateRange={filters.handleResetDateRange}
        onlyActiveRepairs={filters.onlyActiveRepairs}
        setOnlyActiveRepairs={filters.setOnlyActiveRepairs}
        confirmBulkDeleteJoints={confirmBulkDeleteJoints}
        onSetConfirmBulkDeleteJoints={setConfirmBulkDeleteJoints}
        onBulkDeleteSelectedJoints={jointActions.handleBulkDeleteSelectedJoints}
        onOpenBulkEdit={filters.handleOpenBulkEdit}
        onOpenImportExcel={filters.handleOpenImportExcel}
        onOpenCreatePassport={filters.handleOpenCreatePassport}
        onOpenEditPassport={filters.handleOpenEditPassport}
        onInlineUpdateJoint={jointActions.handleInlineUpdateJoint}
        activeTemplateId={activeTemplateId}
        templates={templates}
        onApplyTemplate={handleApplyTemplate}
        visibleColumns={visibleColumns}
        activeColumnDefs={activeColumnDefs}
        columnWidths={columnWidths}
        onOpenColumnsModal={() => setIsColumnsModalOpen(true)}
        columnFilters={filters.columnFilters}
        activeFilterKeys={filters.activeFilterKeys}
        onSetColumnFilter={filters.handleSetColumnFilter}
        onResetAllFilters={filters.handleResetAllFilters}
        sortConfig={filters.sortConfig}
        onSetSortConfig={filters.setSortConfig}
        openFilterColumnKey={filters.openFilterColumnKey}
        onSetOpenFilterColumnKey={filters.handleSetOpenFilterColumnKey}
        getUniqueValuesForColumn={filters.getUniqueValuesForColumn}
        onColumnResizeStart={handleColumnResizeStart}
        onColumnAutoFit={handleColumnAutoFit}
        onMoveColumnInline={filters.handleMoveColumnInline}
        onHideColumnInline={filters.handleHideColumnInline}
        setColumnFilters={filters.setColumnFilters}
        onCreateLabRequest={handleCreateLabRequest}
        onAcceptLabRequest={handleAcceptLabRequest}
        onSaveLabConclusions={handleSaveLabConclusions}
        onDeleteLabRequest={handleDeleteLabRequest}
        onOpenFacilityLocation={(objName: string) => setLocationModalFacilityName(objName)}
        onOpenAdminPasswordModal={() => {
          setLoginModalInitialMode('change_password');
          setIsLoginModalOpen(true);
        }}
        onEditJointInPassport={(j: WeldJoint) => filters.handleOpenEditPassport(j)}
        onChangeJointStatus={handleChangeJointStatus}
        onChangeLineStatus={handleChangeLineStatus}
        dirActions={dirActions}
        testCircuitActions={testCircuitActions}
      />

      <CommandPaletteModal
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        context={commandPaletteContext}
        onSelect={handleCommandPaletteSelect}
      />

      <AppModalsContainer
        isColumnsModalOpen={isColumnsModalOpen}
        onCloseColumnsModal={() => setIsColumnsModalOpen(false)}
        columnOrder={columnOrder}
        visibleColumns={visibleColumns}
        onSetColumnOrder={setColumnOrder}
        onSetVisibleColumns={setVisibleColumns}
        templates={templates}
        activeTemplateId={activeTemplateId}
        onApplyTemplate={handleApplyTemplate}
        onSaveNewTemplate={dirActions.handleSaveNewTemplate}
        onDeleteTemplate={dirActions.handleDeleteTemplate}
        onResetColumnWidths={handleResetColumnWidths}
        isBulkEditOpen={filters.isBulkEditOpen}
        onCloseBulkEdit={() => filters.setIsBulkEditOpen(false)}
        selectedJoints={joints.filter((j) => filters.selectedJointIds.includes(j.id))}
        dynamicInspectors={dynamicInspectors}
        currentFacility={currentFacility}
        onApplyBulkUpdate={jointActions.handleApplyBulkUpdate}
        passportModal={filters.passportModal}
        onClosePassportModal={() =>
          filters.setPassportModal({
            isOpen: false,
            mode: 'create',
            joint: null,
          })
        }
        onSaveJointFromPassport={jointActions.handleSaveJointFromPassport}
        onNavigateJoint={(target) =>
          filters.setPassportModal((prev) => ({
            ...prev,
            joint: target,
          }))
        }
        onDeleteJointFromPassport={jointActions.handleDeleteJointFromPassport}
        onChangeJointStatus={handleChangeJointStatus}
        onOpenFacilityLocation={(objName: string) => openFacilityLocationModal(objName, 'weather')}
        isImportExcelOpen={filters.isImportExcelOpen}
        onCloseImportExcel={() => filters.setIsImportExcelOpen(false)}
        onImportJoints={jointActions.handleImportJoints}
        locationModalFacilityName={locationModalFacilityName}
        locationModalInitialTab={locationModalInitialTab}
        onCloseLocationModal={() => setLocationModalFacilityName(null)}
        activeLocationFacility={activeLocationFacility}
        onSaveFacilityPassport={dirActions.handleSaveFacilityPassport}
        onSaveFacilityLocation={dirActions.handleSaveFacilityLocation}
        onBulkUpdateJointsTemperaturesFromStation={handleBulkUpdateJointsTemperaturesFromStation}
        isAuthenticated={isAuthenticated}
        sessionExpiredNotice={sessionExpiredNotice}
        onClearSessionNotice={clearSessionExpiredNotice}
        onLogout={handleLogout}
        onAuthenticate={(acc) => {
          setCurrentUser(acc);
          setIsAuthenticated(true);
          if (!acc.mustChangePassword) {
            void fetchServerDbState(false);
          }
        }}
        backupModalState={backupModalState}
        onCloseBackupModal={() => setBackupModalState((prev) => ({ ...prev, isOpen: false }))}
        currentPayload={{
          facilities: serverFacilities,
          joints,
          projectLineList,
          lrvCatalog,
          auditLogs,
          labRequests,
          welders,
          techCards,
          weldingMaterials,
          responsibleForemen,
          testCircuits,
          ...(backupModalState.isOpen ? readOfflineBackupExtras() : {}),
          userAccounts: sanitizedBackupUsers,
          facilityGeoOverrides,
          templates,
          activeTemplateId,
        }}
        onExportBackup={
          isDbConnected && isAuthenticated
            ? (comment) => zaychickApi.exportFullBackup(comment)
            : undefined
        }
        onRestoreBackup={handleRestoreFullBackup}
        onAuthorRestoreDemoSeed={handleAuthorRestoreDemoSeed}
        onLoadKharasaveyDemo={handleLoadKharasaveyDemo}
        isServerDbModalOpen={isServerDbModalOpen}
        onCloseServerDbModal={() => setIsServerDbModalOpen(false)}
        scopedJoints={filters.scopedJoints.length > 0 ? filters.scopedJoints : joints}
        labRequests={labRequests}
        onRefreshFromServer={async () => {
          await fetchServerDbState(false);
        }}
        onTriggerSimulatedConflict={jointActions.handleTriggerSimulatedConflict}
        onSaveManagedUser={handleSaveManagedUser}
        onPurgeProject={handlePurgeProject}
        activeConflict={activeConflict}
        onCloseConflictModal={() => setActiveConflict(null)}
        onAcceptServerVersion={jointActions.handleAcceptServerConflictVersion}
        onApplyAutoMerge={jointActions.handleApplyAutoMergeConflict}
        onForceClientOverwrite={jointActions.handleForceClientConflictOverwrite}
      />

      {pendingDraftExportFormat && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Подтверждение выгрузки черновика"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900">
                  Выгрузка несинхронизированного черновика
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {pendingSyncCount > 0
                    ? `Имеются несинхронизированные изменения: ${pendingSyncCount}. `
                    : 'Отсутствует подключение к серверу базы данных. '}
                  Файл будет выгружен с префиксом ЧЕРНОВИК_НЕ_СИНХРОНИЗИРОВАНО. Продолжить выгрузку?
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingDraftExportFormat(null)}
                className="h-8 px-3 rounded-md border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={() => {
                  const fmt = pendingDraftExportFormat;
                  setPendingDraftExportFormat(null);
                  void exportAllJointsToFile(joints, fmt, {
                    isDraftUnsynced: true,
                    unsyncedCount: pendingSyncCount,
                    rdCode: selectedRdCode,
                  });
                }}
                className="h-8 px-3.5 rounded-md bg-[#1e3799] text-white text-xs font-semibold hover:bg-[#15276e] cursor-pointer"
              >
                Выгрузить черновик
              </button>
            </div>
          </div>
        </div>
      )}
        </div>
        </AppProvider>
      </SyncStatusProvider>
    </AuthProvider>
  );
};

export default App;
