import type {
  AdminUserSessionInfo,
  DepartmentCode,
  SystemRole,
  UserAccount,
  UserSessionInfo,
} from '../types/welding';
import { apiRequest } from './client';
import {
  BackendRole,
  mapUserDtoToAccount,
  toBackendRole,
  toDepartmentCode,
} from './mappers';

export interface SessionInfoResponse {
  user: UserAccount;
  permissions: Record<string, unknown>;
  expiresAt?: string | null;
  sessionId?: string | null;
}

interface RawSessionResponse {
  user: Record<string, unknown>;
  permissions: Record<string, unknown>;
  expires_at?: string | null;
  session_id?: string | null;
}

function mapSessionInfoResponse(res: RawSessionResponse): SessionInfoResponse {
  return {
    user: mapUserDtoToAccount(res.user),
    permissions: res.permissions,
    expiresAt: res.expires_at,
    sessionId: res.session_id,
  };
}

function mapUserSessionDto(raw: Record<string, unknown>): UserSessionInfo {
  return {
    id: String(raw.id ?? ''),
    deviceLabel: String(raw.device_label ?? 'Браузер'),
    ipAddress: raw.ip_address ? String(raw.ip_address) : null,
    createdAt: String(raw.created_at ?? ''),
    lastSeenAt: String(raw.last_seen_at ?? ''),
    expiresAt: String(raw.expires_at ?? ''),
    isCurrent: Boolean(raw.is_current),
  };
}

function mapAdminUserSessionDto(raw: Record<string, unknown>): AdminUserSessionInfo {
  return {
    ...mapUserSessionDto(raw),
    userId: String(raw.user_id ?? ''),
    userLogin: String(raw.user_login ?? ''),
    userFullName: String(raw.user_full_name ?? ''),
    userRole: String(raw.user_role ?? 'VIEWER') as SystemRole,
    userDepartment: String(raw.user_department ?? 'PTO') as DepartmentCode,
  };
}

