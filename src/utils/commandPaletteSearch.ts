import type {
  AppSection,
  DepartmentCode,
  LRVItem,
  ProjectLineItem,
  WelderProfile,
  WeldJoint,
} from '../types/welding';
import {
  ALL_NAV_SECTIONS,
  getPinnedSectionsForDepartment,
} from '../components/layout/headerNavConfig';

export type CommandPaletteGroup =
  | 'actions'
  | 'sections'
  | 'joints'
  | 'lines'
  | 'welders'
  | 'lrv';

export interface CommandPaletteItem {
  id: string;
  group: CommandPaletteGroup;
  title: string;
  subtitle?: string;
  badge?: string;
  action:
    | { type: 'section'; section: AppSection }
    | { type: 'joint'; joint: WeldJoint }
    | { type: 'line'; line: ProjectLineItem }
    | { type: 'welder'; welder: WelderProfile }
    | { type: 'lrv'; lrv: LRVItem }
    | { type: 'create_joint' }
    | { type: 'open_settings' }
    | { type: 'open_facility_location' };
}

export interface CommandPaletteSearchContext {
  department: DepartmentCode;
  canAccessIncomingControl: boolean;
  canViewAuditLogs: boolean;
  canCreateJoint: boolean;
  selectedObjectName: string;
  joints: WeldJoint[];
  projectLineList: ProjectLineItem[];
  welders: WelderProfile[];
  lrvCatalog: LRVItem[];
}

export const COMMAND_PALETTE_GROUP_LABELS: Record<CommandPaletteGroup, string> = {
  actions: 'Быстрые действия',
  sections: 'Разделы системы',
  joints: 'Сварные стыки',
  lines: 'Технологические линии',
  welders: 'Сварщики',
  lrv: 'База материалов ЛРВ',
};

function matchesTokens(haystack: string, tokens: string[]): boolean {
  const normalized = haystack.toLowerCase();
  return tokens.every((tok) => normalized.includes(tok));
}

