import { useCallback } from 'react';
import { ApiError, zaychickApi } from '../../api';
import { ResponsibleForeman, UserAccount } from '../../types/welding';
import { UUID_RE } from './common';

export interface ForemanActionResult {
  ok: boolean;
  error?: string;
}

export interface UseForemenActionsParams {
  currentUser: UserAccount;
  responsibleForemen: ResponsibleForeman[];
  setResponsibleForemen: React.Dispatch<React.SetStateAction<ResponsibleForeman[]>>;
  bumpRevisionMeta: (actionLabel: string, byUser?: string) => void;
  isAuthenticated: boolean;
  setIsDbSyncing: React.Dispatch<React.SetStateAction<boolean>>;
  setIsLoginModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  notifyError: (msg: string) => void;
  reportError: (err: unknown, contextLabel: string) => void;
}

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.message) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function useForemenActions(params: UseForemenActionsParams) {
  const {
    currentUser,
    responsibleForemen,
    setResponsibleForemen,
    bumpRevisionMeta,
    isAuthenticated,
    setIsDbSyncing,
    setIsLoginModalOpen,
    notifyError,
    reportError,
  } = params;

  const handleSaveForeman = useCallback(
    async (foreman: ResponsibleForeman): Promise<ForemanActionResult> => {
      if (!isAuthenticated || !currentUser.login) {
        setIsLoginModalOpen(true);
        const msg =
          'Сохранение ответственного лица запрещено: требуется авторизация на сервере.';
        notifyError(`[Ошибка доступа] ${msg}`);
        return { ok: false, error: msg };
      }
      try {
        setIsDbSyncing(true);
        const saved = UUID_RE.test(foreman.id)
          ? await zaychickApi.updateResponsibleForeman(foreman)
          : await zaychickApi.createResponsibleForeman(foreman);
        setResponsibleForemen((prev) =>
          prev.some((x) => x.id === saved.id)
            ? prev.map((x) => (x.id === saved.id ? saved : x))
            : [...prev, saved].sort((a, b) => a.fullName.localeCompare(b.fullName, 'ru'))
        );
        bumpRevisionMeta(`Ответственное лицо ${saved.fullName}`, currentUser.fullName);
        return { ok: true };
      } catch (err) {
        reportError(err, 'Ошибка сохранения ответственного лица');
        return {
          ok: false,
          error: extractErrorMessage(err, 'Не удалось сохранить запись ответственного лица.'),
        };
      } finally {
        setIsDbSyncing(false);
      }
    },
    [
      bumpRevisionMeta,
      currentUser.fullName,
      currentUser.login,
      isAuthenticated,
      notifyError,
      reportError,
      setIsDbSyncing,
      setIsLoginModalOpen,
      setResponsibleForemen,
    ]
  );

  const handleDeleteForeman = useCallback(
    async (id: string): Promise<ForemanActionResult> => {
      if (!isAuthenticated || !currentUser.login) {
        setIsLoginModalOpen(true);
        const msg =
          'Удаление ответственного лица запрещено: требуется авторизация на сервере.';
        notifyError(`[Ошибка доступа] ${msg}`);
        return { ok: false, error: msg };
      }
      const target = responsibleForemen.find((f) => f.id === id);
      if (!target) return { ok: false, error: 'Запись не найдена.' };
      try {
        setIsDbSyncing(true);
        if (UUID_RE.test(target.id)) {
          await zaychickApi.deleteResponsibleForeman(target.id);
        }
        setResponsibleForemen((prev) => prev.filter((f) => f.id !== id));
        bumpRevisionMeta(`Удалено ответственное лицо ${target.fullName}`, currentUser.fullName);
        return { ok: true };
      } catch (err) {
        reportError(err, 'Ошибка удаления ответственного лица');
        return {
          ok: false,
          error: extractErrorMessage(err, 'Не удалось удалить запись ответственного лица.'),
        };
      } finally {
        setIsDbSyncing(false);
      }
    },
    [
      bumpRevisionMeta,
      currentUser.fullName,
      currentUser.login,
      isAuthenticated,
      notifyError,
      reportError,
      responsibleForemen,
      setIsDbSyncing,
      setIsLoginModalOpen,
      setResponsibleForemen,
    ]
  );

  return {
    handleSaveForeman,
    handleDeleteForeman,
  };
}
