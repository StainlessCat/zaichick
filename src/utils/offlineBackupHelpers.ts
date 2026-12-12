import type {
  IncomingControlAct,
  IncomingControlDocumentMeta,
  IncomingControlHeaderDefaults,
  ResponsiblePerson,
} from '../types/incomingControl';
import type { ExecutiveDocRecord } from '../types/executiveDocs';

export const IC_STORAGE_KEYS = {
  acts: 'zaychick_ic_acts_v1',
  docs: 'zaychick_ic_docs_v1',
  responsiblePersons: 'zaychick_ic_responsible_persons_v2',
  headerDefaults: 'zaychick_ic_header_defaults_v2',
} as const;

export const EXEC_DOCS_STORAGE_KEY = 'zaychick_executive_docs_v1';

export interface OfflineIncomingControlBackup {
  acts: IncomingControlAct[];
  documents: IncomingControlDocumentMeta[];
  responsiblePersons: ResponsiblePerson[];
  headerDefaultsByFacility?: Record<string, IncomingControlHeaderDefaults>;
}

function safeReadJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined' || !window.localStorage) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export function readOfflineBackupExtras(): {
  incomingControl: OfflineIncomingControlBackup;
  executiveDocs: ExecutiveDocRecord[];
} {
  const acts = safeReadJson<IncomingControlAct[]>(IC_STORAGE_KEYS.acts, []);
  const documents = safeReadJson<IncomingControlDocumentMeta[]>(IC_STORAGE_KEYS.docs, []);
  const responsiblePersons = safeReadJson<ResponsiblePerson[]>(
    IC_STORAGE_KEYS.responsiblePersons,
    []
  );
  const headerDefaultsByFacility = safeReadJson<
    Record<string, IncomingControlHeaderDefaults>
  >(IC_STORAGE_KEYS.headerDefaults, {});

  const storedExecMap = safeReadJson<Record<string, ExecutiveDocRecord>>(
    EXEC_DOCS_STORAGE_KEY,
    {}
  );
  const executiveDocs =
    storedExecMap && typeof storedExecMap === 'object' && !Array.isArray(storedExecMap)
      ? Object.values(storedExecMap)
      : [];

  return {
    incomingControl: {
      acts: Array.isArray(acts) ? acts : [],
      documents: Array.isArray(documents) ? documents : [],
      responsiblePersons: Array.isArray(responsiblePersons) ? responsiblePersons : [],
      headerDefaultsByFacility:
        headerDefaultsByFacility && typeof headerDefaultsByFacility === 'object'
          ? headerDefaultsByFacility
          : {},
    },
    executiveDocs,
  };
}

export function writeOfflineBackupExtras(data: {
  incomingControl?: Partial<OfflineIncomingControlBackup>;
  executiveDocs?: unknown[];
}): void {
  if (data.incomingControl && typeof data.incomingControl === 'object') {
    const ic = data.incomingControl;
    if (Array.isArray(ic.acts)) {
      safeWriteJson(IC_STORAGE_KEYS.acts, ic.acts);
    }
    if (Array.isArray(ic.documents)) {
      safeWriteJson(IC_STORAGE_KEYS.docs, ic.documents);
    }
    if (Array.isArray(ic.responsiblePersons)) {
      safeWriteJson(IC_STORAGE_KEYS.responsiblePersons, ic.responsiblePersons);
    }
    if (
      ic.headerDefaultsByFacility &&
      typeof ic.headerDefaultsByFacility === 'object'
    ) {
      safeWriteJson(IC_STORAGE_KEYS.headerDefaults, ic.headerDefaultsByFacility);
    }
  }

  if (Array.isArray(data.executiveDocs)) {
    const execMap: Record<string, ExecutiveDocRecord> = {};
    for (const item of data.executiveDocs) {
      if (
        item &&
        typeof item === 'object' &&
        'lineId' in item &&
        typeof (item as ExecutiveDocRecord).lineId === 'string'
      ) {
        const rec = item as ExecutiveDocRecord;
        execMap[rec.lineId] = rec;
      }
    }
    safeWriteJson(EXEC_DOCS_STORAGE_KEY, execMap);
  }
}

export function resolveSelectedObjectAfterRestore(
  currentSelectedObject: string,
  restoredData: {
    facilities?: Array<{ name?: string }>;
    projectLineList?: Array<{ objectName?: string }>;
    joints?: Array<{ objectName?: string }>;
  }
): string {
  const names = new Set<string>();
  for (const f of restoredData.facilities || []) {
    if (f?.name?.trim()) names.add(f.name.trim());
  }
  for (const l of restoredData.projectLineList || []) {
    if (l?.objectName?.trim()) names.add(l.objectName.trim());
  }
  for (const j of restoredData.joints || []) {
    if (j?.objectName?.trim()) names.add(j.objectName.trim());
  }
  if (names.size === 0) return 'ALL';
  if (currentSelectedObject === 'ALL') return 'ALL';
  if (names.has(currentSelectedObject)) return currentSelectedObject;
  return Array.from(names)[0] || 'ALL';
}
