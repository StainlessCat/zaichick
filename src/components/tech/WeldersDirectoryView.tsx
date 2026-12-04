import React, { useMemo, useState } from 'react';
import { WelderDocumentsModal } from './WelderDocumentsModal';
import { WelderEditModal } from './WelderEditModal';
import { WeldersImportExportModal } from './WeldersImportExportModal';
import { WeldersTable } from './WeldersTable';
import { usePersistentState } from '../../hooks/usePersistentState';
import {
  ArrowUpDown,
  Award,
  Check,
  Edit3,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  WelderDocumentMeta,
  WelderDocumentType,
  WelderNaksCert,
  WelderProfile,
  WeldingType,
} from '../../types/welding';
import {
  buildAttestationAreaSummary,
  checkNaksCertStatus,
  createPipeScopeColumn,
  deriveWelderAttestationFromCerts,
  extractCanonicalSteelGroups,
  formatDateDDMMYY,
  isValidHttpUrlInput,
  sanitizeSafeHttpUrl,
  STANDARD_NAKS_STEEL_GROUPS,
  syncCertFlatFieldsFromScopeColumns,
  syncWelderProfileWithCerts,
} from '../../utils/weldingLogic';
import {
  applyTableColumnFiltersAndSort,
  TableColumnFilterHeader,
} from '../TableColumnFilterPopover';
import {
  useResizableColumns,
  ColumnResizeHandle,
} from '../../utils/useResizableColumns';
import { Button, Input } from '../ui';

