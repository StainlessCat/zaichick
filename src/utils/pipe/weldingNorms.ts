import {
  ElementCombination,
  JointKind,
  TechCardItem,
} from '../../types/welding';
import { detectLrvElementType } from './lrvElements';

export interface Gost16037JointTypeOption {
  code: string;
  category: 'Стыковое' | 'Угловое' | 'Тавровое' | 'Нахлёсточное';
  description: string;
}

/**
 * Справочник типов сварных соединений стальных трубопроводов по ГОСТ 16037-80
 */
export const GOST_16037_JOINT_TYPES: Gost16037JointTypeOption[] = [
  {
    code: 'С2',
    category: 'Стыковое',
    description: 'С2 — Стыковое с отбортовкой двух кромок (одностороннее)',
  },
  {
    code: 'С4',
    category: 'Стыковое',
    description: 'С4 — Стыковое без скоса кромок (двустороннее)',
  },
  {
    code: 'С7',
    category: 'Стыковое',
    description: 'С7 — Стыковое без скоса кромок на остающемся подкладном кольце',
  },
  {
    code: 'С8',
    category: 'Стыковое',
    description: 'С8 — Стыковое одностороннее без скоса кромок',
  },
  {
    code: 'С10',
    category: 'Стыковое',
    description: 'С10 — Стыковое со скосом одной кромки',
  },
  {
    code: 'С17',
    category: 'Стыковое',
    description: 'С17 — Стыковое одностороннее со скосом двух кромок (без подкладного кольца)',
  },
  {
    code: 'С18',
    category: 'Стыковое',
    description: 'С18 — Стыковое со скосом двух кромок с расточкой под кольцо',
  },
  {
    code: 'С19',
    category: 'Стыковое',
    description: 'С19 — Стыковое одностороннее деталей неравной толщины со скосом двух кромок',
  },
  {
    code: 'С20',
    category: 'Стыковое',
    description: 'С20 — Стыковое одностороннее со скосом двух кромок и предварительной подваркой корня',
  },
  {
    code: 'С21',
    category: 'Стыковое',
    description: 'С21 — Стыковое одностороннее со скосом двух кромок на остающемся подкладном кольце',
  },
  {
    code: 'С35',
    category: 'Стыковое',
    description: 'С35 — Стыковое одностороннее с криволинейным скосом двух кромок',
  },
  {
    code: 'С39',
    category: 'Стыковое',
    description: 'С39 — Стыковое одностороннее с ломаным скосом двух кромок (толстостенные трубы)',
  },
  {
    code: 'С42',
    category: 'Стыковое',
    description: 'С42 — Стыковое двустороннее с симметричным скосом двух кромок',
  },
  {
    code: 'У2',
    category: 'Угловое',
    description: 'У2 — Угловое муфтовое / раструбное без скоса кромки',
  },
  {
    code: 'У4',
    category: 'Угловое',
    description: 'У4 — Угловое с плоским фланцем без скоса кромок (двустороннее)',
  },
  {
    code: 'У5',
    category: 'Угловое',
    description: 'У5 — Угловое со скосом одной кромки',
  },
  {
    code: 'У9',
    category: 'Угловое',
    description: 'У9 — Угловое штуцерное без скоса кромок',
  },
  {
    code: 'У16',
    category: 'Угловое',
    description: 'У16 — Угловое вварки штуцера без скоса кромки (одностороннее)',
  },
  {
    code: 'У17',
    category: 'Угловое',
    description: 'У17 — Угловое вварки штуцера со скосом кромки (одностороннее)',
  },
  {
    code: 'У18',
    category: 'Угловое',
    description: 'У18 — Угловое вварки штуцера с конструктивным зазором',
  },
  {
    code: 'У19',
    category: 'Угловое',
    description: 'У19 — Угловое приварки ответвления (штуцера) со скосом кромки',
  },
  {
    code: 'У20',
    category: 'Угловое',
    description: 'У20 — Угловое приварки ответвления двустороннее со скосом кромки',
  },
  {
    code: 'Т1',
    category: 'Тавровое',
    description: 'Т1 — Тавровое без скоса кромки одностороннее',
  },
  {
    code: 'Т2',
    category: 'Тавровое',
    description: 'Т2 — Тавровое без скоса кромки двустороннее',
  },
  {
    code: 'Т6',
    category: 'Тавровое',
    description: 'Т6 — Тавровое со скосом одной кромки одностороннее',
  },
  {
    code: 'Т8',
    category: 'Тавровое',
    description: 'Т8 — Тавровое со скосом одной кромки двустороннее',
  },
  {
    code: 'Т9',
    category: 'Тавровое',
    description: 'Т9 — Тавровое с двумя симметричными скосами одной кромки',
  },
  {
    code: 'Н1',
    category: 'Нахлёсточное',
    description: 'Н1 — Нахлёсточное одностороннее без скоса кромок',
  },
  {
    code: 'Н2',
    category: 'Нахлёсточное',
    description: 'Н2 — Нахлёсточное двустороннее без скоса кромок',
  },
];

