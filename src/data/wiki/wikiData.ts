import { WikiArticle, WikiCategory } from './types';
import { START_AND_PRODUCTION_ARTICLES } from './articlesStartAndProduction';
import { TECH_DOCS_AND_ADMIN_ARTICLES } from './articlesTechDocsAndAdmin';

export const WIKI_CATEGORIES: WikiCategory[] = [
  {
    id: 'start',
    title: 'С чего начать',
    description: 'Первый вход, выбор объекта, метеостанция и удобные мелочи для работы.',
    order: 1,
  },
  {
    id: 'analytics',
    title: 'Аналитика',
    description: 'Отчётность по готовности объекта, узкие места и прогресс по линиям.',
    order: 2,
  },
  {
    id: 'production',
    title: 'Производство',
    description: 'Реестр стыков, перечень линий, испытания, материалы и входной контроль.',
    order: 3,
  },
  {
    id: 'tech_control',
    title: 'Технология и контроль',
    description: 'Лаборатория неразрушающего контроля и технология сварочного производства.',
    order: 4,
  },
  {
    id: 'documentation',
    title: 'Документация',
    description: 'Исполнительная документация, журналы сварки и перечень шифров СВОК.',
    order: 5,
  },
  {
    id: 'faq_tips',
    title: 'Частые вопросы и шпаргалка',
    description: 'Ответы на популярные ситуации и инженерные формулы под рукой.',
    order: 6,
  },
  {
    id: 'it_admin',
    title: 'Для ИТ и администраторов',
    description: 'Архитектура, установка на ПК и сервер, права доступа, аудит и резервные копии.',
    order: 7,
  },
];

export const WIKI_ARTICLES: WikiArticle[] = [
  ...START_AND_PRODUCTION_ARTICLES,
  ...TECH_DOCS_AND_ADMIN_ARTICLES,
];
