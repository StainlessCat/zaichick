import { NaksOpoGroupScope } from '../types/welding';

export interface NaksOpoPointDefinition {
  code: string;
  description: string;
}

export interface NaksOpoGroupDefinition {
  code: string;
  title: string;
  points: NaksOpoPointDefinition[];
}

export const NAKS_OPO_GROUPS_CATALOG: NaksOpoGroupDefinition[] = [
  {
    code: 'НГДО',
    title: 'Нефтегазодобывающее оборудование',
    points: [
      { code: '1', description: 'Промысловые и магистральные нефтепроводы и нефтепродуктопроводы' },
      { code: '2', description: 'Оборудование для бурения и эксплуатации нефтегазопромысловых скважин' },
      { code: '3', description: 'Магистральные и промысловые газопроводы' },
      { code: '4', description: 'Трубопроводы различного назначения — водопроводы, теплопроводы и др.' },
      { code: '5', description: 'Морские нефтегазовые сооружения' },
      { code: '6', description: 'Промысловые и магистральные конденсатопроводы и продуктопроводы' },
      { code: '7', description: 'Оборудование нефтеперекачивающих, компрессорных, газораспределительных и наливных станций' },
      { code: '8', description: 'Оборудование для сбора, подготовки, хранения и транспортировки нефти, газа и конденсата' },
      { code: '9', description: 'Оборудование нефтебаз и резервуарных парков' },
      { code: '10', description: 'Автомобильные газонаполнительные компрессорные станции и пункты' },
      { code: '11', description: 'Оборудование для капитального и подземного ремонта скважин' },
      { code: '12', description: 'Технологическое оборудование объектов добычи и транспорта нефти и газа' },
    ],
  },
  {
    code: 'ОХНВП',
    title: 'Оборудование химических, нефтехимических и взрывопожароопасных производств',
    points: [
      { code: '1', description: 'Оборудование химических и нефтехимических производств — сосуды, аппараты' },
      { code: '2', description: 'Оборудование нефтеперерабатывающих и газоперерабатывающих производств' },
      { code: '3', description: 'Оборудование лакокрасочных производств' },
      { code: '4', description: 'Оборудование микробиологических производств' },
      { code: '5', description: 'Оборудование производств минеральных удобрений' },
      { code: '6', description: 'Оборудование производств неорганических веществ' },
      { code: '7', description: 'Оборудование производств органических продуктов и полимеров' },
      { code: '8', description: 'Оборудование целлюлозно-бумажных производств' },
      { code: '9', description: 'Криогенное оборудование, сосуды и аппараты' },
      { code: '10', description: 'Компрессорное и насосное оборудование взрывопожароопасных производств' },
      { code: '11', description: 'Печи технологические, факельные установки и нагревательные аппараты' },
      { code: '12', description: 'Резервуары для хранения взрывопожароопасных и токсичных веществ' },
      { code: '13', description: 'Оборудование производств хранения и переработки растительного сырья' },
      { code: '14', description: 'Аммиачные холодильные установки и системы' },
      { code: '15', description: 'Объекты и оборудование нефтебаз, складов ГСМ и АЗС' },
      { code: '16', description: 'Технологические трубопроводы и детали к ним' },
    ],
  },
  {
    code: 'СК',
    title: 'Строительные конструкции',
    points: [
      { code: '1', description: 'Металлические строительные конструкции зданий и сооружений' },
      { code: '2', description: 'Конструкции стальных мостов, эстакад, путепроводов и галерей' },
      { code: '3', description: 'Стальные опоры и конструкции трубопроводов, мачт, башен и антенн' },
      { code: '4', description: 'Арматура, арматурные и закладные изделия железобетонных конструкций' },
    ],
  },
  {
    code: 'ГО',
    title: 'Газовое оборудование',
    points: [
      { code: '1', description: 'Наружные стальные газопроводы низкого, среднего и высокого давления' },
      { code: '2', description: 'Внутренние газопроводы и газовое оборудование промышленных и коммунальных объектов' },
      { code: '3', description: 'Наружные и внутренние газопроводы из полимерных материалов' },
      { code: '4', description: 'Газорегуляторные пункты, установки и газовое оборудование котельных и ТЭС' },
      { code: '5', description: 'Резервуарные и групповые баллонные установки сжиженного углеводородного газа' },
      { code: '6', description: 'Наружные и внутренние газопроводы для сжиженных газов' },
    ],
  },
  {
    code: 'КО',
    title: 'Котельное оборудование',
    points: [
      { code: '1', description: 'Паровые и водогрейные котлы' },
      { code: '2', description: 'Трубопроводы пара и горячей воды с рабочим давлением более 0,07 МПа' },
      { code: '3', description: 'Сосуды, работающие под давлением свыше 0,07 МПа' },
      { code: '4', description: 'Металлоконструкции котлов и вспомогательного котельного оборудования' },
    ],
  },
  {
    code: 'ПТО',
    title: 'Подъёмно-транспортное оборудование',
    points: [
      { code: '1', description: 'Грузоподъёмные краны мостовые, козловые, башенные, стреловые и портальные' },
      { code: '2', description: 'Подъёмники, вышки, строительные фасадные и грузовые подъёмники' },
      { code: '3', description: 'Лифты, эскалаторы, фуникулёры и канатные дороги' },
      { code: '4', description: 'Крановые пути, монорельсы и грузозахватные приспособления' },
      { code: '5', description: 'Трубоукладчики и специализированные краны-манипуляторы' },
    ],
  },
  {
    code: 'МО',
    title: 'Металлургическое оборудование',
    points: [
      { code: '1', description: 'Доменное, сталеплавильное и конвертерное оборудование' },
      { code: '2', description: 'Прокатное, трубопрокатное и трубное оборудование' },
      { code: '3', description: 'Коксохимическое оборудование' },
      { code: '4', description: 'Литейное оборудование и машины непрерывного литья заготовок' },
      { code: '5', description: 'Оборудование газоочистных установок и технологические трубопроводы' },
      { code: '6', description: 'Оборудование для производства цветных металлов и сплавов' },
    ],
  },
  {
    code: 'ГДО',
    title: 'Горнодобывающее оборудование',
    points: [
      { code: '1', description: 'Горно-шахтное, буровое и проходческое оборудование' },
      { code: '2', description: 'Оборудование обогатительных фабрик и рудоподготовки' },
      { code: '3', description: 'Шахтные подъёмные установки, транспорт и вентиляция' },
      { code: '4', description: 'Дегазационные и противопожарные трубопроводы горных выработок' },
      { code: '5', description: 'Оборудование карьерного транспорта и открытых горных работ' },
      { code: '6', description: 'Гидротехнические и хвостовые сооружения горных предприятий' },
    ],
  },
  {
    code: 'ОТОГ',
    title: 'Оборудование для транспортировки опасных грузов',
    points: [
      { code: '1', description: 'Цистерны, контейнеры-цистерны и сосуды железнодорожного транспорта' },
      { code: '2', description: 'Автоцистерны, прицепы-цистерны и топливозаправщики' },
      { code: '3', description: 'Судовые цистерны, трубопроводы и оборудование перегрузки опасных грузов' },
      { code: '4', description: 'Специализированная тара и контейнеры для перевозки опасных грузов' },
    ],
  },
];

