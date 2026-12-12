import { describe, expect, it } from 'vitest';
import { authApi, exportsApi, weatherApi, zaychickApi } from './index';
import {
  mapResponsibleForemanDto,
  mapResponsibleForemanToPayload,
} from './mappers/catalogMappers';

describe('zaychickApi modular composition', () => {
  it('exposes every authApi method on zaychickApi', () => {
    for (const key of Object.keys(authApi) as Array<keyof typeof authApi>) {
      expect(typeof zaychickApi[key]).toBe('function');
      expect(zaychickApi[key]).toBe(authApi[key]);
    }
  });

  it('exposes every exportsApi method on zaychickApi', () => {
    for (const key of Object.keys(exportsApi) as Array<keyof typeof exportsApi>) {
      expect(typeof zaychickApi[key]).toBe('function');
      expect(zaychickApi[key]).toBe(exportsApi[key]);
    }
  });

  it('exposes every weatherApi method on zaychickApi', () => {
    for (const key of Object.keys(weatherApi) as Array<keyof typeof weatherApi>) {
      expect(typeof zaychickApi[key]).toBe('function');
      expect(zaychickApi[key]).toBe(weatherApi[key]);
    }
  });

  it('retains core CRUD methods directly on zaychickApi', () => {
    const coreMethods = [
      'listFacilities',
      'createFacility',
      'updateFacility',
      'deleteFacility',
      'listLines',
      'batchImportLines',
      'listJoints',
      'listJointsPage',
      'createJoint',
      'updateJoint',
      'listLrv',
      'listWelders',
      'listTechCards',
      'listMaterials',
      'listLabRequests',
      'listTestCircuits',
      'listAuditLogs',
      'listAuditLogsPage',
    ] as const;

    for (const method of coreMethods) {
      expect(typeof zaychickApi[method]).toBe('function');
    }
  });

  it('maps ResponsibleForeman ITR fields (position, naksExpiryDate, opoGroups) roundtrip', () => {
    const mapped = mapResponsibleForemanDto({
      id: 'f-1',
      version: 2,
      full_name: 'Петров Пётр Петрович',
      position: 'Производитель работ',
      naks_level: 'II уровень НАКС',
      cert_number: 'АЦСТ-001',
      cert_date: '2024-05-10',
      naks_expiry_date: '2027-05-10',
      opo_groups: [
        { group: 'НГДО', points: ['1', '3'] },
        { group: 'ОХНВП', points: ['16'] },
      ],
      record_status: 'DRAFT',
    });

    expect(mapped.position).toBe('Производитель работ');
    expect(mapped.naksExpiryDate).toBe('2027-05-10');
    expect(mapped.opoGroups).toEqual([
      { group: 'НГДО', points: ['1', '3'] },
      { group: 'ОХНВП', points: ['16'] },
    ]);

    const payload = mapResponsibleForemanToPayload(mapped, true);
    expect(payload).toMatchObject({
      version: 2,
      full_name: 'Петров Пётр Петрович',
      position: 'Производитель работ',
      naks_level: 'II уровень НАКС',
      cert_number: 'АЦСТ-001',
      cert_date: '2024-05-10',
      naks_expiry_date: '2027-05-10',
      opo_groups: [
        { group: 'НГДО', points: ['1', '3'] },
        { group: 'ОХНВП', points: ['16'] },
      ],
    });
  });
});
