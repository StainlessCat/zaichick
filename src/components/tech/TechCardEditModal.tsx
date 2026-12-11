import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  FileCheck2,
  Loader2,
  Paperclip,
  Trash2,
  X,
} from 'lucide-react';
import {
  ElementCombination,
  JointKind,
  PreheatRegimeRule,
  TechCardItem,
  WeldingType,
} from '../../types/welding';
import {
  getTechCardElementBounds,
  getTechCardElementCombinations,
  syncTechCardSummaryBoundsFromElements,
} from '../../utils/weldingTechUtils';
import {
  ELEMENT_COMBINATION_OPTIONS,
  isTechCardPersistedUuid,
} from '../../utils/techCardCompliance';
import { TechCardThermalSection } from './TechCardThermalSection';
import { TechCardApprovalSection } from './TechCardApprovalSection';
import { TechCardLayerMaterialsSection } from './TechCardLayerMaterialsSection';

type ModalTab = 'general' | 'thermal' | 'interruption' | 'approval';

const MODAL_TABS: Array<{ key: ModalTab; label: string }> = [
  { key: 'general', label: 'Основные и область' },
  { key: 'thermal', label: 'Подогрев и погода' },
  { key: 'interruption', label: 'Перерывы и охлаждение' },
  { key: 'approval', label: 'Согласование и сканы' },
];

export interface TechCardEditModalProps {
  tcModal: {
    isOpen: boolean;
    item: TechCardItem | null;
    copiedFromId: string;
    copiedFromNumber: string;
  };
  setTcModal: React.Dispatch<
    React.SetStateAction<{
      isOpen: boolean;
      item: TechCardItem | null;
      copiedFromId: string;
      copiedFromNumber: string;
    }>
  >;
  tcForm: TechCardItem;
  setTcForm: React.Dispatch<React.SetStateAction<TechCardItem>>;
  techCards: TechCardItem[];
  materialSuggestions: string[];
  positionSuggestions: string[];
  modalError: string;
  isSaving: boolean;
  setIsSaving: React.Dispatch<React.SetStateAction<boolean>>;
  setModalError: React.Dispatch<React.SetStateAction<string>>;
  confirmModalDelete: boolean;
  setConfirmModalDelete: React.Dispatch<React.SetStateAction<boolean>>;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  onApplyTemplateInModal: (sourceId: string) => void;
  onUpdatePreheatRule: (idx: number, patch: Partial<PreheatRegimeRule>) => void;
  onAddPreheatRule: () => void;
  onRemovePreheatRule: (idx: number) => void;
  onDeleteTechCard?: (id: string) => Promise<{ ok: boolean; error?: string } | void> | void;
  onOpenDocuments?: (card: TechCardItem) => void;
}

function parseOptionalNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isNaN(n) ? null : n;
}

type ElementDimKey =
  | 'elem1MinDiameterMm'
  | 'elem1MaxDiameterMm'
  | 'elem1MinWallThicknessMm'
  | 'elem1MaxWallThicknessMm'
  | 'elem2MinDiameterMm'
  | 'elem2MaxDiameterMm'
  | 'elem2MinWallThicknessMm'
  | 'elem2MaxWallThicknessMm';

