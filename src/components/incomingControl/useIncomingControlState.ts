import { useCallback, useEffect, useState } from 'react';
import { incomingControlApi } from '../../api/incomingControlApi';
import { useAppContext } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useOptionalSyncStatus } from '../../context/SyncStatusContext';
import {
  EMPTY_IC_HEADER_DEFAULTS,
  type IncomingControlAct,
  type IncomingControlDocScope,
  type IncomingControlDocType,
  type IncomingControlDocumentMeta,
  type IncomingControlHeaderDefaults,
  type ResponsiblePerson,
} from '../../types/incomingControl';
import type { MaterialBatchAct } from '../../types/materialControl';
import type { LRVItem, RecordStatus } from '../../types/welding';
import { calculateMaterialControlBalance } from '../../utils/materialControlLogic';
import { formatCombinedNtd } from './incomingControlHelpers';

const LS_ACTS_KEY = 'zaychick_ic_acts_v1';
const LS_DOCS_KEY = 'zaychick_ic_docs_v1';
const LS_RESPONSIBLE_KEY = 'zaychick_ic_responsible_persons_v2';
const LS_HEADER_DEFAULTS_KEY = 'zaychick_ic_header_defaults_v2';

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJsonStorage<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors in offline demo mode
  }
}

function suggestNextNumberLocal(
  acts: IncomingControlAct[],
  facilityId: string
): {
  suggestedNumber: string;
  lastNumber?: string;
} {
  const facilityActs = acts.filter((a) => a.facilityId === facilityId);
  if (facilityActs.length === 0) return { suggestedNumber: '1' };
  let maxNum = 0;
  let bestLast: string | undefined = facilityActs[0]?.actNumber;
  for (const act of facilityActs) {
    const matches = act.actNumber.match(/\d+/g);
    if (matches && matches.length > 0) {
      const val = parseInt(matches[matches.length - 1], 10);
      if (val > maxNum) {
        maxNum = val;
        bestLast = act.actNumber;
      }
    }
  }
  return {
    suggestedNumber: maxNum > 0 ? String(maxNum + 1) : '1',
    lastNumber: bestLast,
  };
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
    reader.readAsDataURL(file);
  });
}

