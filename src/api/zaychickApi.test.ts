import { describe, expect, it } from 'vitest';
import { authApi, exportsApi, weatherApi, zaychickApi } from './index';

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
});
