import React, { useMemo, useState } from 'react';
import { WelderEditModal } from './WelderEditModal';
import { WeldersTable } from './WeldersTable';
import { usePersistentState } from '../../hooks/usePersistentState';
import {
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
import { WelderNaksCert, WelderProfile, WeldingType } from '../../types/welding';
import { checkNaksCertStatus, formatDateDDMMYY } from '../../utils/weldingLogic';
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
  canEdit?: boolean;
  currentUserRoleLabel?: string;
}

type WelderQuickFilter = 'ALL' | 'VALID' | 'EXPIRING' | 'EXPIRED' | 'BRIGADES';

const ALL_WELDING_METHODS: WeldingType[] = ['РАД', 'РД', 'РАД+РД', 'МП', 'АФ', 'АПГ'];
const STANDARD_STEEL_GROUPS = ['М01', 'М02', 'М03', 'М04', 'М05', 'М11', 'М11/М01'];

function createEmptyWelderDraft(isBrigade: boolean): WelderProfile {
  return {
    id: `w-${Date.now()}`,
    stamp: '',
    isBrigade,
    brigadeMembers: [],
    fullName: '',
    certNumber: '',
    certIssueDate: '',
    certExpiryDate: '',
    attestationArea: '',
    admissionSheetNumber: '',
    admissionSheetDate: '',
    allowedMethods: ['РАД', 'РД', 'РАД+РД'],
    steelGroups: ['М01'],
    naksCerts: [],
    crewForeman: '',
  };
}

/**
 * Определяет итоговый статус срока действия НАКС сварщика (с учётом основного удостоверения и naksCerts).
 */
function getEffectiveWelderCertStatus(w: WelderProfile) {
  if (w.certExpiryDate) {
    return checkNaksCertStatus(w.certExpiryDate);
  }
  const certDates = (w.naksCerts || [])
    .map((c) => c.expiryDate)
    .filter((d): d is string => Boolean(d && d.trim()));
  if (certDates.length === 0) {
    return checkNaksCertStatus(undefined);
  }
  const statuses = certDates.map((d) => checkNaksCertStatus(d));
  const expired = statuses.find((s) => s.badgeVariant === 'expired');
  if (expired) return expired;
  const expiring = statuses.find((s) => s.badgeVariant === 'expiring');
  if (expiring) return expiring;
  return statuses[0];
}

export const WeldersDirectoryView: React.FC<WeldersDirectoryViewProps> = ({
  welders,
  usageCounts,
  onSaveWelder,
  onDeleteWelder,
  canEdit = true,
  currentUserRoleLabel = 'Инженер',
}) => {
  const [confirmDeleteWelderStamp, setConfirmDeleteWelderStamp] = useState<
    string | null
  >(null);
  const [confirmModalDelete, setConfirmModalDelete] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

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
      `${w.admissionSheetNumber || '—'}${
        w.admissionSheetDate ? ` от ${formatDateDDMMYY(w.admissionSheetDate)}` : ''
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
          .map((c) => `${c.weldingType} ${c.certNumber}`)
          .join(' ')
          .toLowerCase();
        const matches =
          w.stamp.toLowerCase().includes(q) ||
          w.fullName.toLowerCase().includes(q) ||
          (w.certNumber || '').toLowerCase().includes(q) ||
          certsStr.includes(q) ||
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
    const defaultType: WeldingType =
      welderForm.allowedMethods[0] || 'РАД';
    const newCert: WelderNaksCert = {
      weldingType: defaultType,
      certNumber: '',
      issueDate: welderForm.certIssueDate || '',
      expiryDate: welderForm.certExpiryDate || '',
      admissionSheetNumber: welderForm.admissionSheetNumber || '',
      admissionSheetDate: welderForm.admissionSheetDate || '',
      minDiameterMm: welderForm.minDiameterMm,
      maxDiameterMm: welderForm.maxDiameterMm,
      minWallThicknessMm: welderForm.minWallThicknessMm,
      maxWallThicknessMm: welderForm.maxWallThicknessMm,
    };
    setWelderForm((prev) => ({
      ...prev,
      naksCerts: [...(prev.naksCerts || []), newCert],
    }));
  };

  const updateNaksCert = (idx: number, patch: Partial<WelderNaksCert>) => {
    setWelderForm((prev) => ({
      ...prev,
      naksCerts: (prev.naksCerts || []).map((c, i) =>
        i === idx ? { ...c, ...patch } : c
      ),
    }));
  };

  const removeNaksCert = (idx: number) => {
    setWelderForm((prev) => ({
      ...prev,
      naksCerts: (prev.naksCerts || []).filter((_, i) => i !== idx),
    }));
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
      welderForm.certIssueDate &&
      welderForm.admissionSheetDate &&
      welderForm.admissionSheetDate < welderForm.certIssueDate
    ) {
      setModalError(
        'Дата допускного листа не может быть раньше даты выдачи удостоверения НАКС.'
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
          `Укажите номер удостоверения НАКС в дополнительной строке №${i + 1} или удалите пустую строку.`
        );
        return;
      }
      if (c.issueDate && c.expiryDate && c.expiryDate < c.issueDate) {
        setModalError(
          `В удостоверении НАКС №${i + 1} дата окончания раньше даты выдачи.`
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
      cleanedCerts.push({
        ...c,
        certNumber: c.certNumber.trim(),
        admissionSheetNumber: c.admissionSheetNumber?.trim() || undefined,
        issueDate: c.issueDate || undefined,
        expiryDate: c.expiryDate || undefined,
        admissionSheetDate: c.admissionSheetDate || undefined,
      });
    }

    const effectiveAllowedMethods =
      welderForm.allowedMethods.length > 0
        ? welderForm.allowedMethods
        : cleanedCerts.length > 0
          ? Array.from(new Set(cleanedCerts.map((c) => c.weldingType)))
          : (['РАД', 'РД', 'РАД+РД'] as WeldingType[]);

    const payload: WelderProfile = {
      ...welderForm,
      stamp: cleanStamp,
      fullName: welderForm.fullName.trim(),
      certNumber:
        welderForm.certNumber.trim() ||
        cleanedCerts[0]?.certNumber ||
        '',
      attestationArea: welderForm.attestationArea?.trim() || undefined,
      admissionSheetNumber: welderForm.admissionSheetNumber?.trim() || undefined,
      crewForeman: welderForm.crewForeman.trim(),
      allowedMethods: effectiveAllowedMethods,
      steelGroups: welderForm.steelGroups || [],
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
          {canEdit && (
            <div className="flex items-center gap-2">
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
            </div>
          )}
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
        allWeldingMethods={ALL_WELDING_METHODS}
        standardSteelGroups={STANDARD_STEEL_GROUPS}
      />
    </div>
  );
};