export function useIncomingControlState(
  canAccess: boolean,
  activeFacilityId: string | null,
  onUpdateLrvBatches?: (item: LRVItem) => Promise<void> | void
) {
  const app = useAppContext();
  const auth = useAuth();
  const sync = useOptionalSyncStatus();
  const isServerConnected = Boolean(sync?.isDbConnected && auth.isAuthenticated);

  const [acts, setActs] = useState<IncomingControlAct[]>(() =>
    isServerConnected ? [] : readJsonStorage<IncomingControlAct[]>(LS_ACTS_KEY, [])
  );
  const [documents, setDocuments] = useState<IncomingControlDocumentMeta[]>(() =>
    isServerConnected ? [] : readJsonStorage<IncomingControlDocumentMeta[]>(LS_DOCS_KEY, [])
  );
  const [responsiblePersons, setResponsiblePersons] = useState<ResponsiblePerson[]>(() =>
    isServerConnected ? [] : readJsonStorage<ResponsiblePerson[]>(LS_RESPONSIBLE_KEY, [])
  );
  const [headerDefaults, setHeaderDefaults] = useState<IncomingControlHeaderDefaults>(
    EMPTY_IC_HEADER_DEFAULTS
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const syncConductedActLocallyToLrv = useCallback(
    (act: IncomingControlAct, removeOnly = false) => {
      const shouldPublish =
        !removeOnly && (act.recordStatus === 'VERIFIED' || act.recordStatus === 'LOCKED');
      const docIds = (act.documents || []).map((d) => d.id);
      const inspectorName =
        act.commissionMembers?.[0]?.fullName || act.createdByName || undefined;

      const itemsByLrvKey = new Map<string, MaterialBatchAct[]>();
      const confirmedManufacturerByLrv = new Map<string, string>();
      if (shouldPublish) {
        for (const item of act.items) {
          const matchedLrv = app.lrvCatalog.find(
            (l) =>
              (item.lrvItemId && l.id === item.lrvItemId) ||
              (l.lrvCode === item.lrvCode && (!item.rdCode || l.rdCode === item.rdCode))
          );
          if (!matchedLrv) continue;
          const heatCombined = [item.heatNumber, item.batchNumber]
            .map((v) => v?.trim())
            .filter(Boolean)
            .join(' / ');
          if (item.manufacturer?.trim()) {
            confirmedManufacturerByLrv.set(matchedLrv.id, item.manufacturer.trim());
          }
          const batch: MaterialBatchAct = {
            id: `ic-${item.id}`,
            materialId: matchedLrv.id,
            incomingControlActId: act.id,
            actFormType: act.formType,
            actNumber: act.actNumber,
            actDate: act.actDate,
            certificateNumber: item.certificateNumber,
            certificateDate: item.certificateDate,
            manufacturingNtd: formatCombinedNtd(item),
            heatNumber: heatCombined || undefined,
            batchNumber: item.batchNumber,
            bundleNumber: item.bundleNumber,
            serialNumbers: item.serialNumbers.length > 0 ? item.serialNumbers : undefined,
            quantity: item.quantity,
            unit: item.unit,
            verdict: item.verdict === 'rejected' ? 'rejected' : 'accepted',
            inspectorName,
            rejectionReason: item.rejectionReason,
            notes: item.notes,
            documentIds: docIds,
          };
          const list = itemsByLrvKey.get(matchedLrv.id) || [];
          list.push(batch);
          itemsByLrvKey.set(matchedLrv.id, list);
        }
      }

      for (const lrv of app.lrvCatalog) {
        const currentBatches = lrv.batches || [];
        const hadFromThisAct = currentBatches.some((b) => b.incomingControlActId === act.id);
        const incomingForLrv = itemsByLrvKey.get(lrv.id) || [];
        const confirmedMfr = confirmedManufacturerByLrv.get(lrv.id);
        const mfrChanged = Boolean(confirmedMfr && (lrv.manufacturer || '').trim() !== confirmedMfr);
        if (!hadFromThisAct && incomingForLrv.length === 0 && !mfrChanged) continue;

        const nextBatches = [
          ...currentBatches.filter((b) => b.incomingControlActId !== act.id),
          ...incomingForLrv,
        ];
        const balance = calculateMaterialControlBalance(lrv.specQty, nextBatches);
        const updated: LRVItem = {
          ...lrv,
          ...(confirmedMfr ? { manufacturer: confirmedMfr } : {}),
          batches: nextBatches,
          controlStatus: balance.controlStatus,
          totalSpecQty: lrv.totalSpecQty ?? lrv.specQty,
          acceptedQty: balance.acceptedQty,
          rejectedQty: balance.rejectedQty,
          replacedQty: balance.replacedQty,
          pendingQty: balance.pendingQty,
        };
        if (onUpdateLrvBatches) {
          void onUpdateLrvBatches(updated);
        } else {
          app.setLrvCatalog((prev) => prev.map((it) => (it.id === updated.id ? updated : it)));
        }
      }
    },
    [app, onUpdateLrvBatches]
  );

  const reloadAll = useCallback(async () => {
    if (!canAccess) return;
    if (!isServerConnected) {
      setActs(readJsonStorage<IncomingControlAct[]>(LS_ACTS_KEY, []));
      setDocuments(readJsonStorage<IncomingControlDocumentMeta[]>(LS_DOCS_KEY, []));
      setResponsiblePersons(readJsonStorage<ResponsiblePerson[]>(LS_RESPONSIBLE_KEY, []));
      if (activeFacilityId) {
        const allDefs = readJsonStorage<Record<string, IncomingControlHeaderDefaults>>(
          LS_HEADER_DEFAULTS_KEY,
          {}
        );
        setHeaderDefaults(allDefs[activeFacilityId] || EMPTY_IC_HEADER_DEFAULTS);
      } else {
        setHeaderDefaults(EMPTY_IC_HEADER_DEFAULTS);
      }
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [actsList, docsList, personsList, defaultsRes] = await Promise.all([
        incomingControlApi.listActs(activeFacilityId ? { facilityId: activeFacilityId } : undefined),
        incomingControlApi.listDocuments(
          activeFacilityId ? { facilityId: activeFacilityId } : undefined
        ),
        incomingControlApi.listResponsiblePersons(activeFacilityId || undefined),
        activeFacilityId
          ? incomingControlApi
              .getHeaderDefaults(activeFacilityId)
              .catch(() => EMPTY_IC_HEADER_DEFAULTS)
          : Promise.resolve(EMPTY_IC_HEADER_DEFAULTS),
      ]);
      setActs(actsList);
      setDocuments(docsList);
      setResponsiblePersons(personsList);
      setHeaderDefaults(defaultsRes);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Не удалось загрузить данные раздела «Входной контроль»'
      );
    } finally {
      setLoading(false);
    }
  }, [activeFacilityId, canAccess, isServerConnected]);

  useEffect(() => {
    void reloadAll();
  }, [reloadAll]);

  const suggestNextNumber = useCallback(
    async (facilityId: string) => {
      if (!facilityId) return { suggestedNumber: '1' };
      if (!isServerConnected) {
        return suggestNextNumberLocal(acts, facilityId);
      }
      try {
        return await incomingControlApi.suggestNextNumber(facilityId);
      } catch {
        return suggestNextNumberLocal(acts, facilityId);
      }
    },
    [acts, isServerConnected]
  );

  const saveHeaderDefaults = useCallback(
    async (facilityId: string, nextDefaults: IncomingControlHeaderDefaults) => {
      if (!facilityId) return;
      if (!isServerConnected) {
        const allDefs = readJsonStorage<Record<string, IncomingControlHeaderDefaults>>(
          LS_HEADER_DEFAULTS_KEY,
          {}
        );
        allDefs[facilityId] = nextDefaults;
        writeJsonStorage(LS_HEADER_DEFAULTS_KEY, allDefs);
        setHeaderDefaults(nextDefaults);
        return;
      }
      const saved = await incomingControlApi.saveHeaderDefaults(facilityId, nextDefaults);
      setHeaderDefaults(saved);
    },
    [isServerConnected]
  );

  const saveAct = useCallback(
    async (
      draft: Omit<IncomingControlAct, 'id' | 'version' | 'recordStatus' | 'documents'> & {
        id?: string;
        version?: number;
        documentIds: string[];
        conductImmediately?: boolean;
      }
    ): Promise<IncomingControlAct> => {
      if (!isServerConnected) {
        const linkedDocs = documents.filter((d) => draft.documentIds.includes(d.id));
        const nowIso = new Date().toISOString();
        let saved: IncomingControlAct;
        let nextActs: IncomingControlAct[];
        if (draft.id) {
          const existing = acts.find((a) => a.id === draft.id);
          saved = {
            ...draft,
            id: draft.id,
            recordStatus: draft.conductImmediately
              ? 'VERIFIED'
              : existing?.recordStatus || 'DRAFT',
            version: (existing?.version || 1) + 1,
            documents: linkedDocs,
            createdByName: existing?.createdByName || auth.currentUser?.fullName || 'Инженер ВК',
            createdAt: existing?.createdAt || nowIso,
            updatedAt: nowIso,
          };
          nextActs = acts.map((a) => (a.id === saved.id ? saved : a));
        } else {
          saved = {
            ...draft,
            id: `ic-act-${Date.now()}`,
            recordStatus: draft.conductImmediately ? 'VERIFIED' : 'DRAFT',
            version: 1,
            documents: linkedDocs,
            createdByName: auth.currentUser?.fullName || 'Инженер ВК',
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          nextActs = [saved, ...acts];
        }
        setActs(nextActs);
        writeJsonStorage(LS_ACTS_KEY, nextActs);
        syncConductedActLocallyToLrv(saved);
        return saved;
      }

      let saved: IncomingControlAct;
      if (draft.id) {
        saved = await incomingControlApi.updateAct(draft.id, {
          ...draft,
          version: draft.version || 1,
          documentIds: draft.documentIds,
        });
        if (draft.conductImmediately && saved.recordStatus === 'DRAFT') {
          saved = await incomingControlApi.changeActStatus(saved.id, 'VERIFIED', saved.version);
        }
      } else {
        saved = await incomingControlApi.createAct({
          ...draft,
          documentIds: draft.documentIds,
          conductImmediately: draft.conductImmediately,
        });
      }
      await reloadAll();
      void sync?.onTriggerSync();
      return saved;
    },
    [
      acts,
      auth.currentUser?.fullName,
      documents,
      isServerConnected,
      reloadAll,
      sync,
      syncConductedActLocallyToLrv,
    ]
  );

  const changeActStatus = useCallback(
    async (act: IncomingControlAct, targetStatus: RecordStatus, reason?: string) => {
      if (!isServerConnected) {
        const updated: IncomingControlAct = {
          ...act,
          recordStatus: targetStatus,
          version: act.version + 1,
          updatedAt: new Date().toISOString(),
        };
        const nextActs = acts.map((a) => (a.id === act.id ? updated : a));
        setActs(nextActs);
        writeJsonStorage(LS_ACTS_KEY, nextActs);
        syncConductedActLocallyToLrv(updated);
        return updated;
      }
      const updated = await incomingControlApi.changeActStatus(
        act.id,
        targetStatus,
        act.version,
        reason
      );
      await reloadAll();
      void sync?.onTriggerSync();
      return updated;
    },
    [acts, isServerConnected, reloadAll, sync, syncConductedActLocallyToLrv]
  );

  const deleteAct = useCallback(
    async (act: IncomingControlAct) => {
      if (!isServerConnected) {
        const nextActs = acts.filter((a) => a.id !== act.id);
        setActs(nextActs);
        writeJsonStorage(LS_ACTS_KEY, nextActs);
        syncConductedActLocallyToLrv(act, true);
        return;
      }
      await incomingControlApi.deleteAct(act.id);
      await reloadAll();
      void sync?.onTriggerSync();
    },
    [acts, isServerConnected, reloadAll, sync, syncConductedActLocallyToLrv]
  );

  const uploadDocument = useCallback(
    async (params: {
      file: File;
      facilityId: string;
      scope: IncomingControlDocScope;
      docType: IncomingControlDocType;
      docNumber?: string;
      docDate?: string;
      issuer?: string;
      title?: string;
      notes?: string;
      actId?: string;
    }): Promise<IncomingControlDocumentMeta> => {
      if (!isServerConnected) {
        const dataUrl = await fileToDataUrl(params.file);
        const created: IncomingControlDocumentMeta = {
          id: `ic-doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          facilityId: params.facilityId,
          scope: params.scope,
          docType: params.docType,
          docNumber: params.docNumber?.trim() || undefined,
          docDate: params.docDate || undefined,
          issuer: params.issuer?.trim() || undefined,
          title: params.title?.trim() || undefined,
          originalFilename: params.file.name,
          mimeType: params.file.type || 'application/pdf',
          fileSizeBytes: params.file.size,
          sha256Hash: 'local',
          notes: params.notes?.trim() || undefined,
          uploadedByName: auth.currentUser?.fullName || 'Инженер ВК',
          linkedActsCount: params.actId ? 1 : 0,
          createdAt: new Date().toISOString(),
          localDataUrl: dataUrl,
        };
        const nextDocs = [created, ...documents];
        setDocuments(nextDocs);
        writeJsonStorage(LS_DOCS_KEY, nextDocs);
        return created;
      }
      const created = await incomingControlApi.uploadDocument(params);
      setDocuments((prev) => [created, ...prev]);
      return created;
    },
    [auth.currentUser?.fullName, documents, isServerConnected]
  );

  const deleteDocument = useCallback(
    async (docId: string) => {
      if (!isServerConnected) {
        const nextDocs = documents.filter((d) => d.id !== docId);
        setDocuments(nextDocs);
        writeJsonStorage(LS_DOCS_KEY, nextDocs);
        const nextActs = acts.map((a) => ({
          ...a,
          documents: a.documents.filter((d) => d.id !== docId),
        }));
        setActs(nextActs);
        writeJsonStorage(LS_ACTS_KEY, nextActs);
        return;
      }
      await incomingControlApi.deleteDocument(docId);
      await reloadAll();
    },
    [acts, documents, isServerConnected, reloadAll]
  );

  const saveResponsiblePerson = useCallback(
    async (payload: {
      id?: string;
      facilityId: string;
      organization: string;
      position: string;
      fullName: string;
      roleLabel?: string;
    }) => {
      if (!isServerConnected) {
        let nextList: ResponsiblePerson[];
        const nowIso = new Date().toISOString();
        if (payload.id) {
          nextList = responsiblePersons.map((p) =>
            p.id === payload.id
              ? {
                  ...p,
                  organization: payload.organization.trim(),
                  position: payload.position.trim(),
                  fullName: payload.fullName.trim(),
                  roleLabel: (payload.roleLabel || '').trim(),
                  updatedAt: nowIso,
                }
              : p
          );
        } else {
          const created: ResponsiblePerson = {
            id: `ic-resp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            facilityId: payload.facilityId,
            organization: payload.organization.trim(),
            position: payload.position.trim(),
            fullName: payload.fullName.trim(),
            roleLabel: (payload.roleLabel || '').trim(),
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          nextList = [...responsiblePersons, created];
        }
        setResponsiblePersons(nextList);
        writeJsonStorage(LS_RESPONSIBLE_KEY, nextList);
        return;
      }
      if (payload.id) {
        await incomingControlApi.updateResponsiblePerson(payload.id, {
          organization: payload.organization,
          position: payload.position,
          fullName: payload.fullName,
          roleLabel: payload.roleLabel,
        });
      } else {
        await incomingControlApi.createResponsiblePerson({
          facilityId: payload.facilityId,
          organization: payload.organization,
          position: payload.position,
          fullName: payload.fullName,
          roleLabel: payload.roleLabel,
        });
      }
      await reloadAll();
    },
    [isServerConnected, reloadAll, responsiblePersons]
  );

  const deleteResponsiblePerson = useCallback(
    async (id: string) => {
      if (!isServerConnected) {
        const nextList = responsiblePersons.filter((p) => p.id !== id);
        setResponsiblePersons(nextList);
        writeJsonStorage(LS_RESPONSIBLE_KEY, nextList);
        return;
      }
      await incomingControlApi.deleteResponsiblePerson(id);
      await reloadAll();
    },
    [isServerConnected, reloadAll, responsiblePersons]
  );

  return {
    acts,
    documents,
    responsiblePersons,
    headerDefaults,
    loading,
    error,
    isServerConnected,
    reloadAll,
    suggestNextNumber,
    saveHeaderDefaults,
    saveAct,
    changeActStatus,
    deleteAct,
    uploadDocument,
    deleteDocument,
    saveResponsiblePerson,
    deleteResponsiblePerson,
  };
}
