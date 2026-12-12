import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  EXEC_DOCS_STORAGE_KEY,
  IC_STORAGE_KEYS,
  readOfflineBackupExtras,
  resolveSelectedObjectAfterRestore,
  writeOfflineBackupExtras,
} from './offlineBackupHelpers';

function createMockLocalStorage() {
  const store = new Map<string, string>();
  return {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
    removeItem(key: string) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
}

describe('offlineBackupHelpers', () => {
  const prevWindow = globalThis.window;

  beforeEach(() => {
    const mockStorage = createMockLocalStorage();
    (globalThis as unknown as { window: { localStorage: ReturnType<typeof createMockLocalStorage> } }).window = {
      localStorage: mockStorage,
    };
  });

  afterEach(() => {
    if (prevWindow === undefined) {
      delete (globalThis as unknown as { window?: unknown }).window;
    } else {
      globalThis.window = prevWindow;
    }
  });

  it('writes and reads Incoming Control and Executive Docs sections in offline localStorage', () => {
    const payloadData = {
      incomingControl: {
        acts: [
          {
            id: 'act-1',
            facilityId: 'fac-1',
            objectName: 'УКПГ-1С',
            actNumber: '12',
            actDate: '2026-06-01',
            formType: 'FORM_2_1' as const,
            inspectionType: 'Сплошной' as const,
            supportingDocs: [],
            commissionMembers: [],
            recordStatus: 'VERIFIED' as const,
            version: 1,
            items: [],
            documents: [],
          },
        ],
        documents: [
          {
            id: 'doc-1',
            facilityId: 'fac-1',
            scope: 'ACT_LOCAL' as const,
            docType: 'FACTORY_CERT' as const,
            originalFilename: 'cert-1.pdf',
            mimeType: 'application/pdf',
            fileSizeBytes: 1024,
            sha256Hash: 'abc123',
            linkedActsCount: 1,
            localDataUrl: 'data:application/pdf;base64,JVBERi0xLjQK',
          },
        ],
        responsiblePersons: [
          {
            id: 'rp-1',
            facilityId: 'fac-1',
            organization: 'ООО СГМ',
            position: 'Инженер СК',
            fullName: 'Иванов И.И.',
            roleLabel: 'Представитель СК',
          },
        ],
        headerDefaultsByFacility: {
          'fac-1': {
            orgMinistry: 'ПАО Газпром',
            orgTrust: 'Трест-1',
            orgSmu: 'СМУ-2',
            orgSite: 'Участок-3',
            constructionProject: 'Харасавэй',
            constructionObject: 'УКПГ-1С',
            pipelineBinding: 'ТТ',
          },
        },
      },
      executiveDocs: [
        {
          lineId: 'line-1',
          priority: 1,
          idStatus: 'SIGNED',
          workProducer: 'Петров П.П.',
          ptoEngineer: 'Сидоров С.С.',
          preStageStatus: 'SIGNED',
          physicsStatus: 'ACCEPTED',
          geodesyStatus: 'SIGNED',
          noteText: 'Готово',
          noteUpdatedAt: '2026-06-01T10:00:00Z',
          version: 2,
          updatedAt: '2026-06-01T10:00:00Z',
        },
      ],
    };

    writeOfflineBackupExtras(payloadData);
    const readBack = readOfflineBackupExtras();

    expect(readBack.incomingControl.acts).toHaveLength(1);
    expect(readBack.incomingControl.acts[0].actNumber).toBe('12');
    expect(readBack.incomingControl.documents).toHaveLength(1);
    expect(readBack.incomingControl.documents[0].localDataUrl).toContain('base64');
    expect(readBack.incomingControl.responsiblePersons).toHaveLength(1);
    expect(readBack.incomingControl.headerDefaultsByFacility?.['fac-1']?.orgSmu).toBe('СМУ-2');
    expect(readBack.executiveDocs).toHaveLength(1);
    expect(readBack.executiveDocs[0].lineId).toBe('line-1');

    // Verify exact storage keys expected by useIncomingControlState & useExecutiveDocsState
    expect(JSON.parse(window.localStorage.getItem(IC_STORAGE_KEYS.acts)!)).toHaveLength(1);
    expect(JSON.parse(window.localStorage.getItem(EXEC_DOCS_STORAGE_KEY)!)['line-1'].idStatus).toBe(
      'SIGNED'
    );
  });

  it('switches selected facility after cross-server restore when previous facility is absent', () => {
    const next = resolveSelectedObjectAfterRestore('Старый Объект Сервера А', {
      facilities: [{ name: 'Новый Объект Сервера Б' }],
      projectLineList: [{ objectName: 'Новый Объект Сервера Б' }],
      joints: [],
    });
    expect(next).toBe('Новый Объект Сервера Б');

    expect(
      resolveSelectedObjectAfterRestore('ALL', {
        facilities: [{ name: 'Новый Объект Сервера Б' }],
      })
    ).toBe('ALL');

    expect(
      resolveSelectedObjectAfterRestore('УКПГ-1С', {
        facilities: [{ name: 'УКПГ-1С' }, { name: 'Другой' }],
      })
    ).toBe('УКПГ-1С');
  });
});
