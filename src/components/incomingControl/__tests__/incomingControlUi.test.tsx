import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { IncomingControlAct } from '../../../types/incomingControl';
import { ActCertificatesSection } from '../ActCertificatesSection';
import { ActCommissionSection } from '../ActCommissionSection';
import { ActHeaderProductSection } from '../ActHeaderProductSection';
import { IncomingControlActsTable } from '../IncomingControlActsTable';
import { buildResponsibleAutocompleteSources } from '../incomingControlHelpers';

function makeAct(overrides: Partial<IncomingControlAct> = {}): IncomingControlAct {
  return {
    id: 'act-1',
    facilityId: 'fac-1',
    objectName: 'КС-9',
    actNumber: '17',
    actDate: '2026-09-10',
    formType: 'FORM_2_1',
    inspectionType: 'Сплошной',
    rdCode: '0092.45.14-ТЗ',
    supportingDocs: [],
    commissionMembers: [
      {
        roleLabel: 'Представитель субподрядчика',
        organization: 'АО «СтройГаз»',
        position: 'Инженер',
        fullName: 'Петров П.П.',
      },
    ],
    recordStatus: 'DRAFT',
    version: 1,
    items: [
      {
        id: 'item-1',
        lrvCode: 'Т-1',
        rdCode: '0092.45.14-ТЗ',
        productName: 'Труба бесшовная',
        geometry: 'Ø219×18',
        quantity: 20,
        unit: 'м',
        certificateNumber: '881-К',
        manufacturingNtd: 'ГОСТ 8732-78',
        serialNumbers: [],
        verdict: 'accepted',
        sortOrder: 0,
      },
    ],
    documents: [],
    ...overrides,
  };
}

