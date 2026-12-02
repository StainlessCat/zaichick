import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Link2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  DEFAULT_COMMISSION_ROLES,
  IC_DOC_TYPE_LABELS,
  IC_FORM_TYPE_LABELS,
  IC_INSPECTION_TYPE_OPTIONS,
  type CommissionMember,
  type CommissionTemplate,
  type IncomingControlAct,
  type IncomingControlActItem,
  type IncomingControlDocScope,
  type IncomingControlDocType,
  type IncomingControlDocumentMeta,
  type IncomingControlFormType,
} from '../../types/incomingControl';
import {
  LRV_UNIT_OPTIONS,
  type FacilityObject,
  type LRVItem,
  type LrvUnit,
} from '../../types/welding';

interface IncomingControlActModalProps {
  isOpen: boolean;
  editingAct: IncomingControlAct | null;
  facilities: FacilityObject[];
  defaultFacilityId?: string;
  lrvCatalog: LRVItem[];
  libraryDocs: IncomingControlDocumentMeta[];
  commissions: CommissionTemplate[];
  onClose: () => void;
  onSuggestNextNumber: (facilityId: string) => Promise<{ suggestedNumber: string; lastNumber?: string }>;
  onUploadDocument: (params: {
    file: File;
    facilityId: string;
    scope: IncomingControlDocScope;
    docType: IncomingControlDocType;
    docNumber?: string;
    docDate?: string;
    issuer?: string;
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
}

function createEmptyItem(idx: number): IncomingControlActItem {
  return {
    id: `row-${Date.now()}-${idx}`,
    lrvItemId: null,
    lrvCode: '',
    rdCode: '',
    productName: '',
    quantity: 1,
    unit: 'шт',
    secondaryQtyNote: '',
    certificateNumber: '',
    certificateDate: '',
    manufacturingNtd: '',
    manufacturer: '',
    heatNumber: '',
    batchNumber: '',
    bundleNumber: '',
    serialNumbers: [],
    verdict: 'accepted',
    rejectionReason: '',
    notes: '',
    sortOrder: idx,
  };
}

export const IncomingControlActModal: React.FC<IncomingControlActModalProps> = ({
  isOpen,
  editingAct,
  facilities,
  defaultFacilityId,
  lrvCatalog,
  libraryDocs,
  commissions,
  onClose,
  onSuggestNextNumber,
  onUploadDocument,
  onSave,
}) => {
  const initialFacilityId =
    editingAct?.facilityId || defaultFacilityId || facilities[0]?.id || '';

  const [facilityId, setFacilityId] = useState(initialFacilityId);
  const [actNumber, setActNumber] = useState('');
  const [suggestedHint, setSuggestedHint] = useState<{ suggestedNumber: string; lastNumber?: string } | null>(null);
  const [actDate, setActDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [formType, setFormType] = useState<IncomingControlFormType>('FORM_2_1');
  const [inspectionType, setInspectionType] = useState(IC_INSPECTION_TYPE_OPTIONS[0]);
  const [supplierName, setSupplierName] = useState('');
  const [contractOrWaybill, setContractOrWaybill] = useState('');
  const [otkCodes, setOtkCodes] = useState('');
  const [rdSpecRef, setRdSpecRef] = useState('');
  const [conclusionText, setConclusionText] = useState(
    'Предъявленная продукция соответствует требованиям рабочей и нормативно-технической документации и допущена к применению в строительстве.'
  );
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<IncomingControlActItem[]>([createEmptyItem(0)]);
  const [commissionMembers, setCommissionMembers] = useState<CommissionMember[]>(
    DEFAULT_COMMISSION_ROLES.map((m) => ({ ...m }))
  );
  const [attachedDocs, setAttachedDocs] = useState<IncomingControlDocumentMeta[]>([]);
  const [selectedLibraryDocId, setSelectedLibraryDocId] = useState('');
  const [localUploadType, setLocalUploadType] = useState<IncomingControlDocType>('SIGNED_ACT');
  const [uploadingFile, setUploadingFile] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const localFileRef = useRef<HTMLInputElement>(null);

  const selectedFacility = useMemo(
    () => facilities.find((f) => f.id === facilityId) || facilities[0],
    [facilities, facilityId]
  );

  const facilityLrvItems = useMemo(() => {
    if (!selectedFacility) return lrvCatalog;
    const facRds = new Set((selectedFacility.rdCodes || []).map((r) => r.code.trim()));
    return lrvCatalog.filter(
      (item) =>
        item.status !== 'archived' &&
        (item.facilityId === selectedFacility.id ||
          item.objectName === selectedFacility.name ||
          facRds.has(item.rdCode))
    );
  }, [lrvCatalog, selectedFacility]);

  const facilityCommissions = useMemo(
    () => commissions.filter((c) => c.facilityId === facilityId),
    [commissions, facilityId]
  );

  const facilityLibraryDocs = useMemo(
    () =>
      libraryDocs.filter(
        (d) =>
          d.scope === 'LIBRARY' &&
          (!facilityId || d.facilityId === facilityId) &&
          !attachedDocs.some((a) => a.id === d.id)
      ),
    [attachedDocs, facilityId, libraryDocs]
  );

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (editingAct) {
      setFacilityId(editingAct.facilityId);
      setActNumber(editingAct.actNumber);
      setActDate(editingAct.actDate);
      setFormType(editingAct.formType);
      setInspectionType(editingAct.inspectionType || IC_INSPECTION_TYPE_OPTIONS[0]);
      setSupplierName(editingAct.supplierName || '');
      setContractOrWaybill(editingAct.contractOrWaybill || '');
      setOtkCodes(editingAct.otkCodes || '');
      setRdSpecRef(editingAct.rdSpecRef || '');
      setConclusionText(editingAct.conclusionText || '');
      setNotes(editingAct.notes || '');
      setItems(
        editingAct.items.length > 0
          ? editingAct.items.map((it) => ({ ...it, serialNumbers: [...(it.serialNumbers || [])] }))
          : [createEmptyItem(0)]
      );
      setCommissionMembers(
        editingAct.commissionMembers.length > 0
          ? editingAct.commissionMembers.map((m) => ({ ...m }))
          : DEFAULT_COMMISSION_ROLES.map((m) => ({ ...m }))
      );
      setAttachedDocs(editingAct.documents || []);
      setSuggestedHint(null);
    } else {
      const targetFac = defaultFacilityId || facilities[0]?.id || '';
      setFacilityId(targetFac);
      setActNumber('');
      setActDate(new Date().toISOString().slice(0, 10));
      setFormType('FORM_2_1');
      setInspectionType(IC_INSPECTION_TYPE_OPTIONS[0]);
      setSupplierName('');
      setContractOrWaybill('');
      setOtkCodes('');
      setRdSpecRef('');
      setConclusionText(
        'Предъявленная продукция соответствует требованиям рабочей и нормативно-технической документации и допущена к применению в строительстве.'
      );
      setNotes('');
      setItems([createEmptyItem(0)]);
      setAttachedDocs([]);
      const defaultTpl =
        commissions.find((c) => c.facilityId === targetFac && c.isDefault) ||
        commissions.find((c) => c.facilityId === targetFac);
      setCommissionMembers(
        defaultTpl && defaultTpl.members.length > 0
          ? defaultTpl.members.map((m) => ({ ...m }))
          : DEFAULT_COMMISSION_ROLES.map((m) => ({ ...m }))
      );
    }
  }, [commissions, defaultFacilityId, editingAct, facilities, isOpen]);

  useEffect(() => {
    if (!isOpen || editingAct || !facilityId) return;
    let cancelled = false;
    void onSuggestNextNumber(facilityId).then((hint) => {
      if (cancelled) return;
      setSuggestedHint(hint);
      setActNumber((prev) => (prev.trim() ? prev : hint.suggestedNumber));
    });
    return () => {
      cancelled = true;
    };
  }, [editingAct, facilityId, isOpen, onSuggestNextNumber]);

  const handleFacilityChange = (nextFacId: string) => {
    setFacilityId(nextFacId);
    if (!editingAct) {
      setActNumber('');
      const defaultTpl =
        commissions.find((c) => c.facilityId === nextFacId && c.isDefault) ||
        commissions.find((c) => c.facilityId === nextFacId);
      if (defaultTpl && defaultTpl.members.length > 0) {
        setCommissionMembers(defaultTpl.members.map((m) => ({ ...m })));
      }
    }
  };

  const handleSelectLrvForItem = (idx: number, lrvCodeOrId: string) => {
    const matched = facilityLrvItems.find(
      (l) => l.id === lrvCodeOrId || l.lrvCode === lrvCodeOrId
    );
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        if (!matched) {
          return { ...it, lrvCode: lrvCodeOrId, lrvItemId: null };
        }
        return {
          ...it,
          lrvItemId: matched.id,
          lrvCode: matched.lrvCode,
          rdCode: matched.rdCode,
          productName: it.productName || matched.fullName || matched.shortName,
          unit: matched.unit || it.unit,
          manufacturingNtd: it.manufacturingNtd || matched.ntd || '',
          manufacturer: it.manufacturer || matched.manufacturer || '',
        };
      })
    );
  };

  const updateItem = <K extends keyof IncomingControlActItem>(
    idx: number,
    key: K,
    value: IncomingControlActItem[K]
  ) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, [key]: value } : it)));
  };

  const handleUploadLocalFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    if (!picked) return;
    const effFac = facilityId || facilities[0]?.id || '';
    if (!effFac) {
      setError('Сначала выберите объект строительства');
      return;
    }
    setUploadingFile(true);
    setError(null);
    try {
      const uploaded = await onUploadDocument({
        file: picked,
        facilityId: effFac,
        scope: 'ACT_LOCAL',
        docType: localUploadType,
        title: `${IC_DOC_TYPE_LABELS[localUploadType]} · ${picked.name}`,
      });
      setAttachedDocs((prev) => [...prev, uploaded]);
      if (localFileRef.current) localFileRef.current.value = '';
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить файл');
    } finally {
      setUploadingFile(false);
    }
  };

  const handleAttachLibraryDoc = () => {
    if (!selectedLibraryDocId) return;
    const doc = libraryDocs.find((d) => d.id === selectedLibraryDocId);
    if (doc && !attachedDocs.some((a) => a.id === doc.id)) {
      setAttachedDocs((prev) => [...prev, doc]);
    }
    setSelectedLibraryDocId('');
  };

  const handleSubmit = async (conductImmediately: boolean) => {
    setError(null);
    if (!selectedFacility) {
      setError('Выберите объект строительства');
      return;
    }
    if (!actNumber.trim()) {
      setError('Укажите номер акта входного контроля');
      return;
    }
    if (!actDate) {
      setError('Укажите дату акта');
      return;
    }
    const validItems = items.filter((it) => it.lrvCode.trim() && it.productName.trim());
    if (validItems.length === 0) {
      setError('Добавьте хотя бы одну позицию с кодом ЛРВ и наименованием продукции');
      return;
    }
    for (const it of validItems) {
      if (!Number.isFinite(Number(it.quantity)) || Number(it.quantity) <= 0) {
        setError(`Количество по позиции ЛРВ ${it.lrvCode} должно быть больше нуля`);
        return;
      }
    }

    setSaving(true);
    try {
      await onSave({
        id: editingAct?.id,
        version: editingAct?.version,
        facilityId: selectedFacility.id,
        objectName: selectedFacility.name,
        actNumber: actNumber.trim(),
        actDate,
        formType,
        inspectionType,
        supplierName: supplierName.trim() || undefined,
        contractOrWaybill: contractOrWaybill.trim() || undefined,
        otkCodes: otkCodes.trim() || undefined,
        rdSpecRef: rdSpecRef.trim() || undefined,
        commissionMembers,
        conclusionText: conclusionText.trim() || undefined,
        notes: notes.trim() || undefined,
        items: validItems.map((it, idx) => ({ ...it, sortOrder: idx })),
        documentIds: attachedDocs.map((d) => d.id),
        conductImmediately,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения акта ВК');
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3">
      <div className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {editingAct
                ? `Редактирование акта ВК № ${editingAct.actNumber}`
                : 'Новый акт входного контроля'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Оформление акта с привязкой позиций к кодам ЛРВ и переиспользуемой библиотеке
              сертификатов
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Закрыть окно"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
          {/* Шапка акта */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Объект строительства
              </label>
              <select
                value={facilityId}
                onChange={(e) => handleFacilityChange(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-900 focus:border-[#1e3799] focus:outline-none"
              >
                {facilities.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Форма бланка</label>
              <select
                value={formType}
                onChange={(e) => setFormType(e.target.value as IncomingControlFormType)}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-900 focus:border-[#1e3799] focus:outline-none"
              >
                <option value="FORM_2_1">{IC_FORM_TYPE_LABELS.FORM_2_1}</option>
                <option value="FORM_3_3">{IC_FORM_TYPE_LABELS.FORM_3_3}</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Дата акта</label>
              <input
                type="date"
                value={actDate}
                onChange={(e) => setActDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-900 tabular-nums focus:border-[#1e3799] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Номер акта ВК</label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={actNumber}
                  onChange={(e) => setActNumber(e.target.value)}
                  placeholder="Напр. 191 или 16265"
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-2 font-mono text-xs text-slate-900 focus:border-[#1e3799] focus:outline-none"
                />
                {!editingAct && suggestedHint && (
                  <button
                    type="button"
                    onClick={() => setActNumber(suggestedHint.suggestedNumber)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                    title="Подставить следующий номер по объекту"
                  >
                    <Sparkles className="h-3 w-3 text-[#1e3799]" />
                    <span className="font-mono">{suggestedHint.suggestedNumber}</span>
                  </button>
                )}
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Вид контроля</label>
              <select
                value={inspectionType}
                onChange={(e) => setInspectionType(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-900 focus:border-[#1e3799] focus:outline-none"
              >
                {IC_INSPECTION_TYPE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Поставщик</label>
              <input
                type="text"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="Наименование поставщика или филиала"
                className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-900 focus:border-[#1e3799] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Накладная / ТТН / договор
              </label>
              <input
                type="text"
                value={contractOrWaybill}
                onChange={(e) => setContractOrWaybill(e.target.value)}
                placeholder="№ и дата ТТН, УПД или договора"
                className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-900 focus:border-[#1e3799] focus:outline-none"
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Ссылка на спецификацию РД
              </label>
              <input
                type="text"
                value={rdSpecRef}
                onChange={(e) => setRdSpecRef(e.target.value)}
                placeholder="Напр. 0092.049...-ТХ1.СО5 л. 5 поз. 28"
                className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-900 focus:border-[#1e3799] focus:outline-none"
              />
            </div>
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Коды ОТК для сварочных материалов
              </label>
              <input
                type="text"
                value={otkCodes}
                onChange={(e) => setOtkCodes(e.target.value)}
                placeholder="Напр. ЛГСС-РД-9348..9393"
                className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-900 focus:border-[#1e3799] focus:outline-none"
              />
            </div>
          </div>

          {/* Строки акта (строго минимальный состав полей) */}
          <div className="border-t border-slate-200 pt-4">
            <div className="mb-2.5 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Позиции акта по кодам ЛРВ
                </h3>
                <p className="text-xs text-slate-500">
                  Указываются только реквизиты для бланка акта и идентификации изделия: код ЛРВ,
                  наименование, количество, сертификат, НТД и заводские / партийные номера.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setItems((prev) => [...prev, createEmptyItem(prev.length)])}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Добавить строку</span>
              </button>
            </div>

            <div className="space-y-3">
              {items.map((item, idx) => {
                const matchedLrv = facilityLrvItems.find(
                  (l) => l.id === item.lrvItemId || l.lrvCode === item.lrvCode
                );
                return (
                  <div
                    key={item.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/50 p-3"
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                        <span className="font-mono">Позиция #{idx + 1}</span>
                        {matchedLrv && (
                          <span className="font-normal text-slate-500">
                            · Шифр РД: {matchedLrv.rdCode} · По спец.: {matchedLrv.specQty}{' '}
                            {matchedLrv.unit} · Принято: {matchedLrv.acceptedQty ?? 0}{' '}
                            {matchedLrv.unit}
                          </span>
                        )}
                      </div>
                      {items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          title="Удалить позицию"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-6">
                      <div className="md:col-span-2">
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          Код ЛРВ из базы проекта
                        </label>
                        <input
                          list={`lrv-options-${idx}`}
                          value={item.lrvCode}
                          onChange={(e) => handleSelectLrvForItem(idx, e.target.value)}
                          placeholder="Введите или выберите код ЛРВ"
                          className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-[#1e3799] focus:outline-none"
                        />
                        <datalist id={`lrv-options-${idx}`}>
                          {facilityLrvItems.map((l) => (
                            <option key={l.id} value={l.lrvCode}>
                              {l.shortName} · {l.rdCode}
                            </option>
                          ))}
                        </datalist>
                      </div>

                      <div className="md:col-span-4">
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          Наименование продукции по сертификату
                        </label>
                        <input
                          type="text"
                          value={item.productName}
                          onChange={(e) => updateItem(idx, 'productName', e.target.value)}
                          placeholder="Напр. Труба БШ-С-219,0х18,0-К48-t60/60 или Электроды Nittetsu L-60LT Ø 3,2 мм"
                          className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#1e3799] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          Количество
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={item.quantity}
                          onChange={(e) =>
                            updateItem(idx, 'quantity', Number(e.target.value) || 0)
                          }
                          className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 tabular-nums focus:border-[#1e3799] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          Ед. изм.
                        </label>
                        <select
                          value={item.unit}
                          onChange={(e) => updateItem(idx, 'unit', e.target.value as LrvUnit)}
                          className="w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-[#1e3799] focus:outline-none"
                        >
                          {LRV_UNIT_OPTIONS.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          Доп. мера (длина / масса)
                        </label>
                        <input
                          type="text"
                          value={item.secondaryQtyNote || ''}
                          onChange={(e) => updateItem(idx, 'secondaryQtyNote', e.target.value)}
                          placeholder="Напр. L=26 м, m=2,366 т"
                          className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#1e3799] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          № сертификата / паспорта
                        </label>
                        <input
                          type="text"
                          value={item.certificateNumber}
                          onChange={(e) => updateItem(idx, 'certificateNumber', e.target.value)}
                          placeholder="Напр. 04-4909"
                          className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-[#1e3799] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          Дата сертификата
                        </label>
                        <input
                          type="date"
                          value={item.certificateDate || ''}
                          onChange={(e) => updateItem(idx, 'certificateDate', e.target.value)}
                          className="w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 tabular-nums focus:border-[#1e3799] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          НТД изготовления
                        </label>
                        <input
                          type="text"
                          value={item.manufacturingNtd}
                          onChange={(e) => updateItem(idx, 'manufacturingNtd', e.target.value)}
                          placeholder="ГОСТ / ТУ / ОСТ"
                          className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#1e3799] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          Завод-изготовитель
                        </label>
                        <input
                          type="text"
                          value={item.manufacturer || ''}
                          onChange={(e) => updateItem(idx, 'manufacturer', e.target.value)}
                          placeholder="АО «СТЗ», Nippon Steel"
                          className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#1e3799] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          Плавка
                        </label>
                        <input
                          type="text"
                          value={item.heatNumber || ''}
                          onChange={(e) => updateItem(idx, 'heatNumber', e.target.value)}
                          placeholder="Напр. 2470"
                          className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-[#1e3799] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          Партия / пакет
                        </label>
                        <input
                          type="text"
                          value={item.batchNumber || ''}
                          onChange={(e) => updateItem(idx, 'batchNumber', e.target.value)}
                          placeholder="Напр. 1103Т3 или 3T21202062"
                          className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-[#1e3799] focus:outline-none"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          Заводские номера через запятую
                        </label>
                        <input
                          type="text"
                          value={(item.serialNumbers || []).join(', ')}
                          onChange={(e) =>
                            updateItem(
                              idx,
                              'serialNumbers',
                              e.target.value
                                .split(',')
                                .map((s) => s.trim())
                                .filter(Boolean)
                            )
                          }
                          placeholder="Напр. A116232, A116233, A116234"
                          className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-[#1e3799] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          Решение комиссии
                        </label>
                        <select
                          value={item.verdict}
                          onChange={(e) =>
                            updateItem(
                              idx,
                              'verdict',
                              e.target.value === 'rejected' ? 'rejected' : 'accepted'
                            )
                          }
                          className={`w-full rounded-md border px-2 py-1.5 text-xs font-medium focus:outline-none ${
                            item.verdict === 'rejected'
                              ? 'border-red-300 bg-red-50 text-red-700'
                              : 'border-emerald-300 bg-emerald-50 text-emerald-800'
                          }`}
                        >
                          <option value="accepted">Соответствует</option>
                          <option value="rejected">Не соответствует</option>
                        </select>
                      </div>
                    </div>

                    {item.verdict === 'rejected' && (
                      <div className="mt-2">
                        <input
                          type="text"
                          value={item.rejectionReason || ''}
                          onChange={(e) => updateItem(idx, 'rejectionReason', e.target.value)}
                          placeholder="Причина несоответствия / замечания комиссии"
                          className="w-full rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs text-red-800 focus:border-red-400 focus:outline-none"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Прикреплённые документы */}
          <div className="border-t border-slate-200 pt-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Приложения и сканы документов
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Привяжите общие сертификаты и письма из библиотеки объекта или загрузите локальный
              скан подписанного акта ВК / акта СТС.
            </p>

            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3">
                <div className="mb-2 text-xs font-medium text-slate-700">
                  Привязать из библиотеки объекта
                </div>
                <div className="flex gap-2">
                  <select
                    value={selectedLibraryDocId}
                    onChange={(e) => setSelectedLibraryDocId(e.target.value)}
                    className="min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#1e3799] focus:outline-none"
                  >
                    <option value="">Выберите сертификат, НАКС или письмо…</option>
                    {facilityLibraryDocs.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.docNumber ? `№ ${d.docNumber} · ` : ''}
                        {d.title || d.originalFilename}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!selectedLibraryDocId}
                    onClick={handleAttachLibraryDoc}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    <span>Привязать</span>
                  </button>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3">
                <div className="mb-2 text-xs font-medium text-slate-700">
                  Загрузить локальный скан к этому акту
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={localUploadType}
                    onChange={(e) => setLocalUploadType(e.target.value as IncomingControlDocType)}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-[#1e3799] focus:outline-none"
                  >
                    <option value="SIGNED_ACT">{IC_DOC_TYPE_LABELS.SIGNED_ACT}</option>
                    <option value="STS_ACT">{IC_DOC_TYPE_LABELS.STS_ACT}</option>
                    <option value="SPEC_EXCERPT">{IC_DOC_TYPE_LABELS.SPEC_EXCERPT}</option>
                    <option value="FACTORY_CERT">{IC_DOC_TYPE_LABELS.FACTORY_CERT}</option>
                    <option value="OTHER">{IC_DOC_TYPE_LABELS.OTHER}</option>
                  </select>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{uploadingFile ? 'Загрузка…' : 'Выбрать файл'}</span>
                    <input
                      ref={localFileRef}
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,.webp"
                      disabled={uploadingFile}
                      onChange={handleUploadLocalFile}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            </div>

            {attachedDocs.length > 0 && (
              <div className="mt-2.5 divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                {attachedDocs.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <FileText className="h-4 w-4 shrink-0 text-[#1e3799]" />
                      <div className="min-w-0">
                        <div className="truncate font-medium text-slate-900">
                          {doc.title || doc.originalFilename}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {IC_DOC_TYPE_LABELS[doc.docType] || doc.docType}
                          {doc.docNumber ? ` · № ${doc.docNumber}` : ''}
                          {doc.scope === 'LIBRARY' ? ' · Библиотека объекта' : ' · Скан акта'}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setAttachedDocs((prev) => prev.filter((d) => d.id !== doc.id))
                      }
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      title="Открепить документ"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Состав комиссии и заключение */}
          <div className="border-t border-slate-200 pt-4">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">Состав комиссии ВК</h3>
              {facilityCommissions.length > 0 && (
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const tpl = facilityCommissions.find((c) => c.id === e.target.value);
                    if (tpl) setCommissionMembers(tpl.members.map((m) => ({ ...m })));
                    e.target.value = '';
                  }}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 focus:border-[#1e3799] focus:outline-none"
                >
                  <option value="">Применить шаблон комиссии…</option>
                  {facilityCommissions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="space-y-2">
              {commissionMembers.map((m, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 gap-2 md:grid-cols-[1.1fr_1.1fr_1.1fr_1fr]"
                >
                  <input
                    type="text"
                    value={m.roleLabel}
                    onChange={(e) =>
                      setCommissionMembers((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, roleLabel: e.target.value } : row))
                      )
                    }
                    placeholder="Роль"
                    className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs focus:border-[#1e3799] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={m.organization}
                    onChange={(e) =>
                      setCommissionMembers((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, organization: e.target.value } : row
                        )
                      )
                    }
                    placeholder="Организация"
                    className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs focus:border-[#1e3799] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={m.position}
                    onChange={(e) =>
                      setCommissionMembers((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, position: e.target.value } : row))
                      )
                    }
                    placeholder="Должность"
                    className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs focus:border-[#1e3799] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={m.fullName}
                    onChange={(e) =>
                      setCommissionMembers((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, fullName: e.target.value } : row))
                      )
                    }
                    placeholder="ФИО"
                    className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs focus:border-[#1e3799] focus:outline-none"
                  />
                </div>
              ))}
            </div>

            <div className="mt-3">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Заключение комиссии
              </label>
              <textarea
                rows={2}
                value={conclusionText}
                onChange={(e) => setConclusionText(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-[#1e3799] focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700">
              {error}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <div className="text-xs text-slate-500">
            Проведённый акт автоматически обновляет принятые партии по кодам ЛРВ и справочник
            сварочных материалов.
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Отмена
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSubmit(false)}
              className="rounded-lg border border-[#1e3799] bg-white px-3.5 py-2 text-xs font-medium text-[#1e3799] hover:bg-[#e8f1fc]/60 disabled:opacity-50"
            >
              Сохранить черновик
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSubmit(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1e3799] px-4 py-2 text-xs font-medium text-white hover:bg-[#15276e] disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>{saving ? 'Сохранение…' : 'Сохранить и провести'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
