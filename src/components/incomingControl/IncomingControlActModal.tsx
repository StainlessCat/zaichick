import React from 'react';
import { AlertTriangle, CheckCircle2, Loader2, Save, X } from 'lucide-react';
import type {
  IncomingControlAct,
  IncomingControlDocScope,
  IncomingControlDocType,
  IncomingControlDocumentMeta,
  IncomingControlHeaderDefaults,
  ResponsiblePerson,
} from '../../types/incomingControl';
import type { FacilityObject, LRVItem } from '../../types/welding';
import { ActCertificatesSection } from './ActCertificatesSection';
import { ActCommissionSection } from './ActCommissionSection';
import { ActDocumentationSection } from './ActDocumentationSection';
import { ActHeaderProductSection } from './ActHeaderProductSection';
import { ActSignedScanWidget } from './ActSignedScanWidget';
import { useIncomingControlActForm } from './useIncomingControlActForm';

interface IncomingControlActModalProps {
  isOpen: boolean;
  editingAct: IncomingControlAct | null;
  cloneSourceAct?: IncomingControlAct | null;
  activeFacility: FacilityObject | null;
  lrvCatalog: LRVItem[];
  libraryDocuments: IncomingControlDocumentMeta[];
  responsiblePersons: ResponsiblePerson[];
  acts?: IncomingControlAct[];
  headerDefaults: IncomingControlHeaderDefaults;
  qualityDocTitleSuggestions?: string[];
  suggestNextNumber: (facilityId: string) => Promise<{ suggestedNumber: string; lastNumber?: string }>;
  onSaveHeaderDefaults: (
    facilityId: string,
    nextDefaults: IncomingControlHeaderDefaults
  ) => Promise<void>;
  onUploadDocument: (params: {
    file: File;
    facilityId: string;
    scope: IncomingControlDocScope;
    docType: IncomingControlDocType;
    docNumber?: string;
    docDate?: string;
    issuer?: string;
    title?: string;
    notes?: string;
    actId?: string;
  }) => Promise<IncomingControlDocumentMeta>;
  onPreviewDoc?: (doc: IncomingControlDocumentMeta) => void;
  onSave: (
    draft: Omit<IncomingControlAct, 'id' | 'version' | 'recordStatus' | 'documents'> & {
      id?: string;
      version?: number;
      documentIds: string[];
      conductImmediately?: boolean;
    }
  ) => Promise<IncomingControlAct>;
  onClose: () => void;
}

