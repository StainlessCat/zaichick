import type { AppSection, DepartmentCode } from '../../types/welding';

export interface NavSectionItem {
  id: AppSection;
  label: string;
  shortLabel?: string;
  title: string;
}

export interface IndustrialNavGroup {
  id: string;
  label: string;
  title: string;
  sectionId?: AppSection;
  items?: NavSectionItem[];
}

export const INDUSTRIAL_NAV_GROUPS: IndustrialNavGroup[] = [
  {
    id: 'analytics',
    label: 'Аналитика',
    title: 'Отчётность по готовности',
    sectionId: 'readiness',
  },
  {
    id: 'production',
    label: 'Производство',
    title: 'Производственные реестры, испытания и материалы',
    items: [
      {
        id: 'registry',
        label: 'Реестр стыков',
        title: 'Реестр сварных стыков и ввод данных',
      },
      {
        id: 'project_linelist',
        label: 'Перечень линий',
        shortLabel: 'Лайнлист',
        title: 'Перечень технологических линий',
      },
      {
        id: 'testing_circuits',
        label: 'Испытания',
        shortLabel: 'Контуры',
        title: 'Испытательные контуры и готовность к испытаниям',
      },
      {
        id: 'lrv_catalog',
        label: 'Материалы',
        shortLabel: 'База материалов',
        title: 'База материалов и комплектующих',
      },
      {
        id: 'incoming_control',
        label: 'Входной контроль',
        title: 'Входной контроль МТР',
      },
    ],
  },
  {
    id: 'tech_control',
    label: 'Технология и контроль',
    title: 'Лаборатория НК и технология сварочного производства',
    items: [
      {
        id: 'laboratory',
        label: 'Лаборатория НК',
        title: 'Лаборатория неразрушающего контроля',
      },
      {
        id: 'welding_tech',
        label: 'Технология',
        title: 'Технология сварочного производства',
      },
    ],
  },
  {
    id: 'documentation',
    label: 'Документация',
    title: 'Исполнительная документация и журналы сварки',
    items: [
      {
        id: 'executive_docs',
        label: 'Исполнительная документация',
        shortLabel: 'Исп. документация',
        title: 'Исполнительная документация',
      },
      {
        id: 'journals',
        label: 'Журналы сварки',
        shortLabel: 'Журналы',
        title: 'Журналы сварочных работ',
      },
      {
        id: 'welder_lists',
        label: 'Список сварщиков',
        title: 'Список сварщиков на линию по ГОСТ 32569-2013 и ВСН 012-88',
      },
      {
        id: 'line_specification',
        label: 'Спецификация',
        title: 'Спецификация изделий на линию по ГОСТ 32569-2013 Форма 1',
      },
      {
        id: 'svok',
        label: 'СВОК',
        title: 'СВОК — перечень шифров РД',
      },
    ],
  },
];

export const ALL_NAV_SECTIONS: NavSectionItem[] = [
  { id: 'readiness', label: 'Аналитика', title: 'Отчётность по готовности' },
  ...INDUSTRIAL_NAV_GROUPS.flatMap((g) => g.items ?? []),
  { id: 'user_guide', label: 'Руководство пользователя', title: 'Справочник и инструкции' },
  { id: 'audit_log', label: 'Журнал аудита', title: 'Аудит действий пользователей' },
];

const SECTION_BY_ID = new Map<AppSection, NavSectionItem>(
  ALL_NAV_SECTIONS.map((item) => [item.id, item])
);

const DEPARTMENT_PINNED_IDS: Record<DepartmentCode, AppSection[]> = {
  PTO: ['registry', 'project_linelist', 'journals', 'executive_docs'],
  PIL: ['laboratory', 'registry', 'journals', 'readiness'],
  VK: ['incoming_control', 'lrv_catalog', 'svok', 'registry'],
  OMTO: ['incoming_control', 'lrv_catalog', 'svok', 'registry'],
  OGS: ['welding_tech', 'registry', 'readiness'],
  SK: ['registry', 'testing_circuits', 'executive_docs', 'readiness'],
  ALL: ['registry', 'project_linelist', 'laboratory', 'incoming_control'],
};

export function getPinnedSectionsForDepartment(
  department: DepartmentCode,
  options: { canAccessIncomingControl: boolean; canAccessSvok?: boolean }
): NavSectionItem[] {
  const canSvok = options.canAccessSvok ?? true;
  const rawIds = DEPARTMENT_PINNED_IDS[department] ?? DEPARTMENT_PINNED_IDS.ALL;
  const filteredIds = rawIds.filter((id) => {
    if (id === 'incoming_control') return options.canAccessIncomingControl;
    if (id === 'svok') return canSvok;
    return true;
  });
  // If incoming_control was filtered out and fewer than 4 remain for ALL, pad with readiness
  if (department === 'ALL' && !options.canAccessIncomingControl && filteredIds.length < 4) {
    filteredIds.push('readiness');
  }
  return filteredIds
    .map((id) => SECTION_BY_ID.get(id))
    .filter((item): item is NavSectionItem => Boolean(item));
}

export function getVisibleNavGroups(options: {
  canAccessIncomingControl: boolean;
  canAccessSvok?: boolean;
}): IndustrialNavGroup[] {
  const canSvok = options.canAccessSvok ?? true;
  return INDUSTRIAL_NAV_GROUPS.map((group) => {
    if (!group.items) return group;
    return {
      ...group,
      items: group.items.filter((item) => {
        if (item.id === 'incoming_control') return options.canAccessIncomingControl;
        if (item.id === 'svok') return canSvok;
        return true;
      }),
    };
  }).filter((group) => !group.items || group.items.length > 0);
}
