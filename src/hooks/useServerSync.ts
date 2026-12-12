import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, zaychickApi } from '../api';
import { registerUnauthorizedHandler } from '../api/client';
import {
  ANONYMOUS_USER,
  AuditLogEntry,
  ColumnTemplate,
  CustomWeatherStation,
  FacilityObject,
  LRVItem,
  NdtLabRequest,
  OptimisticLockConflictPayload,
  ProjectLineItem,
  ResponsibleForeman,
  ServerDbMetadata,
  TechCardItem,
  TestCircuit,
  UserAccount,
  WelderProfile,
  WeldingMaterialCertificate,
  WeldJoint,
} from '../types/welding';
import { getUserRolePermissions } from '../utils/rbac';

const GUEST_DISMISSED_STORAGE_KEY = 'zaychick_guest_mode_dismissed';
const SLIDING_REFRESH_MIN_INTERVAL_MS = 10 * 60 * 1000; // minimum 10 min between refreshes
const SLIDING_REFRESH_THRESHOLD_MS = 6 * 60 * 60 * 1000; // refresh when < 6 hours remaining

export function markGuestModeDismissed(): void {
  try {
    sessionStorage.setItem(GUEST_DISMISSED_STORAGE_KEY, '1');
  } catch {
    // ignore storage quota / private mode
  }
}

export function clearGuestModeDismissed(): void {
  try {
    sessionStorage.removeItem(GUEST_DISMISSED_STORAGE_KEY);
  } catch {
    // ignore
  }
}