export const NAKS_OPO_GROUP_DEFINITIONS_MAP: Record<string, NaksOpoGroupDefinition> =
  Object.fromEntries(NAKS_OPO_GROUPS_CATALOG.map((g) => [g.code, g]));

export function getNaksOpoGroupDefinition(groupCode: string): NaksOpoGroupDefinition | undefined {
  const clean = String(groupCode || '').trim().toUpperCase();
  return NAKS_OPO_GROUP_DEFINITIONS_MAP[clean];
}

export function getNaksOpoPointsForGroup(groupCode: string): NaksOpoPointDefinition[] {
  return getNaksOpoGroupDefinition(groupCode)?.points || [];
}

export function getNaksOpoPointDescription(
  groupCode: string,
  pointCode: string
): string | undefined {
  const cleanPt = String(pointCode || '').trim();
  if (!cleanPt) return undefined;
  return getNaksOpoPointsForGroup(groupCode).find((p) => p.code === cleanPt)?.description;
}

export function sortNaksOpoPoints(points: string[]): string[] {
  return Array.from(new Set(points.map((p) => String(p || '').trim()).filter(Boolean))).sort(
    (a, b) => {
      const na = Number(a);
      const nb = Number(b);
      if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
      return a.localeCompare(b, 'ru');
    }
  );
}

export function formatNaksOpoScopeWithDescriptions(groups?: NaksOpoGroupScope[]): string {
  if (!groups || groups.length === 0) return '';
  return groups
    .filter((g) => g.group && g.group.trim())
    .map((g) => {
      const pts = (g.points || []).map((p) => {
        const desc = getNaksOpoPointDescription(g.group, p);
        return desc ? `п. ${p} — ${desc}` : `п. ${p}`;
      });
      return pts.length > 0 ? `${g.group}: ${pts.join('; ')}` : g.group;
    })
    .join(' | ');
}