export const IncomingControlActModal: React.FC<IncomingControlActModalProps> = ({
  isOpen,
  editingAct,
  cloneSourceAct,
  activeFacility,
  lrvCatalog,
  libraryDocuments,
  responsiblePersons,
  acts,
  headerDefaults,
  qualityDocTitleSuggestions,
  suggestNextNumber,
  onSaveHeaderDefaults,
  onUploadDocument,
  onPreviewDoc,
  onSave,
  onClose,
}) => {
  const form = useIncomingControlActForm({
    isOpen,
    editingAct,
    cloneSourceAct,
    activeFacility,
    lrvCatalog,
    libraryDocuments,
    responsiblePersons,
    acts,
    headerDefaults,
    suggestNextNumber,
    onSaveHeaderDefaults,
    onSave,
    onClose,
  });

  if (!isOpen) return null;

  const drawerTitle = editingAct
    ? `Редактирование акта ВК № ${editingAct.actNumber}`
    : cloneSourceAct
      ? `Новый акт ВК на базе № ${cloneSourceAct.actNumber}`
      : 'Новый акт входного контроля';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end zaychick-drawer-wrap"
      role="dialog"
      aria-modal="true"
      aria-label={drawerTitle}
    >
      <div
        className="fixed inset-0 bg-slate-900/50 zaychick-drawer-backdrop"
        onClick={form.requestClose}
      />

      <div className="relative z-10 w-full max-w-4xl h-full bg-white shadow-lg border-l border-slate-200 flex flex-col overflow-hidden zaychick-drawer-panel">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-[#1e3799] text-white shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm font-bold truncate">{drawerTitle}</h3>
            {form.objectName && (
              <p className="text-[11px] text-sky-200 truncate mt-0.5">{form.objectName}</p>
            )}
          </div>
          <button
            type="button"
            onClick={form.requestClose}
            className="p-1.5 rounded-lg text-sky-100 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            title="Закрыть"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {form.showUnsavedConfirm && (
          <div className="px-5 py-2.5 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-amber-950">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>В акте есть несохранённые изменения. Закрыть без сохранения?</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => form.setShowUnsavedConfirm(false)}
                className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100 cursor-pointer"
              >
                Продолжить редактирование
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
              >
                Закрыть без сохранения
              </button>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto bg-slate-50/50 px-5 py-4 space-y-4">
          {form.error && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
              {form.error}
            </div>
          )}

          <ActHeaderProductSection
            isEditing={Boolean(editingAct)}
            facilityId={form.facilityId}
            actNumber={form.actNumber}
            onChangeActNumber={form.setActNumber}
            onSuggestNumber={() =>
              void suggestNextNumber(form.facilityId).then(({ suggestedNumber }) =>
                form.setActNumber(suggestedNumber)
              )
            }
            actDate={form.actDate}
            onChangeActDate={form.setActDate}
            inspectionMode={form.inspectionMode}
            onChangeInspectionMode={form.setInspectionMode}
            formType={form.formType}
            onChangeFormType={form.setFormType}
            rdCode={form.rdCode}
            onChangeRdCode={form.setRdCode}
            allowedRdCodes={form.allowedRdCodes}
            svokEntries={form.svokEntries}
            showHeaderRequisites={form.showHeaderRequisites}
            onToggleHeaderRequisites={() => form.setShowHeaderRequisites((v) => !v)}
            orgMinistry={form.orgMinistry}
            onChangeOrgMinistry={form.setOrgMinistry}
            orgTrust={form.orgTrust}
            onChangeOrgTrust={form.setOrgTrust}
            orgSmu={form.orgSmu}
            onChangeOrgSmu={form.setOrgSmu}
            orgSite={form.orgSite}
            onChangeOrgSite={form.setOrgSite}
            constructionProject={form.constructionProject}
            onChangeConstructionProject={form.setConstructionProject}
            constructionObject={form.constructionObject}
            onChangeConstructionObject={form.setConstructionObject}
            pipelineBinding={form.pipelineBinding}
            onChangePipelineBinding={form.setPipelineBinding}
            supplierName={form.supplierName}
            onChangeSupplierName={form.setSupplierName}
            contractOrWaybill={form.contractOrWaybill}
            onChangeContractOrWaybill={form.setContractOrWaybill}
            rdSpecRef={form.rdSpecRef}
            onChangeRdSpecRef={form.setRdSpecRef}
            rememberAsDefaults={form.rememberAsDefaults}
            onChangeRememberAsDefaults={form.setRememberAsDefaults}
            facilityLrvItems={form.facilityLrvItems}
            matchedLrv={form.matchedLrv}
            lrvCode={form.lrvCode}
            onLrvCodeChange={form.handleLrvCodeChange}
            productName={form.productName}
            onChangeProductName={form.setProductName}
            geometry={form.geometry}
            onChangeGeometry={form.setGeometry}
          />

          <ActCertificatesSection
            certificates={form.certificates}
            actDate={form.actDate}
            matchedLrv={form.matchedLrv}
            facilityId={form.facilityId}
            productName={form.productName}
            qualityDocTitleSuggestions={qualityDocTitleSuggestions}
            libraryDocuments={form.facilityDocuments}
            attachedDocIds={form.attachedDocIds}
            onAttachLibraryDoc={form.handleAttachLibraryDoc}
            onDetachDoc={form.handleDetachDoc}
            onUploadLocalFile={onUploadDocument}
            onPreviewDoc={onPreviewDoc}
            onError={form.setError}
            onChangeCertificate={form.handleChangeCertificate}
            onAddCertificate={form.handleAddCertificate}
            onRemoveCertificate={form.handleRemoveCertificate}
          />

          <ActSignedScanWidget
            facilityId={form.facilityId}
            editingActId={editingAct?.id}
            actNumber={form.actNumber}
            actDate={form.actDate}
            libraryDocuments={form.facilityDocuments}
            attachedDocs={form.attachedDocs}
            attachedDocIds={form.attachedDocIds}
            onAttachLibraryDoc={form.handleAttachLibraryDoc}
            onDetachDoc={form.handleDetachDoc}
            onUploadLocalFile={onUploadDocument}
            onPreviewDoc={onPreviewDoc}
            onError={form.setError}
          />

          <ActDocumentationSection
            supportingDocs={form.supportingDocs}
            onChangeSupportingDocs={form.setSupportingDocs}
            facilityId={form.facilityId}
            actNumber={form.actNumber}
            actDate={form.actDate}
            productName={form.productName}
            libraryDocuments={form.facilityDocuments}
            attachedDocs={form.attachedDocs}
            attachedDocIds={form.attachedDocIds}
            onAttachLibraryDoc={form.handleAttachLibraryDoc}
            onDetachDoc={form.handleDetachDoc}
            onUploadLocalFile={onUploadDocument}
            onPreviewDoc={onPreviewDoc}
            onError={form.setError}
          />

          <ActCommissionSection
            responsiblePersons={form.facilityResponsiblePersons}
            autocompleteSources={form.responsibleAutocompleteSources}
            commissionMembers={form.commissionMembers}
            onChangeMembers={form.setCommissionMembers}
            conclusionText={form.conclusionText}
            onChangeConclusion={form.setConclusionText}
          />
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={form.requestClose}
            disabled={form.saving}
            className="h-9 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Отмена
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={form.saving}
              onClick={() => void form.handleSubmit(false)}
              className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {form.saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{editingAct ? 'Сохранить изменения' : 'Сохранить черновик'}</span>
            </button>
            {(!editingAct || editingAct.recordStatus === 'DRAFT') && (
              <button
                type="button"
                disabled={form.saving}
                onClick={() => void form.handleSubmit(true)}
                className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {form.saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>Провести акт и зачесть в ЛРВ</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
