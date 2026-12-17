import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CommissionMember,
  IncomingControlAct,
  IncomingControlActItem,
  IncomingControlDocumentMeta,
  IncomingControlFormType,
  IncomingControlHeaderDefaults,
  IncomingControlInspectionMode,
  ResponsiblePerson,
  SupportingDocEntry,
} from '../../types/incomingControl';
import type { FacilityObject, LRVItem } from '../../types/welding';
import { formatApiErrorForUser } from '../../utils/apiErrorTranslator';
import { formatExpectedLrvGeometry } from '../../utils/incomingControlGeometry';
import { resolveEffectiveLrvFields } from '../../utils/materialControlLogic';
import {
  getFacilitySvokCodeList,
  getFacilitySvokRdEntries,
} from '../../utils/svokValidation';
import { rememberQualityDocTitles } from '../../utils/qualityDocTitleHistory';
import { resolveFacilityDocumentNaming } from '../../utils/facilityPassport';
import type { CertificateDraft } from './ActCertificatesSection';
import {
  buildResponsibleAutocompleteSources,
  filterLrvItemsByRdCode,
  formatDateRu,
  normalizeInspectionMode,
  parseSerialNumbersWithRanges,
  resolveLrvValidityForRdChange,
} from './incomingControlHelpers';

const DEFAULT_CONCLUSION =
  'Предъявленные материалы и изделия соответствуют требованиям проектной и нормативной документации, допускаются в монтаж.';

