import { useCallback, useEffect, useState } from 'react';
import { laboratoryApi, type SaveLabConclusionInput } from '../../../api/laboratoryApi';
import type { LabDetailedConclusion, LabDocLinkRole, LabDocumentMeta } from '../../../types/laboratory';
import type { LabConclusionMethodKey, NdtLabControlStage, WeldJoint } from '../../../types/welding';
import { buildMultiMethodLabConclusionPatch } from '../../../utils/laboratoryLogic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CONCLUSIONS_STORAGE_KEY = 'zaychick_lab_conclusions_v1';

function readStorage(): LabDetailedConclusion[] {
  try {
    const raw = window.localStorage.getItem(CONCLUSIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeStorage(items: LabDetailedConclusion[]): void {
  try {
    window.localStorage.setItem(CONCLUSIONS_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

export function stageTagToLabStage(stage: 'primary' | 'repair' | 'duplicate'): NdtLabControlStage {
  if (stage === 'repair') return 'Повторный НК после ремонта';
  if (stage === 'duplicate') return 'Дублирующий контроль';
  return 'Первичный ВИК и НК';
}

export function useLabConclusionsState(params: {
  facilityId: string;
  isAuthenticated: boolean;
  joints: WeldJoint[];
  onSaveLabConclusions: (
    jointUpdates: { jointId: string; patch: Partial<WeldJoint> }[],
    actionSummary: string,
    relatedRequestId?: string
  ) => Promise<boolean> | boolean | void;
}) {
  const { facilityId, isAuthenticated, joints, onSaveLabConclusions } = params;
  const [conclusions, setConclusions] = useState<LabDetailedConclusion[]>([]);
  const [loadingConclusions, setLoadingConclusions] = useState(false);

  const canUseServer = isAuthenticated && UUID_RE.test(facilityId);

  const reloadConclusions = useCallback(async () => {
    if (!facilityId) return;
    if (!canUseServer) {
      setConclusions(readStorage().filter((c) => !c.facilityId || c.facilityId === facilityId));
      return;
    }
    setLoadingConclusions(true);
    try {
      const list = await laboratoryApi.listConclusions({ facilityId });
      setConclusions(list);
    } catch {
      // ignore transient error
    } finally {
      setLoadingConclusions(false);
    }
  }, [canUseServer, facilityId]);

  useEffect(() => {
    void reloadConclusions();
  }, [reloadConclusions]);

  const saveConclusion = useCallback(
    async (
      input: SaveLabConclusionInput,
      attachedDocsMeta: LabDocumentMeta[] = []
    ): Promise<LabDetailedConclusion> => {
      const joint = joints.find((j) => j.id === input.jointId);
      const reqId = input.requestId && UUID_RE.test(input.requestId) ? input.requestId : null;

      let saved: LabDetailedConclusion;
      if (canUseServer && UUID_RE.test(input.jointId)) {
        saved = await laboratoryApi.saveConclusion({
          ...input,
          requestId: reqId,
          otkCardId: input.otkCardId && UUID_RE.test(input.otkCardId) ? input.otkCardId : null,
          conductedById:
            input.conductedById && UUID_RE.test(input.conductedById) ? input.conductedById : null,
          issuedById: input.issuedById && UUID_RE.test(input.issuedById) ? input.issuedById : null,
          attachedDocs: (input.attachedDocs || []).filter((d) => UUID_RE.test(d.documentId)),
        });
      } else {
        const all = readStorage();
        const existing = all.find(
          (c) =>
            c.jointId === input.jointId &&
            c.method === input.method &&
            c.stage === input.stage &&
            c.repairSeq === (input.repairSeq ?? 0)
        );
        const nowIso = new Date().toISOString();
        const links = (input.attachedDocs || []).map((l, idx) => ({
          id: `link-${idx}`,
          documentId: l.documentId,
          role: l.role,
          sortOrder: idx,
          document: attachedDocsMeta.find((d) => d.id === l.documentId) || null,
        }));
        saved = {
          id:
            existing?.id ||
            (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
              ? crypto.randomUUID()
              : `conc-${Date.now()}`),
          facilityId: input.facilityId,
          jointId: input.jointId,
          requestId: reqId,
          method: input.method,
          stage: input.stage,
          repairSeq: input.repairSeq ?? 0,
          reportNumber: input.reportNumber.trim(),
          reportDate: input.reportDate,
          result: input.result,
          isDno: Boolean(input.isDno),
          qualityLevel: input.qualityLevel || 'А',
          controlVolumePct: input.controlVolumePct ?? 100,
          otkCardId: input.otkCardId || null,
          otkCode: input.otkCode || null,
          priorVikNumber: input.priorVikNumber || null,
          priorVikDate: input.priorVikDate || null,
          conductedById: input.conductedById || null,
          conductedByName: input.conductedByName,
          conductedByLevel: input.conductedByLevel || '',
          conductedByCert: input.conductedByCert || '',
          issuedById: input.issuedById || null,
          issuedByName: input.issuedByName,
          issuedByLevel: input.issuedByLevel || '',
          issuedByCert: input.issuedByCert || '',
          equipmentSnapshot: input.equipmentSnapshot || {},
          methodParams: input.methodParams || {},
          defects: input.defects || [],
          sketchData: input.sketchData || {
            zeroMarkMode: '12h',
            flowDirection: 'right',
            perimeterMm: 500,
            markers: [],
            photoDocIds: [],
          },
          notes: input.notes || null,
          recordStatus: 'DRAFT',
          version: (existing?.version ?? 0) + 1,
          createdAt: existing?.createdAt || nowIso,
          updatedAt: nowIso,
          documents: attachedDocsMeta,
          docLinks: links,
        };
        const nextAll = existing
          ? all.map((c) => (c.id === existing.id ? saved : c))
          : [saved, ...all];
        writeStorage(nextAll);
      }

      setConclusions((prev) => {
        const idx = prev.findIndex((c) => c.id === saved.id);
        return idx >= 0 ? prev.map((c) => (c.id === saved.id ? saved : c)) : [saved, ...prev];
      });

      // Синхронизируем итог с карточкой WeldJoint и заявкой
      if (joint) {
        const built = buildMultiMethodLabConclusionPatch(
          joint,
          stageTagToLabStage(saved.stage),
          {
            [saved.method]: {
              reportNumber: saved.reportNumber,
              date: saved.reportDate,
              result: saved.result,
              inspector: saved.issuedByName || saved.conductedByName,
            },
          }
        );
        if (built.ok) {
          await Promise.resolve(
            onSaveLabConclusions(
              [{ jointId: joint.id, patch: built.patch }],
              `Оформлено заключение ${saved.method} № ${saved.reportNumber} по стыку № ${joint.jointNumber}`,
              saved.requestId || undefined
            )
          );
        }
      }

      return saved;
    },
    [canUseServer, joints, onSaveLabConclusions]
  );

  const findConclusionForJointMethod = useCallback(
    (
      jointId: string,
      method: LabConclusionMethodKey,
      stage: 'primary' | 'repair' | 'duplicate' = 'primary'
    ): LabDetailedConclusion | undefined => {
      return conclusions.find(
        (c) => c.jointId === jointId && c.method === method && c.stage === stage
      );
    },
    [conclusions]
  );

  const attachDocument = useCallback(
    async (
      conclusionId: string,
      doc: LabDocumentMeta,
      role: LabDocLinkRole = 'SIGNED_SCAN'
    ): Promise<void> => {
      if (canUseServer && UUID_RE.test(conclusionId) && UUID_RE.test(doc.id)) {
        await laboratoryApi.attachDocumentToConclusion(conclusionId, doc.id, role);
      }
      setConclusions((prev) =>
        prev.map((c) => {
          if (c.id !== conclusionId) return c;
          const nextDocs = c.documents.some((d) => d.id === doc.id)
            ? c.documents
            : [...c.documents, doc];
          const nextLinks = c.docLinks.some((l) => l.documentId === doc.id)
            ? c.docLinks
            : [
                ...c.docLinks,
                { id: `link-${doc.id}`, documentId: doc.id, role, sortOrder: c.docLinks.length, document: doc },
              ];
          return { ...c, documents: nextDocs, docLinks: nextLinks };
        })
      );
    },
    [canUseServer]
  );

  return {
    conclusions,
    loadingConclusions,
    reloadConclusions,
    saveConclusion,
    findConclusionForJointMethod,
    attachDocument,
  };
}