export function buildCommandPaletteItems(
  rawQuery: string,
  ctx: CommandPaletteSearchContext
): CommandPaletteItem[] {
  const trimmed = rawQuery.trim().toLowerCase();
  const tokens = trimmed ? trimmed.split(/\s+/).filter(Boolean) : [];
  const results: CommandPaletteItem[] = [];

  // 1. Quick Actions
  const quickActions: Array<{ item: CommandPaletteItem; keywords: string }> = [];
  if (ctx.canCreateJoint) {
    quickActions.push({
      item: {
        id: 'act-create-joint',
        group: 'actions',
        title: 'Создать новый стык',
        subtitle: 'Открыть паспорт нового сварного соединения',
        badge: 'Действие',
        action: { type: 'create_joint' },
      },
      keywords: 'создать новый стык добавить паспорт сварка',
    });
  }
  if (ctx.selectedObjectName && ctx.selectedObjectName !== 'ALL') {
    quickActions.push({
      item: {
        id: 'act-facility-location',
        group: 'actions',
        title: 'Паспорт и метеостанция объекта',
        subtitle: ctx.selectedObjectName,
        badge: 'Объект',
        action: { type: 'open_facility_location' },
      },
      keywords: `паспорт объект метеостанция погода адрес ${ctx.selectedObjectName}`,
    });
  }
  quickActions.push({
    item: {
      id: 'act-settings',
      group: 'actions',
      title: 'Настройки интерфейса',
      subtitle: 'Цветовая схема, шрифт и отображение',
      badge: 'Система',
      action: { type: 'open_settings' },
    },
    keywords: 'настройки тема шрифт цвет интерфейс',
  });

  for (const qa of quickActions) {
    if (tokens.length === 0 || matchesTokens(`${qa.item.title} ${qa.keywords}`, tokens)) {
      results.push(qa.item);
    }
  }

  // 2. Sections (pinned first when query is empty)
  const accessibleSections = ALL_NAV_SECTIONS.filter((sec) => {
    if (sec.id === 'incoming_control' && !ctx.canAccessIncomingControl) return false;
    if (sec.id === 'audit_log' && !ctx.canViewAuditLogs) return false;
    return true;
  });

  if (tokens.length === 0) {
    const pinned = getPinnedSectionsForDepartment(ctx.department, {
      canAccessIncomingControl: ctx.canAccessIncomingControl,
    });
    const pinnedIds = new Set(pinned.map((p) => p.id));
    for (const sec of pinned) {
      results.push({
        id: `sec-${sec.id}`,
        group: 'sections',
        title: sec.label,
        subtitle: sec.title,
        badge: 'Закреплено',
        action: { type: 'section', section: sec.id },
      });
    }
    for (const sec of accessibleSections) {
      if (pinnedIds.has(sec.id)) continue;
      results.push({
        id: `sec-${sec.id}`,
        group: 'sections',
        title: sec.label,
        subtitle: sec.title,
        action: { type: 'section', section: sec.id },
      });
    }
    return results;
  }

  for (const sec of accessibleSections) {
    if (matchesTokens(`${sec.label} ${sec.shortLabel || ''} ${sec.title} ${sec.id}`, tokens)) {
      results.push({
        id: `sec-${sec.id}`,
        group: 'sections',
        title: sec.label,
        subtitle: sec.title,
        action: { type: 'section', section: sec.id },
      });
    }
  }

  // 3. Joints (up to 8 matches, prefer current object)
  const scopedJoints =
    ctx.selectedObjectName && ctx.selectedObjectName !== 'ALL'
      ? ctx.joints.filter((j) => j.objectName === ctx.selectedObjectName)
      : ctx.joints;

  let jointCount = 0;
  for (const joint of scopedJoints) {
    if (jointCount >= 8) break;
    const hay = `${joint.jointNumber} ${joint.lineNumber || ''} ${joint.rdCode || ''} ${joint.welderStamp || ''} ${joint.objectName || ''} ${joint.contour || ''}`;
    if (matchesTokens(hay, tokens)) {
      results.push({
        id: `joint-${joint.id}`,
        group: 'joints',
        title: `Стык № ${joint.jointNumber}`,
        subtitle: [
          joint.lineNumber ? `Линия ${joint.lineNumber}` : null,
          joint.rdCode ? `РД ${joint.rdCode}` : null,
          joint.diameterMm ? `Ø${joint.diameterMm}×${joint.wallThickness}` : null,
          joint.welderStamp ? `Клеймо ${joint.welderStamp}` : null,
        ]
          .filter(Boolean)
          .join(' · '),
        badge: joint.ndtResult || joint.vikResult || undefined,
        action: { type: 'joint', joint },
      });
      jointCount++;
    }
  }

  // 4. Lines (up to 6 matches)
  const scopedLines =
    ctx.selectedObjectName && ctx.selectedObjectName !== 'ALL'
      ? ctx.projectLineList.filter((l) => l.objectName === ctx.selectedObjectName)
      : ctx.projectLineList;

  let lineCount = 0;
  for (const line of scopedLines) {
    if (lineCount >= 6) break;
    const hay = `${line.lineNumber} ${line.lineName || ''} ${line.rdCode || ''} ${line.testContour || ''} ${line.objectName || ''} ${line.product || ''}`;
    if (matchesTokens(hay, tokens)) {
      results.push({
        id: `line-${line.id}`,
        group: 'lines',
        title: `Линия ${line.lineNumber}`,
        subtitle: [
          line.rdCode ? `РД ${line.rdCode}` : null,
          line.testContour ? `Контур ${line.testContour}` : null,
          line.product || null,
        ]
          .filter(Boolean)
          .join(' · '),
        action: { type: 'line', line },
      });
      lineCount++;
    }
  }

  // 5. Welders (up to 6 matches)
  let welderCount = 0;
  for (const welder of ctx.welders) {
    if (welderCount >= 6) break;
    const hay = `${welder.stamp} ${welder.fullName} ${welder.certNumber || ''}`;
    if (matchesTokens(hay, tokens)) {
      results.push({
        id: `welder-${welder.id}`,
        group: 'welders',
        title: `${welder.stamp} — ${welder.fullName}`,
        subtitle: welder.certNumber ? `НАКС ${welder.certNumber}` : undefined,
        badge: welder.allowedMethods?.[0],
        action: { type: 'welder', welder },
      });
      welderCount++;
    }
  }

  // 6. LRV Catalog (up to 6 matches)
  let lrvCount = 0;
  for (const lrv of ctx.lrvCatalog) {
    if (lrvCount >= 6) break;
    const hay = `${lrv.lrvCode} ${lrv.shortName} ${lrv.rdCode || ''} ${lrv.material || ''}`;
    if (matchesTokens(hay, tokens)) {
      results.push({
        id: `lrv-${lrv.id}`,
        group: 'lrv',
        title: `${lrv.lrvCode} — ${lrv.shortName}`,
        subtitle: [
          lrv.material ? `ст. ${lrv.material}` : null,
          lrv.diameterMm ? `Ø${lrv.diameterMm}×${lrv.wallThickness}` : null,
          lrv.rdCode ? `РД ${lrv.rdCode}` : null,
        ]
          .filter(Boolean)
          .join(' · '),
        action: { type: 'lrv', lrv },
      });
      lrvCount++;
    }
  }

  return results;
}