function emptyCertDraft(seed?: Partial<CertificateDraft>): CertificateDraft {
  return {
    key: `cert-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    certificateTitle: 'Паспорт',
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
    certificateTitle: it.certificateTitle?.trim() || 'Паспорт',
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

interface UseIncomingControlActFormParams {
  isOpen: boolean;
  editingAct: IncomingControlAct | null;
  cloneSourceAct?: IncomingControlAct | null;
  activeFacility: FacilityObject | null;
  lrvCatalog: LRVItem[];
  libraryDocuments: IncomingControlDocumentMeta[];
  responsiblePersons: ResponsiblePerson[];
  acts?: IncomingControlAct[];
  headerDefaults: IncomingControlHeaderDefaults;
  suggestNextNumber: (facilityId: string) => Promise<{ suggestedNumber: string; lastNumber?: string }>;
  onSaveHeaderDefaults: (
    facilityId: string,
    nextDefaults: IncomingControlHeaderDefaults
  ) => Promise<void>;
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

export function useIncomingControlActForm({
  isOpen,
  editingAct,
  cloneSourceAct,
  activeFacility,
  lrvCatalog,
  libraryDocuments,
  responsiblePersons,
  acts = [],
  headerDefaults,
  suggestNextNumber,
  onSaveHeaderDefaults,
  onSave,
  onClose,
}: UseIncomingControlActFormParams) {
  const todayIso = new Date().toISOString().slice(0, 10);

  const [actNumber, setActNumber] = useState('');
  const [actDate, setActDate] = useState(todayIso);
  const [formType, setFormType] = useState<IncomingControlFormType>('FORM_2_1');
  const [inspectionMode, setInspectionMode] =
    useState<IncomingControlInspectionMode>('Сплошной');
  const [rdCode, setRdCode] = useState('');

  const [showHeaderRequisites, setShowHeaderRequisites] = useState(false);
  const [orgMinistry, setOrgMinistry] = useState('');
  const [orgTrust, setOrgTrust] = useState('');
  const [orgSmu, setOrgSmu] = useState('');
  const [orgSite, setOrgSite] = useState('');
  const [constructionProject, setConstructionProject] = useState('');
  const [constructionObject, setConstructionObject] = useState('');
  const [pipelineBinding, setPipelineBinding] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [contractOrWaybill, setContractOrWaybill] = useState('');
  const [rdSpecRef, setRdSpecRef] = useState('');
  const [rememberAsDefaults, setRememberAsDefaults] = useState(true);

  const [lrvItemId, setLrvItemId] = useState<string | null>(null);
  const [lrvCode, setLrvCode] = useState('');
  const [productName, setProductName] = useState('');
  const [geometry, setGeometry] = useState('');

  const [certificates, setCertificates] = useState<CertificateDraft[]>([emptyCertDraft()]);
  const [supportingDocs, setSupportingDocs] = useState<SupportingDocEntry[]>([]);
  const [attachedDocIds, setAttachedDocIds] = useState<string[]>([]);
  const [commissionMembers, setCommissionMembers] = useState<CommissionMember[]>([]);
  const [conclusionText, setConclusionText] = useState(DEFAULT_CONCLUSION);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState(false);

  const initialSnapshotRef = useRef<string>('');
  const autoResolvedObjRef = useRef<string>('');

  const facilityId = editingAct?.facilityId || activeFacility?.id || '';
  const objectName = editingAct?.objectName || activeFacility?.name || '';

  const svokEntries = useMemo(
    () => getFacilitySvokRdEntries(activeFacility ? [activeFacility] : [], objectName),
    [activeFacility, objectName]
  );

  const allowedRdCodes = useMemo(
    () => getFacilitySvokCodeList(activeFacility ? [activeFacility] : [], objectName),
    [activeFacility, objectName]
  );

  const facilityLrvItems = useMemo(() => {
    if (!facilityId) return lrvCatalog;
    return lrvCatalog.filter((it) => !it.facilityId || it.facilityId === facilityId);
  }, [facilityId, lrvCatalog]);

  const filteredLrvItems = useMemo(
    () => filterLrvItemsByRdCode(facilityLrvItems, rdCode),
    [facilityLrvItems, rdCode]
  );

  const matchedLrv = useMemo(() => {
    if (lrvItemId) {
      const byId = filteredLrvItems.find((l) => l.id === lrvItemId);
      if (byId) return byId;
    }
    const cleanCode = lrvCode.trim().toLowerCase();
    if (!cleanCode) return null;
    return (
      filteredLrvItems.find((l) => l.lrvCode.trim().toLowerCase() === cleanCode) ||
      null
    );
  }, [filteredLrvItems, lrvCode, lrvItemId]);

  const facilityDocuments = useMemo(
    () => libraryDocuments.filter((d) => !facilityId || d.facilityId === facilityId),
    [facilityId, libraryDocuments]
  );

  const facilityResponsiblePersons = useMemo(
    () => responsiblePersons.filter((p) => !facilityId || p.facilityId === facilityId),
    [facilityId, responsiblePersons]
  );

  const responsibleAutocompleteSources = useMemo(
    () =>
      buildResponsibleAutocompleteSources({
        responsiblePersons: facilityResponsiblePersons,
        acts,
        activeFacility,
        headerDefaults,
      }),
    [activeFacility, acts, facilityResponsiblePersons, headerDefaults]
  );

  const buildSnapshot = useCallback(
    () =>
      JSON.stringify({
        actNumber,
        actDate,
        formType,
        inspectionMode,
        rdCode,
        orgMinistry,
        orgTrust,
        orgSmu,
        orgSite,
        constructionProject,
        constructionObject,
        pipelineBinding,
        supplierName,
        contractOrWaybill,
        rdSpecRef,
        lrvCode,
        productName,
        geometry,
        certificates: certificates.map(({ key: _k, ...rest }) => rest),
        supportingDocs: supportingDocs.map(({ id: _i, ...rest }) => rest),
        attachedDocIds,
        commissionMembers,
        conclusionText,
      }),
    [
      actDate,
      actNumber,
      attachedDocIds,
      certificates,
      commissionMembers,
      conclusionText,
      constructionObject,
      constructionProject,
      contractOrWaybill,
      formType,
      geometry,
      inspectionMode,
      lrvCode,
      orgMinistry,
      orgSite,
      orgSmu,
      orgTrust,
      pipelineBinding,
      productName,
      rdCode,
      rdSpecRef,
      supplierName,
      supportingDocs,
    ]
  );

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setShowUnsavedConfirm(false);
    const source = editingAct || cloneSourceAct || null;
    const isEdit = Boolean(editingAct);

    if (source) {
      const firstItem = source.items[0];
      const initRd = source.rdCode || firstItem?.rdCode || '';
      const initActDate = isEdit ? source.actDate : todayIso;
      const initMinistry = source.orgMinistry ?? (headerDefaults.orgMinistry || '');
      const initTrust = source.orgTrust ?? headerDefaults.orgTrust;
      const initSmu = source.orgSmu ?? headerDefaults.orgSmu;
      const initSite = source.orgSite ?? headerDefaults.orgSite;
      const initProject = source.constructionProject ?? headerDefaults.constructionProject;
      const initObj =
        source.constructionObject ?? (headerDefaults.constructionObject || objectName);
      autoResolvedObjRef.current = initObj;
      const initBinding = source.pipelineBinding ?? (headerDefaults.pipelineBinding || '');
      const initSupplier = source.supplierName || '';
      const initWaybill = source.contractOrWaybill || '';
      const initRdSpecRef = source.rdSpecRef || '';
      const initLrvCode = firstItem?.lrvCode || '';
      const initProdName = firstItem?.productName || '';
      const initGeom = firstItem?.geometry || '';

      const initCerts = actItemsToCertDrafts(source.items);
      const initSupp = (source.supportingDocs || []).map((d, i) => ({
        ...d,
        id: isEdit ? d.id : `sdoc-clone-${Date.now()}-${i}`,
      }));
      const initAttached = isEdit ? (source.documents || []).map((d) => d.id) : [];
      const initCommission = (source.commissionMembers || []).map((m) => ({ ...m }));
      const initConclusion = source.conclusionText || DEFAULT_CONCLUSION;

      setActNumber(isEdit ? source.actNumber : '');
      setActDate(initActDate);
      setFormType(source.formType);
      setInspectionMode(normalizeInspectionMode(source.inspectionType));
      setRdCode(initRd);
      setOrgMinistry(initMinistry);
      setOrgTrust(initTrust);
      setOrgSmu(initSmu);
      setOrgSite(initSite);
      setConstructionProject(initProject);
      setConstructionObject(initObj);
      setPipelineBinding(initBinding);
      setSupplierName(initSupplier);
      setContractOrWaybill(initWaybill);
      setRdSpecRef(initRdSpecRef);
      setShowHeaderRequisites(false);
      setRememberAsDefaults(!isEdit);
      setLrvItemId(firstItem?.lrvItemId || null);
      setLrvCode(initLrvCode);
      setProductName(initProdName);
      setGeometry(initGeom);
      setCertificates(initCerts);
      setSupportingDocs(initSupp);
      setAttachedDocIds(initAttached);
      setCommissionMembers(initCommission);
      setConclusionText(initConclusion);

      initialSnapshotRef.current = JSON.stringify({
        actNumber: isEdit ? source.actNumber : '',
        actDate: initActDate,
        formType: source.formType,
        inspectionMode: normalizeInspectionMode(source.inspectionType),
        rdCode: initRd,
        orgMinistry: initMinistry,
        orgTrust: initTrust,
        orgSmu: initSmu,
        orgSite: initSite,
        constructionProject: initProject,
        constructionObject: initObj,
        pipelineBinding: initBinding,
        supplierName: initSupplier,
        contractOrWaybill: initWaybill,
        rdSpecRef: initRdSpecRef,
        lrvCode: initLrvCode,
        productName: initProdName,
        geometry: initGeom,
        certificates: initCerts.map(({ key: _k, ...rest }) => rest),
        supportingDocs: initSupp.map(({ id: _i, ...rest }) => rest),
        attachedDocIds: initAttached,
        commissionMembers: initCommission,
        conclusionText: initConclusion,
      });

      if (!isEdit && facilityId) {
        void suggestNextNumber(facilityId).then(({ suggestedNumber }) => {
          setActNumber((prev) => {
            if (prev) return prev;
            const snap = JSON.parse(initialSnapshotRef.current || '{}');
            snap.actNumber = suggestedNumber;
            initialSnapshotRef.current = JSON.stringify(snap);
            return suggestedNumber;
          });
        });
      }
    } else {
      const passportNaming = resolveFacilityDocumentNaming(activeFacility, '');
      const initMinistry = headerDefaults.orgMinistry || '';
      const initTrust = headerDefaults.orgTrust || passportNaming.contractorName || '';
      const initProject =
        headerDefaults.constructionProject || passportNaming.projectName || '';
      const initObj =
        headerDefaults.constructionObject ||
        passportNaming.objectWithSubobject ||
        objectName;
      autoResolvedObjRef.current = initObj;
      const initBinding = headerDefaults.pipelineBinding || '';
      const initCerts = [emptyCertDraft()];

      setActNumber('');
      setActDate(todayIso);
      setFormType('FORM_2_1');
      setInspectionMode('Сплошной');
      setRdCode('');
      setOrgMinistry(initMinistry);
      setOrgTrust(initTrust);
      setOrgSmu(headerDefaults.orgSmu);
      setOrgSite(headerDefaults.orgSite);
      setConstructionProject(initProject);
      setConstructionObject(initObj);
      setPipelineBinding(initBinding);
      setSupplierName('');
      setContractOrWaybill('');
      setRdSpecRef('');
      setShowHeaderRequisites(
        !initTrust && !headerDefaults.orgSmu && !initProject
      );
      setRememberAsDefaults(true);
      setLrvItemId(null);
      setLrvCode('');
      setProductName('');
      setGeometry('');
      setCertificates(initCerts);
      setSupportingDocs([]);
      setAttachedDocIds([]);
      setCommissionMembers([]);
      setConclusionText(DEFAULT_CONCLUSION);

      initialSnapshotRef.current = JSON.stringify({
        actNumber: '',
        actDate: todayIso,
        formType: 'FORM_2_1',
        inspectionMode: 'Сплошной',
        rdCode: '',
        orgMinistry: initMinistry,
        orgTrust: initTrust,
        orgSmu: headerDefaults.orgSmu,
        orgSite: headerDefaults.orgSite,
        constructionProject: initProject,
        constructionObject: initObj,
        pipelineBinding: initBinding,
        supplierName: '',
        contractOrWaybill: '',
        rdSpecRef: '',
        lrvCode: '',
        productName: '',
        geometry: '',
        certificates: initCerts.map(({ key: _k, ...rest }) => rest),
        supportingDocs: [],
        attachedDocIds: [],
        commissionMembers: [],
        conclusionText: DEFAULT_CONCLUSION,
      });

      if (facilityId) {
        void suggestNextNumber(facilityId).then(({ suggestedNumber }) => {
          setActNumber((prev) => {
            if (prev) return prev;
            const snap = JSON.parse(initialSnapshotRef.current || '{}');
            snap.actNumber = suggestedNumber;
            initialSnapshotRef.current = JSON.stringify(snap);
            return suggestedNumber;
          });
        });
      }
    }
  }, [
    activeFacility,
    cloneSourceAct,
    editingAct,
    facilityId,
    headerDefaults,
    isOpen,
    objectName,
    suggestNextNumber,
    todayIso,
  ]);

  const isDirty = useMemo(() => {
    if (!isOpen || !initialSnapshotRef.current) return false;
    return buildSnapshot() !== initialSnapshotRef.current;
  }, [buildSnapshot, isOpen]);

  const requestClose = useCallback(() => {
    if (saving) return;
    if (isDirty && !showUnsavedConfirm) {
      setShowUnsavedConfirm(true);
      return;
    }
    onClose();
  }, [isDirty, onClose, saving, showUnsavedConfirm]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        requestClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, requestClose]);

  const syncConstructionObjectForRd = useCallback(
    (nextRd: string) => {
      if (editingAct || headerDefaults.constructionObject) return;
      const resolved = resolveFacilityDocumentNaming(activeFacility, nextRd);
      const nextObj = resolved.objectWithSubobject || objectName;
      setConstructionObject((prev) => {
        if (!prev.trim() || prev === autoResolvedObjRef.current || prev === objectName) {
          autoResolvedObjRef.current = nextObj;
          return nextObj;
        }
        return prev;
      });
    },
    [activeFacility, editingAct, headerDefaults.constructionObject, objectName]
  );

  const handleRdCodeChange = useCallback(
    (nextRd: string) => {
      setRdCode(nextRd);
      syncConstructionObjectForRd(nextRd);

      const { shouldClear, matchedValidItem } = resolveLrvValidityForRdChange({
        nextRdCode: nextRd,
        currentLrvCode: lrvCode,
        currentLrvItemId: lrvItemId,
        facilityLrvItems,
      });

      if (shouldClear) {
        const prevMatchedEff = matchedLrv
          ? resolveEffectiveLrvFields(matchedLrv).effective
          : null;
        const prevAutoName = prevMatchedEff
          ? (prevMatchedEff.fullName || prevMatchedEff.shortName || '').trim()
          : '';
        const prevAutoGeom = matchedLrv ? formatExpectedLrvGeometry(matchedLrv) : '';

        setLrvItemId(null);
        setLrvCode('');
        if (prevAutoName) {
          setProductName((prev) => (prev.trim() === prevAutoName ? '' : prev));
        }
        if (prevAutoGeom) {
          setGeometry((prev) => (prev.trim() === prevAutoGeom ? '' : prev));
        }
      } else if (matchedValidItem && matchedValidItem.id !== lrvItemId) {
        setLrvItemId(matchedValidItem.id);
      }
    },
    [
      facilityLrvItems,
      lrvCode,
      lrvItemId,
      matchedLrv,
      syncConstructionObjectForRd,
    ]
  );

  const handleLrvCodeChange = (rawValue: string, selectedItemId?: string) => {
    setLrvCode(rawValue);
    const trimmed = rawValue.trim().toLowerCase();
    const matched =
      (selectedItemId
        ? filteredLrvItems.find((l) => l.id === selectedItemId)
        : undefined) ||
      filteredLrvItems.find((l) => l.lrvCode.trim().toLowerCase() === trimmed);

    if (!matched) {
      setLrvItemId(null);
      return;
    }

    const { effective } = resolveEffectiveLrvFields(matched);
    setLrvItemId(matched.id);
    if (matched.rdCode && !rdCode.trim()) {
      setRdCode(matched.rdCode);
      syncConstructionObjectForRd(matched.rdCode);
    }
    setProductName(effective.fullName || effective.shortName || '');
    const geom = formatExpectedLrvGeometry(matched);
    if (geom) setGeometry(geom);

    setCertificates((prev) =>
      prev.map((c, idx) =>
        idx === 0
          ? {
              ...c,
              unit: matched.unit || c.unit,
              manufacturingNtd: c.manufacturingNtd || effective.ntd || '',
              manufacturer: c.manufacturer || effective.manufacturer || '',
            }
          : c
      )
    );
  };

  const handleAddCertificate = () => {
    const last = certificates[certificates.length - 1];
    const eff = matchedLrv ? resolveEffectiveLrvFields(matchedLrv).effective : null;
    setCertificates((prev) => [
      ...prev,
      emptyCertDraft({
        certificateTitle: last?.certificateTitle || 'Паспорт',
        unit: last?.unit || matchedLrv?.unit || 'шт',
        manufacturingNtd: last?.manufacturingNtd || eff?.ntd || '',
        manufacturingNtd2: last?.manufacturingNtd2 || '',
        manufacturer: last?.manufacturer || eff?.manufacturer || '',
      }),
    ]);
  };

  const handleChangeCertificate = (key: string, patch: Partial<CertificateDraft>) => {
    setCertificates((prev) => prev.map((c) => (c.key === key ? { ...c, ...patch } : c)));
  };

  const handleRemoveCertificate = (key: string) => {
    setCertificates((prev) => (prev.length > 1 ? prev.filter((c) => c.key !== key) : prev));
  };

  const handleAttachLibraryDoc = useCallback((id: string) => {
    setAttachedDocIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);

  const handleDetachDoc = useCallback((id: string) => {
    setAttachedDocIds((prev) => prev.filter((x) => x !== id));
  }, []);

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
      if (cert.certificateDate && actDate && cert.certificateDate > actDate) {
        setError(
          `Сертификат № ${i + 1}: дата сертификата (${formatDateRu(cert.certificateDate)}) не может быть позже даты акта входного контроля (${formatDateRu(actDate)}).`
        );
        return;
      }
      const serials = parseSerialNumbersWithRanges(cert.serialNumbersText);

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
        certificateTitle: cert.certificateTitle.trim() || 'Паспорт',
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
        rejectionReason:
          cert.verdict === 'rejected' ? cert.rejectionReason.trim() || undefined : undefined,
        sortOrder: i,
      });
    }

    setSaving(true);
    try {
      rememberQualityDocTitles(builtItems.map((it) => it.certificateTitle));
      const nextDefaults: IncomingControlHeaderDefaults = {
        orgMinistry: orgMinistry.trim(),
        orgTrust: orgTrust.trim(),
        orgSmu: orgSmu.trim(),
        orgSite: orgSite.trim(),
        constructionProject: constructionProject.trim(),
        constructionObject: constructionObject.trim(),
        pipelineBinding: pipelineBinding.trim(),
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
        orgMinistry: nextDefaults.orgMinistry || undefined,
        orgTrust: nextDefaults.orgTrust || undefined,
        orgSmu: nextDefaults.orgSmu || undefined,
        orgSite: nextDefaults.orgSite || undefined,
        constructionProject: nextDefaults.constructionProject || undefined,
        constructionObject: nextDefaults.constructionObject || undefined,
        pipelineBinding: nextDefaults.pipelineBinding || undefined,
        supplierName:
          formType === 'FORM_3_3' ? undefined : supplierName.trim() || undefined,
        contractOrWaybill:
          formType === 'FORM_3_3' ? undefined : contractOrWaybill.trim() || undefined,
        rdSpecRef:
          formType === 'FORM_3_3' ? undefined : rdSpecRef.trim() || undefined,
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
      setError(
        formatApiErrorForUser(err, 'Не удалось сохранить акт входного контроля.')
      );
    } finally {
      setSaving(false);
    }
  };

  const attachedDocs = attachedDocIds
    .map((id) => libraryDocuments.find((d) => d.id === id))
    .filter((d): d is IncomingControlDocumentMeta => Boolean(d));

  return {
    facilityId,
    objectName,
    allowedRdCodes,
    svokEntries,
    facilityLrvItems: filteredLrvItems,
    allFacilityLrvCount: facilityLrvItems.length,
    matchedLrv,
    facilityDocuments,
    facilityResponsiblePersons,
    responsibleAutocompleteSources,
    actNumber,
    setActNumber,
    actDate,
    setActDate,
    formType,
    setFormType,
    inspectionMode,
    setInspectionMode,
    rdCode,
    setRdCode: handleRdCodeChange,
    showHeaderRequisites,
    setShowHeaderRequisites,
    orgMinistry,
    setOrgMinistry,
    orgTrust,
    setOrgTrust,
    orgSmu,
    setOrgSmu,
    orgSite,
    setOrgSite,
    constructionProject,
    setConstructionProject,
    constructionObject,
    setConstructionObject,
    pipelineBinding,
    setPipelineBinding,
    supplierName,
    setSupplierName,
    contractOrWaybill,
    setContractOrWaybill,
    rdSpecRef,
    setRdSpecRef,
    rememberAsDefaults,
    setRememberAsDefaults,
    lrvCode,
    handleLrvCodeChange,
    productName,
    setProductName,
    geometry,
    setGeometry,
    certificates,
    handleAddCertificate,
    handleChangeCertificate,
    handleRemoveCertificate,
    supportingDocs,
    setSupportingDocs,
    attachedDocs,
    attachedDocIds,
    handleAttachLibraryDoc,
    handleDetachDoc,
    commissionMembers,
    setCommissionMembers,
    conclusionText,
    setConclusionText,
    saving,
    error,
    setError,
    showUnsavedConfirm,
    setShowUnsavedConfirm,
    requestClose,
    handleSubmit,
  };
}