export interface WeldersDirectoryViewProps {
  welders: WelderProfile[];
  usageCounts?: Map<string, number>;
  onSaveWelder: (
    welder: WelderProfile
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onDeleteWelder?: (stamp: string) => Promise<{ ok: boolean; error?: string } | void> | void;
  onWelderDocumentsChanged?: (welderId: string, docs: WelderDocumentMeta[]) => void;
  canEdit?: boolean;
  currentUserRoleLabel?: string;
}

type WelderQuickFilter = 'ALL' | 'VALID' | 'EXPIRING' | 'EXPIRED' | 'BRIGADES';

const ALL_WELDING_METHODS: WeldingType[] = ['РАД', 'РД', 'РАД+РД', 'МП', 'АФ', 'АПГ'];
const STANDARD_STEEL_GROUPS: string[] = [...STANDARD_NAKS_STEEL_GROUPS];

function createEmptyWelderDraft(isBrigade: boolean): WelderProfile {
  const initialCerts: WelderNaksCert[] = isBrigade
    ? []
    : [
        syncCertFlatFieldsFromScopeColumns(
          {
            weldingType: 'РД',
            certNumber: '',
            issueDate: '',
            expiryDate: '',
            isGazpromAttested: false,
            opoGroups: [],
          },
          [createPipeScopeColumn('РД')]
        ),
      ];

  const base: WelderProfile = {
    id: `w-${Date.now()}`,
    stamp: '',
    isBrigade,
    brigadeMembers: [],
    fullName: '',
    birthDate: '',
    qualificationGrade: '',
    weldingExperience: '',
    certNumber: '',
    certIssueDate: '',
    certExpiryDate: '',
    lastWorkConfirmationDate: '',
    attestationArea: '',
    admissionSheetNumber: '',
    admissionSheetDate: '',
    allowedMethods: [],
    steelGroups: [],
    naksCerts: initialCerts,
    admissionSheets: [],
    crewForeman: '',
  };

  return isBrigade ? base : syncWelderProfileWithCerts(base, { clearWhenEmpty: true });
}

/**
 * Определяет итоговый статус срока действия НАКС сварщика по ВСЕМ удостоверениям (naksCerts + основное).
 * Если просрочено хотя бы одно активное удостоверение — возвращает статус просрочки.
 */
function getEffectiveWelderCertStatus(w: WelderProfile) {
  const certDates = (w.naksCerts || [])
    .map((c) => c.expiryDate)
    .filter((d): d is string => Boolean(d && d.trim()));

  if (certDates.length === 0 && w.certExpiryDate && w.certExpiryDate.trim()) {
    certDates.push(w.certExpiryDate);
  }

  if (certDates.length === 0) {
    return checkNaksCertStatus(undefined);
  }

  const statuses = certDates.map((d) => checkNaksCertStatus(d));
  const expired = statuses
    .filter((s) => s.badgeVariant === 'expired')
    .sort((a, b) => (a.daysRemaining ?? 0) - (b.daysRemaining ?? 0))[0];
  if (expired) return expired;

  const expiring = statuses
    .filter((s) => s.badgeVariant === 'expiring')
    .sort((a, b) => (a.daysRemaining ?? 0) - (b.daysRemaining ?? 0))[0];
  if (expiring) return expiring;

  const valid = statuses
    .filter((s) => s.badgeVariant === 'valid')
    .sort((a, b) => (a.daysRemaining ?? 0) - (b.daysRemaining ?? 0))[0];
  return valid || statuses[0];
}

export const WeldersDirectoryView: React.FC<WeldersDirectoryViewProps> = ({
  welders,
  usageCounts,
  onSaveWelder,
  onDeleteWelder,
  onWelderDocumentsChanged,
  canEdit = true,
  currentUserRoleLabel = 'Инженер',
}) => {
  const [confirmDeleteWelderStamp, setConfirmDeleteWelderStamp] = useState<
    string | null
  >(null);
  const [confirmModalDelete, setConfirmModalDelete] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [importExportOpen, setImportExportOpen] = useState(false);
  const [documentsModal, setDocumentsModal] = useState<{
    welderId: string;
    docType?: WelderDocumentType;
    documentRef?: string;
    filter?: 'ALL' | WelderDocumentType;
  } | null>(null);

  const activeDocumentsWelder = useMemo(() => {
    if (!documentsModal) return null;
    return (
      welders.find(
        (w) => w.id === documentsModal.welderId || w.stamp === documentsModal.welderId
      ) || null
    );
  }, [documentsModal, welders]);

  const openDocumentsModal = (
    welder: WelderProfile,
    options?: {
      docType?: WelderDocumentType;
      documentRef?: string;
      filter?: 'ALL' | WelderDocumentType;
    }
  ) => {
    setDocumentsModal({
      welderId: welder.id || welder.stamp,
      docType: options?.docType,
      documentRef: options?.documentRef,
      filter: options?.filter,
    });
  };

  // Поиск и быстрые фильтры
  const [searchQuery, setSearchQuery] = usePersistentState('welders:searchQuery', '');
  const [quickFilter, setQuickFilter] = usePersistentState<WelderQuickFilter>(
    'welders:quickFilter',
    'ALL'
  );

  const [welderFilters, setWelderFilters] = usePersistentState<Record<string, string[]>>(
    'welders:filters',
    {}
  );
  const [welderSort, setWelderSort] = usePersistentState<{
    key: string;
    direction: 'asc' | 'desc';
  } | null>('welders:sort', null);

  // Регулирование ширины столбцов таблицы сварщиков
  const {
    getColumnWidth: getWelderColWidth,
    handleResizeStart: handleWelderResizeStart,
    handleAutoFit: handleWelderAutoFit,
    handleResetWidths: handleResetWelderWidths,
    hasCustomWidths: hasCustomWelderWidths,
  } = useResizableColumns({
    storageKey: 'zaychick_col_widths_welders',
    defaultWidths: {
      stamp: 95,
      type: 120,
      fullName: 225,
      certNumber: 190,
      dates: 175,
      attestationArea: 215,
      admissionSheet: 170,
      crewForeman: 165,
      usage: 80,
      action: 95,
    },
  });

  const quickCounts = useMemo(() => {
    let valid = 0;
    let expiring = 0;
    let expired = 0;
    let brigades = 0;
    for (const w of welders) {
      if (w.isBrigade) brigades += 1;
      const st = getEffectiveWelderCertStatus(w);
      if (st.badgeVariant === 'expired') expired += 1;
      else if (st.badgeVariant === 'expiring') expiring += 1;
      else if (st.badgeVariant === 'valid') valid += 1;
    }
    return { all: welders.length, valid, expiring, expired, brigades };
  }, [welders]);

  const existingForemen = useMemo(() => {
    const set = new Set<string>();
    for (const w of welders) {
      const f = (w.crewForeman || '').trim();
      if (f) set.add(f);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ru'));
  }, [welders]);

  const welderGetters: Record<string, (w: WelderProfile) => string> = {
    stamp: (w) => w.stamp,
    type: (w) =>
      w.isBrigade
        ? `Бригада · ${(w.brigadeMembers || []).join(', ')}`
        : 'Личное клеймо',
    fullName: (w) => w.fullName,
    certNumber: (w) =>
      w.naksCerts && w.naksCerts.length > 0
        ? w.naksCerts.map((c) => `${c.weldingType}: ${c.certNumber}`).join('; ')
        : w.certNumber,
    dates: (w) =>
      `${formatDateDDMMYY(w.certIssueDate) || '—'} — ${
        formatDateDDMMYY(w.certExpiryDate) || '—'
      }`,
    attestationArea: (w) => w.attestationArea || w.allowedMethods.join(', '),
    admissionSheet: (w) =>
      w.admissionSheets && w.admissionSheets.length > 0
        ? w.admissionSheets
            .map(
              (s) =>
                `№ ${s.number}${s.date ? ` от ${formatDateDDMMYY(s.date)}` : ''}`
            )
            .join('; ')
        : `${w.admissionSheetNumber || '—'}${
            w.admissionSheetDate
              ? ` от ${formatDateDDMMYY(w.admissionSheetDate)}`
              : ''
          }`,
    crewForeman: (w) => w.crewForeman,
  };

  const preFilteredWelders = useMemo(() => {
    return welders.filter((w) => {
      if (quickFilter === 'BRIGADES' && !w.isBrigade) return false;
      if (quickFilter === 'VALID' || quickFilter === 'EXPIRING' || quickFilter === 'EXPIRED') {
        const st = getEffectiveWelderCertStatus(w);
        if (quickFilter === 'VALID' && st.badgeVariant !== 'valid') return false;
        if (quickFilter === 'EXPIRING' && st.badgeVariant !== 'expiring') return false;
        if (quickFilter === 'EXPIRED' && st.badgeVariant !== 'expired') return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const certsStr = (w.naksCerts || [])
          .map(
            (c) =>
              `${c.weldingType} ${c.certNumber} ${c.protocolNumber || ''} ${c.attestationCenter || ''}`
          )
          .join(' ')
          .toLowerCase();
        const sheetsStr = (w.admissionSheets || [])
          .map(
            (s) =>
              `${s.number} ${s.objectName || ''} ${s.kssStamps || ''} ${s.weldingType || ''}`
          )
          .join(' ')
          .toLowerCase();
        const matches =
          w.stamp.toLowerCase().includes(q) ||
          w.fullName.toLowerCase().includes(q) ||
          (w.qualificationGrade || '').toLowerCase().includes(q) ||
          (w.weldingExperience || '').toLowerCase().includes(q) ||
          (w.certNumber || '').toLowerCase().includes(q) ||
          certsStr.includes(q) ||
          sheetsStr.includes(q) ||
          (w.attestationArea || '').toLowerCase().includes(q) ||
          (w.admissionSheetNumber || '').toLowerCase().includes(q) ||
          (w.crewForeman || '').toLowerCase().includes(q) ||
          (w.brigadeMembers || []).some((m) => m.toLowerCase().includes(q));
        if (!matches) return false;
      }

      return true;
    });
  }, [welders, quickFilter, searchQuery]);

  const filteredWelders = applyTableColumnFiltersAndSort(
    preFilteredWelders,
    welderFilters,
    welderGetters,
    welderSort
  );

  const hasAnyFilter = Boolean(
    searchQuery.trim() ||
      quickFilter !== 'ALL' ||
      Object.keys(welderFilters).length > 0
  );

  const handleResetAllFilters = () => {
    setSearchQuery('');
    setQuickFilter('ALL');
    setWelderFilters({});
    setWelderSort(null);
  };

  const handleApplyWelderFilter = (colKey: string, vals: string[] | undefined) => {
    setWelderFilters((prev) => {
      const next = { ...prev };
      if (vals === undefined) delete next[colKey];
      else next[colKey] = vals;
      return next;
    });
  };

  // Модальное окно сварщика / бригады
  const [welderModal, setWelderModal] = useState<{
    isOpen: boolean;
    isBrigade: boolean;
    item: WelderProfile | null;
  }>({ isOpen: false, isBrigade: false, item: null });

  const [welderForm, setWelderForm] = useState<WelderProfile>(() =>
    createEmptyWelderDraft(false)
  );
  const [customSteelGroup, setCustomSteelGroup] = useState('');
  const [modalError, setModalError] = useState('');

  const personalWelders = useMemo(
    () => welders.filter((w) => !w.isBrigade),
    [welders]
  );

  const closeWelderModal = () => {
    if (isSaving) return;
    setWelderModal({ isOpen: false, isBrigade: false, item: null });
    setConfirmModalDelete(false);
    setModalError('');
    setCustomSteelGroup('');
  };

  const openWelderModal = (item: WelderProfile | null, isBrigade = false) => {
    setModalError('');
    setConfirmModalDelete(false);
    setCustomSteelGroup('');
    if (item) {
      setWelderForm({
        ...item,
        brigadeMembers: item.brigadeMembers || [],
        allowedMethods:
          item.allowedMethods && item.allowedMethods.length > 0
            ? [...item.allowedMethods]
            : ['РАД', 'РД', 'РАД+РД'],
        steelGroups: item.steelGroups ? [...item.steelGroups] : [],
        naksCerts: (item.naksCerts || []).map((c) => ({
          ...c,
          steelGroups: c.steelGroups ? [...c.steelGroups] : undefined,
          opoGroups: c.opoGroups
            ? c.opoGroups.map((g) => ({ group: g.group, points: [...(g.points || [])] }))
            : undefined,
          materialScopes: c.materialScopes
            ? c.materialScopes.map((ms) => ({ ...ms }))
            : undefined,
          seamTypes: c.seamTypes ? [...c.seamTypes] : undefined,
          detailTypes: c.detailTypes ? [...c.detailTypes] : undefined,
          jointRootTypes: c.jointRootTypes ? [...c.jointRootTypes] : undefined,
          weldingPositions: c.weldingPositions ? [...c.weldingPositions] : undefined,
          electrodeCoatingTypes: c.electrodeCoatingTypes
            ? [...c.electrodeCoatingTypes]
            : undefined,
          rodAxisPositions: c.rodAxisPositions ? [...c.rodAxisPositions] : undefined,
          rebarJointTypes: c.rebarJointTypes ? [...c.rebarJointTypes] : undefined,
          scopeColumns: c.scopeColumns
            ? c.scopeColumns.map((col) => ({
                ...col,
                detailTypes: col.detailTypes ? [...col.detailTypes] : undefined,
                seamTypes: col.seamTypes ? [...col.seamTypes] : undefined,
                steelGroups: col.steelGroups ? [...col.steelGroups] : undefined,
                electrodeCoatingTypes: col.electrodeCoatingTypes
                  ? [...col.electrodeCoatingTypes]
                  : undefined,
                weldingPositions: col.weldingPositions ? [...col.weldingPositions] : undefined,
                jointRootTypes: col.jointRootTypes ? [...col.jointRootTypes] : undefined,
                rodAxisPositions: col.rodAxisPositions ? [...col.rodAxisPositions] : undefined,
                rebarJointTypes: col.rebarJointTypes ? [...col.rebarJointTypes] : undefined,
              }))
            : undefined,
        })),
        admissionSheets: (item.admissionSheets || []).map((s) => ({
          ...s,
          controlResults: (s.controlResults || []).map((r) => ({ ...r })),
          scopeElementCombinations: s.scopeElementCombinations
            ? [...s.scopeElementCombinations]
            : undefined,
          scopeSeamTypes: s.scopeSeamTypes ? [...s.scopeSeamTypes] : undefined,
          scopeWeldLayers: s.scopeWeldLayers ? [...s.scopeWeldLayers] : undefined,
          scopeSteelGroups: s.scopeSteelGroups ? [...s.scopeSteelGroups] : undefined,
          scopeElectrodeCoatings: s.scopeElectrodeCoatings
            ? [...s.scopeElectrodeCoatings]
            : undefined,
          scopePositions: s.scopePositions ? [...s.scopePositions] : undefined,
          scopeJointRootTypes: s.scopeJointRootTypes
            ? [...s.scopeJointRootTypes]
            : undefined,
        })),
      });
      setWelderModal({ isOpen: true, isBrigade: Boolean(item.isBrigade), item });
    } else {
      setWelderForm(createEmptyWelderDraft(isBrigade));
      setWelderModal({ isOpen: true, isBrigade, item: null });
    }
  };

  const toggleBrigadeMemberInForm = (stamp: string) => {
    const current = welderForm.brigadeMembers || [];
    const next = current.includes(stamp)
      ? current.filter((s) => s !== stamp)
      : [...current, stamp];
    const members = next
      .map((st) => personalWelders.find((w) => w.stamp === st))
      .filter((w): w is WelderProfile => Boolean(w));

    const combinedMethods = Array.from(
      new Set(members.flatMap((m) => m.allowedMethods || []))
    );
    const combinedSteels = Array.from(
      new Set(members.flatMap((m) => m.steelGroups || []))
    );

    setWelderForm((prev) => ({
      ...prev,
      brigadeMembers: next,
      fullName: members.map((m) => m.fullName).join(', '),
      certNumber: members.map((m) => m.certNumber).filter(Boolean).join(', '),
      crewForeman: members[0]?.crewForeman || prev.crewForeman,
      allowedMethods:
        combinedMethods.length > 0 ? combinedMethods : prev.allowedMethods,
      steelGroups: combinedSteels.length > 0 ? combinedSteels : prev.steelGroups,
    }));
  };

  const toggleAllowedMethod = (method: WeldingType) => {
    setWelderForm((prev) => {
      const exists = prev.allowedMethods.includes(method);
      const next = exists
        ? prev.allowedMethods.filter((m) => m !== method)
        : [...prev.allowedMethods, method];
      return { ...prev, allowedMethods: next };
    });
  };

  const toggleSteelGroup = (group: string) => {
    setWelderForm((prev) => {
      const current = prev.steelGroups || [];
      const exists = current.includes(group);
      const next = exists ? current.filter((g) => g !== group) : [...current, group];
      return { ...prev, steelGroups: next };
    });
  };

  const handleAddCustomSteelGroup = () => {
    const clean = customSteelGroup.trim().toUpperCase();
    if (!clean) return;
    setWelderForm((prev) => {
      const current = prev.steelGroups || [];
      if (current.includes(clean)) return prev;
      return { ...prev, steelGroups: [...current, clean] };
    });
    setCustomSteelGroup('');
  };

  const handleAddNaksCert = () => {
    setWelderForm((prev) => {
      const existingCerts = prev.naksCerts || [];
      const usedMethods = new Set(existingCerts.map((c) => c.weldingType));
      const defaultType: WeldingType =
        ALL_WELDING_METHODS.find((m) => !usedMethods.has(m)) ||
        existingCerts[0]?.weldingType ||
        prev.allowedMethods[0] ||
        'РД';
      const newCert: WelderNaksCert = syncCertFlatFieldsFromScopeColumns(
        {
          weldingType: defaultType,
          certNumber: '',
          issueDate: '',
          expiryDate: '',
          isGazpromAttested: false,
          opoGroups: [],
        },
        [createPipeScopeColumn(defaultType)]
      );
      const updated = {
        ...prev,
        naksCerts: [...existingCerts, newCert],
      };
      return syncWelderProfileWithCerts(updated, { clearWhenEmpty: !prev.isBrigade });
    });
  };

  const updateNaksCert = (idx: number, patch: Partial<WelderNaksCert>) => {
    setWelderForm((prev) => {
      const updated = {
        ...prev,
        naksCerts: (prev.naksCerts || []).map((c, i) =>
          i === idx ? { ...c, ...patch } : c
        ),
      };
      return syncWelderProfileWithCerts(updated, { clearWhenEmpty: !prev.isBrigade });
    });
  };

  const removeNaksCert = (idx: number) => {
    setWelderForm((prev) => {
      const updated = {
        ...prev,
        naksCerts: (prev.naksCerts || []).filter((_, i) => i !== idx),
      };
      return syncWelderProfileWithCerts(updated, { clearWhenEmpty: !prev.isBrigade });
    });
  };

  const handleWelderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setModalError('');

    const cleanStamp = welderForm.stamp.trim();
    if (!cleanStamp) {
      setModalError('Укажите личное или бригадное клеймо.');
      return;
    }

    if (!welderForm.fullName.trim()) {
      setModalError('Укажите ФИО сварщика или состав бригады.');
      return;
    }

    const editingId = welderModal.item?.id;
    const editingOriginalStamp = welderModal.item?.stamp?.trim().toLowerCase();
    if (
      welders.some((w) => {
        if (editingId && w.id === editingId) return false;
        if (!editingId && editingOriginalStamp && w.stamp.trim().toLowerCase() === editingOriginalStamp) {
          return false;
        }
        return w.stamp.trim().toLowerCase() === cleanStamp.toLowerCase();
      })
    ) {
      setModalError(
        `Клеймо «${cleanStamp}» уже зарегистрировано в справочнике. Дублирование клейм запрещено.`
      );
      return;
    }

    if (welderForm.birthDate) {
      const todayIso = new Date().toISOString().slice(0, 10);
      if (welderForm.birthDate > todayIso) {
        setModalError('Дата рождения сварщика не может быть в будущем.');
        return;
      }
    }

    if (
      welderForm.certIssueDate &&
      welderForm.certExpiryDate &&
      welderForm.certExpiryDate < welderForm.certIssueDate
    ) {
      setModalError(
        'Дата окончания удостоверения НАКС не может быть раньше даты выдачи.'
      );
      return;
    }

    if (
      welderForm.minDiameterMm !== undefined &&
      welderForm.maxDiameterMm !== undefined &&
      welderForm.minDiameterMm > welderForm.maxDiameterMm
    ) {
      setModalError(
        'Минимальный аттестованный диаметр не может превышать максимальный.'
      );
      return;
    }

    if (
      welderForm.minWallThicknessMm !== undefined &&
      welderForm.maxWallThicknessMm !== undefined &&
      welderForm.minWallThicknessMm > welderForm.maxWallThicknessMm
    ) {
      setModalError(
        'Минимальная аттестованная толщина стенки не может превышать максимальную.'
      );
      return;
    }

    const cleanedCerts: WelderNaksCert[] = [];
    for (let i = 0; i < (welderForm.naksCerts || []).length; i++) {
      const c = welderForm.naksCerts![i];
      if (!c.certNumber.trim()) {
        setModalError(
          `Укажите номер удостоверения НАКС №${i + 1} или удалите пустую карточку.`
        );
        return;
      }
      if (c.issueDate && c.expiryDate && c.expiryDate < c.issueDate) {
        setModalError(
          `В удостоверении НАКС №${i + 1} дата окончания раньше даты выдачи.`
        );
        return;
      }
      if (c.protocolDate && c.expiryDate && c.protocolDate > c.expiryDate) {
        setModalError(
          `В удостоверении НАКС №${i + 1} дата протокола позже срока действия удостоверения.`
        );
        return;
      }
      if (!isValidHttpUrlInput(c.naksCheckUrl)) {
        setModalError(
          `В удостоверении НАКС №${i + 1} некорректная ссылка проверки реестра НАКС.`
        );
        return;
      }
      if (
        c.minDiameterMm !== undefined &&
        c.maxDiameterMm !== undefined &&
        c.minDiameterMm > c.maxDiameterMm
      ) {
        setModalError(
          `В удостоверении НАКС №${i + 1} минимальный диаметр превышает максимальный.`
        );
        return;
      }
      if (
        c.minWallThicknessMm !== undefined &&
        c.maxWallThicknessMm !== undefined &&
        c.minWallThicknessMm > c.maxWallThicknessMm
      ) {
        setModalError(
          `В удостоверении НАКС №${i + 1} минимальная толщина стенки превышает максимальную.`
        );
        return;
      }

      if (c.scopeColumns && c.scopeColumns.length > 0) {
        for (let colIdx = 0; colIdx < c.scopeColumns.length; colIdx++) {
          const col = c.scopeColumns[colIdx];
          if (
            col.minDiameterMm !== undefined &&
            col.maxDiameterMm !== undefined &&
            col.minDiameterMm > col.maxDiameterMm
          ) {
            setModalError(
              `В удостоверении НАКС №${i + 1} (колонка ${colIdx + 1}) минимальный диаметр превышает максимальный.`
            );
            return;
          }
          if (
            col.minWallThicknessMm !== undefined &&
            col.maxWallThicknessMm !== undefined &&
            col.minWallThicknessMm > col.maxWallThicknessMm
          ) {
            setModalError(
              `В удостоверении НАКС №${i + 1} (колонка ${colIdx + 1}) минимальная толщина превышает максимальную.`
            );
            return;
          }
        }
      }

      const cleanedOpo = (c.opoGroups || [])
        .filter((g) => Boolean(g.group && g.group.trim()))
        .map((g) => ({
          group: g.group.trim().toUpperCase(),
          points: (g.points || []).map((p) => p.trim()).filter(Boolean),
        }));

      const baseCert: WelderNaksCert = {
        ...c,
        certNumber: c.certNumber.trim(),
        admissionSheetNumber: c.admissionSheetNumber?.trim() || undefined,
        issueDate: c.issueDate || undefined,
        expiryDate: c.expiryDate || undefined,
        admissionSheetDate: c.admissionSheetDate || undefined,
        lastWorkConfirmationDate: c.lastWorkConfirmationDate || undefined,
        isGazpromAttested: Boolean(c.isGazpromAttested),
        opoGroups: cleanedOpo.length > 0 ? cleanedOpo : undefined,
        protocolNumber: c.protocolNumber?.trim() || undefined,
        protocolDate: c.protocolDate || undefined,
        protocolKind: c.protocolKind?.trim() || undefined,
        attestationPlace: c.attestationPlace?.trim() || undefined,
        specialPrepCert: c.specialPrepCert?.trim() || undefined,
        attestationCenter: c.attestationCenter?.trim() || undefined,
        attestationComplianceNumber: c.attestationComplianceNumber?.trim() || undefined,
        attestationComplianceExpiryDate: c.attestationComplianceExpiryDate || undefined,
        naksCheckUrl: sanitizeSafeHttpUrl(c.naksCheckUrl),
      };

      if (c.scopeColumns && c.scopeColumns.length > 0) {
        cleanedCerts.push(syncCertFlatFieldsFromScopeColumns(baseCert, c.scopeColumns));
      } else {
        const cleanedScopes = (c.materialScopes || [])
          .filter((ms) => Boolean(ms.steelGroup && ms.steelGroup.trim()))
          .map((ms) => {
            const cleanGroup = ms.steelGroup.trim();
            const isCombined =
              cleanGroup.includes('+') ||
              extractCanonicalSteelGroups(cleanGroup).length >= 2;
            if (isCombined) {
              return {
                steelGroup: cleanGroup,
                minWallThicknessMm: undefined,
                maxWallThicknessMm: undefined,
                minDiameterMm: undefined,
                maxDiameterMm: undefined,
              };
            }
            return {
              steelGroup: cleanGroup,
              minWallThicknessMm: ms.minWallThicknessMm,
              maxWallThicknessMm: ms.maxWallThicknessMm,
              minDiameterMm: ms.minDiameterMm,
              maxDiameterMm: ms.maxDiameterMm,
            };
          });

        for (const ms of cleanedScopes) {
          if (
            ms.minDiameterMm !== undefined &&
            ms.maxDiameterMm !== undefined &&
            ms.minDiameterMm > ms.maxDiameterMm
          ) {
            setModalError(
              `В удостоверении НАКС №${i + 1} (${ms.steelGroup}) минимальный диаметр превышает максимальный.`
            );
            return;
          }
          if (
            ms.minWallThicknessMm !== undefined &&
            ms.maxWallThicknessMm !== undefined &&
            ms.minWallThicknessMm > ms.maxWallThicknessMm
          ) {
            setModalError(
              `В удостоверении НАКС №${i + 1} (${ms.steelGroup}) минимальная толщина стенки превышает максимальную.`
            );
            return;
          }
        }

        const derivedCertSteelGroups =
          cleanedScopes.length > 0
            ? Array.from(new Set(cleanedScopes.map((ms) => ms.steelGroup)))
            : c.steelGroups;

        cleanedCerts.push({
          ...baseCert,
          materialScopes: cleanedScopes.length > 0 ? cleanedScopes : undefined,
          steelGroups: derivedCertSteelGroups,
          seamTypes: c.seamTypes && c.seamTypes.length > 0 ? [...c.seamTypes] : undefined,
          detailTypes: c.detailTypes && c.detailTypes.length > 0 ? [...c.detailTypes] : undefined,
          jointRootTypes:
            c.jointRootTypes && c.jointRootTypes.length > 0 ? [...c.jointRootTypes] : undefined,
          weldingPositions:
            c.weldingPositions && c.weldingPositions.length > 0 ? [...c.weldingPositions] : undefined,
          electrodeCoatingTypes:
            c.electrodeCoatingTypes && c.electrodeCoatingTypes.length > 0
              ? [...c.electrodeCoatingTypes]
              : undefined,
        });
      }
    }

    if (!welderForm.isBrigade && cleanedCerts.length === 0) {
      setModalError(
        'Добавьте хотя бы одно удостоверение НАКС — параметры аттестации личного сварщика заполняются из удостоверений.'
      );
      return;
    }

    const useDerivedFromCerts = !welderForm.isBrigade && cleanedCerts.length > 0;
    const derivedFromCerts = useDerivedFromCerts
      ? deriveWelderAttestationFromCerts(cleanedCerts)
      : null;

    const effectiveAllowedMethods = derivedFromCerts
      ? derivedFromCerts.allowedMethods
      : welderForm.allowedMethods.length > 0
        ? welderForm.allowedMethods
        : ([] as WeldingType[]);

    const effectiveSteelGroups = derivedFromCerts
      ? derivedFromCerts.steelGroups
      : Array.from(new Set((welderForm.steelGroups || []).filter(Boolean)));

    const autoArea =
      welderForm.attestationArea?.trim() ||
      (derivedFromCerts ? derivedFromCerts.attestationArea : '') ||
      (cleanedCerts.length > 0 ? buildAttestationAreaSummary(cleanedCerts) : '');

    const payload: WelderProfile = {
      ...welderForm,
      stamp: cleanStamp,
      fullName: welderForm.fullName.trim(),
      birthDate: welderForm.isBrigade ? undefined : welderForm.birthDate || undefined,
      qualificationGrade: welderForm.isBrigade
        ? undefined
        : welderForm.qualificationGrade?.trim() || undefined,
      weldingExperience: welderForm.isBrigade
        ? undefined
        : welderForm.weldingExperience?.trim() || undefined,
      certNumber: derivedFromCerts
        ? derivedFromCerts.certNumber
        : welderForm.certNumber.trim() || cleanedCerts[0]?.certNumber || '',
      certIssueDate: derivedFromCerts
        ? derivedFromCerts.certIssueDate
        : welderForm.certIssueDate || cleanedCerts[0]?.issueDate || undefined,
      certExpiryDate: derivedFromCerts
        ? derivedFromCerts.certExpiryDate
        : welderForm.certExpiryDate || cleanedCerts[0]?.expiryDate || undefined,
      lastWorkConfirmationDate: derivedFromCerts
        ? derivedFromCerts.lastWorkConfirmationDate
        : welderForm.lastWorkConfirmationDate ||
          cleanedCerts[0]?.lastWorkConfirmationDate ||
          undefined,
      attestationArea: autoArea || undefined,
      admissionSheetNumber: welderForm.admissionSheetNumber?.trim() || undefined,
      crewForeman: welderForm.crewForeman.trim(),
      allowedMethods: effectiveAllowedMethods,
      steelGroups: effectiveSteelGroups,
      minDiameterMm: derivedFromCerts
        ? derivedFromCerts.minDiameterMm
        : welderForm.minDiameterMm,
      maxDiameterMm: derivedFromCerts
        ? derivedFromCerts.maxDiameterMm
        : welderForm.maxDiameterMm,
      minWallThicknessMm: derivedFromCerts
        ? derivedFromCerts.minWallThicknessMm
        : welderForm.minWallThicknessMm,
      maxWallThicknessMm: derivedFromCerts
        ? derivedFromCerts.maxWallThicknessMm
        : welderForm.maxWallThicknessMm,
      naksCerts: cleanedCerts,
    };

    setIsSaving(true);
    try {
      const res = await onSaveWelder(payload);
      if (res && res.ok === false) {
        setModalError(res.error || 'Не удалось сохранить данные сварщика.');
        return;
      }
      setWelderModal({ isOpen: false, isBrigade: false, item: null });
      setConfirmModalDelete(false);
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'Не удалось сохранить данные сварщика.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
          <h3 className="text-xs font-bold text-slate-900">
            Аттестованные сварщики НАКС и бригадные клейма
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setImportExportOpen(true)}
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-[#1e3799]" />
              <span>{canEdit ? 'Импорт и экспорт' : 'Выгрузить в Excel'}</span>
            </Button>
            {canEdit && (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => openWelderModal(null, true)}
                >
                  <Users className="w-3.5 h-3.5 text-[#1e3799]" />
                  <span>Бригадное клеймо</span>
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => openWelderModal(null, false)}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Добавить сварщика</span>
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Панель поиска и быстрых фильтров по статусам НАКС */}
        <div className="px-4 py-2 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-52 sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Клеймо, ФИО, НАКС, мастер..."
                className="pl-8 w-full"
              />
            </div>

            <div className="inline-flex flex-wrap items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
              {(
                [
                  { key: 'ALL', label: 'Все', count: quickCounts.all, tone: 'default' },
                  { key: 'VALID', label: 'Действуют', count: quickCounts.valid, tone: 'emerald' },
                  {
                    key: 'EXPIRING',
                    label: 'Истекают ≤ 30 дн.',
                    count: quickCounts.expiring,
                    tone: 'amber',
                  },
                  { key: 'EXPIRED', label: 'Просрочены', count: quickCounts.expired, tone: 'rose' },
                  { key: 'BRIGADES', label: 'Бригады', count: quickCounts.brigades, tone: 'default' },
                ] as const
              ).map((tab) => {
                const isActive = quickFilter === tab.key;
                const badgeCls = isActive
                  ? 'bg-white/20 text-white'
                  : tab.tone === 'rose' && tab.count > 0
                    ? 'bg-rose-100 text-rose-700'
                    : tab.tone === 'amber' && tab.count > 0
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-slate-200/80 text-slate-600';
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setQuickFilter(tab.key)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#1e3799] text-white shadow-2xs'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className={`px-1 rounded text-[10px] font-mono ${badgeCls}`}>
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {hasAnyFilter && (
              <Button
                type="button"
                variant="secondary"
                onClick={handleResetAllFilters}
                title="Сбросить все фильтры"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Сбросить</span>
              </Button>
            )}
          </div>

          <div className="text-[11px] text-slate-500 font-medium whitespace-nowrap">
            Показано:{' '}
            <span className="font-mono font-bold text-[#1e3799]">
              {filteredWelders.length}
            </span>{' '}
            из <span className="font-mono">{welders.length}</span>
          </div>
        </div>

        <WeldersTable
          weldersTotalCount={welders.length}
          preFilteredWelders={preFilteredWelders}
          filteredWelders={filteredWelders}
          personalWelders={personalWelders}
          usageCounts={usageCounts}
          welderGetters={welderGetters}
          welderFilters={welderFilters}
          onApplyWelderFilter={handleApplyWelderFilter}
          welderSort={welderSort}
          onSetWelderSort={(s) => setWelderSort(s)}
          getWelderColWidth={getWelderColWidth}
          onWelderResizeStart={handleWelderResizeStart}
          onWelderAutoFit={handleWelderAutoFit}
          hasCustomWelderWidths={hasCustomWelderWidths}
          onResetWelderWidths={handleResetWelderWidths}
          canEdit={canEdit}
          currentUserRoleLabel={currentUserRoleLabel}
          confirmDeleteWelderStamp={confirmDeleteWelderStamp}
          setConfirmDeleteWelderStamp={setConfirmDeleteWelderStamp}
          isSaving={isSaving}
          onDeleteWelder={onDeleteWelder}
          onOpenWelderModal={(w, isBr) => openWelderModal(w, isBr)}
          onOpenDocumentsModal={openDocumentsModal}
          onResetAllFilters={() => { setSearchQuery(''); setQuickFilter('ALL'); setWelderFilters({}); }}
          getEffectiveWelderCertStatus={getEffectiveWelderCertStatus}
          onSetIsSaving={setIsSaving}
        />
      </div>

      <WelderEditModal
        welderModal={welderModal}
        setWelderModal={setWelderModal}
        welderForm={welderForm}
        setWelderForm={setWelderForm}
        personalWelders={personalWelders}
        existingForemen={existingForemen}
        customSteelGroup={customSteelGroup}
        setCustomSteelGroup={setCustomSteelGroup}
        modalError={modalError}
        setModalError={setModalError}
        isSaving={isSaving}
        setIsSaving={setIsSaving}
        confirmModalDelete={confirmModalDelete}
        setConfirmModalDelete={setConfirmModalDelete}
        onClose={closeWelderModal}
        onSubmit={handleWelderSubmit}
        onToggleBrigadeMember={toggleBrigadeMemberInForm}
        onToggleAllowedMethod={toggleAllowedMethod}
        onToggleSteelGroup={toggleSteelGroup}
        onAddCustomSteelGroup={handleAddCustomSteelGroup}
        onAddNaksCert={handleAddNaksCert}
        onUpdateNaksCert={updateNaksCert}
        onRemoveNaksCert={removeNaksCert}
        onDeleteWelder={onDeleteWelder}
        onOpenDocumentsModal={(options) => {
          if (welderModal.item) {
            openDocumentsModal(welderModal.item, options);
          }
        }}
        allWeldingMethods={ALL_WELDING_METHODS}
        standardSteelGroups={STANDARD_STEEL_GROUPS}
      />

      <WelderDocumentsModal
        isOpen={Boolean(activeDocumentsWelder)}
        welder={activeDocumentsWelder}
        initialDocType={documentsModal?.docType}
        initialDocumentRef={documentsModal?.documentRef}
        initialFilter={documentsModal?.filter}
        canEdit={canEdit}
        onDocumentsChanged={onWelderDocumentsChanged}
        onClose={() => setDocumentsModal(null)}
      />

      <WeldersImportExportModal
        isOpen={importExportOpen}
        welders={welders}
        canEdit={canEdit}
        onSaveWelder={onSaveWelder}
        onClose={() => setImportExportOpen(false)}
      />
    </div>
  );
};
