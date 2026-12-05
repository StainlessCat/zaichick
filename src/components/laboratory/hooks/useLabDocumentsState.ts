import { useCallback, useEffect, useState } from 'react';
import { laboratoryApi } from '../../../api/laboratoryApi';
import type {
  LabDocLinkRole,
  LabDocumentMeta,
  LabDocumentScope,
  LabDocumentType,
} from '../../../types/laboratory';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DOCS_STORAGE_KEY = 'zaychick_lab_docs_v1';

function readDocsStorage(): LabDocumentMeta[] {
  try {
    const raw = window.localStorage.getItem(DOCS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeDocsStorage(docs: LabDocumentMeta[]): void {
  try {
    window.localStorage.setItem(DOCS_STORAGE_KEY, JSON.stringify(docs));
  } catch {
    // ignore quota errors
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
    reader.readAsDataURL(file);
  });
}

export interface UploadLabDocParams {
  file: File;
  facilityId: string;
  scope?: LabDocumentScope;
  docType: LabDocumentType;
  docNumber?: string;
  docDate?: string;
  method?: string;
  jointMarking?: string;
  rdCode?: string;
  issuer?: string;
  title?: string;
  notes?: string;
  conclusionId?: string;
  linkRole?: LabDocLinkRole;
}

export function useLabDocumentsState(params: {
  facilityId: string;
  isAuthenticated: boolean;
}) {
  const { facilityId, isAuthenticated } = params;
  const [documents, setDocuments] = useState<LabDocumentMeta[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(false);

  const canUseServer = isAuthenticated && UUID_RE.test(facilityId);

  const reloadDocuments = useCallback(async () => {
    if (!facilityId) return;
    if (!canUseServer) {
      const local = readDocsStorage().filter((d) => !d.facilityId || d.facilityId === facilityId);
      setDocuments(local);
      return;
    }
    setLoadingDocs(true);
    try {
      const list = await laboratoryApi.listDocuments({ facilityId });
      setDocuments(list);
    } catch {
      // ignore transient error
    } finally {
      setLoadingDocs(false);
    }
  }, [canUseServer, facilityId]);

  useEffect(() => {
    void reloadDocuments();
  }, [reloadDocuments]);

  const uploadDocument = useCallback(
    async (input: UploadLabDocParams): Promise<LabDocumentMeta> => {
      if (canUseServer) {
        const uploaded = await laboratoryApi.uploadDocument({
          ...input,
          conclusionId:
            input.conclusionId && UUID_RE.test(input.conclusionId)
              ? input.conclusionId
              : undefined,
        });
        setDocuments((prev) => [uploaded, ...prev.filter((d) => d.id !== uploaded.id)]);
        return uploaded;
      }

      const dataUrl = await readFileAsDataUrl(input.file);
      const docId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `lab-doc-${Date.now()}`;
      const localMeta: LabDocumentMeta = {
        id: docId,
        facilityId: input.facilityId,
        scope: input.scope || 'LIBRARY',
        docType: input.docType,
        docNumber: input.docNumber || null,
        docDate: input.docDate || null,
        method: (input.method as LabDocumentMeta['method']) || null,
        jointMarking: input.jointMarking || null,
        rdCode: input.rdCode || null,
        issuer: input.issuer || null,
        title: input.title || input.file.name,
        originalFilename: input.file.name,
        mimeType: input.file.type || 'application/octet-stream',
        fileSizeBytes: input.file.size,
        sha256Hash: 'local-demo',
        notes: input.notes || null,
        linkedConclusionsCount: input.conclusionId ? 1 : 0,
        createdAt: new Date().toISOString(),
        localDataUrl: dataUrl,
      };
      const all = readDocsStorage();
      const next = [localMeta, ...all];
      writeDocsStorage(next);
      setDocuments(next.filter((d) => !d.facilityId || d.facilityId === facilityId));
      return localMeta;
    },
    [canUseServer, facilityId]
  );

  const deleteDocument = useCallback(
    async (docId: string): Promise<void> => {
      if (canUseServer && UUID_RE.test(docId)) {
        await laboratoryApi.deleteDocument(docId);
      }
      const all = readDocsStorage();
      const next = all.filter((d) => d.id !== docId);
      writeDocsStorage(next);
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
    },
    [canUseServer]
  );

  return {
    documents,
    loadingDocs,
    reloadDocuments,
    uploadDocument,
    deleteDocument,
  };
}