export interface NaksWeldingPositionOption {
  code: string;
  description: string;
}

/**
 * Справочник положений при сварке по системе аттестации НАКС (РД 03-495-02)
 */
export const NAKS_WELDING_POSITIONS: NaksWeldingPositionOption[] = [
  {
    code: 'Н1',
    description: 'Н1 — Нижнее (стыковые и угловые швы, поворотный стык)',
  },
  {
    code: 'Н2',
    description: 'Н2 — Нижнее в лодочку (тавровые и нахлёсточные соединения)',
  },
  {
    code: 'Г',
    description: 'Г — Горизонтальное на вертикальной плоскости (ось трубы вертикальна)',
  },
  {
    code: 'В1',
    description: 'В1 — Вертикальное снизу вверх (на подъём, неповоротный стык)',
  },
  {
    code: 'В2',
    description: 'В2 — Вертикальное сверху вниз (на спуск, неповоротный стык)',
  },
  {
    code: 'П1',
    description: 'П1 — Потолочное (стыковые швы)',
  },
  {
    code: 'П2',
    description: 'П2 — Потолочное (угловые, тавровые и нахлёсточные соединения)',
  },
  {
    code: 'Н45',
    description: 'Н45 — Наклонное под углом 45° (неповоротный стык труб)',
  },
  {
    code: 'С',
    description: 'С — Переменное / комбинированное положение (неповоротный стык: Н1+В1+П1)',
  },
];

/**
 * Классификация сочетания свариваемых элементов стыка для подбора технологической карты (ТК).
 * Возможные варианты: строго 'Труба+Труба' | 'Труба+СДТ' | 'СДТ+СДТ' | 'Труба+ЗРА' | 'СДТ+ЗРА'.
 */
export function classifyJointElements(
  elem1Category?: string,
  elem1Name?: string,
  elem2Category?: string,
  elem2Name?: string
): ElementCombination {
  const normType = (cat?: string, name?: string): 'Труба' | 'СДТ' | 'ЗРА' => {
    const c = (cat || '').toLowerCase();
    const n = (name || '').toLowerCase();
    if (c === 'труба' || n.includes('труба') || n.includes('секц') || n.includes('патруб')) {
      return 'Труба';
    }
    if (
      c === 'зра' ||
      c === 'фланец' ||
      n.includes('кран') ||
      n.includes('задвижк') ||
      n.includes('клапан') ||
      n.includes('зра') ||
      n.includes('флан')
    ) {
      return 'ЗРА';
    }
    return 'СДТ';
  };

  const t1 = normType(elem1Category, elem1Name);
  const t2 = normType(elem2Category, elem2Name);

  if (t1 === 'Труба' && t2 === 'Труба') return 'Труба+Труба';
  if ((t1 === 'Труба' && t2 === 'СДТ') || (t1 === 'СДТ' && t2 === 'Труба')) return 'Труба+СДТ';
  if (t1 === 'СДТ' && t2 === 'СДТ') return 'СДТ+СДТ';
  if ((t1 === 'Труба' && t2 === 'ЗРА') || (t1 === 'ЗРА' && t2 === 'Труба')) return 'Труба+ЗРА';
  return 'СДТ+ЗРА';
}

/**
 * Автоматический подбор подходящей технологической карты (ТК) по геометрии стыка,
 * типу соединения, комбинации элементов, способу сварки и марке стали.
 */
