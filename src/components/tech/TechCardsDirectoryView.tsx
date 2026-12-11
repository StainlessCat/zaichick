import React, { useMemo, useState } from 'react';
import { usePersistentState } from '../../hooks/usePersistentState';
import {
  Copy,
  Edit3,
  Flame,
  Paperclip,
  Plus,
  RotateCcw,
  Search,
  ThermometerSnowflake,
  Trash2,
} from 'lucide-react';
import {
  ElementCombination,
  FacilityObject,
  JointKind,
  PreheatRegimeRule,
  TechCardApprovalStatus,
  TechCardDocumentMeta,
  TechCardItem,
  WeldingMaterialCertificate,
  WeldingType,
} from '../../types/welding';
import {
  buildTechCardCopyDraft,
  collectEnteredTechCardPositionSuggestions,
  collectEnteredWeldingMaterialSuggestions,
  createEmptyTechCardDraft,
  formatPreheatConditionLabel,
  getTechCardElementBounds,
  getTechCardElementCombinations,
  hasTechCardLayerMaterials,
  saveTechCardMaterialHistory,
  saveTechCardPositionHistory,
  syncTechCardSummaryBoundsFromElements,
  validateTechCardDraft,
} from '../../utils/weldingTechUtils';
import {
  isTechCardPersistedUuid,
  TECH_CARD_APPROVAL_STATUS_OPTIONS,
} from '../../utils/techCardCompliance';
import { pluralizeRu } from '../journals/types';
import { Button, FormField, Input, Select } from '../ui';
import { TechCardEditModal } from './TechCardEditModal';
import { TechCardDocumentsModal } from './TechCardDocumentsModal';

export interface TechCardsDirectoryViewProps {
  techCards: TechCardItem[];
  allTechCards?: TechCardItem[];
  facilities?: FacilityObject[];
  selectedObjectName?: string;
  selectedFacilityId?: string | null;
  materials?: WeldingMaterialCertificate[];
  usageCounts?: Map<string, number>;
  onSaveTechCard: (card: TechCardItem) => Promise<{ ok: boolean; error?: string } | void> | void;
  onDeleteTechCard?: (id: string) => Promise<{ ok: boolean; error?: string } | void> | void;
  onTechCardDocumentsChanged?: (techCardId: string, docs: TechCardDocumentMeta[]) => void;
  canEdit?: boolean;
}

function getApprovalStatusClasses(status?: TechCardApprovalStatus): string {
  switch (status) {
    case 'Черновик':
      return 'bg-slate-100 text-slate-700 border-slate-300';
    case 'На согласовании':
      return 'bg-amber-50 text-amber-800 border-amber-300';
    case 'Архив':
      return 'bg-rose-50 text-rose-800 border-rose-300';
    case 'Утверждена':
    default:
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
  }
}

function formatPreheatRangeBadge(rule: PreheatRegimeRule): string {
  if (rule.minPreheatTempC <= 0) return 'Не требуется';
  if (
    rule.maxPreheatTempC !== null &&
    rule.maxPreheatTempC !== undefined &&
    rule.maxPreheatTempC >= rule.minPreheatTempC
  ) {
    return `+${rule.minPreheatTempC}…+${rule.maxPreheatTempC} °C`;
  }
  return `≥ +${rule.minPreheatTempC} °C`;
}

function buildCompactRegimeLine(tc: TechCardItem): string[] {
  const parts: string[] = [];
  const tw = tc.thermalWeatherRegime;
  const ip = tc.interruptionPolicy;

  if (
    tw &&
    ((tw.interpassMinTempC !== null && tw.interpassMinTempC !== undefined) ||
      (tw.interpassMaxTempC !== null && tw.interpassMaxTempC !== undefined))
  ) {
    const minT =
      tw.interpassMinTempC !== null && tw.interpassMinTempC !== undefined
        ? `+${tw.interpassMinTempC}`
        : '—';
    const maxT =
      tw.interpassMaxTempC !== null && tw.interpassMaxTempC !== undefined
        ? `+${tw.interpassMaxTempC}`
        : '—';
    parts.push(`Межслойная ${minT}…${maxT} °C`);
  }

  if (tw?.windShelterThresholdMs) {
    parts.push(`Ветер > ${tw.windShelterThresholdMs} м/с`);
  }
  if (tw?.extremeColdThresholdC !== null && tw?.extremeColdThresholdC !== undefined) {
    parts.push(`Зима ≤ ${tw.extremeColdThresholdC} °C`);
  }

  if (ip?.mode === 'continuous_only') {
    parts.push('Без перерыва сварки');
  } else if (ip?.minFillFraction || ip?.maxPauseHours) {
    const p: string[] = [];
    if (ip.minFillFraction) p.push(`≥ ${ip.minFillFraction}`);
    if (ip.maxPauseHours) p.push(`до ${ip.maxPauseHours} ч`);
    parts.push(`Перерыв ${p.join(', ')}`);
  }

  if (tw?.insulationBeltRequired) {
    parts.push('Термопояс после сварки');
  }

  return parts;
}

