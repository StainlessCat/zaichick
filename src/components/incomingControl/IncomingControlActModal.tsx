import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronRight, Hash, Loader2, Save, X } from 'lucide-react';
import {
  IC_FORM_TYPE_LABELS,
  IC_INSPECTION_OPTIONS,
  type CommissionMember,
  type IncomingControlAct,
  type IncomingControlActItem,
  type IncomingControlDocScope,
  type IncomingControlDocType,
  type IncomingControlDocumentMeta,
  type IncomingControlFormType,
  type IncomingControlHeaderDefaults,
  type IncomingControlInspectionMode,
  type ResponsiblePerson,
  type SupportingDocEntry,
} from '../../types/incomingControl';
import type { FacilityObject, LRVItem } from '../../types/welding';
import { ActCertificatesSection, type CertificateDraft } from './ActCertificatesSection';
import { ActCommissionSection } from './ActCommissionSection';
import { ActDocumentationSection } from './ActDocumentationSection';
import { formatLrvGeometry, normalizeInspectionMode } from './incomingControlHelpers';

interface IncomingControlActModalProps {
  isOpen: boolean;
  editingAct: IncomingControlAct | null;
  cloneSourceAct?: IncomingControlAct | null;
  activeFacility: FacilityObject | null;
  lrvCatalog: LRVItem[];
  libraryDocuments: IncomingControlDocumentMeta[];
  responsiblePersons: ResponsiblePerson[];
  headerDefaults: IncomingControlHeaderDefaults;
  suggestNextNumber: (facilityId: string) => Promise<{ suggestedNumber: string; lastNumber?: string }>;
  onSaveHeaderDefaults: (facilityId: string, nextDefaults: IncomingControlHeaderDefaults) => Promise<void>;
  onUploadDocument: (params: {
    file: File;
    facilityId: string;
    scope: IncomingControlDocScope;
    docType: IncomingControlDocType;
    title?: string;
  }) => Promise<IncomingControlDocumentMeta>;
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

function emptyCertDraft(seed?: Partial<CertificateDraft>): CertificateDraft {
  return {
    key: `cert-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    certificateNumber: '',
    certificateDate: '',
    unit: 'шт',
    quantity: '1',
    secondaryQtyNote: '',
    manufacturingNtd: '',
    manufacturingNtd2: '',
    manufacturer: '',
    serialNumbersText: '',
    batchAndBundle: '',
    heatNumber: '',
    verdict: 'accepted',
    rejectionReason: '',
    ...seed,
  };
}

function actItemsToCertDrafts(items: IncomingControlActItem[]): CertificateDraft[] {
  if (!items || items.length === 0) return [emptyCertDraft()];
  return items.map((it, idx) => ({
    key: `cert-${idx}-${it.id || Date.now()}`,
    certificateNumber: it.certificateNumber || '',
    certificateDate: it.certificateDate || '',
    unit: it.unit || 'шт',
    quantity: String(it.quantity ?? 1),
    secondaryQtyNote: it.secondaryQtyNote || '',
    manufacturingNtd: it.manufacturingNtd || '',
    manufacturingNtd2: it.manufacturingNtd2 || '',
    manufacturer: it.manufacturer || '',
    serialNumbersText: (it.serialNumbers || []).join(', '),
    batchAndBundle: [it.batchNumber, it.bundleNumber].filter(Boolean).join(' / '),
    heatNumber: it.heatNumber || '',
    verdict: it.verdict === 'rejected' ? 'rejected' : 'accepted',
    rejectionReason: it.rejectionReason || '',
  }));
}

export const IncomingControlActModal: React.FC<IncomingControlActModalProps> = ({
  isOpen,
  editingAct,
  cloneSourceAct,
  activeFacility,
  lrvCatalog,
  libraryDocuments,
  responsiblePersons,
  headerDefaults,
  suggestNextNumber,
  onSaveHeaderDefaults,
  onUploadDocument,
  onSave,
  onClose,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);

  const [actNumber, setActNumber] = useState('');
  const [actDate, setActDate] = useState(todayIso);
  const [formType, setFormType] = useState<IncomingControlFormType>('FORM_2_1');
  const [inspectionMode, setInspectionMode] =
    useState<IncomingControlInspectionMode>('Сплошной');
  const [rdCode, setRdCode] = useState('');

  // Prefilled header requisites (Requirements 11 & 12)
  const [showHeaderRequisites, setShowHeaderRequisites] = useState(false);
  const [orgTrust, setOrgTrust] = useState('');
  const [orgSmu, setOrgSmu] = useState('');
  const [orgSite, setOrgSite] = useState('');
  const [constructionProject, setConstructionProject] = useState('');
  const [constructionObject, setConstructionObject] = useState('');
  const [rememberAsDefaults, setRememberAsDefaults] = useState(true);

  // Single material/product header for the act (Requirement 7)
  const [lrvItemId, setLrvItemId] = useState<string | null>(null);
  const [lrvCode, setLrvCode] = useState('');
  const [productName, setProductName] = useState('');
  const [geometry, setGeometry] = useState('');

  // Certificates (Requirement 7)
  const [certificates, setCertificates] = useState<CertificateDraft[]>([emptyCertDraft()]);

  // Supporting documents + attached scans (Requirement 8)
  const [supportingDocs, setSupportingDocs] = useState<SupportingDocEntry[]>([]);
  const [attachedDocIds, setAttachedDocIds] = useState<string[]>([]);

  // Commission + conclusion (Requirement 9)
  const [commissionMembers, setCommissionMembers] = useState<CommissionMember[]>([]);
  const [conclusionText, setConclusionText] = useState(
    'Предъявленные материалы и изделия соответствуют требованиям проектной и нормативной документации, допускаются в монтаж.'
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const facilityId = editingAct?.facilityId || activeFacility?.id || '';
  const objectName = editingAct?.objectName || activeFacility?.name || '';

  const facilityLrvItems = useMemo(() => {
    if (!facilityId) return lrvCatalog;
    return lrvCatalog.filter((it) => !it.facilityId || it.facilityId === facilityId);
  }, [facilityId, lrvCatalog]);

  const matchedLrv = useMemo(() => {
    if (lrvItemId) {
      const byId = facilityLrvItems.find((l) => l.id === lrvItemId);
      if (byId) return byId;
    }
    const cleanCode = lrvCode.trim().toLowerCase();
    if (!cleanCode) return null;
    const cleanRd = rdCode.trim().toLowerCase();
    return (
      facilityLrvItems.find(
        (l) =>
          l.lrvCode.toLowerCase() === cleanCode &&
          (!cleanRd || (l.rdCode || '').toLowerCase() === cleanRd)
      ) ||
      facilityLrvItems.find((l) => l.lrvCode.toLowerCase() === cleanCode) ||
      null
    );
  }, [facilityLrvItems, lrvCode, lrvItemId, rdCode]);

  const facilityDocuments = useMemo(
    () => libraryDocuments.filter((d) => !facilityId || d.facilityId === facilityId),
    [facilityId, libraryDocuments]
  );

  const facilityResponsiblePersons = useMemo(
    () => responsiblePersons.filter((p) => !facilityId || p.facilityId === facilityId),
    [facilityId, responsiblePersons]
  );

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    const source = editingAct || cloneSourceAct || null;
    const isEdit = Boolean(editingAct);

    if (source) {
      const firstItem = source.items[0];
      setActNumber(isEdit ? source.actNumber : '');
      setActDate(isEdit ? source.actDate : todayIso);
      setFormType(source.formType);
      setInspectionMode(normalizeInspectionMode(source.inspectionType));
      setRdCode(source.rdCode || firstItem?.rdCode || '');

      setOrgTrust(source.orgTrust ?? headerDefaults.orgTrust);
      setOrgSmu(source.orgSmu ?? headerDefaults.orgSmu);
      setOrgSite(source.orgSite ?? headerDefaults.orgSite);
      setConstructionProject(source.constructionProject ?? headerDefaults.constructionProject);
      setConstructionObject(
        source.constructionObject ?? (headerDefaults.constructionObject || objectName)
      );
      setShowHeaderRequisites(false);
      setRememberAsDefaults(!isEdit);

      setLrvItemId(firstItem?.lrvItemId || null);
      setLrvCode(firstItem?.lrvCode || '');
      setProductName(firstItem?.productName || '');
      setGeometry(firstItem?.geometry || '');
      setCertificates(actItemsToCertDrafts(source.items));

      setSupportingDocs(
        (source.supportingDocs || []).map((d, i) => ({
          ...d,
          id: isEdit ? d.id : `sdoc-clone-${Date.now()}-${i}`,
        }))
      );
      setAttachedDocIds(isEdit ? (source.documents || []).map((d) => d.id) : []);
      setCommissionMembers(
        (source.commissionMembers || []).map((m) => ({ ...m }))
      );
      setConclusionText(
        source.conclusionText ||
          'Предъявленные материалы и изделия соответствуют требованиям проектной и нормативной документации, допускаются в монтаж.'
      );

      if (!isEdit && facilityId) {
        void suggestNextNumber(facilityId).then(({ suggestedNumber }) => {
          setActNumber(suggestedNumber);
        });
      }
    } else {
      setActNumber('');
      setActDate(todayIso);
      setFormType('FORM_2_1');
      setInspectionMode('Сплошной');
      setRdCode('');

      setOrgTrust(headerDefaults.orgTrust);
      setOrgSmu(headerDefaults.orgSmu);
      setOrgSite(headerDefaults.orgSite);
      setConstructionProject(headerDefaults.constructionProject);
      setConstructionObject(headerDefaults.constructionObject || objectName);
      setShowHeaderRequisites(
        !headerDefaults.orgTrust &&
          !headerDefaults.orgSmu &&
          !headerDefaults.constructionProject
      );
      setRememberAsDefaults(true);

      setLrvItemId(null);
      setLrvCode('');
      setProductName('');
      setGeometry('');
      setCertificates([emptyCertDraft()]);
      setSupportingDocs([]);
      setAttachedDocIds([]);
      setCommissionMembers([]);
      setConclusionText(
        'Предъявленные материалы и изделия соответствуют требованиям проектной и нормативной документации, допускаются в монтаж.'
      );

      if (facilityId) {
        void suggestNextNumber(facilityId).then(({ suggestedNumber }) => {
          setActNumber(suggestedNumber);
        });
      }
    }
  }, [
    cloneSourceAct,
    editingAct,
    facilityId,
    headerDefaults,
    isOpen,
    objectName,
    suggestNextNumber,
    todayIso,
  ]);

  const handleLrvCodeChange = (rawValue: string) => {
    setLrvCode(rawValue);
    const trimmed = rawValue.trim().toLowerCase();
    const matched = facilityLrvItems.find((l) => l.lrvCode.toLowerCase() === trimmed);
    if (!matched) {
      setLrvItemId(null);
      return;
    }
    setLrvItemId(matched.id);
    if (matched.rdCode) setRdCode(matched.rdCode);
    setProductName(matched.fullName || matched.shortName || '');
    const geom = formatLrvGeometry(matched);
    if (geom) setGeometry(geom);

    setCertificates((prev) =>
      prev.map((c, idx) =>
        idx === 0
          ? {
              ...c,
              unit: matched.unit || c.unit,
              manufacturingNtd: c.manufacturingNtd || matched.ntd || '',
              manufacturer: c.manufacturer || matched.manufacturer || '',
            }
          : c
      )
    );
  };

  const handleAddCertificate = () => {
    const last = certificates[certificates.length - 1];
    setCertificates((prev) => [
      ...prev,
      emptyCertDraft({
        unit: last?.unit || matchedLrv?.unit || 'шт',
        manufacturingNtd: last?.manufacturingNtd || matchedLrv?.ntd || '',
        manufacturingNtd2: last?.manufacturingNtd2 || '',
        manufacturer: last?.manufacturer || matchedLrv?.manufacturer || '',
      }),
    ]);
  };

  const handleChangeCertificate = (key: string, patch: Partial<CertificateDraft>) => {
    setCertificates((prev) => prev.map((c) => (c.key === key ? { ...c, ...patch } : c)));
  };

  const handleRemoveCertificate = (key: string) => {
    setCertificates((prev) => (prev.length > 1 ? prev.filter((c) => c.key !== key) : prev));
  };

  const handleSubmit = async (conductImmediately: boolean) => {
    setError(null);
    if (!facilityId) {
      setError('Сначала выберите объект строительства в верхней панели программы.');
      return;
    }
    if (!actNumber.trim()) {
      setError('Укажите номер акта входного контроля.');
      return;
    }
    if (!actDate) {
      setError('Укажите дату акта.');
      return;
    }
    if (!lrvCode.trim()) {
      setError('Укажите код ЛРВ.');
      return;
    }
    if (!productName.trim()) {
      setError('Укажите наименование материала или изделия.');
      return;
    }

    const builtItems: IncomingControlActItem[] = [];
    for (let i = 0; i < certificates.length; i += 1) {
      const cert = certificates[i];
      const qty = parseFloat(cert.quantity.replace(',', '.'));
      if (!Number.isFinite(qty) || qty <= 0) {
        setError(`Сертификат № ${i + 1}: укажите корректное количество больше 0.`);
        return;
      }
      const serials = cert.serialNumbersText
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      builtItems.push({
        id: editingAct?.items[i]?.id || `draft-${i}`,
        lrvItemId: matchedLrv?.id || lrvItemId,
        lrvCode: lrvCode.trim(),
        rdCode: rdCode.trim(),
        productName: productName.trim(),
        geometry: geometry.trim() || undefined,
        quantity: qty,
        unit: cert.unit,
        secondaryQtyNote: cert.secondaryQtyNote.trim() || undefined,
        certificateNumber: cert.certificateNumber.trim(),
        certificateDate: cert.certificateDate || undefined,
        manufacturingNtd: cert.manufacturingNtd.trim(),
        manufacturingNtd2: cert.manufacturingNtd2.trim() || undefined,
        manufacturer: cert.manufacturer.trim() || undefined,
        heatNumber: cert.heatNumber.trim() || undefined,
        batchNumber: cert.batchAndBundle.trim() || undefined,
        bundleNumber: undefined,
        serialNumbers: serials,
        verdict: cert.verdict,
        rejectionReason: cert.verdict === 'rejected' ? cert.rejectionReason.trim() || undefined : undefined,
        sortOrder: i,
      });
    }

    setSaving(true);
    try {
      const nextDefaults: IncomingControlHeaderDefaults = {
        orgTrust: orgTrust.trim(),
        orgSmu: orgSmu.trim(),
        orgSite: orgSite.trim(),
        constructionProject: constructionProject.trim(),
        constructionObject: constructionObject.trim(),
      };
      if (rememberAsDefaults) {
        await onSaveHeaderDefaults(facilityId, nextDefaults).catch(() => {
          // Non-fatal: still save the act itself
        });
      }

      await onSave({
        id: editingAct?.id,
        version: editingAct?.version,
        facilityId,
        objectName,
        actNumber: actNumber.trim(),
        actDate,
        formType,
        inspectionType: inspectionMode,
        rdCode: rdCode.trim() || undefined,
        orgTrust: nextDefaults.orgTrust || undefined,
        orgSmu: nextDefaults.orgSmu || undefined,
        orgSite: nextDefaults.orgSite || undefined,
        constructionProject: nextDefaults.constructionProject || undefined,
        constructionObject: nextDefaults.constructionObject || undefined,
        supportingDocs: supportingDocs
          .map((d) => ({
            ...d,
            title: d.title.trim(),
            number: d.number.trim(),
            date: d.date?.trim() || undefined,
          }))
          .filter((d) => d.title || d.number || d.date),
        commissionMembers: commissionMembers.filter(
          (m) => m.organization.trim() || m.position.trim() || m.fullName.trim()
        ),
        conclusionText: conclusionText.trim() || undefined,
        items: builtItems,
        documentIds: attachedDocIds,
        conductImmediately,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить акт входного контроля');
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  const attachedDocs = attachedDocIds
    .map((id) => libraryDocuments.find((d) => d.id === id))
    .filter((d): d is IncomingControlDocumentMeta => Boolean(d));

  const modalTitle = editingAct
    ? `Редактирование акта ВК № ${editingAct.actNumber}`
    : cloneSourceAct
      ? `Новый акт ВК на базе № ${cloneSourceAct.actNumber}`
      : 'Новый акт входного контроля';

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50/70">
          <div>
            <h3 className="text-base font-semibold text-slate-900">{modalTitle}</h3>
            {objectName && (
              <p className="text-xs text-slate-500 mt-0.5">{objectName}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/70 transition-colors"
            title="Закрыть"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {error}
            </div>
          )}

          {/* Row 1: Number & Date strictly on one row + Form Type + Inspection Mode */}
          <section className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Номер акта ВК *
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={actNumber}
                  onChange={(e) => setActNumber(e.target.value)}
                  placeholder="Например: 12"
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-medium text-slate-900 tabular-nums"
                />
                {!editingAct && facilityId && (
                  <button
                    type="button"
                    onClick={() =>
                      void suggestNextNumber(facilityId).then(({ suggestedNumber }) =>
                        setActNumber(suggestedNumber)
                      )
                    }
                    className="px-2 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
                    title="Подставить следующий номер"
                  >
                    <Hash className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Дата акта *
              </label>
              <input
                type="date"
                value={actDate}
                onChange={(e) => setActDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-800 tabular-nums"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Осмотр *
              </label>
              <select
                value={inspectionMode}
                onChange={(e) =>
                  setInspectionMode(e.target.value as IncomingControlInspectionMode)
                }
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-800 bg-white"
              >
                {IC_INSPECTION_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Форма бланка
              </label>
              <select
                value={formType}
                onChange={(e) => setFormType(e.target.value as IncomingControlFormType)}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-800 bg-white"
              >
                {(Object.keys(IC_FORM_TYPE_LABELS) as IncomingControlFormType[]).map((k) => (
                  <option key={k} value={k}>
                    {IC_FORM_TYPE_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
          </section>

          {/* Row 2: Шифр РД + collapsible prefilled act header requisites (Reqs 6, 11, 12) */}
          <section className="space-y-2.5">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-6">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Шифр РД
                </label>
                <input
                  type="text"
                  value={rdCode}
                  onChange={(e) => setRdCode(e.target.value)}
                  placeholder="Автоматически по коду ЛРВ или ввод вручную"
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-800"
                />
              </div>

              <div className="md:col-span-6 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowHeaderRequisites((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  {showHeaderRequisites ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" />
                  )}
                  Реквизиты шапки бланка
                  {(orgTrust || orgSmu || constructionProject) && (
                    <span className="text-emerald-700">· заполнены</span>
                  )}
                </button>
              </div>
            </div>

            {showHeaderRequisites && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                      Объединение, трест
                    </label>
                    <input
                      type="text"
                      value={orgTrust}
                      onChange={(e) => setOrgTrust(e.target.value)}
                      placeholder="Наименование объединения или треста"
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                      СМУ, СУ, ПМК, КТП
                    </label>
                    <input
                      type="text"
                      value={orgSmu}
                      onChange={(e) => setOrgSmu(e.target.value)}
                      placeholder="Наименование строительно-монтажного управления"
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                      Участок
                    </label>
                    <input
                      type="text"
                      value={orgSite}
                      onChange={(e) => setOrgSite(e.target.value)}
                      placeholder="Участок производства работ"
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                      Строительство
                    </label>
                    <input
                      type="text"
                      value={constructionProject}
                      onChange={(e) => setConstructionProject(e.target.value)}
                      placeholder="Наименование стройки / проекта"
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                      Объект
                    </label>
                    <input
                      type="text"
                      value={constructionObject}
                      onChange={(e) => setConstructionObject(e.target.value)}
                      placeholder="Наименование объекта строительства"
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                    />
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberAsDefaults}
                    onChange={(e) => setRememberAsDefaults(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  Сохранить эти реквизиты как предзаполненные по умолчанию для объекта
                </label>
              </div>
            )}
          </section>

          {/* Unnamed single-material block (Requirement 7: NO block title, NO "add item" button) */}
          <section className="border-t border-slate-200 pt-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Код ЛРВ *
                </label>
                <input
                  type="text"
                  list="ic-lrv-codes-list"
                  value={lrvCode}
                  onChange={(e) => handleLrvCodeChange(e.target.value)}
                  placeholder="Выберите код ЛРВ"
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-mono text-slate-900"
                />
                <datalist id="ic-lrv-codes-list">
                  {facilityLrvItems.map((l) => (
                    <option key={l.id} value={l.lrvCode}>
                      {l.fullName || l.shortName} · {l.rdCode}
                    </option>
                  ))}
                </datalist>
              </div>

              <div className="md:col-span-6">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Наименование *
                </label>
                <input
                  type="text"
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder="Наименование материала или изделия"
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-900"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Геометрия
                </label>
                <input
                  type="text"
                  value={geometry}
                  onChange={(e) => setGeometry(e.target.value)}
                  placeholder="Например: Ø219×18"
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-800"
                />
              </div>
            </div>
          </section>

          {/* Block: Паспорт/сертификат */}
          <ActCertificatesSection
            certificates={certificates}
            matchedLrv={matchedLrv}
            onChangeCertificate={handleChangeCertificate}
            onAddCertificate={handleAddCertificate}
            onRemoveCertificate={handleRemoveCertificate}
          />

          {/* Block: Документация */}
          <ActDocumentationSection
            supportingDocs={supportingDocs}
            onChangeSupportingDocs={setSupportingDocs}
            facilityId={facilityId}
            libraryDocuments={facilityDocuments}
            attachedDocs={attachedDocs}
            attachedDocIds={attachedDocIds}
            onAttachLibraryDoc={(id) =>
              setAttachedDocIds((prev) => (prev.includes(id) ? prev : [...prev, id]))
            }
            onDetachDoc={(id) =>
              setAttachedDocIds((prev) => prev.filter((x) => x !== id))
            }
            onUploadLocalFile={onUploadDocument}
            onError={(msg) => setError(msg)}
          />

          {/* Block: Ответственные лица комиссии + заключение */}
          <ActCommissionSection
            responsiblePersons={facilityResponsiblePersons}
            commissionMembers={commissionMembers}
            onChangeMembers={setCommissionMembers}
            conclusionText={conclusionText}
            onChangeConclusion={setConclusionText}
          />
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            Отмена
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSubmit(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 transition-colors"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {editingAct ? 'Сохранить изменения' : 'Сохранить черновик'}
            </button>
            {(!editingAct || editingAct.recordStatus === 'DRAFT') && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSubmit(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                Провести акт и зачесть в ЛРВ
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
