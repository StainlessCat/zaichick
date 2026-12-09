import { useCallback, useEffect, useMemo, useState } from 'react';
import { laboratoryApi } from '../../../api/laboratoryApi';
import type {
  LabEquipmentItem,
  LabOtkCard,
  LabPersonnelMember,
  LabProfile,
} from '../../../types/laboratory';
import type { FacilityObject } from '../../../types/welding';
import { resolveFacilityDocumentNaming } from '../../../utils/facilityPassport';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const STORAGE_KEYS = {
  profile: 'zaychick_lab_profile_v1',
  personnel: 'zaychick_lab_personnel_v1',
  equipment: 'zaychick_lab_equipment_v1',
  otkCards: 'zaychick_lab_otk_v1',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

function makeLocalId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function isDateExpired(dateStr?: string | null): boolean {
  if (!dateStr) return false;
  const iso = dateStr.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  return iso < new Date().toISOString().slice(0, 10);
}

export function isDateExpiringSoon(dateStr?: string | null, days = 30): boolean {
  if (!dateStr || isDateExpired(dateStr)) return false;
  const iso = dateStr.slice(0, 10);
  const targetMs = Date.parse(`${iso}T00:00:00Z`);
  if (!Number.isFinite(targetMs)) return false;
  const diffDays = (targetMs - Date.now()) / (1000 * 60 * 60 * 24);
  return diffDays >= 0 && diffDays <= days;
}

export interface UseLabResourcesStateParams {
  facilityId: string;
  facilityName: string;
  facility?: FacilityObject | null;
  isAuthenticated: boolean;
}

export function useLabResourcesState({
  facilityId,
  facilityName,
  facility,
  isAuthenticated,
}: UseLabResourcesStateParams) {
  const [profile, setProfile] = useState<LabProfile | null>(null);
  const [personnel, setPersonnel] = useState<LabPersonnelMember[]>([]);
  const [equipment, setEquipment] = useState<LabEquipmentItem[]>([]);
  const [otkCards, setOtkCards] = useState<LabOtkCard[]>([]);
  const [loading, setLoading] = useState(false);

  const canUseServer = isAuthenticated && UUID_RE.test(facilityId);

  const reloadResources = useCallback(async () => {
    if (!facilityId) return;
    if (!canUseServer) {
      const profilesMap = readStorage<Record<string, LabProfile>>(STORAGE_KEYS.profile, {});
      setProfile(profilesMap[facilityId] || null);
      setPersonnel(
        readStorage<LabPersonnelMember[]>(STORAGE_KEYS.personnel, []).filter(
          (p) => !p.facilityId || p.facilityId === facilityId
        )
      );
      setEquipment(
        readStorage<LabEquipmentItem[]>(STORAGE_KEYS.equipment, []).filter(
          (e) => !e.facilityId || e.facilityId === facilityId
        )
      );
      setOtkCards(
        readStorage<LabOtkCard[]>(STORAGE_KEYS.otkCards, []).filter(
          (c) => !c.facilityId || c.facilityId === facilityId
        )
      );
      return;
    }

    setLoading(true);
    try {
      const [prof, pers, equip, otk] = await Promise.all([
        laboratoryApi.getProfile(facilityId).catch(() => null),
        laboratoryApi.listPersonnel(facilityId).catch(() => [] as LabPersonnelMember[]),
        laboratoryApi.listEquipment(facilityId).catch(() => [] as LabEquipmentItem[]),
        laboratoryApi.listOtkCards(facilityId).catch(() => [] as LabOtkCard[]),
      ]);
      setProfile(prof);
      setPersonnel(pers);
      setEquipment(equip);
      setOtkCards(otk);
    } finally {
      setLoading(false);
    }
  }, [canUseServer, facilityId]);

  useEffect(() => {
    void reloadResources();
  }, [reloadResources]);

  const saveProfile = useCallback(
    async (payload: Omit<LabProfile, 'id' | 'createdAt' | 'updatedAt'>): Promise<LabProfile> => {
      if (canUseServer) {
        const saved = await laboratoryApi.saveProfile(payload);
        setProfile(saved);
        return saved;
      }
      const next: LabProfile = {
        ...payload,
        id: profile?.id || makeLocalId('lab-prof'),
        version: (profile?.version ?? 0) + 1,
        updatedAt: new Date().toISOString(),
      };
      const allProfiles = readStorage<Record<string, LabProfile>>(STORAGE_KEYS.profile, {});
      allProfiles[payload.facilityId] = next;
      writeStorage(STORAGE_KEYS.profile, allProfiles);
      setProfile(next);
      return next;
    },
    [canUseServer, profile]
  );

  const savePersonnelMember = useCallback(
    async (
      payload: Omit<LabPersonnelMember, 'id' | 'createdAt' | 'updatedAt'>,
      editingId?: string
    ): Promise<LabPersonnelMember> => {
      if (canUseServer) {
        const saved = editingId
          ? await laboratoryApi.updatePersonnel(editingId, payload)
          : await laboratoryApi.createPersonnel(payload);
        setPersonnel((prev) =>
          editingId ? prev.map((p) => (p.id === editingId ? saved : p)) : [saved, ...prev]
        );
        return saved;
      }
      const saved: LabPersonnelMember = {
        ...payload,
        id: editingId || makeLocalId('lab-pers'),
        updatedAt: new Date().toISOString(),
      };
      const all = readStorage<LabPersonnelMember[]>(STORAGE_KEYS.personnel, []);
      const nextAll = editingId
        ? all.map((p) => (p.id === editingId ? saved : p))
        : [saved, ...all];
      writeStorage(STORAGE_KEYS.personnel, nextAll);
      setPersonnel(nextAll.filter((p) => !p.facilityId || p.facilityId === facilityId));
      return saved;
    },
    [canUseServer, facilityId]
  );

  const removePersonnelMember = useCallback(
    async (id: string): Promise<void> => {
      if (canUseServer && UUID_RE.test(id)) {
        await laboratoryApi.deletePersonnel(id);
      }
      const all = readStorage<LabPersonnelMember[]>(STORAGE_KEYS.personnel, []);
      const nextAll = all.filter((p) => p.id !== id);
      writeStorage(STORAGE_KEYS.personnel, nextAll);
      setPersonnel((prev) => prev.filter((p) => p.id !== id));
    },
    [canUseServer]
  );

  const saveEquipmentItem = useCallback(
    async (
      payload: Omit<LabEquipmentItem, 'id' | 'createdAt' | 'updatedAt'>,
      editingId?: string
    ): Promise<LabEquipmentItem> => {
      if (canUseServer) {
        const saved = editingId
          ? await laboratoryApi.updateEquipment(editingId, payload)
          : await laboratoryApi.createEquipment(payload);
        setEquipment((prev) =>
          editingId ? prev.map((e) => (e.id === editingId ? saved : e)) : [saved, ...prev]
        );
        return saved;
      }
      const saved: LabEquipmentItem = {
        ...payload,
        id: editingId || makeLocalId('lab-eq'),
        updatedAt: new Date().toISOString(),
      };
      const all = readStorage<LabEquipmentItem[]>(STORAGE_KEYS.equipment, []);
      const nextAll = editingId
        ? all.map((e) => (e.id === editingId ? saved : e))
        : [saved, ...all];
      writeStorage(STORAGE_KEYS.equipment, nextAll);
      setEquipment(nextAll.filter((e) => !e.facilityId || e.facilityId === facilityId));
      return saved;
    },
    [canUseServer, facilityId]
  );

  const removeEquipmentItem = useCallback(
    async (id: string): Promise<void> => {
      if (canUseServer && UUID_RE.test(id)) {
        await laboratoryApi.deleteEquipment(id);
      }
      const all = readStorage<LabEquipmentItem[]>(STORAGE_KEYS.equipment, []);
      const nextAll = all.filter((e) => e.id !== id);
      writeStorage(STORAGE_KEYS.equipment, nextAll);
      setEquipment((prev) => prev.filter((e) => e.id !== id));
    },
    [canUseServer]
  );

  const saveOtkCard = useCallback(
    async (
      payload: Omit<LabOtkCard, 'id' | 'createdAt' | 'updatedAt'>,
      editingId?: string
    ): Promise<LabOtkCard> => {
      if (canUseServer) {
        const saved = editingId
          ? await laboratoryApi.updateOtkCard(editingId, payload)
          : await laboratoryApi.createOtkCard(payload);
        setOtkCards((prev) =>
          editingId ? prev.map((c) => (c.id === editingId ? saved : c)) : [saved, ...prev]
        );
        return saved;
      }
      const saved: LabOtkCard = {
        ...payload,
        id: editingId || makeLocalId('lab-otk'),
        updatedAt: new Date().toISOString(),
      };
      const all = readStorage<LabOtkCard[]>(STORAGE_KEYS.otkCards, []);
      const nextAll = editingId
        ? all.map((c) => (c.id === editingId ? saved : c))
        : [saved, ...all];
      writeStorage(STORAGE_KEYS.otkCards, nextAll);
      setOtkCards(nextAll.filter((c) => !c.facilityId || c.facilityId === facilityId));
      return saved;
    },
    [canUseServer, facilityId]
  );

  const removeOtkCard = useCallback(
    async (id: string): Promise<void> => {
      if (canUseServer && UUID_RE.test(id)) {
        await laboratoryApi.deleteOtkCard(id);
      }
      const all = readStorage<LabOtkCard[]>(STORAGE_KEYS.otkCards, []);
      const nextAll = all.filter((c) => c.id !== id);
      writeStorage(STORAGE_KEYS.otkCards, nextAll);
      setOtkCards((prev) => prev.filter((c) => c.id !== id));
    },
    [canUseServer]
  );

  const resourcesAlertCount = useMemo(() => {
    let alerts = 0;
    if (profile && isDateExpired(profile.attestationValidUntil)) alerts += 1;
    for (const p of personnel) {
      if (p.isActive && isDateExpired(p.certExpiry)) alerts += 1;
    }
    for (const e of equipment) {
      if (e.isActive && isDateExpired(e.validUntil)) alerts += 1;
    }
    return alerts;
  }, [equipment, personnel, profile]);

  const facilityNaming = useMemo(
    () => resolveFacilityDocumentNaming(facility),
    [facility]
  );

  const effectiveProfile: LabProfile = useMemo(
    () =>
      profile || {
        id: '',
        facilityId,
        labName: 'Лаборатория неразрушающего контроля',
        attestationNumber: '',
        attestationValidUntil: null,
        labHead: '',
        customerName: facilityNaming.customerName || facilityName || '',
        contractorName: facilityNaming.contractorName || '',
        defaultNtd: 'СТО Газпром 15-1.3-004-2023',
        notes: null,
        version: 1,
      },
    [
      facilityId,
      facilityName,
      facilityNaming.contractorName,
      facilityNaming.customerName,
      profile,
    ]
  );

  return {
    profile: effectiveProfile,
    hasSavedProfile: Boolean(profile),
    personnel,
    equipment,
    otkCards,
    loadingResources: loading,
    resourcesAlertCount,
    reloadResources,
    saveProfile,
    savePersonnelMember,
    removePersonnelMember,
    saveEquipmentItem,
    removeEquipmentItem,
    saveOtkCard,
    removeOtkCard,
  };
}
