import { describe, expect, it } from 'vitest';
import { getPinnedSectionsForDepartment } from '../components/layout/headerNavConfig';
import {
  buildCommandPaletteItems,
  type CommandPaletteSearchContext,
} from './commandPaletteSearch';
import type { LRVItem, ProjectLineItem, WelderProfile, WeldJoint } from '../types/welding';

const SAMPLE_JOINT = {
  id: 'j-1',
  jointNumber: '651',
  lineNumber: '101-ТХ-01',
  rdCode: '01-10-ТХ',
  objectName: 'КС Тест',
  welderStamp: 'А123',
  diameterMm: 219,
  wallThickness: 8,
  vikResult: 'Годен',
  ndtResult: 'Годен',
} as WeldJoint;

const OTHER_OBJECT_JOINT = {
  id: 'j-2',
  jointNumber: '010',
  lineNumber: '202-ГС-05',
  rdCode: '02-20-ГС',
  objectName: 'КС Другой',
  welderStamp: 'Б999',
  diameterMm: 530,
  wallThickness: 12,
} as WeldJoint;

const SAMPLE_LINE = {
  id: 'l-1',
  lineNumber: '101-ТХ-01',
  lineName: 'Линия 101',
  rdCode: '01-10-ТХ',
  objectName: 'КС Тест',
  testContour: 'К-01',
  product: 'Природный газ',
} as unknown as ProjectLineItem;

const SAMPLE_WELDER = {
  id: 'w-1',
  stamp: 'А123',
  fullName: 'Иванов Иван Иванович',
  certNumber: 'НАКС-001',
  allowedMethods: ['РД'],
} as unknown as WelderProfile;

const SAMPLE_LRV = {
  id: 'lrv-1',
  lrvCode: 'ЛРВ-042',
  shortName: 'Отвод 90° 219х8',
  rdCode: '01-10-ТХ',
  material: '09Г2С',
  diameterMm: 219,
  wallThickness: 8,
} as LRVItem;

function makeContext(
  overrides: Partial<CommandPaletteSearchContext> = {}
): CommandPaletteSearchContext {
  return {
    department: 'PTO',
    canAccessIncomingControl: false,
    canViewAuditLogs: false,
    canCreateJoint: true,
    selectedObjectName: 'КС Тест',
    joints: [SAMPLE_JOINT, OTHER_OBJECT_JOINT],
    projectLineList: [SAMPLE_LINE],
    welders: [SAMPLE_WELDER],
    lrvCatalog: [SAMPLE_LRV],
    ...overrides,
  };
}

describe('Phase 2: Role-Aware Quick Pinning & Command Palette', () => {
  it('returns tailored pinned sections for each department', () => {
    expect(
      getPinnedSectionsForDepartment('PTO', { canAccessIncomingControl: false }).map((s) => s.id)
    ).toEqual(['registry', 'project_linelist', 'journals', 'executive_docs']);

    expect(
      getPinnedSectionsForDepartment('PIL', { canAccessIncomingControl: false }).map((s) => s.id)
    ).toEqual(['laboratory', 'registry', 'journals', 'readiness']);

    expect(
      getPinnedSectionsForDepartment('VK', {
        canAccessIncomingControl: true,
        canAccessSvok: true,
      }).map((s) => s.id)
    ).toEqual(['incoming_control', 'lrv_catalog', 'svok', 'registry']);

    expect(
      getPinnedSectionsForDepartment('OGS', { canAccessIncomingControl: false }).map((s) => s.id)
    ).toEqual(['welding_tech', 'registry', 'readiness']);

    expect(
      getPinnedSectionsForDepartment('SK', { canAccessIncomingControl: false }).map((s) => s.id)
    ).toEqual(['registry', 'testing_circuits', 'executive_docs', 'readiness']);
  });

  it('respects RBAC restrictions when building default command palette items', () => {
    const items = buildCommandPaletteItems('', makeContext());
    const sectionIds = items
      .filter((i) => i.action.type === 'section')
      .map((i) => (i.action.type === 'section' ? i.action.section : ''));

    expect(sectionIds).not.toContain('incoming_control');
    expect(sectionIds).not.toContain('audit_log');
    expect(items.some((i) => i.action.type === 'create_joint')).toBe(true);
    expect(items.some((i) => i.badge === 'Закреплено')).toBe(true);
  });

  it('finds joints, lines, welders, and LRV items scoped to the selected object', () => {
    const jointResults = buildCommandPaletteItems('651', makeContext());
    expect(jointResults.some((i) => i.action.type === 'joint' && i.action.joint.id === 'j-1')).toBe(
      true
    );

    // Joint from another object should not appear when selectedObjectName is scoped
    const otherObjectResults = buildCommandPaletteItems('010', makeContext());
    expect(
      otherObjectResults.some((i) => i.action.type === 'joint' && i.action.joint.id === 'j-2')
    ).toBe(false);

    const welderResults = buildCommandPaletteItems('А123', makeContext());
    expect(welderResults.some((i) => i.action.type === 'welder')).toBe(true);

    const lrvResults = buildCommandPaletteItems('ЛРВ-042', makeContext());
    expect(lrvResults.some((i) => i.action.type === 'lrv')).toBe(true);

    const lineResults = buildCommandPaletteItems('101-ТХ', makeContext());
    expect(lineResults.some((i) => i.action.type === 'line')).toBe(true);
  });
});