export const authApi = {
  // ---------------------------------------------------------------------------
  // Health & Auth (HttpOnly SameSite=Lax JWT cookie)
  // ---------------------------------------------------------------------------
  async health(): Promise<{ status: string; database: string }> {
    return apiRequest('/api/health');
  },

  async login(login: string, password: string): Promise<SessionInfoResponse> {
    const res = await apiRequest<RawSessionResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ login, password }),
    });
    return mapSessionInfoResponse(res);
  },

  async logout(allDevices = false): Promise<void> {
    const suffix = allDevices ? '?all_devices=true' : '';
    await apiRequest(`/api/auth/logout${suffix}`, { method: 'POST' });
  },

  async getSession(): Promise<SessionInfoResponse> {
    const res = await apiRequest<RawSessionResponse>('/api/auth/session');
    return mapSessionInfoResponse(res);
  },

  async getMe(): Promise<SessionInfoResponse> {
    const res = await apiRequest<RawSessionResponse>('/api/auth/me');
    return mapSessionInfoResponse(res);
  },

  async refreshSession(): Promise<SessionInfoResponse> {
    const res = await apiRequest<RawSessionResponse>('/api/auth/refresh', {
      method: 'POST',
    });
    return mapSessionInfoResponse(res);
  },

  async changeOwnPassword(
    currentPassword: string,
    newPassword: string
  ): Promise<SessionInfoResponse> {
    const res = await apiRequest<RawSessionResponse>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({
        current_password: currentPassword,
        new_password: newPassword,
      }),
    });
    return mapSessionInfoResponse(res);
  },

  async listMySessions(): Promise<UserSessionInfo[]> {
    const rows = await apiRequest<Record<string, unknown>[]>('/api/auth/sessions');
    return Array.isArray(rows) ? rows.map(mapUserSessionDto) : [];
  },

  async revokeMySession(sessionId: string): Promise<void> {
    await apiRequest(`/api/auth/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    });
  },

  async revokeOtherSessions(): Promise<{ status: string; revoked_count: number }> {
    return apiRequest('/api/auth/sessions/revoke-others', {
      method: 'POST',
    });
  },

  async listAdminSessions(): Promise<AdminUserSessionInfo[]> {
    const rows = await apiRequest<Record<string, unknown>[]>('/api/admin/sessions');
    return Array.isArray(rows) ? rows.map(mapAdminUserSessionDto) : [];
  },

  async revokeAdminSession(sessionId: string): Promise<void> {
    await apiRequest(`/api/admin/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    });
  },

  // ---------------------------------------------------------------------------
  // Admin Users & Project Purge (SUPERADMIN & DEPT_ADMIN)
  // ---------------------------------------------------------------------------
  async listAdminUsers(filters?: {
    department?: DepartmentCode;
    role?: SystemRole;
    isActive?: boolean;
  }): Promise<UserAccount[]> {
    const q = new URLSearchParams();
    if (filters?.department) q.set('department', filters.department);
    if (filters?.role) q.set('role', filters.role);
    if (filters?.isActive !== undefined) q.set('is_active', String(filters.isActive));
    const suffix = q.toString() ? `?${q.toString()}` : '';
    const rows = await apiRequest<Record<string, unknown>[]>(`/api/admin/users${suffix}`);
    return rows.map(mapUserDtoToAccount);
  },

  async createAdminUser(payload: {
    login: string;
    password: string;
    fullName: string;
    role: SystemRole | string;
    department?: DepartmentCode | string;
    positionTitle?: string;
    mustChangePassword?: boolean;
  }): Promise<UserAccount> {
    const role = toBackendRole(payload.role);
    const department = toDepartmentCode(payload.department, role);
    const dto = await apiRequest<Record<string, unknown>>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify({
        login: payload.login,
        password: payload.password,
        full_name: payload.fullName,
        role,
        department,
        position_title: payload.positionTitle || '',
        must_change_password: payload.mustChangePassword ?? true,
      }),
    });
    return mapUserDtoToAccount(dto);
  },

  async updateAdminUser(
    userId: string,
    payload: {
      version: number;
      fullName?: string;
      role?: BackendRole | string;
      department?: DepartmentCode | string;
      positionTitle?: string;
      isActive?: boolean;
      mustChangePassword?: boolean;
      newPassword?: string;
    }
  ): Promise<UserAccount> {
    const mappedRole = payload.role ? toBackendRole(payload.role) : undefined;
    const mappedDept = payload.department
      ? toDepartmentCode(payload.department, mappedRole)
      : undefined;
    const dto = await apiRequest<Record<string, unknown>>(`/api/admin/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        version: payload.version,
        full_name: payload.fullName,
        role: mappedRole,
        department: mappedDept,
        position_title: payload.positionTitle,
        is_active: payload.isActive,
        must_change_password: payload.mustChangePassword,
        new_password: payload.newPassword,
      }),
    });
    return mapUserDtoToAccount(dto);
  },

  async purgeProject(
    projectId: string,
    confirmProjectName: string,
    password: string
  ): Promise<{
    status: string;
    project_id: string;
    project_name: string;
    deleted_counts: Record<string, number>;
    purged_by: string;
    purged_at: string;
  }> {
    return apiRequest(`/api/admin/projects/${projectId}/purge`, {
      method: 'POST',
      body: JSON.stringify({
        confirm_project_name: confirmProjectName,
        password,
      }),
    });
  },

  async restoreBaselineSeed(): Promise<{ status: string; result: Record<string, unknown> }> {
    return apiRequest('/api/admin/restore-seed', {
      method: 'POST',
    });
  },

  async listUsers(): Promise<UserAccount[]> {
    return authApi.listAdminUsers();
  },

  async createUser(payload: {
    login: string;
    password: string;
    fullName: string;
    role: string;
    department?: string;
    positionTitle?: string;
    mustChangePassword?: boolean;
  }): Promise<UserAccount> {
    return authApi.createAdminUser(payload);
  },

  async updateUser(
    userId: string,
    payload: {
      version: number;
      fullName?: string;
      role?: BackendRole | string;
      department?: string;
      positionTitle?: string;
      isActive?: boolean;
      mustChangePassword?: boolean;
      newPassword?: string;
    }
  ): Promise<UserAccount> {
    return authApi.updateAdminUser(userId, payload);
  },
};
