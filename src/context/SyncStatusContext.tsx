import React, { createContext, useContext, useMemo } from 'react';
import type { ServerDbMetadata } from '../types/welding';

export interface SyncStatusContextValue {
  isDbConnected: boolean;
  isDbSyncing: boolean;
  pendingSyncCount: number;
  lastSyncError: string | null;
  serverDbMeta: ServerDbMetadata | null;
  onTriggerSync: () => Promise<boolean>;
}

export const SyncStatusContext = createContext<SyncStatusContextValue | null>(null);
const DbConnectionContext = createContext<boolean>(false);

export interface SyncStatusProviderProps extends SyncStatusContextValue {
  children: React.ReactNode;
}

/**
 * Изолированный контекст статуса серверной БД и очереди синхронизации.
 * Высокочастотные обновления (isDbSyncing, pendingSyncCount, serverDbMeta)
 * не вызывают перерендер потребителей AppContext, а useIsDbConnected()
 * дополнительно изолирует компоненты, которым нужен только флаг доступности БД.
 */
export const SyncStatusProvider: React.FC<SyncStatusProviderProps> = ({
  children,
  isDbConnected,
  isDbSyncing,
  pendingSyncCount,
  lastSyncError,
  serverDbMeta,
  onTriggerSync,
}) => {
  const value = useMemo<SyncStatusContextValue>(
    () => ({
      isDbConnected,
      isDbSyncing,
      pendingSyncCount,
      lastSyncError,
      serverDbMeta,
      onTriggerSync,
    }),
    [
      isDbConnected,
      isDbSyncing,
      pendingSyncCount,
      lastSyncError,
      serverDbMeta,
      onTriggerSync,
    ]
  );

  return (
    <DbConnectionContext.Provider value={isDbConnected}>
      <SyncStatusContext.Provider value={value}>
        {children}
      </SyncStatusContext.Provider>
    </DbConnectionContext.Provider>
  );
};

export const useSyncStatus = (): SyncStatusContextValue => {
  const context = useContext(SyncStatusContext);
  if (!context) {
    throw new Error('useSyncStatus must be used within a SyncStatusProvider');
  }
  return context;
};

export const useOptionalSyncStatus = (): SyncStatusContextValue | null => {
  return useContext(SyncStatusContext);
};

export const useIsDbConnected = (): boolean => {
  return useContext(DbConnectionContext);
};
