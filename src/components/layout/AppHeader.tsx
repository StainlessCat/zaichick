import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  HelpCircle,
  Lock,
  Redo2,
  RotateCw,
  Settings,
  Undo2,
} from 'lucide-react';
import { AppSection, ServerDbMetadata, UserAccount } from '../../types/welding';
import {
  getUserRolePermissions,
  resolveUserDepartment,
  resolveUserSystemRole,
} from '../../utils/rbac';
import { ZaychickLogo } from '../ZaychickLogo';
import { AppSettingsModal } from '../AppSettingsModal';
import { useAuth, useAppContext, useSyncStatus } from '../../context';
import { useUiStyle } from '../../hooks/useUiStyle';
import { FacilitySwitcherMenu } from './FacilitySwitcherMenu';
import { HeaderAccountMenu } from './HeaderAccountMenu';

export interface AppHeaderProps {
  activeSection?: AppSection;
  onLogoClick: () => void;
  isDbConnected?: boolean;
  isDbSyncing?: boolean;
  isAuthenticated?: boolean;
  pendingSyncCount?: number;
  lastSyncError?: string | null;
  serverDbMeta?: ServerDbMetadata | null;
  currentUser?: UserAccount;
  onOpenServerDbModal: () => void;
  onTriggerSync?: () => Promise<boolean>;
  onOpenLoginModal?: () => void;
  onOpenPasswordChangeModal?: () => void;
  onOpenSessionsModal?: () => void;
  onLogout?: () => Promise<void>;
  onExportAllJoints?: (format: 'xlsx' | 'csv') => void;
  onOpenFacilityLocation?: (
    objectName: string,
    tab?: 'passport' | 'weather'
  ) => void;
  onOpenBackupModal?: () => void;
  onDeleteObject?: (objectName: string) => void;
  onCreateObject?: (
    objectName: string
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  undoCount?: number;
  redoCount?: number;
  lastUndoLabel?: string;
  lastRedoLabel?: string;
  onUndo?: () => void;
  onRedo?: () => void;
}

interface MainNavItem {
  id: AppSection;
  shortLabel: string;
  title: string;
}

const MAIN_NAV_ITEMS: MainNavItem[] = [
  {
    id: 'readiness',
    shortLabel: 'Аналитика',
    title: 'Отчётность по готовности',
  },
  {
    id: 'project_linelist',
    shortLabel: 'Лайнлист',
    title: 'Лайнлист технологических линий',
  },
  {
    id: 'registry',
    shortLabel: 'Реестр стыков',
    title: 'Реестр сварных стыков и ввод данных',
  },
  {
    id: 'laboratory',
    shortLabel: 'Лаборатория НК',
    title: 'Лаборатория неразрушающего контроля',
  },
  {
    id: 'testing_circuits',
    shortLabel: 'Испытания',
    title: 'Испытательные контуры и готовность к испытаниям',
  },
  {
    id: 'executive_docs',
    shortLabel: 'Исп. документация',
    title: 'Исполнительная документация',
  },
  {
    id: 'svok',
    shortLabel: 'СВОК',
    title: 'СВОК — перечень шифров РД',
  },
  {
    id: 'lrv_catalog',
    shortLabel: 'База материалов',
    title: 'База материалов и комплектующих',
  },
  {
    id: 'incoming_control',
    shortLabel: 'Входной контроль',
    title: 'Входной контроль МТР',
  },
  {
    id: 'welding_tech',
    shortLabel: 'Технология',
    title: 'Технология сварочного производства',
  },
  {
    id: 'journals',
    shortLabel: 'Журналы сварки',
    title: 'Журналы сварочных работ',
  },
  {
    id: 'audit_log',
    shortLabel: 'Аудит',
    title: 'Журнал аудита операций',
  },
  {
    id: 'user_guide',
    shortLabel: 'Справка',
    title: 'Справка',
  },
];

interface IndustrialNavGroup {
  id: string;
  label: string;
  title: string;
  sectionId?: AppSection;
  items?: Array<{
    id: AppSection;
    label: string;
    title: string;
  }>;
}

const INDUSTRIAL_NAV_GROUPS: IndustrialNavGroup[] = [
  {
    id: 'analytics',
    label: 'Аналитика',
    title: 'Отчётность по готовности',
    sectionId: 'readiness',
  },
  {
    id: 'production',
    label: 'Производство',
    title: 'Производственные реестры, испытания и материалы',
    items: [
      {
        id: 'registry',
        label: 'Реестр стыков',
        title: 'Реестр сварных стыков и ввод данных',
      },
      {
        id: 'project_linelist',
        label: 'Перечень линий',
        title: 'Перечень технологических линий',
      },
      {
        id: 'testing_circuits',
        label: 'Испытания',
        title: 'Испытательные контуры и готовность к испытаниям',
      },
      {
        id: 'lrv_catalog',
        label: 'Материалы',
        title: 'База материалов и комплектующих',
      },
      {
        id: 'incoming_control',
        label: 'Входной контроль',
        title: 'Входной контроль МТР',
      },
    ],
  },
  {
    id: 'tech_control',
    label: 'Технология и контроль',
    title: 'Лаборатория НК и технология сварочного производства',
    items: [
      {
        id: 'laboratory',
        label: 'Лаборатория НК',
        title: 'Лаборатория неразрушающего контроля',
      },
      {
        id: 'welding_tech',
        label: 'Технология',
        title: 'Технология сварочного производства',
      },
    ],
  },
  {
    id: 'documentation',
    label: 'Документация',
    title: 'Исполнительная документация и журналы сварки',
    items: [
      {
        id: 'executive_docs',
        label: 'Исполнительная документация',
        title: 'Исполнительная документация',
      },
      {
        id: 'journals',
        label: 'Журналы сварки',
        title: 'Журналы сварочных работ',
      },
      {
        id: 'svok',
        label: 'СВОК',
        title: 'СВОК — перечень шифров РД',
      },
    ],
  },
];

export const AppHeader: React.FC<AppHeaderProps> = (props) => {
  const auth = useAuth();
  const app = useAppContext();
  const sync = useSyncStatus();

  const activeSection = props.activeSection ?? app.activeSection;
  const onLogoClick = props.onLogoClick;
  const isDbConnected = props.isDbConnected ?? sync.isDbConnected;
  const isDbSyncing = props.isDbSyncing ?? sync.isDbSyncing;
  const isAuthenticated = props.isAuthenticated ?? auth.isAuthenticated;
  const pendingSyncCount = props.pendingSyncCount ?? sync.pendingSyncCount;
  const serverDbMeta = props.serverDbMeta ?? sync.serverDbMeta;
  const currentUser = props.currentUser ?? auth.currentUser;
  const onOpenServerDbModal = props.onOpenServerDbModal;
  const onTriggerSync = props.onTriggerSync ?? sync.onTriggerSync;
  const onOpenLoginModal =
    props.onOpenLoginModal ??
    (() => {
      auth.setLoginModalInitialMode('login');
      auth.setIsLoginModalOpen(true);
    });
  const onOpenPasswordChangeModal =
    props.onOpenPasswordChangeModal ??
    (() => {
      auth.setLoginModalInitialMode('change_password');
      auth.setIsLoginModalOpen(true);
    });
  const onOpenSessionsModal =
    props.onOpenSessionsModal ??
    (() => {
      auth.setIsSessionsModalOpen(true);
    });
  const onLogout = props.onLogout ?? auth.onLogout;
  const undoCount = props.undoCount ?? app.undoStack.length;
  const redoCount = props.redoCount ?? app.redoStack.length;
  const lastUndoLabel =
    props.lastUndoLabel ?? app.undoStack[app.undoStack.length - 1]?.actionLabel;
  const lastRedoLabel =
    props.lastRedoLabel ?? app.redoStack[app.redoStack.length - 1]?.actionLabel;
  const onUndo = props.onUndo ?? app.handleUndo;
  const onRedo = props.onRedo ?? app.handleRedo;

  const [isFacilityMenuOpen, setIsFacilityMenuOpen] = useState(false);
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [openNavGroup, setOpenNavGroup] = useState<string | null>(null);
  const uiStyle = useUiStyle();

  const facilityMenuRef = useRef<HTMLDivElement>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const navMenuRef = useRef<HTMLElement>(null);

  const facilities = app.derivedFacilities;
  const selectedObjectName = app.selectedObjectName || 'ALL';
  const currentFacility = facilities.find((f) => f.name === selectedObjectName);
  const perms = getUserRolePermissions(currentUser);
  const userSystemRole = resolveUserSystemRole(currentUser);
  const userDepartment = resolveUserDepartment(currentUser);

  const canManageObjects = isAuthenticated && (perms.isSuperAdmin || perms.canEditLineList);
  const canViewAudit = isAuthenticated && perms.canViewAuditLogs;
  const canAccessIncomingControl = isAuthenticated && perms.canAccessIncomingControlSection;
  const canAccessSvok = isAuthenticated && perms.canAccessSvok;
  const visibleNavItems = MAIN_NAV_ITEMS.filter((item) => {
    if (item.id === 'audit_log') return canViewAudit;
    if (item.id === 'incoming_control') return canAccessIncomingControl;
    if (item.id === 'svok') return canAccessSvok;
    return true;
  });
  const visibleIndustrialGroups = INDUSTRIAL_NAV_GROUPS.map((group) => {
    if (!group.items) return group;
    return {
      ...group,
      items: group.items.filter((item) => {
        if (item.id === 'incoming_control') return canAccessIncomingControl;
        if (item.id === 'svok') return canAccessSvok;
        return true;
      }),
    };
  });

  useEffect(() => {
    if (!isFacilityMenuOpen && !isAccountMenuOpen && !openNavGroup) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        isFacilityMenuOpen &&
        facilityMenuRef.current &&
        !facilityMenuRef.current.contains(target)
      ) {
        setIsFacilityMenuOpen(false);
      }
      if (
        isAccountMenuOpen &&
        accountMenuRef.current &&
        !accountMenuRef.current.contains(target)
      ) {
        setIsAccountMenuOpen(false);
      }
      if (openNavGroup && navMenuRef.current && !navMenuRef.current.contains(target)) {
        setOpenNavGroup(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsFacilityMenuOpen(false);
        setIsAccountMenuOpen(false);
        setOpenNavGroup(null);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFacilityMenuOpen, isAccountMenuOpen, openNavGroup]);

  const handleSelectFacility = (name: string) => {
    app.setSelectedObjectName(name === 'ALL' ? '' : name);
    app.setSelectedRdCode('ALL');
    setIsFacilityMenuOpen(false);
  };

  const dbRevision = serverDbMeta?.globalRevision ?? 1;

  return (
    <header className="sticky top-0 z-30 bg-[#1e3799] text-white border-b border-white/15 shadow-md no-print">
      {/* Верхняя строка: бренд, объект строительства, статус СУБД и аккаунт */}
      <div className="max-w-[1920px] mx-auto px-4 h-12 flex items-center justify-between gap-3">
        {/* Левая зона: логотип + контекстное меню объекта */}
        <div className="flex items-center gap-3 min-w-0">
          <div
            onClick={onLogoClick}
            className="flex items-center shrink-0 cursor-pointer select-none"
            title="zaychick"
          >
            <ZaychickLogo variant="header" size={34} />
          </div>

          <span className="hidden sm:block h-5 w-px bg-white/15 shrink-0" aria-hidden="true" />

          <FacilitySwitcherMenu
            isOpen={isFacilityMenuOpen}
            onToggle={() => {
              setIsAccountMenuOpen(false);
              setIsFacilityMenuOpen((prev) => !prev);
            }}
            onClose={() => setIsFacilityMenuOpen(false)}
            menuRef={facilityMenuRef}
            facilities={facilities}
            selectedObjectName={selectedObjectName}
            currentFacility={currentFacility}
            canManageObjects={canManageObjects}
            onSelectFacility={handleSelectFacility}
            onCreateObject={props.onCreateObject}
            onOpenFacilityLocation={props.onOpenFacilityLocation}
            onDeleteObject={props.onDeleteObject}
          />
        </div>

        {/* Правая зона: статус СУБД, история Undo/Redo, профиль и инструменты */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Статус СУБД и синхронизации */}
          {isAuthenticated && isDbConnected && pendingSyncCount === 0 ? (
            <button
              type="button"
              onClick={onOpenServerDbModal}
              title={
                uiStyle === 'industrial'
                  ? 'Серверная база данных подключена'
                  : 'Серверная СУБД PostgreSQL онлайн'
              }
              className={`hidden md:inline-flex h-8 items-center gap-2 px-2.5 rounded-md bg-white/10 hover:bg-white/15 border border-white/20 text-white text-xs transition-colors cursor-pointer whitespace-nowrap ${
                uiStyle === 'industrial' ? 'font-medium' : 'font-mono tabular-nums'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
              <span>
                {uiStyle === 'industrial' ? 'Сервер онлайн' : `PostgreSQL · rev #${dbRevision}`}
              </span>
            </button>
          ) : isDbSyncing ? (
            <div className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-md bg-white/10 border border-white/20 text-sky-100 text-xs font-mono whitespace-nowrap">
              <RotateCw className="w-3.5 h-3.5 animate-spin text-sky-200 shrink-0" />
              <span className="hidden sm:inline">Синхронизация</span>
            </div>
          ) : (
            <div className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-md bg-white/10 border border-white/25 text-white text-xs font-medium whitespace-nowrap">
              {!isAuthenticated ? (
                <Lock className="w-3.5 h-3.5 text-sky-200 shrink-0" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 text-sky-200 shrink-0" />
              )}
              <button
                type="button"
                onClick={() => {
                  if (isAuthenticated) {
                    onOpenServerDbModal();
                  } else {
                    onOpenLoginModal();
                  }
                }}
                className="hover:underline cursor-pointer"
              >
                {!isAuthenticated
                  ? 'Только просмотр'
                  : `Не синхронизировано: ${pendingSyncCount}`}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const ok = await onTriggerSync();
                  if (!ok && isAuthenticated) {
                    onOpenServerDbModal();
                  }
                }}
                title="Обновить данные с сервера PostgreSQL"
                aria-label="Синхронизировать с сервером"
                className="ml-0.5 p-1 rounded hover:bg-white/15 text-sky-200 hover:text-white transition-colors cursor-pointer"
              >
                <RotateCw className="w-3 h-3" />
              </button>
            </div>
          )}

          {/* Отмена / Повтор */}
          <div
            className="h-8 inline-flex items-center gap-0.5 bg-white/10 border border-white/20 rounded-md px-0.5"
            role="group"
            aria-label="Отмена и повтор действий"
          >
            <button
              type="button"
              onClick={onUndo}
              disabled={undoCount === 0}
              aria-label="Отменить действие"
              title={
                undoCount > 0
                  ? `Отменить: ${lastUndoLabel || ''}`
                  : 'Нет действий для отмены'
              }
              className="h-7 w-7 inline-flex items-center justify-center rounded text-white/90 hover:text-white hover:bg-white/15 disabled:opacity-35 disabled:hover:bg-transparent transition-colors cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={onRedo}
              disabled={redoCount === 0}
              aria-label="Повторить действие"
              title={
                redoCount > 0
                  ? `Повторить: ${lastRedoLabel || ''}`
                  : 'Нет действий для повтора'
              }
              className="h-7 w-7 inline-flex items-center justify-center rounded text-white/90 hover:text-white hover:bg-white/15 disabled:opacity-35 disabled:hover:bg-transparent transition-colors cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Справка (в промышленном режиме вынесена иконкой) */}
          {uiStyle === 'industrial' && (
            <button
              type="button"
              onClick={() => {
                setIsFacilityMenuOpen(false);
                setIsAccountMenuOpen(false);
                setOpenNavGroup(null);
                app.setActiveSection('user_guide');
              }}
              aria-label="Справка"
              aria-current={activeSection === 'user_guide' ? 'page' : undefined}
              title="Справка"
              className={`h-8 w-8 inline-flex items-center justify-center rounded-md border transition-colors cursor-pointer shrink-0 ${
                activeSection === 'user_guide'
                  ? 'bg-white text-[#1e3799] border-white'
                  : 'bg-white/10 hover:bg-white/15 border-white/20 text-white/90 hover:text-white'
              }`}
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          )}

          {/* Настройки программы */}
          <button
            type="button"
            onClick={() => {
              setIsFacilityMenuOpen(false);
              setIsAccountMenuOpen(false);
              setOpenNavGroup(null);
              setIsSettingsModalOpen(true);
            }}
            aria-label="Настройки программы"
            title="Настройки программы"
            className="h-8 w-8 inline-flex items-center justify-center rounded-md bg-white/10 hover:bg-white/15 border border-white/20 text-white/90 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <Settings className="w-4 h-4" />
          </button>

          {/* Профиль и меню управления / Кнопка входа */}
          <HeaderAccountMenu
            isOpen={isAccountMenuOpen}
            onToggle={() => {
              setIsFacilityMenuOpen(false);
              setIsAccountMenuOpen((prev) => !prev);
            }}
            onClose={() => setIsAccountMenuOpen(false)}
            menuRef={accountMenuRef}
            isAuthenticated={isAuthenticated}
            currentUser={currentUser}
            userSystemRole={userSystemRole}
            userDepartment={userDepartment}
            perms={perms}
            uiStyle={uiStyle}
            canViewAudit={canViewAudit}
            activeSection={activeSection}
            dbRevision={dbRevision}
            onOpenServerDbModal={onOpenServerDbModal}
            onExportAllJoints={props.onExportAllJoints}
            onOpenBackupModal={props.onOpenBackupModal}
            onSelectAuditSection={() => app.setActiveSection('audit_log')}
            onOpenLoginModal={onOpenLoginModal}
            onOpenPasswordChangeModal={onOpenPasswordChangeModal}
            onOpenSessionsModal={onOpenSessionsModal}
            onLogout={onLogout}
          />
        </div>
      </div>

      {/* Нижняя строка: навигация по разделам */}
      {uiStyle === 'industrial' ? (
        <nav
          ref={navMenuRef}
          className="border-t border-white/10 bg-[#162a75] overflow-visible"
          aria-label="Основная навигация по разделам программы"
        >
          <div className="max-w-[1920px] mx-auto px-3 sm:px-6 flex flex-wrap items-center justify-start lg:justify-center gap-2 sm:gap-4 lg:gap-8 xl:gap-12">
            {visibleIndustrialGroups.map((group) => {
              const activeChild = group.items?.find((item) => item.id === activeSection);
              const isDirectActive = Boolean(group.sectionId && activeSection === group.sectionId);
              const isActive = isDirectActive || Boolean(activeChild);
              const isOpen = openNavGroup === group.id;

              if (group.sectionId && !group.items) {
                return (
                  <button
                    key={group.id}
                    type="button"
                    onClick={() => {
                      setOpenNavGroup(null);
                      app.setActiveSection(group.sectionId!);
                    }}
                    aria-current={isActive ? 'page' : undefined}
                    className={`relative h-10 px-4 lg:px-5 inline-flex items-center whitespace-nowrap shrink-0 uppercase text-[11px] tracking-[0.08em] transition-colors cursor-pointer ${
                      isActive
                        ? 'text-white font-bold after:content-[""] after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:bg-white'
                        : 'text-sky-100/75 hover:text-white font-semibold after:content-[""] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-transparent hover:after:bg-white/30 after:transition-colors'
                    }`}
                    title={group.title}
                  >
                    {group.label}
                  </button>
                );
              }

              return (
                <div key={group.id} className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setIsFacilityMenuOpen(false);
                      setIsAccountMenuOpen(false);
                      setOpenNavGroup((prev) => (prev === group.id ? null : group.id));
                    }}
                    aria-expanded={isOpen}
                    aria-haspopup="menu"
                    title={activeChild ? `${group.label}: ${activeChild.label}` : group.title}
                    className={`relative h-10 px-4 lg:px-5 inline-flex items-center gap-2 whitespace-nowrap shrink-0 uppercase text-[11px] tracking-[0.08em] transition-colors cursor-pointer ${
                      isActive
                        ? 'text-white font-bold after:content-[""] after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:bg-white'
                        : isOpen
                          ? 'text-white font-semibold after:content-[""] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-white/60'
                          : 'text-sky-100/75 hover:text-white font-semibold after:content-[""] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-transparent hover:after:bg-white/30 after:transition-colors'
                    }`}
                  >
                    <span>{group.label}</span>
                    {activeChild && (
                      <span className="inline-flex items-center gap-1.5 text-sky-200 font-semibold">
                        <span className="text-white/45" aria-hidden="true">
                          /
                        </span>
                        <span>{activeChild.label}</span>
                      </span>
                    )}
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-white/75 shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {isOpen && group.items && (
                    <div
                      role="menu"
                      className="absolute left-0 top-full mt-0.5 min-w-[240px] bg-white text-slate-900 rounded-md shadow-xl border border-slate-300 py-1 z-50"
                    >
                      {group.items.map((item) => {
                        const isItemActive = activeSection === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenNavGroup(null);
                              app.setActiveSection(item.id);
                            }}
                            title={item.title}
                            aria-current={isItemActive ? 'page' : undefined}
                            className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                              isItemActive
                                ? 'bg-slate-100 text-[#1e3799] font-bold'
                                : 'text-slate-700 font-medium hover:bg-slate-50 hover:text-[#1e3799]'
                            }`}
                          >
                            <span>{item.label}</span>
                            {isItemActive && (
                              <Check className="w-3.5 h-3.5 text-[#1e3799] shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </nav>
      ) : (
        <nav
          className="border-t border-white/10 bg-[#162a75] overflow-x-auto scroll-smooth"
          aria-label="Основная навигация по разделам программы"
        >
          <div className="max-w-[1920px] mx-auto px-3 sm:px-4 flex items-center justify-start lg:justify-center gap-1 sm:gap-2">
            {visibleNavItems.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => app.setActiveSection(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative h-10 px-2.5 xl:px-3.5 inline-flex items-center whitespace-nowrap shrink-0 uppercase text-[11px] tracking-[0.08em] transition-colors cursor-pointer ${
                    isActive
                      ? 'text-white font-bold after:content-[""] after:absolute after:inset-x-0 after:bottom-0 after:h-[2.5px] after:bg-white'
                      : 'text-sky-100/75 hover:text-white font-semibold after:content-[""] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-transparent hover:after:bg-white/30 after:transition-colors'
                  }`}
                  title={item.title}
                >
                  {item.shortLabel}
                </button>
              );
            })}
          </div>
        </nav>
      )}

      <AppSettingsModal
        isOpen={isSettingsModalOpen}
        onClose={() => setIsSettingsModalOpen(false)}
      />
    </header>
  );
};