export const TechCardsDirectoryView: React.FC<TechCardsDirectoryViewProps> = ({
  techCards,
  allTechCards,
  facilities = [],
  selectedObjectName = 'ALL',
  selectedFacilityId = null,
  materials = [],
  usageCounts,
  onSaveTechCard,
  onDeleteTechCard,
  onTechCardDocumentsChanged,
  canEdit = true,
}) => {
  const [confirmDeleteTcId, setConfirmDeleteTcId] = useState<string | null>(null);
  const [confirmModalDelete, setConfirmModalDelete] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [modalError, setModalError] = useState('');
  const [docsModalCardId, setDocsModalCardId] = useState<string | null>(null);

  const uniqueCheckPool = allTechCards ?? techCards;
  const isSpecificObject = Boolean(selectedObjectName && selectedObjectName !== 'ALL');
  const currentObjectScope = useMemo(
    () => ({
      objectName: isSpecificObject ? selectedObjectName : undefined,
      facilityId: isSpecificObject ? selectedFacilityId : null,
    }),
    [isSpecificObject, selectedObjectName, selectedFacilityId]
  );

  const displayedSourceCards = techCards;

  const [searchQuery, setSearchQuery] = usePersistentState('techCards:searchQuery', '');
  const [filterWeldingType, setFilterWeldingType] = usePersistentState<'ALL' | WeldingType>(
    'techCards:filterWeldingType',
    'ALL'
  );
  const [filterJointKind, setFilterJointKind] = usePersistentState<'ALL' | JointKind>(
    'techCards:filterJointKind',
    'ALL'
  );
  const [filterElementCombination, setFilterElementCombination] = usePersistentState<
    'ALL' | ElementCombination
  >('techCards:filterElementCombination', 'ALL');
  const [filterApprovalStatus, setFilterApprovalStatus] = usePersistentState<
    'ALL' | TechCardApprovalStatus
  >('techCards:filterApprovalStatus', 'ALL');
  const [filterDiameterMm, setFilterDiameterMm] = usePersistentState<string>(
    'techCards:filterDiameterMm',
    ''
  );
  const [filterWallThicknessMm, setFilterWallThicknessMm] = usePersistentState<string>(
    'techCards:filterWallThicknessMm',
    ''
  );

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
      filterWeldingType !== 'ALL' ||
      filterJointKind !== 'ALL' ||
      filterElementCombination !== 'ALL' ||
      filterApprovalStatus !== 'ALL' ||
      filterDiameterMm.trim() ||
      filterWallThicknessMm.trim()
  );

  const handleResetFilters = () => {
    setSearchQuery('');
    setFilterWeldingType('ALL');
    setFilterJointKind('ALL');
    setFilterElementCombination('ALL');
    setFilterApprovalStatus('ALL');
    setFilterDiameterMm('');
    setFilterWallThicknessMm('');
  };

  const filteredTechCards = useMemo(() => {
    return displayedSourceCards.filter((tc) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesQuery =
          tc.number.toLowerCase().includes(q) ||
          tc.title.toLowerCase().includes(q) ||
          (tc.documentCode && tc.documentCode.toLowerCase().includes(q)) ||
          (tc.steelGroup && tc.steelGroup.toLowerCase().includes(q)) ||
          (tc.steelStrengthClass && tc.steelStrengthClass.toLowerCase().includes(q)) ||
          (tc.recommendedMaterials && tc.recommendedMaterials.toLowerCase().includes(q)) ||
          (tc.rootPassMaterials && tc.rootPassMaterials.toLowerCase().includes(q)) ||
          (tc.fillPassMaterials && tc.fillPassMaterials.toLowerCase().includes(q)) ||
          (tc.capPassMaterials && tc.capPassMaterials.toLowerCase().includes(q)) ||
          (tc.ntd && tc.ntd.toLowerCase().includes(q)) ||
          (tc.weldingType && tc.weldingType.toLowerCase().includes(q));
        if (!matchesQuery) return false;
      }

      if (filterWeldingType !== 'ALL' && tc.weldingType !== filterWeldingType) {
        return false;
      }

      if (filterJointKind !== 'ALL') {
        const tcKind = tc.jointKind || 'Стыковое';
        if (tcKind !== filterJointKind) return false;
      }

      if (filterElementCombination !== 'ALL') {
        const allowedCombs = getTechCardElementCombinations(tc);
        if (!allowedCombs.includes(filterElementCombination)) return false;
      }

      if (filterApprovalStatus !== 'ALL') {
        const st = tc.approvalStatus || 'Утверждена';
        if (st !== filterApprovalStatus) return false;
      }

      if (filterDiameterMm.trim()) {
        const d = Number(filterDiameterMm.replace(',', '.'));
        if (!Number.isNaN(d) && d > 0) {
          const b = getTechCardElementBounds(tc);
          const inElem1 = d >= b.elem1MinDiameterMm && d <= b.elem1MaxDiameterMm;
          const inElem2 = d >= b.elem2MinDiameterMm && d <= b.elem2MaxDiameterMm;
          if (!inElem1 && !inElem2) return false;
        }
      }

      if (filterWallThicknessMm.trim()) {
        const s = Number(filterWallThicknessMm.replace(',', '.'));
        if (!Number.isNaN(s) && s > 0) {
          const b = getTechCardElementBounds(tc);
          const inElem1 = s >= b.elem1MinWallThicknessMm && s <= b.elem1MaxWallThicknessMm;
          const inElem2 = s >= b.elem2MinWallThicknessMm && s <= b.elem2MaxWallThicknessMm;
          const inJoined =
            tc.maxJoinedWallThicknessMm != null &&
            s >= tc.minWallThicknessMm &&
            s <= tc.maxJoinedWallThicknessMm;
          if (!inElem1 && !inElem2 && !inJoined) return false;
        }
      }

      return true;
    });
  }, [
    displayedSourceCards,
    searchQuery,
    filterWeldingType,
    filterJointKind,
    filterElementCombination,
    filterApprovalStatus,
    filterDiameterMm,
    filterWallThicknessMm,
  ]);

  const [tcModal, setTcModal] = useState<{
    isOpen: boolean;
    item: TechCardItem | null;
    copiedFromId: string;
    copiedFromNumber: string;
  }>({ isOpen: false, item: null, copiedFromId: '', copiedFromNumber: '' });

  const [tcForm, setTcForm] = useState<TechCardItem>(() => createEmptyTechCardDraft());

  const closeTcModal = () => {
    if (isSaving) return;
    setTcModal({ isOpen: false, item: null, copiedFromId: '', copiedFromNumber: '' });
    setConfirmModalDelete(false);
    setModalError('');
  };

  const openTcModal = (item: TechCardItem | null, copySource?: TechCardItem) => {
    setModalError('');
    setConfirmModalDelete(false);
    if (copySource) {
      setTcForm(buildTechCardCopyDraft(copySource, uniqueCheckPool, currentObjectScope));
      setTcModal({
        isOpen: true,
        item: null,
        copiedFromId: copySource.id,
        copiedFromNumber: copySource.number,
      });
    } else if (item) {
      const combinations = getTechCardElementCombinations(item);
      const bounds = getTechCardElementBounds(item);
      setTcForm({
        ...item,
        ...bounds,
        jointKind: (item.jointKind || '') as JointKind,
        elementCombination: combinations[0],
        elementCombinations: combinations,
        approvalStatus: (item.approvalStatus || '') as TechCardApprovalStatus,
        thermalWeatherRegime: item.thermalWeatherRegime
          ? { ...item.thermalWeatherRegime }
          : undefined,
        interruptionPolicy: item.interruptionPolicy
          ? { ...item.interruptionPolicy }
          : undefined,
        requiredOpoGroups: (item.requiredOpoGroups || []).map((g) => ({
          ...g,
          points: [...(g.points || [])],
        })),
        approvalSignatories: (item.approvalSignatories || []).map((s) => ({ ...s })),
        preheatRules: (item.preheatRules || []).map((r) => ({ ...r })),
      });
      setTcModal({ isOpen: true, item, copiedFromId: '', copiedFromNumber: '' });
    } else {
      setTcForm(createEmptyTechCardDraft(currentObjectScope));
      setTcModal({ isOpen: true, item: null, copiedFromId: '', copiedFromNumber: '' });
    }
  };

  const handleApplyTemplateInModal = (sourceId: string) => {
    setModalError('');
    if (!sourceId) {
      setTcForm(createEmptyTechCardDraft(currentObjectScope));
      setTcModal((prev) => ({ ...prev, copiedFromId: '', copiedFromNumber: '' }));
      return;
    }
    const source = uniqueCheckPool.find((tc) => tc.id === sourceId);
    if (!source) return;
    setTcForm(buildTechCardCopyDraft(source, uniqueCheckPool, currentObjectScope));
    setTcModal((prev) => ({
      ...prev,
      copiedFromId: source.id,
      copiedFromNumber: source.number,
    }));
  };

  const updatePreheatRule = (idx: number, patch: Partial<PreheatRegimeRule>) => {
    setTcForm((prev) => {
      const nextRules = prev.preheatRules.map((r, i) => {
        if (i !== idx) return r;
        const updated = { ...r, ...patch };
        updated.conditionLabel = formatPreheatConditionLabel(updated);
        return updated;
      });
      return { ...prev, preheatRules: nextRules };
    });
  };

  const addPreheatRule = () => {
    setTcForm((prev) => {
      const last = prev.preheatRules[prev.preheatRules.length - 1];
      const nextMin =
        last && last.ambientMaxC !== null && !Number.isNaN(last.ambientMaxC)
          ? Number((last.ambientMaxC + 0.1).toFixed(1))
          : -40;
      const nextMax = last ? Math.max(nextMin + 10, 50) : 50;
      const newRule: PreheatRegimeRule = {
        ambientMinC: nextMin,
        ambientMaxC: nextMax,
        minPreheatTempC: 0,
        maxPreheatTempC: null,
        conditionLabel: '',
      };
      newRule.conditionLabel = formatPreheatConditionLabel(newRule);
      return {
        ...prev,
        preheatRules: [...prev.preheatRules, newRule],
      };
    });
  };

  const removePreheatRule = (idx: number) => {
    setTcForm((prev) => ({
      ...prev,
      preheatRules: prev.preheatRules.filter((_, i) => i !== idx),
    }));
  };

  const handleTcSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setModalError('');

    const validationError = validateTechCardDraft(
      tcForm,
      uniqueCheckPool,
      tcModal.item ? tcModal.item.id : null
    );
    if (validationError) {
      setModalError(validationError);
      return;
    }

    const combinations = getTechCardElementCombinations(tcForm);
    const resolvedObjectName =
      currentObjectScope.objectName || tcForm.objectName?.trim() || undefined;
    const matchedFacility = resolvedObjectName
      ? facilities.find(
          (f) => f.name.trim().toLowerCase() === resolvedObjectName.trim().toLowerCase()
        )
      : undefined;
    const resolvedFacilityId =
      currentObjectScope.facilityId ?? matchedFacility?.id ?? tcForm.facilityId ?? null;
    const rawPayload: TechCardItem = {
      ...tcForm,
      facilityId: resolvedFacilityId,
      objectName: resolvedObjectName,
      number: tcForm.number.trim(),
      title: tcForm.title.trim(),
      ntd: tcForm.ntd.trim(),
      steelGroup: tcForm.steelGroup.trim(),
      recommendedMaterials: tcForm.recommendedMaterials.trim(),
      rootPassMaterials: tcForm.rootPassMaterials?.trim() || undefined,
      rootPassElectrodeDiameterMm: tcForm.rootPassElectrodeDiameterMm ?? null,
      fillPassMaterials: tcForm.fillPassMaterials?.trim() || undefined,
      fillPassElectrodeDiameterMm: tcForm.fillPassElectrodeDiameterMm ?? null,
      capPassMaterials: tcForm.capPassMaterials?.trim() || undefined,
      capPassElectrodeDiameterMm: tcForm.capPassElectrodeDiameterMm ?? null,
      minWeldersCount:
        tcForm.minWeldersCount !== null &&
        tcForm.minWeldersCount !== undefined &&
        !Number.isNaN(Number(tcForm.minWeldersCount))
          ? Math.round(Number(tcForm.minWeldersCount))
          : null,
      elementCombination: combinations[0],
      elementCombinations: combinations,
      documentCode: tcForm.documentCode?.trim() || undefined,
      revision: tcForm.revision?.trim() || undefined,
      steelStrengthClass: tcForm.steelStrengthClass?.trim() || undefined,
      requiredSupervisorLevel: tcForm.requiredSupervisorLevel?.trim() || undefined,
      approvalStatus: tcForm.approvalStatus || 'Утверждена',
      approvedDate: tcForm.approvedDate?.trim() || undefined,
      requiredOpoGroups: (tcForm.requiredOpoGroups || [])
        .map((g) => ({
          group: g.group.trim(),
          points: (g.points || []).map((p) => p.trim()).filter(Boolean),
        }))
        .filter((g) => g.group),
      approvalSignatories: (tcForm.approvalSignatories || [])
        .map((s) => ({
          role: s.role.trim(),
          organization: s.organization?.trim() || undefined,
          position: s.position?.trim() || undefined,
          fullName: s.fullName?.trim() || undefined,
          signedDate: s.signedDate?.trim() || undefined,
        }))
        .filter((s) => s.role || s.position || s.fullName),
      preheatRules: tcForm.preheatRules.map((r) => ({
        ...r,
        conditionLabel: formatPreheatConditionLabel(r),
      })),
    };
    const payload = syncTechCardSummaryBoundsFromElements(rawPayload);

    setIsSaving(true);
    try {
      const res = await onSaveTechCard(payload);
      if (res && res.ok === false) {
        setModalError(res.error || 'Не удалось сохранить технологическую карту.');
        return;
      }
      saveTechCardMaterialHistory(payload);
      saveTechCardPositionHistory(payload);
      setTcModal({ isOpen: false, item: null, copiedFromId: '', copiedFromNumber: '' });
      setConfirmModalDelete(false);
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'Не удалось сохранить технологическую карту.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const materialSuggestions = useMemo(
    () => collectEnteredWeldingMaterialSuggestions(uniqueCheckPool),
    [uniqueCheckPool]
  );

  const positionSuggestions = useMemo(
    () => collectEnteredTechCardPositionSuggestions(uniqueCheckPool),
    [uniqueCheckPool]
  );

  const docsModalCard = useMemo(
    () => (docsModalCardId ? uniqueCheckPool.find((tc) => tc.id === docsModalCardId) || null : null),
    [docsModalCardId, uniqueCheckPool]
  );

  return (
    <div className="space-y-3">
      <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <h3 className="text-xs font-bold text-slate-900">
            Технологические карты на сварку
          </h3>
          {isSpecificObject && (
            <span className="px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-[#1e3799] text-[11px] font-semibold truncate max-w-sm">
              {selectedObjectName}
            </span>
          )}
        </div>
        {canEdit && (
          <Button type="button" variant="primary" onClick={() => openTcModal(null)}>
            <Plus className="w-3.5 h-3.5" />
            <span>Добавить ТК</span>
          </Button>
        )}
      </div>

      {/* Панель поиска и фильтрации ТК */}
      <div className="bg-white rounded-xl border border-slate-200 px-3 py-2 flex flex-wrap items-end justify-between gap-2.5">
        <div className="flex flex-wrap items-end gap-2">
          <FormField label="Поиск">
            <div className="relative w-44 sm:w-52">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Шифр, код, сталь..."
                className="pl-8 w-full"
              />
            </div>
          </FormField>

          <FormField label="Способ сварки">
            <Select
              value={filterWeldingType}
              onChange={(e) => setFilterWeldingType(e.target.value as 'ALL' | WeldingType)}
              className="w-28"
            >
              <option value="ALL">Все способы</option>
              <option value="РАД+РД">РАД+РД</option>
              <option value="РАД">РАД</option>
              <option value="РД">РД</option>
              <option value="МП">МП</option>
              <option value="АФ">АФ</option>
              <option value="АПГ">АПГ</option>
            </Select>
          </FormField>

          <FormField label="Соединение">
            <Select
              value={filterJointKind}
              onChange={(e) => setFilterJointKind(e.target.value as 'ALL' | JointKind)}
              className="w-32"
            >
              <option value="ALL">Все типы</option>
              <option value="Стыковое">Стыковое</option>
              <option value="Угловое">Угловое</option>
            </Select>
          </FormField>

          <FormField label="Элементы">
            <Select
              value={filterElementCombination}
              onChange={(e) =>
                setFilterElementCombination(e.target.value as 'ALL' | ElementCombination)
              }
              className="w-36"
            >
              <option value="ALL">Все сочетания</option>
              <option value="Труба+Труба">Труба + Труба</option>
              <option value="Труба+СДТ">Труба + СДТ</option>
              <option value="СДТ+СДТ">СДТ + СДТ</option>
              <option value="Труба+ЗРА">Труба + ЗРА</option>
              <option value="СДТ+ЗРА">СДТ + ЗРА</option>
            </Select>
          </FormField>

          <FormField label="Статус ТК">
            <Select
              value={filterApprovalStatus}
              onChange={(e) =>
                setFilterApprovalStatus(e.target.value as 'ALL' | TechCardApprovalStatus)
              }
              className="w-36"
            >
              <option value="ALL">Все статусы</option>
              {TECH_CARD_APPROVAL_STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField label="Диаметр Ø, мм">
            <Input
              type="text"
              value={filterDiameterMm}
              onChange={(e) => setFilterDiameterMm(e.target.value)}
              placeholder="159"
              className="w-20 font-mono tabular-nums"
            />
          </FormField>

          <FormField label="Толщина S, мм">
            <Input
              type="text"
              value={filterWallThicknessMm}
              onChange={(e) => setFilterWallThicknessMm(e.target.value)}
              placeholder="8.0"
              className="w-20 font-mono tabular-nums"
            />
          </FormField>

          {hasActiveFilters && (
            <Button
              type="button"
              variant="secondary"
              onClick={handleResetFilters}
              title="Сбросить все фильтры"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Сбросить</span>
            </Button>
          )}
        </div>

        <div className="text-[11px] text-slate-500 font-medium pb-1.5 whitespace-nowrap">
          Найдено:{' '}
          <span className="font-mono tabular-nums font-bold text-[#1e3799]">
            {filteredTechCards.length}
          </span>{' '}
          из {displayedSourceCards.length} ТК
        </div>
      </div>

      {filteredTechCards.length === 0 ? (
        <div className="p-8 text-center bg-white rounded-xl border border-slate-200 space-y-2">
          <p className="text-xs font-semibold text-slate-700">
            {displayedSourceCards.length === 0
              ? isSpecificObject
                ? `Для объекта «${selectedObjectName}» технологические карты не добавлены`
                : 'Список технологических карт пуст'
              : 'По заданным параметрам технологических карт не найдено'}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1e3799] text-white hover:bg-[#15276e] text-xs font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Сбросить фильтры</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {filteredTechCards.map((tc) => {
            const usedJointsCount = usageCounts?.get(tc.id) ?? 0;
            const combinations = getTechCardElementCombinations(tc);
            const docsCount = tc.documentsCount ?? tc.documents?.length ?? 0;
            const regimeSummary = buildCompactRegimeLine(tc);
            const approvalStatus = tc.approvalStatus || 'Утверждена';
            const canOpenDocs = isTechCardPersistedUuid(tc.id) || docsCount > 0;

            return (
              <div
                key={tc.id}
                className="bg-white rounded-xl border border-slate-200 overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="px-4 py-2.5 bg-[#1e3799] text-white flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-wrap">
                      <Flame className="w-4 h-4 text-sky-200 shrink-0" />
                      <span className="font-mono font-bold text-sm truncate">{tc.number}</span>
                      {tc.revision && (
                        <span className="font-mono text-[11px] text-sky-200">
                          Изм. {tc.revision}
                        </span>
                      )}
                      <span className="text-sky-200/80 text-[11px] font-mono">
                        · {tc.weldingType} · {tc.jointKind || 'Стыковое'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {canOpenDocs && (
                        <button
                          type="button"
                          onClick={() => setDocsModalCardId(tc.id)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/15 hover:bg-white/25 text-xs font-medium cursor-pointer"
                          title="Открыть прикреплённые сканы PDF и приложения ТК"
                        >
                          <Paperclip className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Сканы</span>
                          {docsCount > 0 && (
                            <span className="font-mono tabular-nums text-[10px] text-sky-200">
                              {docsCount}
                            </span>
                          )}
                        </button>
                      )}
                      {canEdit && (
                        <>
                          <button
                            type="button"
                            onClick={() => openTcModal(null, tc)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/15 hover:bg-white/25 text-xs font-medium cursor-pointer"
                            title={`Создать новую ТК на основе «${tc.number}»`}
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Копировать</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openTcModal(tc)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/15 hover:bg-white/25 text-xs font-medium cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Изменить</span>
                          </button>
                          {onDeleteTechCard &&
                            (confirmDeleteTcId === tc.id ? (
                              <div className="inline-flex items-center gap-1 bg-white/95 px-2 py-0.5 rounded">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteTechCard(tc.id);
                                    setConfirmDeleteTcId(null);
                                  }}
                                  className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold hover:bg-red-700 cursor-pointer"
                                >
                                  Удалить
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteTcId(null)}
                                  className="px-1.5 py-0.5 rounded text-slate-700 text-[10px] font-semibold cursor-pointer"
                                >
                                  Отмена
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteTcId(tc.id)}
                                className="p-1.5 rounded bg-white/15 hover:bg-red-600 text-white transition-colors cursor-pointer"
                                title={`Удалить техкарту «${tc.number}»`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            ))}
                        </>
                      )}
                    </div>
                  </div>

                  <div className="p-4 space-y-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="font-semibold text-slate-900">{tc.title}</div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                          <span
                            className={`px-1.5 py-0.25 rounded border text-[10px] font-semibold ${getApprovalStatusClasses(
                              approvalStatus
                            )}`}
                          >
                            {approvalStatus}
                          </span>
                          {tc.isSpecialProcess && (
                            <span className="text-amber-800 font-semibold">
                              · Особо ответственный процесс
                            </span>
                          )}
                          {tc.documentCode && tc.documentCode !== tc.number && (
                            <span className="font-mono text-slate-600">
                              · {tc.documentCode}
                            </span>
                          )}
                          {tc.minWeldersCount != null && tc.minWeldersCount >= 1 && (
                            <span className="font-mono tabular-nums text-slate-700 font-semibold">
                              · Мин. сварщиков: {tc.minWeldersCount}
                            </span>
                          )}
                          {!isSpecificObject && tc.objectName && (
                            <span className="text-slate-600 font-medium">
                              · {tc.objectName}
                            </span>
                          )}
                        </div>
                      </div>
                      {usageCounts && (
                        <span
                          className={`shrink-0 px-2 py-0.5 rounded text-[10px] font-mono tabular-nums font-semibold border ${
                            usedJointsCount > 0
                              ? 'bg-sky-50 text-[#1e3799] border-sky-200'
                              : 'bg-slate-50 text-slate-500 border-slate-200'
                          }`}
                          title="Количество стыков в реестре, привязанных к данной ТК"
                        >
                          {usedJointsCount > 0
                            ? `${usedJointsCount} ${pluralizeRu(usedJointsCount, 'стык', 'стыка', 'стыков')}`
                            : 'Не применяется'}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200/80">
                      {(() => {
                        const bounds = getTechCardElementBounds(tc);
                        const diffDiam =
                          bounds.elem1MinDiameterMm !== bounds.elem2MinDiameterMm ||
                          bounds.elem1MaxDiameterMm !== bounds.elem2MaxDiameterMm;
                        const diffWall =
                          bounds.elem1MinWallThicknessMm !== bounds.elem2MinWallThicknessMm ||
                          bounds.elem1MaxWallThicknessMm !== bounds.elem2MaxWallThicknessMm;
                        return (
                          <>
                            <div>
                              <div className="text-[10px] text-slate-500">Диаметры</div>
                              {diffDiam ? (
                                <div className="font-mono tabular-nums font-bold text-[#1e3799] text-[11px]">
                                  <div>Э1: Ø {bounds.elem1MinDiameterMm}–{bounds.elem1MaxDiameterMm} мм</div>
                                  <div>Э2: Ø {bounds.elem2MinDiameterMm}–{bounds.elem2MaxDiameterMm} мм</div>
                                </div>
                              ) : (
                                <div className="font-mono tabular-nums font-bold text-[#1e3799]">
                                  Ø {bounds.elem1MinDiameterMm}–{bounds.elem1MaxDiameterMm} мм
                                </div>
                              )}
                            </div>
                            <div>
                              <div className="text-[10px] text-slate-500">Толщина S</div>
                              {diffWall ? (
                                <div className="font-mono tabular-nums font-bold text-[#1e3799] text-[11px]">
                                  <div>Э1: {bounds.elem1MinWallThicknessMm}–{bounds.elem1MaxWallThicknessMm} мм</div>
                                  <div>Э2: {bounds.elem2MinWallThicknessMm}–{bounds.elem2MaxWallThicknessMm} мм</div>
                                </div>
                              ) : (
                                <div className="font-mono tabular-nums font-bold text-[#1e3799]">
                                  {bounds.elem1MinWallThicknessMm}–{bounds.elem1MaxWallThicknessMm} мм
                                </div>
                              )}
                              {tc.maxJoinedWallThicknessMm && !diffWall ? (
                                <span className="block text-[10px] font-normal text-slate-600 font-mono tabular-nums">
                                  Sn макс ≤ {tc.maxJoinedWallThicknessMm} мм
                                </span>
                              ) : null}
                            </div>
                          </>
                        );
                      })()}
                      <div className="col-span-2">
                        <div className="text-[10px] text-slate-500">Сочетания элементов</div>
                        <div
                          className="font-semibold text-slate-800"
                          title={combinations.join(' · ')}
                        >
                          {combinations.join(' · ')}
                        </div>
                      </div>
                      <div className="col-span-2 sm:col-span-4 pt-1 border-t border-slate-200/60 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="text-slate-500 shrink-0">Стали и НТД:</span>
                        <span
                          className="font-medium text-slate-800 truncate"
                          title={[
                            tc.steelGroup,
                            tc.steelStrengthClass,
                            tc.maxCarbonEquivalent ? `Cэкв ≤ ${tc.maxCarbonEquivalent}%` : '',
                            tc.ntd,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        >
                          {[
                            tc.steelGroup || '—',
                            tc.steelStrengthClass,
                            tc.maxCarbonEquivalent ? `Cэкв ≤ ${tc.maxCarbonEquivalent}%` : '',
                            tc.ntd,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div>
                        <span className="text-slate-500">Сварочные материалы: </span>
                        <span className="font-mono font-semibold text-slate-900">
                          {tc.recommendedMaterials || (hasTechCardLayerMaterials(tc) ? 'Заданы по слоям' : '—')}
                        </span>
                      </div>
                      {(tc.minElectrodeDiameterMm != null || tc.maxElectrodeDiameterMm != null) && (
                        <div className="text-[11px]">
                          <span className="text-slate-500">Диаметр электродов: </span>
                          <span className="font-mono tabular-nums font-semibold text-slate-800">
                            {tc.minElectrodeDiameterMm != null && tc.maxElectrodeDiameterMm != null
                              ? `${tc.minElectrodeDiameterMm}–${tc.maxElectrodeDiameterMm} мм`
                              : tc.minElectrodeDiameterMm != null
                                ? `от ${tc.minElectrodeDiameterMm} мм`
                                : `до ${tc.maxElectrodeDiameterMm} мм`}
                          </span>
                        </div>
                      )}
                      {hasTechCardLayerMaterials(tc) && (
                        <div className="pl-2.5 border-l border-slate-200 space-y-0.5 text-[11px]">
                          {(tc.rootPassMaterials || tc.rootPassElectrodeDiameterMm != null) && (
                            <div>
                              <span className="text-slate-500">Корень: </span>
                              <span className="font-mono font-medium text-slate-800">
                                {[
                                  tc.rootPassMaterials,
                                  tc.rootPassElectrodeDiameterMm != null
                                    ? `Ø ${tc.rootPassElectrodeDiameterMm} мм`
                                    : '',
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </span>
                            </div>
                          )}
                          {(tc.fillPassMaterials || tc.fillPassElectrodeDiameterMm != null) && (
                            <div>
                              <span className="text-slate-500">Заполнение: </span>
                              <span className="font-mono font-medium text-slate-800">
                                {[
                                  tc.fillPassMaterials,
                                  tc.fillPassElectrodeDiameterMm != null
                                    ? `Ø ${tc.fillPassElectrodeDiameterMm} мм`
                                    : '',
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </span>
                            </div>
                          )}
                          {(tc.capPassMaterials || tc.capPassElectrodeDiameterMm != null) && (
                            <div>
                              <span className="text-slate-500">Облицовка: </span>
                              <span className="font-mono font-medium text-slate-800">
                                {[
                                  tc.capPassMaterials,
                                  tc.capPassElectrodeDiameterMm != null
                                    ? `Ø ${tc.capPassElectrodeDiameterMm} мм`
                                    : '',
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {regimeSummary.length > 0 && (
                      <div className="text-[11px] text-slate-600 pt-1 border-t border-slate-100">
                        <span className="font-semibold text-slate-700">Ограничения: </span>
                        <span className="font-mono tabular-nums">{regimeSummary.join(' · ')}</span>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#1e3799]">
                        <ThermometerSnowflake className="w-3.5 h-3.5" />
                        <span>Режимы подогрева по температуре воздуха</span>
                      </div>
                      {tc.preheatRules.length === 0 ? (
                        <div className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-[11px] text-slate-500">
                          Режимы подогрева не заданы
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
                          {tc.preheatRules.map((rule, idx) => (
                            <div
                              key={idx}
                              className="px-3 py-1.5 bg-sky-50/40 flex items-center justify-between gap-2 text-[11px]"
                            >
                              <span className="text-slate-700 font-mono tabular-nums">
                                {rule.ambientMinC !== null && rule.ambientMinC !== undefined ? (
                                  <>
                                    T возд.: от{' '}
                                    {rule.ambientMinC > 0 ? `+${rule.ambientMinC}` : rule.ambientMinC} °C{' '}
                                    до{' '}
                                    {rule.ambientMaxC > 0 ? `+${rule.ambientMaxC}` : rule.ambientMaxC} °C
                                  </>
                                ) : (
                                  <>
                                    T возд.: ниже{' '}
                                    {rule.ambientMaxC > 0 ? `+${rule.ambientMaxC}` : rule.ambientMaxC} °C
                                  </>
                                )}
                              </span>
                              <span
                                className={`font-mono tabular-nums font-bold px-2 py-0.5 rounded ${
                                  rule.minPreheatTempC > 0
                                    ? 'bg-amber-100 text-amber-900'
                                    : 'bg-emerald-100 text-emerald-800'
                                }`}
                              >
                                {formatPreheatRangeBadge(rule)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <TechCardEditModal
        tcModal={tcModal}
        tcForm={tcForm}
        setTcForm={setTcForm}
        setTcModal={setTcModal}
        techCards={techCards}
        materialSuggestions={materialSuggestions}
        positionSuggestions={positionSuggestions}
        modalError={modalError}
        isSaving={isSaving}
        setIsSaving={setIsSaving}
        setModalError={setModalError}
        confirmModalDelete={confirmModalDelete}
        setConfirmModalDelete={setConfirmModalDelete}
        onClose={closeTcModal}
        onSubmit={handleTcSubmit}
        onApplyTemplateInModal={handleApplyTemplateInModal}
        onUpdatePreheatRule={updatePreheatRule}
        onAddPreheatRule={addPreheatRule}
        onRemovePreheatRule={removePreheatRule}
        onDeleteTechCard={onDeleteTechCard}
        onOpenDocuments={(card) => setDocsModalCardId(card.id)}
      />

      <TechCardDocumentsModal
        isOpen={Boolean(docsModalCard)}
        techCard={docsModalCard}
        canEdit={canEdit}
        onDocumentsChanged={onTechCardDocumentsChanged}
        onClose={() => setDocsModalCardId(null)}
      />
    </div>
  );
};