export function findMatchingTechCard(
  techCards: TechCardItem[],
  params: {
    diameterMm: number;
    wallThicknessMm: number;
    wallThickness2Mm?: number;
    weldingType?: string;
    steelGrade?: string;
    jointKind?: JointKind;
    elementCombination?: ElementCombination;
  }
): TechCardItem | null {
  const diam = Number(params.diameterMm) || 0;
  const wall1 = Number(params.wallThicknessMm) || 0;
  const wall2 = Number(params.wallThickness2Mm) || wall1;
  if (!techCards || techCards.length === 0 || diam <= 0) return null;

  // 1. Строгая фильтрация (Hard Constraints): способ сварки, тип соединения и диаметр
  const strictPool = techCards.filter((tc) => {
    if (params.weldingType && params.weldingType.trim()) {
      const reqMethod = params.weldingType.trim();
      if (reqMethod === 'РАД' && tc.weldingType !== 'РАД') return false;
      if (reqMethod === 'РД' && tc.weldingType !== 'РД') return false;
      if (reqMethod === 'МП' && tc.weldingType !== 'МП') return false;
      if (
        reqMethod === 'РАД+РД' &&
        tc.weldingType !== 'РАД+РД' &&
        tc.weldingType !== 'РАД' &&
        tc.weldingType !== 'РД'
      ) {
        return false;
      }
    }

    if (params.jointKind) {
      if (tc.jointKind && tc.jointKind !== params.jointKind) {
        return false;
      }
    }

    const dMin = tc.minDiameterMm ?? 0;
    const dMax = tc.maxDiameterMm ?? 9999;
    if (diam < dMin || diam > dMax) {
      return false;
    }

    return true;
  });

  if (strictPool.length === 0) {
    return null;
  }

  // 2. Ранжирование кандидатов:
  // - совпадение сочетания элементов (учитываем массив elementCombinations)
  // - попадание обеих толщин стенок S1 / S2 с учётом предельной толщины присоединяемой детали Sn max
  // - точное совпадение способа сварки и типа соединения
  // - марка стали / класс прочности
  // - приоритет утверждённых карт над черновиками и архивом
  const scored = strictPool.map((tc) => {
    let score = 0;
    const tcCombs =
      Array.isArray(tc.elementCombinations) && tc.elementCombinations.length > 0
        ? tc.elementCombinations
        : [tc.elementCombination || 'Труба+Труба'];

    if (params.elementCombination && tcCombs.includes(params.elementCombination)) {
      score += 40;
    }

    if (wall1 > 0) {
      const hasPerElemWalls =
        tc.elem1MinWallThicknessMm != null ||
        tc.elem1MaxWallThicknessMm != null ||
        tc.elem2MinWallThicknessMm != null ||
        tc.elem2MaxWallThicknessMm != null;
      if (hasPerElemWalls) {
        const e1Min = tc.elem1MinWallThicknessMm ?? tc.minWallThicknessMm ?? 0;
        const e1Max = tc.elem1MaxWallThicknessMm ?? tc.maxWallThicknessMm ?? 999;
        const e2Min = tc.elem2MinWallThicknessMm ?? tc.minWallThicknessMm ?? 0;
        const e2Max =
          tc.elem2MaxWallThicknessMm ??
          tc.maxJoinedWallThicknessMm ??
          tc.maxWallThicknessMm ??
          999;
        const fitsDirect = wall1 >= e1Min && wall1 <= e1Max && wall2 >= e2Min && wall2 <= e2Max;
        const fitsSwapped = wall1 >= e2Min && wall1 <= e2Max && wall2 >= e1Min && wall2 <= e1Max;
        if (fitsDirect || fitsSwapped) {
          score += 30;
        } else if ((wall1 >= e1Min && wall1 <= e1Max) || (wall1 >= e2Min && wall1 <= e2Max)) {
          score += 18;
        }
      } else {
        const sMin = tc.minWallThicknessMm ?? 0;
        const sMax = tc.maxWallThicknessMm ?? 999;
        const snMax =
          tc.maxJoinedWallThicknessMm !== null && tc.maxJoinedWallThicknessMm !== undefined
            ? Math.max(sMax, tc.maxJoinedWallThicknessMm)
            : sMax;
        const minSide = Math.min(wall1, wall2);
        const maxSide = Math.max(wall1, wall2);
        if (minSide >= sMin && minSide <= sMax && maxSide >= sMin && maxSide <= snMax) {
          score += 30;
        } else if (wall1 >= sMin && wall1 <= sMax) {
          score += 18;
        }
      }
    }

    if (params.weldingType && tc.weldingType === params.weldingType) {
      score += 20;
    }
    if (params.jointKind && tc.jointKind === params.jointKind) {
      score += 15;
    }
    if (params.steelGrade) {
      const cleanSteel = params.steelGrade.toLowerCase().replace(/сталь\s*|ст\.?\s*/g, '').trim();
      const steelPool = `${tc.steelGroup || ''} ${tc.steelStrengthClass || ''}`.toLowerCase();
      if (cleanSteel && steelPool.includes(cleanSteel)) {
        score += 10;
      }
    }

    if (tc.approvalStatus === 'Утверждена' || !tc.approvalStatus) {
      score += 8;
    } else if (tc.approvalStatus === 'На согласовании') {
      score += 2;
    } else if (tc.approvalStatus === 'Архив') {
      score -= 12;
    }

    return { tc, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.tc || null;
}