export const TechCardEditModal: React.FC<TechCardEditModalProps> = ({
  tcModal,
  setTcModal,
  tcForm,
  setTcForm,
  techCards,
  materialSuggestions,
  positionSuggestions,
  modalError,
  isSaving,
  setIsSaving,
  setModalError,
  confirmModalDelete,
  setConfirmModalDelete,
  onClose: closeTcModal,
  onSubmit: handleTcSubmit,
  onApplyTemplateInModal: handleApplyTemplateInModal,
  onUpdatePreheatRule: updatePreheatRule,
  onAddPreheatRule: addPreheatRule,
  onRemovePreheatRule: removePreheatRule,
  onDeleteTechCard,
  onOpenDocuments,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>('general');

  useEffect(() => {
    if (tcModal.isOpen) {
      setActiveTab('general');
    }
  }, [tcModal.isOpen, tcModal.item?.id]);

  if (!tcModal.isOpen) return null;

  const selectedCombinations = getTechCardElementCombinations(tcForm);
  const canOpenHeaderScans = Boolean(
    tcModal.item && onOpenDocuments && isTechCardPersistedUuid(tcModal.item.id)
  );
  const docsCount =
    tcModal.item?.documentsCount ?? tcModal.item?.documents?.length ?? 0;

  const isAngularJoint = tcForm.jointKind === 'Угловое';

  const toggleElementCombination = (comb: ElementCombination) => {
    setTcForm((prev) => {
      const current = getTechCardElementCombinations(prev);
      const exists = current.includes(comb);
      const next = exists
        ? current.filter((c) => c !== comb)
        : [...current, comb];
      return {
        ...prev,
        elementCombination: next[0] || ('' as ElementCombination),
        elementCombinations: next,
      };
    });
  };

  const updateElementDim = (key: ElementDimKey, rawValue: string) => {
    const parsed = parseOptionalNumber(rawValue);
    setTcForm((prev) => {
      const nextDraft: TechCardItem = {
        ...prev,
        [key]: parsed,
      };
      const allPresent =
        nextDraft.elem1MinDiameterMm != null &&
        nextDraft.elem1MaxDiameterMm != null &&
        nextDraft.elem1MinWallThicknessMm != null &&
        nextDraft.elem1MaxWallThicknessMm != null &&
        nextDraft.elem2MinDiameterMm != null &&
        nextDraft.elem2MaxDiameterMm != null &&
        nextDraft.elem2MinWallThicknessMm != null &&
        nextDraft.elem2MaxWallThicknessMm != null;
      return allPresent ? syncTechCardSummaryBoundsFromElements(nextDraft) : nextDraft;
    });
  };

  const copyElement1ToElement2 = () => {
    setTcForm((prev) => {
      const b = getTechCardElementBounds(prev);
      return syncTechCardSummaryBoundsFromElements({
        ...prev,
        elem1MinDiameterMm: b.elem1MinDiameterMm,
        elem1MaxDiameterMm: b.elem1MaxDiameterMm,
        elem1MinWallThicknessMm: b.elem1MinWallThicknessMm,
        elem1MaxWallThicknessMm: b.elem1MaxWallThicknessMm,
        elem2MinDiameterMm: b.elem1MinDiameterMm,
        elem2MaxDiameterMm: b.elem1MaxDiameterMm,
        elem2MinWallThicknessMm: b.elem1MinWallThicknessMm,
        elem2MaxWallThicknessMm: b.elem1MaxWallThicknessMm,
      });
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 zaychick-drawer-wrap"
      role="dialog"
      aria-modal="true"
      aria-label="Технологическая карта на сварку"
    >
      <div
        className="fixed inset-0 bg-slate-900/45 backdrop-blur-[1px] zaychick-drawer-backdrop"
        onClick={closeTcModal}
      />
      <div className="relative z-10 w-full max-w-3xl bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col zaychick-drawer-panel">
        <div className="flex items-center justify-between gap-2 px-6 py-3.5 bg-[#1e3799] text-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileCheck2 className="w-5 h-5 text-sky-300 shrink-0" />
            <h2 className="text-sm font-bold truncate">
              {tcModal.item
                ? `Редактирование техкарты ${tcModal.item.number}`
                : tcModal.copiedFromNumber
                  ? `Новая техкарта на основе ${tcModal.copiedFromNumber}`
                  : 'Новая технологическая карта на сварку'}
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {canOpenHeaderScans && tcModal.item && (
              <button
                type="button"
                onClick={() => onOpenDocuments?.(tcModal.item!)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/15 hover:bg-white/25 text-xs font-semibold cursor-pointer"
              >
                <Paperclip className="w-3.5 h-3.5" />
                <span>Сканы</span>
                <span className="font-mono tabular-nums text-[11px] text-sky-200">
                  · {docsCount}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={closeTcModal}
              disabled={isSaving}
              aria-label="Закрыть окно редактирования ТК"
              className="p-1 rounded text-sky-100 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Сегментированная панель вкладок */}
        <div className="px-6 pt-3 pb-0 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-1 shrink-0">
          {MODAL_TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                  isActive
                    ? 'border-[#1e3799] text-[#1e3799] bg-white rounded-t-md'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <form
          onSubmit={handleTcSubmit}
          className="p-6 space-y-4 text-xs overflow-y-auto flex-1"
        >
          {modalError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-300 text-red-800 text-xs font-semibold">
              {modalError}
            </div>
          )}

          {activeTab === 'general' && (
            <>
              {!tcModal.item && techCards.length > 0 && (
                <div className="p-3 rounded-lg bg-sky-50/70 border border-sky-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="tc-copy-source-select"
                      className="flex items-center gap-1.5 font-bold text-[#1e3799]"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Заполнить на основе существующей ТК</span>
                    </label>
                    {tcModal.copiedFromId && (
                      <button
                        type="button"
                        onClick={() => handleApplyTemplateInModal('')}
                        className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 underline cursor-pointer"
                      >
                        Очистить форму
                      </button>
                    )}
                  </div>
                  <select
                    id="tc-copy-source-select"
                    value={tcModal.copiedFromId}
                    onChange={(e) => handleApplyTemplateInModal(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-sky-300 rounded-md text-xs text-slate-800"
                  >
                    <option value="">— Создать с нуля —</option>
                    {techCards.map((tc) => (
                      <option key={tc.id} value={tc.id}>
                        {tc.number}
                        {tc.weldingType ? ` · ${tc.weldingType}` : ''}
                        {tc.minDiameterMm != null && tc.maxDiameterMm != null
                          ? ` · Ø ${tc.minDiameterMm}–${tc.maxDiameterMm} мм`
                          : ''}
                        {tc.title ? ` · ${tc.title}` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Шифр ТК *</label>
                  <input
                    type="text"
                    required
                    value={tcForm.number}
                    onChange={(e) =>
                      setTcForm((prev) => ({ ...prev, number: e.target.value }))
                    }
                    placeholder="Напр.: ЛГСС-РД-9477"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono font-bold text-[#1e3799]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Способ сварки *</label>
                  <select
                    value={tcForm.weldingType || ''}
                    onChange={(e) =>
                      setTcForm((prev) => ({
                        ...prev,
                        weldingType: e.target.value as WeldingType,
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
                  >
                    <option value="">— Выберите —</option>
                    <option value="РАД+РД">РАД+РД</option>
                    <option value="РАД">РАД</option>
                    <option value="РД">РД</option>
                    <option value="МП">МП</option>
                    <option value="АФ">АФ</option>
                    <option value="АПГ">АПГ</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    НТД / Регламент *
                  </label>
                  <input
                    type="text"
                    required
                    value={tcForm.ntd}
                    onChange={(e) =>
                      setTcForm((prev) => ({ ...prev, ntd: e.target.value }))
                    }
                    placeholder="СТО Газпром 15-1.1-002-2023"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">
                    Наименование технологической карты *
                  </label>
                  <input
                    type="text"
                    required
                    value={tcForm.title}
                    onChange={(e) =>
                      setTcForm((prev) => ({ ...prev, title: e.target.value }))
                    }
                    placeholder="Сварка технологических трубопроводов из стали 09Г2С"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label
                    className="block font-medium text-slate-700 mb-1"
                    title="Минимальное количество сварщиков, одновременно выполняющих стык. Проверяется в реестре стыков."
                  >
                    Мин. сварщиков на стык
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    step={1}
                    value={tcForm.minWeldersCount ?? ''}
                    placeholder="Не задано"
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      if (!raw) {
                        setTcForm((prev) => ({ ...prev, minWeldersCount: null }));
                        return;
                      }
                      const num = Math.round(Number(raw));
                      setTcForm((prev) => ({
                        ...prev,
                        minWeldersCount: Number.isNaN(num) ? null : num,
                      }));
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Тип соединения *
                  </label>
                  <select
                    value={tcForm.jointKind || ''}
                    onChange={(e) =>
                      setTcForm((prev) => ({
                        ...prev,
                        jointKind: e.target.value as JointKind,
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-medium"
                  >
                    <option value="">— Выберите —</option>
                    <option value="Стыковое">Стыковое соединение</option>
                    <option value="Угловое">Угловое соединение</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">
                    Сочетания свариваемых элементов *
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {ELEMENT_COMBINATION_OPTIONS.map((opt) => {
                      const active = selectedCombinations.includes(opt.value);
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => toggleElementCombination(opt.value)}
                          className={`px-2.5 py-1.5 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#1e3799] text-white border-[#1e3799]'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Раздельные диаметр и толщина стенки для Элемента 1 и Элемента 2 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#1e3799]">
                      Элемент 1{isAngularJoint ? ' *' : ''}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      Основной элемент / магистраль
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-0.5">
                        Диаметр от, мм
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min={10}
                        max={2520}
                        value={tcForm.elem1MinDiameterMm ?? ''}
                        onChange={(e) => updateElementDim('elem1MinDiameterMm', e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-0.5">
                        Диаметр до, мм
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min={10}
                        max={2520}
                        value={tcForm.elem1MaxDiameterMm ?? ''}
                        onChange={(e) => updateElementDim('elem1MaxDiameterMm', e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-0.5">
                        Толщина S₁ от, мм
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min={1}
                        max={150}
                        value={tcForm.elem1MinWallThicknessMm ?? ''}
                        onChange={(e) =>
                          updateElementDim('elem1MinWallThicknessMm', e.target.value)
                        }
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-0.5">
                        Толщина S₁ до, мм
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min={1}
                        max={150}
                        value={tcForm.elem1MaxWallThicknessMm ?? ''}
                        onChange={(e) =>
                          updateElementDim('elem1MaxWallThicknessMm', e.target.value)
                        }
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md font-mono tabular-nums"
                      />
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#1e3799]">
                      Элемент 2{isAngularJoint ? ' *' : ''}
                    </span>
                    <button
                      type="button"
                      onClick={copyElement1ToElement2}
                      className="text-[10px] font-semibold text-[#1e3799] hover:underline cursor-pointer"
                    >
                      Скопировать из Эл. 1
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-0.5">
                        Диаметр от, мм
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min={10}
                        max={2520}
                        value={tcForm.elem2MinDiameterMm ?? ''}
                        onChange={(e) => updateElementDim('elem2MinDiameterMm', e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-0.5">
                        Диаметр до, мм
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min={10}
                        max={2520}
                        value={tcForm.elem2MaxDiameterMm ?? ''}
                        onChange={(e) => updateElementDim('elem2MaxDiameterMm', e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-0.5">
                        Толщина S₂ от, мм
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min={1}
                        max={150}
                        value={tcForm.elem2MinWallThicknessMm ?? ''}
                        onChange={(e) =>
                          updateElementDim('elem2MinWallThicknessMm', e.target.value)
                        }
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-0.5">
                        Толщина S₂ до, мм
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min={1}
                        max={150}
                        value={tcForm.elem2MaxWallThicknessMm ?? ''}
                        onChange={(e) =>
                          updateElementDim('elem2MaxWallThicknessMm', e.target.value)
                        }
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md font-mono tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Группа и марки сталей
                  </label>
                  <input
                    type="text"
                    value={tcForm.steelGroup}
                    onChange={(e) =>
                      setTcForm((prev) => ({ ...prev, steelGroup: e.target.value }))
                    }
                    placeholder="Напр.: М01 · 09Г2С, Ст20"
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Класс прочности сталей
                  </label>
                  <input
                    type="text"
                    value={tcForm.steelStrengthClass || ''}
                    onChange={(e) =>
                      setTcForm((prev) => ({
                        ...prev,
                        steelStrengthClass: e.target.value,
                      }))
                    }
                    placeholder="Напр.: К42–К54"
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Макс. Cэкв, %
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    max={1}
                    value={tcForm.maxCarbonEquivalent ?? ''}
                    placeholder="0.43"
                    onChange={(e) =>
                      setTcForm((prev) => ({
                        ...prev,
                        maxCarbonEquivalent: parseOptionalNumber(e.target.value),
                      }))
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label
                    className="block font-medium text-slate-700 mb-1"
                    title="Максимальная номинальная толщина присоединяемой детали СДТ / ЗРА"
                  >
                    Sn макс, мм
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={1}
                    max={200}
                    value={tcForm.maxJoinedWallThicknessMm ?? ''}
                    placeholder="—"
                    onChange={(e) =>
                      setTcForm((prev) => ({
                        ...prev,
                        maxJoinedWallThicknessMm: parseOptionalNumber(e.target.value),
                      }))
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono tabular-nums"
                  />
                </div>
              </div>

              <TechCardLayerMaterialsSection
                tcForm={tcForm}
                setTcForm={setTcForm}
                materialSuggestions={materialSuggestions}
              />
            </>
          )}

          {activeTab === 'thermal' && (
            <TechCardThermalSection
              mode="thermal"
              tcForm={tcForm}
              setTcForm={setTcForm}
              onUpdatePreheatRule={updatePreheatRule}
              onAddPreheatRule={addPreheatRule}
              onRemovePreheatRule={removePreheatRule}
            />
          )}

          {activeTab === 'interruption' && (
            <TechCardThermalSection
              mode="interruption"
              tcForm={tcForm}
              setTcForm={setTcForm}
              onUpdatePreheatRule={updatePreheatRule}
              onAddPreheatRule={addPreheatRule}
              onRemovePreheatRule={removePreheatRule}
            />
          )}

          {activeTab === 'approval' && (
            <TechCardApprovalSection
              tcForm={tcForm}
              setTcForm={setTcForm}
              isEditingExisting={Boolean(tcModal.item)}
              positionSuggestions={positionSuggestions}
              onOpenDocuments={
                tcModal.item && onOpenDocuments
                  ? () => onOpenDocuments(tcModal.item!)
                  : undefined
              }
            />
          )}

          <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-200">
            <div>
              {tcModal.item &&
                onDeleteTechCard &&
                (confirmModalDelete ? (
                  <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 px-2.5 py-1.5 rounded-lg">
                    <span className="text-[11px] font-semibold text-red-800">
                      Удалить техкарту?
                    </span>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={async () => {
                        if (!tcModal.item) return;
                        setModalError('');
                        setIsSaving(true);
                        try {
                          const res = await onDeleteTechCard(tcModal.item.id);
                          if (res && res.ok === false) {
                            setModalError(
                              res.error || 'Не удалось удалить технологическую карту.'
                            );
                            setConfirmModalDelete(false);
                            return;
                          }
                          setTcModal({
                            isOpen: false,
                            item: null,
                            copiedFromId: '',
                            copiedFromNumber: '',
                          });
                          setConfirmModalDelete(false);
                        } finally {
                          setIsSaving(false);
                        }
                      }}
                      className="px-2.5 py-1 rounded bg-red-600 text-white text-[11px] font-bold hover:bg-red-700 cursor-pointer"
                    >
                      Подтвердить
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmModalDelete(false)}
                      className="px-2 py-1 rounded border border-slate-300 bg-white text-slate-700 text-[11px] font-semibold cursor-pointer"
                    >
                      Отмена
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => setConfirmModalDelete(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-300 bg-red-50 text-red-700 hover:bg-red-100 font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Удалить техкарту</span>
                  </button>
                ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isSaving}
                onClick={closeTcModal}
                className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#1e3799] text-white font-semibold hover:bg-[#15276e] disabled:opacity-60 cursor-pointer"
              >
                {isSaving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                <span>{isSaving ? 'Сохранение...' : 'Сохранить ТК'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
