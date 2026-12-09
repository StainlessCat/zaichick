import { describe, expect, it } from 'vitest';
import type { IncomingControlAct } from '../../../types/incomingControl';
import {
  collectQualityDocTitleSuggestions,
  DEFAULT_QUALITY_DOC_TITLES,
} from '../../../utils/qualityDocTitleHistory';

describe('qualityDocTitleHistory', () => {
  it('merges defaults, saved storage values, and act items without case-insensitive duplicates', () => {
    const acts: IncomingControlAct[] = [
      {
        id: 'a1',
        facilityId: 'f1',
        objectName: 'Obj',
        actNumber: '1',
        actDate: '2026-07-01',
        formType: 'FORM_3_3',
        inspectionType: 'Сплошной',
        supportingDocs: [],
        commissionMembers: [],
        recordStatus: 'DRAFT',
        version: 1,
        documents: [],
        items: [
          {
            id: 'i1',
            lrvCode: '1',
            rdCode: 'RD',
            productName: 'Труба',
            quantity: 1,
            unit: 'шт',
            certificateTitle: 'паспорт',
            certificateNumber: '10',
            manufacturingNtd: 'ГОСТ',
            serialNumbers: [],
            verdict: 'accepted',
            sortOrder: 0,
          },
          {
            id: 'i2',
            lrvCode: '2',
            rdCode: 'RD',
            productName: 'Отвод',
            quantity: 1,
            unit: 'шт',
            certificateTitle: 'Протокол заводских испытаний',
            certificateNumber: '20',
            manufacturingNtd: 'ТУ',
            serialNumbers: [],
            verdict: 'accepted',
            sortOrder: 1,
          },
        ],
      },
    ];

    const list = collectQualityDocTitleSuggestions(acts, [
      'Декларация о соответствии',
      'Сертификат качества',
    ]);

    for (const def of DEFAULT_QUALITY_DOC_TITLES) {
      expect(list).toContain(def);
    }
    expect(list).toContain('Декларация о соответствии');
    expect(list).toContain('Протокол заводских испытаний');
    expect(list.filter((s) => s.toLowerCase() === 'паспорт')).toHaveLength(1);
    expect(list.filter((s) => s.toLowerCase() === 'сертификат качества')).toHaveLength(1);
  });
});