describe('Incoming Control UI updates', () => {
  it('places the diameter button to the left of the geometry input', () => {
    const html = renderToStaticMarkup(
      <ActHeaderProductSection
        isEditing={false}
        facilityId="fac-1"
        actNumber="1"
        onChangeActNumber={vi.fn()}
        onSuggestNumber={vi.fn()}
        actDate="2026-09-10"
        onChangeActDate={vi.fn()}
        inspectionMode="Сплошной"
        onChangeInspectionMode={vi.fn()}
        formType="FORM_2_1"
        onChangeFormType={vi.fn()}
        rdCode="RD-01"
        onChangeRdCode={vi.fn()}
        allowedRdCodes={['RD-01']}
        showHeaderRequisites={false}
        onToggleHeaderRequisites={vi.fn()}
        orgMinistry=""
        onChangeOrgMinistry={vi.fn()}
        orgTrust=""
        onChangeOrgTrust={vi.fn()}
        orgSmu=""
        onChangeOrgSmu={vi.fn()}
        orgSite=""
        onChangeOrgSite={vi.fn()}
        constructionProject=""
        onChangeConstructionProject={vi.fn()}
        constructionObject=""
        onChangeConstructionObject={vi.fn()}
        pipelineBinding=""
        onChangePipelineBinding={vi.fn()}
        supplierName=""
        onChangeSupplierName={vi.fn()}
        contractOrWaybill=""
        onChangeContractOrWaybill={vi.fn()}
        rememberAsDefaults={false}
        onChangeRememberAsDefaults={vi.fn()}
        facilityLrvItems={[]}
        matchedLrv={null}
        lrvCode=""
        onLrvCodeChange={vi.fn()}
        productName=""
        onChangeProductName={vi.fn()}
        geometry="Ø219×18"
        onChangeGeometry={vi.fn()}
      />
    );

    const diamPos = html.indexOf('aria-label="Вставить символ диаметра"');
    const geomPos = html.indexOf('placeholder="Например: Ø219×18"');
    expect(diamPos).toBeGreaterThan(-1);
    expect(geomPos).toBeGreaterThan(diamPos);
  });

  it('renders combobox autocomplete inputs for all responsible person fields', () => {
    const sources = buildResponsibleAutocompleteSources({
      responsiblePersons: [
        {
          id: 'rp-1',
          facilityId: 'fac-1',
          organization: 'ООО «Строй»',
          position: 'Мастер',
          fullName: 'Иванов И.И.',
        },
      ],
    });

    const html = renderToStaticMarkup(
      <ActCommissionSection
        responsiblePersons={[]}
        autocompleteSources={sources}
        commissionMembers={[
          {
            roleLabel: '',
            organization: 'ООО «Строй»',
            position: 'Мастер',
            fullName: 'Иванов И.И.',
          },
        ]}
        onChangeMembers={vi.fn()}
        conclusionText="Соответствует"
        onChangeConclusion={vi.fn()}
      />
    );

    expect(html).toContain('aria-label="Поиск ответственного лица для добавления в комиссию"');
    expect(html).toContain('aria-label="Организация участника 1"');
    expect(html).toContain('aria-label="Должность участника 1"');
    expect(html).toContain('aria-label="ФИО участника 1"');
  });

  it('highlights acts with unfilled required fields in amber and leaves complete acts unhighlighted', () => {
    const completeAct = makeAct({ id: 'act-complete', actNumber: '17' });
    const incompleteAct = makeAct({
      id: 'act-incomplete',
      actNumber: '18',
      rdCode: '',
      commissionMembers: [],
      items: [
        {
          id: 'item-2',
          lrvCode: 'Т-2',
          rdCode: '',
          productName: 'Отвод',
          quantity: 4,
          unit: 'шт',
          certificateNumber: '',
          manufacturingNtd: '',
          serialNumbers: [],
          verdict: 'accepted',
          sortOrder: 0,
        },
      ],
    });

    const html = renderToStaticMarkup(
      <IncomingControlActsTable
        acts={[completeAct, incompleteAct]}
        loading={false}
        canManage
        canApprove
        canUnlock
        onEdit={vi.fn()}
        onClone={vi.fn()}
        onPrint={vi.fn()}
        onPreviewDocs={vi.fn()}
        onChangeStatus={vi.fn()}
        onDelete={vi.fn()}
        onCreateFirst={vi.fn()}
      />
    );

    const completeIndex = html.indexOf('>17<');
    const incompleteIndex = html.indexOf('>18<');
    expect(completeIndex).toBeGreaterThan(-1);
    expect(incompleteIndex).toBeGreaterThan(completeIndex);

    const completeTrStart = html.lastIndexOf('<tr', completeIndex);
    const completeTrEnd = html.indexOf('</tr>', completeIndex);
    const completeRowSnippet = html.slice(completeTrStart, completeTrEnd);

    const incompleteTrStart = html.lastIndexOf('<tr', incompleteIndex);
    const incompleteTrEnd = html.indexOf('</tr>', incompleteIndex);
    const incompleteRowSnippet = html.slice(incompleteTrStart, incompleteTrEnd);

    expect(completeRowSnippet).not.toContain('data-incomplete="true"');
    expect(completeRowSnippet).not.toContain('bg-amber-50/95');

    expect(incompleteRowSnippet).toContain('data-incomplete="true"');
    expect(incompleteRowSnippet).toContain('bg-amber-50/95');
    expect(incompleteRowSnippet).toContain('Не все поля заполнены');
  });

  it('warns on piece serial count mismatch and rejects certificate date later than actDate', () => {
    const html = renderToStaticMarkup(
      <ActCertificatesSection
        actDate="2026-09-10"
        certificates={[
          {
            key: 'c-1',
            certificateTitle: 'Паспорт',
            certificateNumber: '123',
            certificateDate: '2026-09-12',
            unit: 'шт',
            quantity: '5',
            secondaryQtyNote: '',
            manufacturingNtd: 'ГОСТ 17375',
            manufacturingNtd2: '',
            manufacturer: 'ЧТПЗ',
            serialNumbersText: '101-103',
            batchAndBundle: '',
            heatNumber: '',
            verdict: 'accepted',
            rejectionReason: '',
          },
        ]}
        matchedLrv={null}
        facilityId="fac-1"
        productName="Отвод"
        libraryDocuments={[]}
        attachedDocIds={[]}
        onAttachLibraryDoc={vi.fn()}
        onDetachDoc={vi.fn()}
        onUploadLocalFile={vi.fn()}
        onError={vi.fn()}
        onChangeCertificate={vi.fn()}
        onAddCertificate={vi.fn()}
        onRemoveCertificate={vi.fn()}
      />
    );

    expect(html).toContain('Дата сертификата не может быть позже даты акта входного контроля');
    expect(html).toContain('Количество заводских номеров для штучных изделий (3) не соответствует общему количеству изделий в акте (5 шт.)');
  });
});
