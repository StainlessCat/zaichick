import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_JOINTS } from '../../../../data/seedData';
import type { LabDetailedConclusion, LabProfile } from '../../../../types/laboratory';
import type { LabConclusionMethodKey, WeldJoint } from '../../../../types/welding';
import { buildPreviewConclusionFromJointDraft } from '../../conclusions/previewConclusionBuilder';
import { FormG1VikSheet } from '../FormG1VikSheet';
import { FormG2RnkSheet } from '../FormG2RnkSheet';
import { FormG3UzkSheet } from '../FormG3UzkSheet';
import { FormG4PvkSheet } from '../FormG4PvkSheet';
import { FormG5MpkSheet } from '../FormG5MpkSheet';
import { LabConclusionPrintModal } from '../LabConclusionPrintModal';
import { buildStandaloneFormGHtml, collectDocumentStylesForPrint } from '../labPrintExport';

vi.mock('react-dom', async () => {
  const actual = await vi.importActual<typeof import('react-dom')>('react-dom');
  return {
    ...actual,
    createPortal: (node: React.ReactNode) => node,
  };
});

const baseJoint: WeldJoint = {
  ...INITIAL_JOINTS[0],
  id: 'j-1',
  jointNumber: '010',
  objectName: 'УКПГ-1С',
  rdCode: 'РД-01',
  lineId: 'L-1',
  uniqueLineId: 'РД-01:101',
  lineNumber: '101',
  contour: 'Контур А',
  diameterMm: 219,
  wallThickness: 8,
  diameterInch: '8"',
  weldingDate: '2026-08-15',
  welderStamp: 'W01',
  weldingType: 'РД',
};

const baseProfile: LabProfile = {
  id: 'prof-1',
  facilityId: 'fac-1',
  labName: 'ЛНК ООО «Стройконтроль»',
  attestationNumber: 'АЛНК-123',
  attestationValidUntil: '2028-12-31',
  labHead: 'Петров П.П.',
  customerName: 'ООО «Заказчик»',
  contractorName: 'ООО «Подрядчик»',
  defaultNtd: 'СТО Газпром 15-1.3-004-2023 Изм. № 1',
  notes: null,
  version: 1,
};

function makeConclusion(
  method: LabConclusionMethodKey,
  overrides: Partial<LabDetailedConclusion> = {}
): LabDetailedConclusion {
  return {
    id: `conc-${method}`,
    facilityId: 'fac-1',
    jointId: baseJoint.id,
    requestId: null,
    method,
    stage: 'primary',
    repairSeq: 0,
    reportNumber: `${method}-010`,
    reportDate: '2026-09-01',
    result: 'Годен',
    isDno: false,
    qualityLevel: 'А',
    controlVolumePct: 100,
    otkCardId: null,
    otkCode: 'ОТК-01',
    priorVikNumber: 'ВИК-010',
    priorVikDate: '2026-08-31',
    conductedById: null,
    conductedByName: 'Иванов И.И.',
    conductedByLevel: 'II',
    conductedByCert: '12345',
    issuedById: null,
    issuedByName: 'Сидоров С.С.',
    issuedByLevel: 'II',
    issuedByCert: '54321',
    equipmentSnapshot: {
      deviceName: 'Арина-7',
      deviceSerial: '007',
      vikKit: 'Комплект ВИК Эксперт',
      penetrantKit: 'SHERWIN DP-55 / D-100',
      magnetizerSpec: 'Магнафлюкс Y-7',
      magneticSuspension: 'Magnaflux 7HF',
    },
    methodParams: {},
    defects: [],
    sketchData: {
      zeroMarkMode: '12h',
      flowDirection: 'right',
      perimeterMm: 688,
      markers: [],
      photoDocIds: [],
    },
    notes: null,
    recordStatus: 'DRAFT',
    version: 1,
    documents: [],
    docLinks: [],
    ...overrides,
  };
}

