import { useCallback } from 'react';
import { zaychickApi } from '../../api';
import {
  FacilityObject,
  FacilityOrganizationsMap,
  LRVItem,
  NdtLabRequest,
  ProjectLineItem,
  TechCardItem,
  UserAccount,
  WelderProfile,
  WeldJoint,
} from '../../types/welding';
import { canEditFacilityPassport } from '../../utils/rbac';
import { formatApiErrorForUser } from '../../utils/apiErrorTranslator';
import type { FacilityGeoOverride } from '../useServerSync';
import { UUID_RE } from './common';

export interface SaveFacilityPassportPayload {
  name: string;
  shortName: string;
  fullName: string;
  projectName: string;
  objectFullName: string;
  subObjectName: string;
  address: string;
  latitude?: number | null;
  longitude?: number | null;
  organizations: FacilityOrganizationsMap;
}

export interface UseFacilityPassportActionsParams {
  currentUser: UserAccount;
  isAuthenticated: boolean;
  serverFacilities: FacilityObject[];
  setServerFacilities: React.Dispatch<React.SetStateAction<FacilityObject[]>>;
  projectLineList: ProjectLineItem[];
  setProjectLineList: React.Dispatch<React.SetStateAction<ProjectLineItem[]>>;
  lrvCatalog: LRVItem[];
  setLrvCatalog: React.Dispatch<React.SetStateAction<LRVItem[]>>;
  joints: WeldJoint[];
  setJoints: React.Dispatch<React.SetStateAction<WeldJoint[]>>;
  techCards: TechCardItem[];
  setTechCards: React.Dispatch<React.SetStateAction<TechCardItem[]>>;
  welders: WelderProfile[];
  setWelders: React.Dispatch<React.SetStateAction<WelderProfile[]>>;
  setLabRequests?: React.Dispatch<React.SetStateAction<NdtLabRequest[]>>;
  setFacilityGeoOverrides: React.Dispatch<
    React.SetStateAction<Record<string, FacilityGeoOverride>>
  >;
  selectedObjectName: string;
  setSelectedObjectName: React.Dispatch<React.SetStateAction<string>>;
  ensureFacilityId: (objectName: string, existingFacilityId?: string) => Promise<string>;
  recordUndoSnapshot: (actionLabel: string) => void;
  bumpRevisionMeta: (actionLabel: string, byUser?: string) => void;
  setIsDbSyncing: React.Dispatch<React.SetStateAction<boolean>>;
  setIsLoginModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  notifyError: (msg: string) => void;
  reportError: (err: unknown, contextLabel: string) => void;
}