function isGuestModeDismissed(): boolean {
  try {
    return sessionStorage.getItem(GUEST_DISMISSED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export interface FacilityGeoOverride {
  region: string;
  weatherStation: string;
  weatherStationId?: string;
  weatherStationDistanceKm?: number;
  weatherStationSource?: string;
  weatherLastCheckStatus?: string;
  weatherLastCheckedAt?: string;
  weatherLastErrorMessage?: string;
  latitude: number;
  longitude: number;
  weatherArchive?: Record<string, string>;
  weatherObservations?: Record<string, any>;
  customWeatherStations?: CustomWeatherStation[];
}

export interface UseServerSyncParams {
  currentUser: UserAccount | null;
  setCurrentUser: React.Dispatch<React.SetStateAction<UserAccount>>;
  setIsLoginModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setLoginModalInitialMode?: React.Dispatch<
    React.SetStateAction<'login' | 'change_password' | 'force_change_password'>
  >;
  setServerFacilities: React.Dispatch<React.SetStateAction<FacilityObject[]>>;
  setJoints: React.Dispatch<React.SetStateAction<WeldJoint[]>>;
  setProjectLineList: React.Dispatch<React.SetStateAction<ProjectLineItem[]>>;
  setLrvCatalog: React.Dispatch<React.SetStateAction<LRVItem[]>>;
  setWelders: React.Dispatch<React.SetStateAction<WelderProfile[]>>;
  setTechCards: React.Dispatch<React.SetStateAction<TechCardItem[]>>;
  setWeldingMaterials: React.Dispatch<React.SetStateAction<WeldingMaterialCertificate[]>>;
  setResponsibleForemen?: React.Dispatch<React.SetStateAction<ResponsibleForeman[]>>;
  setUserAccounts: React.Dispatch<React.SetStateAction<UserAccount[]>>;
  setAuditLogs: React.Dispatch<React.SetStateAction<AuditLogEntry[]>>;
  setTemplates?: React.Dispatch<React.SetStateAction<ColumnTemplate[]>>;
  setLabRequests?: React.Dispatch<React.SetStateAction<NdtLabRequest[]>>;
  setTestCircuits?: React.Dispatch<React.SetStateAction<TestCircuit[]>>;
  setFacilityGeoOverrides: React.Dispatch<
    React.SetStateAction<Record<string, FacilityGeoOverride>>
  >;
  selectedObjectName?: string;
  setSelectedObjectName?: React.Dispatch<React.SetStateAction<string>>;
}

interface SseDeltaEnvelope {
  event?: string;
  entity_type?: string;
  entity_id?: string;
  version?: number;
  updated_by?: string;
  timestamp?: string;
  data?: Record<string, unknown>;
}

const DELTA_EVENTS = [
  'joint.created',
  'joint.updated',
  'joint.deleted',
  'line.created',
  'line.updated',
  'line.deleted',
  'lrv.created',
  'lrv.updated',
  'lrv.superseded',
  'lrv.deleted',
  'lab_request.created',
  'lab_request.updated',
  'lab_request.deleted',
  'lab_conclusion.updated',
  'lab_conclusion.deleted',
  'lab_resource.updated',
  'lab_resource.deleted',
  'lab_document.created',
  'lab_document.deleted',
  'circuit_updated',
  'welder.created',
  'welder.updated',
  'welder.deleted',
  'wps.created',
  'wps.updated',
  'wps.deleted',
  'material.created',
  'material.updated',
  'material.deleted',
  'facility.created',
  'facility.updated',
  'facility.deleted',
  'template.created',
  'template.updated',
  'template.deleted',
  'user.created',
  'user.updated',
  'system.restored',
  'system.zero_reset',
];

export function useServerSync({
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
  setTestCircuits,
  setFacilityGeoOverrides,
  selectedObjectName,
  setSelectedObjectName,
}: UseServerSyncParams) {
  const [serverDbMeta, setServerDbMeta] = useState<ServerDbMetadata | null>(null);
  const [isDbConnected, setIsDbConnected] = useState<boolean>(false);
  const [isDbSyncing, setIsDbSyncing] = useState<boolean>(false);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);
  const [lastSyncAttemptAt, setLastSyncAttemptAt] = useState<string | null>(null);
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState<string | null>(null);
  const [isServerDbModalOpen, setIsServerDbModalOpen] = useState<boolean>(false);
  const [activeConflict, setActiveConflict] =
    useState<OptimisticLockConflictPayload | null>(null);

  const clientIdRef = useRef<string>(`pg-${Math.random().toString(36).slice(2, 9)}`);
  const isApplyingServerStateRef = useRef<boolean>(false);
  const isAuthenticatedRef = useRef<boolean>(false);
  const sessionExpiresAtRef = useRef<number | null>(null);
  const lastRefreshAtRef = useRef<number>(0);
  const isRefreshingRef = useRef<boolean>(false);

  useEffect(() => {
    isAuthenticatedRef.current = isAuthenticated;
  }, [isAuthenticated]);

  const clearSessionExpiredNotice = useCallback(() => {
    setSessionExpiredNotice(null);
  }, []);

  // Global 401 handler: cleanly terminate stale session & prompt re-authentication
  useEffect(() => {
    return registerUnauthorizedHandler(({ message }) => {
      if (!isAuthenticatedRef.current) return;
      isAuthenticatedRef.current = false;
      sessionExpiresAtRef.current = null;
      setIsAuthenticated(false);
      setCurrentUser(ANONYMOUS_USER);
      setSessionExpiredNotice(
        message || 'Сессия завершена или истекла. Выполните вход повторно.'
      );
      setLoginModalInitialMode?.('login');
      setIsLoginModalOpen(true);
    });
  }, [setCurrentUser, setIsLoginModalOpen, setLoginModalInitialMode]);

  // Sliding session refresh on user activity so active engineers are never unexpectedly logged out
  useEffect(() => {
    if (!isAuthenticated) return;

    const maybeRefreshSession = () => {
      if (!isAuthenticatedRef.current || isRefreshingRef.current) return;
      const now = Date.now();
      if (now - lastRefreshAtRef.current < SLIDING_REFRESH_MIN_INTERVAL_MS) {
        return;
      }
      const expiresAt = sessionExpiresAtRef.current;
      const shouldRefresh =
        expiresAt === null || expiresAt - now < SLIDING_REFRESH_THRESHOLD_MS;
      if (!shouldRefresh) return;

      isRefreshingRef.current = true;
      lastRefreshAtRef.current = now;
      void zaychickApi
        .refreshSession()
        .then((refreshed) => {
          if (refreshed.expiresAt) {
            const parsed = Date.parse(refreshed.expiresAt);
            if (Number.isFinite(parsed)) {
              sessionExpiresAtRef.current = parsed;
            }
          }
        })
        .catch(() => {
          // 401 is handled globally by registerUnauthorizedHandler; transient network errors ignored
        })
        .finally(() => {
          isRefreshingRef.current = false;
        });
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        maybeRefreshSession();
      }
    };

    window.addEventListener('pointerdown', maybeRefreshSession, { passive: true });
    window.addEventListener('keydown', maybeRefreshSession, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);
    const intervalId = window.setInterval(maybeRefreshSession, 5 * 60 * 1000);

    return () => {
      window.removeEventListener('pointerdown', maybeRefreshSession);
      window.removeEventListener('keydown', maybeRefreshSession);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(intervalId);
    };
  }, [isAuthenticated]);

  const facilityNameByIdRef = useRef<Map<string, string>>(new Map());

  const applyGeoFromFacilities = useCallback(
    (facilities: FacilityObject[]) => {
      const nextNames = new Map<string, string>();
      for (const fac of facilities) {
        if (fac.id) nextNames.set(fac.id, fac.name);
      }
      facilityNameByIdRef.current = nextNames;
      setServerFacilities(facilities);
      setFacilityGeoOverrides((prev) => {
        const next = { ...prev };
        for (const fac of facilities) {
          next[fac.name] = {
            ...next[fac.name],
            region: fac.region || next[fac.name]?.region || '',
            weatherStation:
              fac.weatherStation || next[fac.name]?.weatherStation || 'Метеостанция не выбрана',
            weatherStationId: fac.weatherStationId || next[fac.name]?.weatherStationId,
            weatherStationDistanceKm:
              fac.weatherStationDistanceKm ?? next[fac.name]?.weatherStationDistanceKm,
            weatherStationSource:
              fac.weatherStationSource || next[fac.name]?.weatherStationSource,
            weatherLastCheckStatus:
              fac.weatherLastCheckStatus || next[fac.name]?.weatherLastCheckStatus,
            weatherLastCheckedAt:
              fac.weatherLastCheckedAt || next[fac.name]?.weatherLastCheckedAt,
            weatherLastErrorMessage:
              fac.weatherLastErrorMessage || next[fac.name]?.weatherLastErrorMessage,
            latitude: fac.latitude ?? next[fac.name]?.latitude ?? 66.53,
            longitude: fac.longitude ?? next[fac.name]?.longitude ?? 66.6,
            customWeatherStations:
              fac.customWeatherStations && fac.customWeatherStations.length > 0
                ? fac.customWeatherStations
                : next[fac.name]?.customWeatherStations,
          };
        }
        return next;
      });
    },
    [setFacilityGeoOverrides, setServerFacilities]
  );

  const fetchServerDbState = useCallback(
    async (silent = false): Promise<boolean> => {
      if (!silent) setIsDbSyncing(true);
      setLastSyncAttemptAt(new Date().toISOString());
      try {
        const session = await zaychickApi.getSession();
        clearGuestModeDismissed();
        setCurrentUser(session.user);
        setIsAuthenticated(true);
        setSessionExpiredNotice(null);

        if (session.expiresAt) {
          const parsedExp = Date.parse(session.expiresAt);
          sessionExpiresAtRef.current = Number.isFinite(parsedExp) ? parsedExp : null;
        }
        lastRefreshAtRef.current = Date.now();

        if (session.user.mustChangePassword) {
          setLoginModalInitialMode?.('force_change_password');
          setIsLoginModalOpen(true);
        }

        const perms = getUserRolePermissions(session.user);
        const [
          facilities,
          lines,
          joints,
          lrv,
          welders,
          techCards,
          materials,
          templates,
          auditLogs,
          users,
          labRequests,
          testCircuits,
          adminSessions,
          responsibleForemen,
        ] = await Promise.all([
          zaychickApi.listFacilities(),
          zaychickApi.listLines(),
          zaychickApi.listJoints(),
          zaychickApi.listLrv(),
          zaychickApi.listWelders(),
          zaychickApi.listTechCards(),
          zaychickApi.listMaterials(),
          zaychickApi.listTemplates().catch(() => [] as ColumnTemplate[]),
          perms.canViewAuditLogs
            ? zaychickApi.listAuditLogs(1, 200).catch(() => [] as AuditLogEntry[])
            : Promise.resolve([] as AuditLogEntry[]),
          perms.canManageUsers
            ? zaychickApi.listAdminUsers().catch(() => [] as UserAccount[])
            : Promise.resolve([session.user]),
          zaychickApi.listLabRequests().catch(() => [] as NdtLabRequest[]),
          zaychickApi.listTestCircuits().catch(() => [] as TestCircuit[]),
          perms.canManageUsers
            ? zaychickApi.listAdminSessions().catch(() => null)
            : Promise.resolve(null),
          zaychickApi.listResponsibleForemen().catch(() => [] as ResponsibleForeman[]),
        ]);

        isApplyingServerStateRef.current = true;
        applyGeoFromFacilities(facilities);
        setProjectLineList(lines);
        setJoints(joints);
        setLrvCatalog(lrv);
        setWelders(welders);
        setTechCards(techCards);
        setWeldingMaterials(materials);
        setResponsibleForemen?.(responsibleForemen);
        if (setTemplates && templates.length > 0) {
          setTemplates(templates);
        }
        if (setLabRequests && labRequests) {
          setLabRequests(labRequests);
        }
        if (setTestCircuits) {
          setTestCircuits(testCircuits);
        }
        setAuditLogs(auditLogs);
        if (users.length > 0) {
          setUserAccounts(users);
        }

        const mappedSessions =
          adminSessions && adminSessions.length > 0
            ? adminSessions.map((s) => ({
                sessionId: s.id,
                login: s.userLogin,
                fullName: s.userFullName,
                role: s.deviceLabel || s.userRole,
                lastSeenAt: s.lastSeenAt,
              }))
            : [
                {
                  sessionId: session.sessionId || clientIdRef.current,
                  login: session.user.login,
                  fullName: session.user.fullName,
                  role: session.user.role,
                  lastSeenAt: new Date().toISOString(),
                },
              ];

        setServerDbMeta((prev) => ({
          engine: 'PostgreSQL 16 (SQLAlchemy Async + Asyncpg)',
          journalMode: 'MVCC / ACID Transactions',
          dbFilePath: 'Сервер приложений и шина обновлений',
          globalRevision: (prev?.globalRevision ?? 0) + 1,
          lastUpdatedAt: new Date().toISOString(),
          lastUpdatedBy: session.user.fullName,
          lastAction: 'Загрузка с сервера',
          counts: {
            joints: joints.length,
            projectLineList: lines.length,
            lrvCatalog: lrv.length,
            welders: welders.length,
            techCards: techCards.length,
            weldingMaterials: materials.length,
            userAccounts: users.length,
            auditLogs: auditLogs.length,
          },
          activeSessions: mappedSessions,
        }));

        setIsDbConnected(true);
        setPendingSyncCount(0);
        setLastSyncError(null);
        window.setTimeout(() => {
          isApplyingServerStateRef.current = false;
        }, 50);
        return true;
      } catch (err) {
        sessionExpiresAtRef.current = null;
        setIsAuthenticated(false);
        setCurrentUser(ANONYMOUS_USER);
        if (err instanceof ApiError && err.status === 401) {
          setIsDbConnected(true);
          setLastSyncError(null);
          if (!isGuestModeDismissed()) {
            setLoginModalInitialMode?.('login');
            setIsLoginModalOpen(true);
          }
          return false;
        }
        if (err instanceof ApiError && err.status === 403) {
          setIsDbConnected(true);
          setSessionExpiredNotice(err.message);
          setLoginModalInitialMode?.('login');
          setIsLoginModalOpen(true);
          return false;
        }
        setIsDbConnected(false);
        setLastSyncError(
          err instanceof Error
            ? err.message.toLowerCase().includes('fetch') || err.message.includes('HTTP 502')
              ? 'Сервер временно недоступен. Работа в автономном режиме просмотра.'
              : err.message
            : 'Сервер базы данных недоступен'
        );
        return false;
      } finally {
        if (!silent) setIsDbSyncing(false);
      }
    },
    [
      applyGeoFromFacilities,
      setAuditLogs,
      setCurrentUser,
      setIsLoginModalOpen,
      setLoginModalInitialMode,
      setJoints,
      setLrvCatalog,
      setProjectLineList,
      setTechCards,
      setTemplates,
      setLabRequests,
      setTestCircuits,
      setUserAccounts,
      setWeldingMaterials,
      setWelders,
    ]
  );

  // Initial load via HttpOnly cookie session
  useEffect(() => {
    fetchServerDbState(false);
  }, [fetchServerDbState]);

  const handleDeltaEvent = useCallback(
    async (env: SseDeltaEnvelope) => {
      const entityType = env.entity_type || '';
      const eventName = env.event || '';
      const entityId = env.entity_id || '';

      setServerDbMeta((prev) =>
        prev
          ? {
              ...prev,
              globalRevision: prev.globalRevision + 1,
              lastUpdatedAt: env.timestamp || new Date().toISOString(),
              lastUpdatedBy: env.updated_by || prev.lastUpdatedBy,
              lastAction: `SSE: ${eventName}`,
            }
          : prev
      );

      try {
        if (entityType === 'joint') {
          if (eventName.endsWith('.deleted') && entityId) {
            setJoints((prev) => prev.filter((j) => j.id !== entityId));
          } else if (entityId) {
            const fresh = await zaychickApi.getJoint(entityId);
            setJoints((prev) =>
              prev.some((j) => j.id === fresh.id)
                ? prev.map((j) => (j.id === fresh.id ? fresh : j))
                : [fresh, ...prev]
            );
          }
          if (setTestCircuits) {
            const circuits = await zaychickApi.listTestCircuits().catch(() => null);
            if (circuits) setTestCircuits(circuits);
          }
        } else if (eventName === 'circuit_updated' || entityType === 'test_circuit') {
          if (setTestCircuits) {
            const [circuits, freshJoints] = await Promise.all([
              zaychickApi.listTestCircuits().catch(() => null),
              zaychickApi.listJoints().catch(() => null),
            ]);
            if (circuits) setTestCircuits(circuits);
            if (freshJoints) setJoints(freshJoints);
          }
        } else if (entityType === 'line') {
          const lines = await zaychickApi.listLines();
          setProjectLineList(lines);
        } else if (entityType === 'lrv') {
          const items = await zaychickApi.listLrv();
          setLrvCatalog(items);
        } else if (entityType === 'welder') {
          const welders = await zaychickApi.listWelders();
          setWelders(welders);
        } else if (entityType === 'tech_card' || entityType === 'wps') {
          const cards = await zaychickApi.listTechCards();
          setTechCards(cards);
        } else if (entityType === 'welding_material' || entityType === 'material') {
          const mats = await zaychickApi.listMaterials();
          setWeldingMaterials(mats);
        } else if (entityType === 'facility') {
          const prevNamesSnapshot = new Map(facilityNameByIdRef.current);
          const facs = await zaychickApi.listFacilities();
          let anyRenamed = false;
          for (const fac of facs) {
            const oldName = prevNamesSnapshot.get(fac.id);
            if (oldName && oldName !== fac.name) {
              anyRenamed = true;
              if (
                setSelectedObjectName &&
                selectedObjectName &&
                selectedObjectName.trim().toLowerCase() === oldName.trim().toLowerCase()
              ) {
                setSelectedObjectName(fac.name);
              }
            }
          }
          applyGeoFromFacilities(facs);
          if (anyRenamed) {
            await fetchServerDbState(true);
            return;
          }
        } else if (entityType === 'template' && setTemplates) {
          const tpls = await zaychickApi.listTemplates();
          if (tpls.length > 0) setTemplates(tpls);
        } else if (entityType === 'user') {
          const perms = currentUser ? getUserRolePermissions(currentUser) : null;
          if (perms?.canManageUsers) {
            const users = await zaychickApi.listAdminUsers();
            setUserAccounts(users);
          }
        } else if (entityType === 'lab_request' && setLabRequests) {
          if (eventName.endsWith('.deleted') && entityId) {
            setLabRequests((prev) => prev.filter((r) => r.id !== entityId));
          } else if (entityId) {
            const fresh = await zaychickApi.getLabRequest(entityId);
            setLabRequests((prev) =>
              prev.some((r) => r.id === fresh.id)
                ? prev.map((r) => (r.id === fresh.id ? fresh : r))
                : [fresh, ...prev]
            );
          } else {
            const reqs = await zaychickApi.listLabRequests();
            setLabRequests(reqs);
          }
        } else if (
          entityType === 'lab_conclusion' ||
          entityType === 'lab_resource' ||
          entityType === 'lab_document'
        ) {
          if (typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent('zaychick:lab-sync', { detail: { entityType, eventName } })
            );
          }
        } else if (entityType === 'system') {
          await fetchServerDbState(true);
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('zaychick:system-restored'));
          }
          return;
        }
        if (getUserRolePermissions(currentUser).canViewAuditLogs) {
          const logs = await zaychickApi.listAuditLogs(1, 200).catch(() => null);
          if (logs) setAuditLogs(logs);
        }
      } catch {
        // Ignore transient SSE delta fetch failure
      }
    },
    [
      applyGeoFromFacilities,
      currentUser,
      fetchServerDbState,
      setAuditLogs,
      setJoints,
      setLrvCatalog,
      setProjectLineList,
      setTechCards,
      setTemplates,
      setLabRequests,
      setTestCircuits,
      setUserAccounts,
      setWeldingMaterials,
      setWelders,
    ]
  );

  // Pinpoint SSE Delta subscription authenticated strictly via HttpOnly Cookie
  useEffect(() => {
    if (!isAuthenticated || typeof EventSource === 'undefined') return;

    const es = new EventSource('/api/events/stream', { withCredentials: true });
    let consecutiveErrors = 0;

    es.addEventListener('connected', () => {
      consecutiveErrors = 0;
      setIsDbConnected(true);
    });

    const onDelta = (ev: MessageEvent) => {
      consecutiveErrors = 0;
      try {
        const parsed = JSON.parse(ev.data) as SseDeltaEnvelope;
        void handleDeltaEvent(parsed);
      } catch {
        // ignore malformed frames
      }
    };

    for (const evtName of DELTA_EVENTS) {
      es.addEventListener(evtName, onDelta);
    }

    es.onerror = () => {
      consecutiveErrors += 1;
      // After repeated SSE failures, probe session once to detect revocation/expiry cleanly
      if (consecutiveErrors === 2) {
        void zaychickApi.getSession().catch((err) => {
          if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
            es.close();
            isAuthenticatedRef.current = false;
            sessionExpiresAtRef.current = null;
            setIsAuthenticated(false);
            setCurrentUser(ANONYMOUS_USER);
            setSessionExpiredNotice(
              err.message || 'Сессия завершена или истекла. Выполните вход повторно.'
            );
            setLoginModalInitialMode?.('login');
            setIsLoginModalOpen(true);
          }
        });
      }
    };

    return () => {
      es.close();
    };
  }, [
    isAuthenticated,
    handleDeltaEvent,
    setCurrentUser,
    setIsLoginModalOpen,
    setLoginModalInitialMode,
  ]);

  const triggerImmediateSync = useCallback(async (): Promise<boolean> => {
    return fetchServerDbState(false);
  }, [fetchServerDbState]);

  const bumpRevisionMeta = useCallback((actionLabel: string, byUser?: string) => {
    setServerDbMeta((prev) =>
      prev
        ? {
            ...prev,
            globalRevision: prev.globalRevision + 1,
            lastUpdatedAt: new Date().toISOString(),
            lastUpdatedBy: byUser || prev.lastUpdatedBy,
            lastAction: actionLabel,
          }
        : prev
    );
  }, []);

  return {
    serverDbMeta,
    setServerDbMeta,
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
    lastSyncAttemptAt,
    sessionExpiredNotice,
    setSessionExpiredNotice,
    clearSessionExpiredNotice,
    triggerImmediateSync,
    isServerDbModalOpen,
    setIsServerDbModalOpen,
    activeConflict,
    setActiveConflict,
    clientIdRef,
    isApplyingServerStateRef,
    fetchServerDbState,
  };
}
