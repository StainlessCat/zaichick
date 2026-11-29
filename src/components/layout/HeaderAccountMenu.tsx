import React from 'react';
import {
  Check,
  ChevronDown,
  Database,
  Download,
  FileSpreadsheet,
  HardDriveDownload,
  History,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  MonitorSmartphone,
  UserCheck,
} from 'lucide-react';
import type {
  AppSection,
  DepartmentCode,
  SystemRole,
  UserAccount,
} from '../../types/welding';
import {
  DEPARTMENT_LABELS_RU,
  type RolePermissions,
  SYSTEM_ROLE_LABELS_RU,
} from '../../utils/rbac';
import type { UiStyleMode } from '../../utils/uiPreferences';

export interface HeaderAccountMenuProps {
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  menuRef: React.RefObject<HTMLDivElement | null>;
  isAuthenticated: boolean;
  currentUser: UserAccount;
  userSystemRole: SystemRole;
  userDepartment: DepartmentCode;
  perms: RolePermissions;
  uiStyle: UiStyleMode;
  canViewAudit: boolean;
  activeSection: AppSection;
  dbRevision: number;
  onOpenServerDbModal: () => void;
  onExportAllJoints?: (format: 'xlsx' | 'csv') => void;
  onOpenBackupModal?: () => void;
  onSelectAuditSection: () => void;
  onOpenLoginModal: () => void;
  onOpenPasswordChangeModal: () => void;
  onOpenSessionsModal: () => void;
  onLogout: () => Promise<void>;
}

export const HeaderAccountMenu: React.FC<HeaderAccountMenuProps> = ({
  isOpen,
  onToggle,
  onClose,
  menuRef,
  isAuthenticated,
  currentUser,
  userSystemRole,
  userDepartment,
  perms,
  uiStyle,
  canViewAudit,
  activeSection,
  dbRevision,
  onOpenServerDbModal,
  onExportAllJoints,
  onOpenBackupModal,
  onSelectAuditSection,
  onOpenLoginModal,
  onOpenPasswordChangeModal,
  onOpenSessionsModal,
  onLogout,
}) => {
  if (!isAuthenticated) {
    return (
      <button
        type="button"
        onClick={onOpenLoginModal}
        className="h-8 inline-flex items-center gap-1.5 px-3 rounded-md bg-white hover:bg-slate-100 text-[#1e3799] text-xs font-bold transition-colors cursor-pointer shadow-2xs whitespace-nowrap"
      >
        <LogIn className="w-3.5 h-3.5" />
        <span>Войти</span>
      </button>
    );
  }

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        title={`${currentUser.fullName} · ${currentUser.role}`}
        className={`h-8 inline-flex items-center gap-2 px-2.5 rounded-md border text-xs transition-colors cursor-pointer ${
          isOpen
            ? 'bg-white/20 border-white/40 text-white'
            : 'bg-white/10 hover:bg-white/15 border-white/20 text-white'
        }`}
      >
        <UserCheck className="w-3.5 h-3.5 text-sky-200 shrink-0" />
        <span className="hidden sm:inline max-w-[130px] truncate font-medium">
          {currentUser.login}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-white/70 shrink-0 transition-transform ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div
          role="menu"
          className="absolute right-0 top-full mt-1.5 w-72 bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-200 overflow-hidden z-50"
        >
          {/* Карточка пользователя */}
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 space-y-1">
            <div className="text-xs font-bold text-slate-900 truncate">
              {currentUser.fullName}
            </div>
            <div className="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap">
              <span className="font-mono font-semibold text-[#1e3799]">
                {currentUser.login}
              </span>
              <span>·</span>
              <span>{SYSTEM_ROLE_LABELS_RU[userSystemRole]}</span>
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              {DEPARTMENT_LABELS_RU[userDepartment]}
            </div>
          </div>

          {/* Инструменты администрирования и выгрузки */}
          {(perms.canManageUsers || (uiStyle === 'industrial' && canViewAudit)) && (
            <div className="py-1.5 border-b border-slate-200">
              <div className="px-4 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Администрирование
              </div>

              {perms.canManageUsers && (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onClose();
                      onOpenServerDbModal();
                    }}
                    className="w-full px-4 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-[#1e3799] flex items-center justify-between gap-2 transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Database className="w-3.5 h-3.5 text-[#1e3799]" />
                      <span>Администрирование и СУБД</span>
                    </span>
                    <span
                      data-dev-jargon="true"
                      className="text-[10px] font-mono text-slate-400 tabular-nums"
                    >
                      rev #{dbRevision}
                    </span>
                  </button>

                  {perms.isSuperAdmin && onExportAllJoints && (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          onClose();
                          onExportAllJoints('xlsx');
                        }}
                        className="w-full px-4 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-[#1e3799] flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 text-[#1e3799]" />
                        <span>Выгрузить в Excel</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          onClose();
                          onExportAllJoints('csv');
                        }}
                        className="w-full px-4 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-[#1e3799] flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-slate-500" />
                        <span>Выгрузить в CSV</span>
                      </button>
                    </>
                  )}

                  {perms.isSuperAdmin && onOpenBackupModal && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onClose();
                        onOpenBackupModal();
                      }}
                      className="w-full px-4 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-[#1e3799] flex items-center gap-2.5 transition-colors cursor-pointer"
                    >
                      <HardDriveDownload className="w-3.5 h-3.5 text-[#1e3799]" />
                      <span>Бэкап и восстановление базы</span>
                    </button>
                  )}
                </>
              )}

              {uiStyle === 'industrial' && canViewAudit && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onClose();
                    onSelectAuditSection();
                  }}
                  className={`w-full px-4 py-2 text-left text-xs font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    activeSection === 'audit_log'
                      ? 'bg-slate-100 text-[#1e3799] font-semibold'
                      : 'text-slate-700 hover:bg-slate-50 hover:text-[#1e3799]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <History className="w-3.5 h-3.5 text-[#1e3799]" />
                    <span>Журнал аудита</span>
                  </span>
                  {activeSection === 'audit_log' && (
                    <Check className="w-3.5 h-3.5 text-[#1e3799] shrink-0" />
                  )}
                </button>
              )}
            </div>
          )}

          {/* Действия учётной записи */}
          <div className="py-1.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onClose();
                onOpenLoginModal();
              }}
              className="w-full px-4 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-[#1e3799] flex items-center gap-2.5 transition-colors cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5 text-slate-500" />
              <span>Сменить пользователя</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onClose();
                onOpenPasswordChangeModal();
              }}
              className="w-full px-4 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-[#1e3799] flex items-center gap-2.5 transition-colors cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5 text-slate-500" />
              <span>Сменить мой пароль</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onClose();
                onOpenSessionsModal();
              }}
              className="w-full px-4 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-[#1e3799] flex items-center gap-2.5 transition-colors cursor-pointer"
            >
              <MonitorSmartphone className="w-3.5 h-3.5 text-slate-500" />
              <span>Активные сессии</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onClose();
                void onLogout();
              }}
              className="w-full px-4 py-2 text-left text-xs font-medium text-red-700 hover:bg-red-50 flex items-center gap-2.5 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 text-red-600" />
              <span>Выйти из системы</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