export function useFacilityPassportActions({
  currentUser,
  isAuthenticated,
  serverFacilities,
  setServerFacilities,
  setProjectLineList,
  setLrvCatalog,
  setJoints,
  setTechCards,
  setWelders,
  setLabRequests,
  setFacilityGeoOverrides,
  selectedObjectName,
  setSelectedObjectName,
  ensureFacilityId,
  recordUndoSnapshot,
  bumpRevisionMeta,
  setIsDbSyncing,
  setIsLoginModalOpen,
  notifyError,
  reportError,
}: UseFacilityPassportActionsParams) {
  const handleSaveFacilityPassport = useCallback(
    async (
      facilityIdOrName: string,
      payload: SaveFacilityPassportPayload
    ): Promise<{ ok: boolean; error?: string; facility?: FacilityObject }> => {
      if (!isAuthenticated || !currentUser.login) {
        setIsLoginModalOpen(true);
        const msg =
          'Редактирование паспорта объекта запрещено: требуется авторизация на сервере.';
        notifyError(msg);
        return { ok: false, error: msg };
      }

      if (!canEditFacilityPassport(currentUser)) {
        const msg =
          'Доступ запрещён: редактирование паспорта объекта и реквизитов организаций доступно только суперадминистратору.';
        notifyError(msg);
        return { ok: false, error: msg };
      }

      const nextName = payload.name.trim();
      if (!nextName) {
        return {
          ok: false,
          error: 'Укажите рабочее наименование объекта строительства.',
        };
      }

      const cleanTarget = facilityIdOrName.trim();
      const targetLower = cleanTarget.toLowerCase();
      let serverFac = serverFacilities.find(
        (f) =>
          f.id === cleanTarget ||
          f.name.trim().toLowerCase() === targetLower ||
          (Boolean(f.shortName) && f.shortName.trim().toLowerCase() === targetLower)
      );

      const oldName = serverFac?.name || cleanTarget;
      const nextLower = nextName.toLowerCase();
      const duplicate = serverFacilities.find(
        (f) =>
          f.id !== serverFac?.id &&
          f.name.trim().toLowerCase() === nextLower
      );
      if (duplicate) {
        return {
          ok: false,
          error: `Объект строительства с наименованием «${nextName}» уже существует.`,
        };
      }

      recordUndoSnapshot(`Обновление паспорта объекта «${oldName}»`);

      try {
        setIsDbSyncing(true);
        const facId =
          serverFac?.id && UUID_RE.test(serverFac.id)
            ? serverFac.id
            : await ensureFacilityId(oldName, serverFac?.id);

        if (!serverFac || serverFac.version === undefined) {
          const freshList = await zaychickApi.listFacilities();
          setServerFacilities(freshList);
          serverFac = freshList.find((f) => f.id === facId) || serverFac;
        }

        const updatedFac = await zaychickApi.updateFacility(facId, {
          version: serverFac?.version ?? 1,
          name: nextName,
          shortName: payload.shortName.trim() || nextName,
          fullName: payload.fullName.trim(),
          projectName: payload.projectName.trim(),
          objectFullName: payload.objectFullName.trim(),
          subObjectName: payload.subObjectName.trim(),
          address: payload.address.trim(),
          ...(payload.latitude !== undefined && payload.latitude !== null
            ? { latitude: payload.latitude }
            : {}),
          ...(payload.longitude !== undefined && payload.longitude !== null
            ? { longitude: payload.longitude }
            : {}),
          organizations: payload.organizations,
        });

        setServerFacilities((prev) => {
          const exists = prev.some((f) => f.id === updatedFac.id);
          return exists
            ? prev.map((f) => (f.id === updatedFac.id ? updatedFac : f))
            : [...prev, updatedFac];
        });

        if (
          payload.latitude !== undefined &&
          payload.latitude !== null &&
          payload.longitude !== undefined &&
          payload.longitude !== null
        ) {
          setFacilityGeoOverrides((prev) => {
            const existing = prev[updatedFac.name] || prev[oldName];
            return {
              ...prev,
              [updatedFac.name]: {
                ...(existing || {}),
                region: existing?.region || updatedFac.region || '',
                weatherStation: existing?.weatherStation || updatedFac.weatherStation || '',
                weatherStationId: existing?.weatherStationId ?? updatedFac.weatherStationId,
                weatherStationDistanceKm:
                  existing?.weatherStationDistanceKm ?? updatedFac.weatherStationDistanceKm,
                weatherStationSource:
                  existing?.weatherStationSource ?? updatedFac.weatherStationSource,
                latitude: updatedFac.latitude,
                longitude: updatedFac.longitude,
                customWeatherStations:
                  existing?.customWeatherStations ?? updatedFac.customWeatherStations,
              },
            };
          });
        }

        if (oldName && oldName !== updatedFac.name) {
          const oldNorm = oldName.trim().toLowerCase();
          const matchesRenamedObject = (
            rowObjName?: string | null,
            rowFacilityId?: string | null
          ) => {
            if (rowFacilityId && rowFacilityId === updatedFac.id) return true;
            return (rowObjName || '').trim().toLowerCase() === oldNorm;
          };

          setProjectLineList((prev) =>
            prev.map((l) =>
              matchesRenamedObject(l.objectName, l.facilityId)
                ? { ...l, objectName: updatedFac.name }
                : l
            )
          );
          setLrvCatalog((prev) =>
            prev.map((item) =>
              matchesRenamedObject(item.objectName, item.facilityId)
                ? { ...item, objectName: updatedFac.name }
                : item
            )
          );
          setJoints((prev) =>
            prev.map((j) =>
              matchesRenamedObject(j.objectName, j.facilityId)
                ? { ...j, objectName: updatedFac.name }
                : j
            )
          );
          setTechCards((prev) =>
            prev.map((tc) =>
              matchesRenamedObject(tc.objectName, tc.facilityId)
                ? { ...tc, objectName: updatedFac.name }
                : tc
            )
          );
          setLabRequests?.((prev) =>
            prev.map((req) =>
              matchesRenamedObject(req.objectName)
                ? { ...req, objectName: updatedFac.name }
                : req
            )
          );
          setWelders((prev) =>
            prev.map((w) => {
              if (!Array.isArray(w.admissionSheets) || w.admissionSheets.length === 0) {
                return w;
              }
              let changed = false;
              const nextSheets = w.admissionSheets.map((sh) => {
                if ((sh.objectName || '').trim().toLowerCase() === oldNorm) {
                  changed = true;
                  return { ...sh, objectName: updatedFac.name };
                }
                return sh;
              });
              return changed ? { ...w, admissionSheets: nextSheets } : w;
            })
          );

          setFacilityGeoOverrides((prev) => {
            const existingOver = prev[oldName];
            if (!existingOver) return prev;
            const next = { ...prev };
            delete next[oldName];
            next[updatedFac.name] = existingOver;
            return next;
          });

          if (selectedObjectName.trim().toLowerCase() === oldNorm) {
            setSelectedObjectName(updatedFac.name);
          }
        }

        bumpRevisionMeta(
          `Обновлён паспорт объекта «${updatedFac.name}»`,
          currentUser.fullName
        );
        return { ok: true, facility: updatedFac };
      } catch (err) {
        reportError(err, 'Ошибка сохранения паспорта объекта');
        const msg = formatApiErrorForUser(
          err,
          'Не удалось сохранить паспорт объекта на сервере.'
        );
        return { ok: false, error: msg };
      } finally {
        setIsDbSyncing(false);
      }
    },
    [
      bumpRevisionMeta,
      currentUser,
      ensureFacilityId,
      isAuthenticated,
      notifyError,
      recordUndoSnapshot,
      reportError,
      selectedObjectName,
      serverFacilities,
      setFacilityGeoOverrides,
      setIsDbSyncing,
      setIsLoginModalOpen,
      setJoints,
      setLabRequests,
      setLrvCatalog,
      setProjectLineList,
      setSelectedObjectName,
      setServerFacilities,
      setTechCards,
      setWelders,
    ]
  );

  return {
    handleSaveFacilityPassport,
  };
}