describe('Form G print sheets & modal', () => {
  const originalDocument = globalThis.document;

  beforeEach(() => {
    (globalThis as unknown as { document: unknown }).document = {
      body: {
        classList: {
          add: vi.fn(),
          remove: vi.fn(),
        },
      },
    };
  });

  afterEach(() => {
    (globalThis as unknown as { document: unknown }).document = originalDocument;
  });

  it('renders all 5 Form G appendices cleanly through LabConclusionPrintModal with print isolation CSS', () => {
    const cases: Array<{ method: LabConclusionMethodKey; appendix: string }> = [
      { method: 'ВИК', appendix: 'Приложение Г.1' },
      { method: 'РК', appendix: 'Приложение Г.2' },
      { method: 'УЗК', appendix: 'Приложение Г.3' },
      { method: 'ПВК', appendix: 'Приложение Г.4' },
      { method: 'МПК', appendix: 'Приложение Г.5' },
    ];

    for (const item of cases) {
      const html = renderToStaticMarkup(
        <LabConclusionPrintModal
          conclusion={makeConclusion(item.method)}
          joint={baseJoint}
          lineItem={null}
          profile={baseProfile}
          onClose={() => {}}
        />
      );
      expect(html).toContain('lab-print-portal');
      expect(html).toContain('Печать бланка');
      expect(html).toContain('Скачать бланк');
      expect(html).toContain(item.appendix);
      expect(html).toContain('body.lab-printing-g > *:not(.lab-print-portal)');
      expect(html).toContain('size: A4 portrait');
    }
  });

  it('handles nullish equipmentSnapshot, defects, and sketchData gracefully on repair verdict', () => {
    const partialConclusion = {
      ...makeConclusion('ПВК', { result: 'Ремонт' }),
      equipmentSnapshot: undefined as unknown as LabDetailedConclusion['equipmentSnapshot'],
      defects: undefined as unknown as LabDetailedConclusion['defects'],
      sketchData: undefined as unknown as LabDetailedConclusion['sketchData'],
    };

    const g1 = renderToStaticMarkup(
      <FormG1VikSheet conclusion={partialConclusion} joint={baseJoint} profile={baseProfile} />
    );
    const g2 = renderToStaticMarkup(
      <FormG2RnkSheet conclusion={partialConclusion} joint={baseJoint} profile={baseProfile} />
    );
    const g3 = renderToStaticMarkup(
      <FormG3UzkSheet conclusion={partialConclusion} joint={baseJoint} profile={baseProfile} />
    );
    const g4 = renderToStaticMarkup(
      <FormG4PvkSheet conclusion={partialConclusion} joint={baseJoint} profile={baseProfile} />
    );
    const g5 = renderToStaticMarkup(
      <FormG5MpkSheet conclusion={partialConclusion} joint={baseJoint} profile={baseProfile} />
    );

    for (const html of [g1, g2, g3, g4, g5]) {
      expect(html).toContain('ЗАКЛЮЧЕНИЕ №');
      expect(html).toContain('ремонт');
      expect(html).toContain('Развёртка окружности стыка');
    }
  });

  it('builds a printable preview conclusion directly from method table draft', () => {
    const preview = buildPreviewConclusionFromJointDraft({
      facilityId: 'fac-1',
      joint: baseJoint,
      lineItem: null,
      method: 'РК',
      draft: {
        reportNumber: 'РК-010-1',
        date: '2026-09-02',
        result: 'Годен',
        inspector: 'Иванов И.И.',
      },
      autoReportNumber: 'РК-010',
    });

    const html = renderToStaticMarkup(
      <LabConclusionPrintModal
        conclusion={preview}
        joint={baseJoint}
        lineItem={null}
        profile={baseProfile}
        onClose={() => {}}
      />
    );
    expect(html).toContain('РК-010-1');
    expect(html).toContain('Приложение Г.2');
  });

  it('builds a standalone A4 portrait HTML file and filters conflicting global print rules', () => {
    const sheetHtml = renderToStaticMarkup(
      <FormG1VikSheet conclusion={makeConclusion('ВИК')} joint={baseJoint} profile={baseProfile} />
    );

    const mockDoc = globalThis.document as unknown as {
      styleSheets?: Array<{ cssRules: Array<{ cssText: string }> }>;
    };
    mockDoc.styleSheets = [
      {
        cssRules: [
          { cssText: '@page { size: A3 landscape; }' },
          { cssText: 'body.lab-printing-g > * { display: none; }' },
          { cssText: '.ntd-times-font { font-family: serif; }' },
        ],
      },
    ];

    const collected = collectDocumentStylesForPrint();
    expect(collected).not.toContain('A3 landscape');
    expect(collected).not.toContain('lab-printing-');
    expect(collected).toContain('.ntd-times-font');

    const standalone = buildStandaloneFormGHtml({
      sheetHtml,
      title: 'Заключение <ВИК-010> & "тест"',
      extraStyles: collected,
    });

    expect(standalone).toContain('<!doctype html>');
    expect(standalone).toContain('<title>Заключение &lt;ВИК-010&gt; &amp; &quot;тест&quot;</title>');
    expect(standalone).toContain('size: A4 portrait;');
    expect(standalone).toContain('margin: 0;');
    expect(standalone).toContain('standalone-toolbar');
    expect(standalone).toContain('Печать бланка');
    expect(standalone).toContain('ЗАКЛЮЧЕНИЕ №');
  });
});
