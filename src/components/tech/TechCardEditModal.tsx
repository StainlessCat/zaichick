import React from 'react';
import {
  Check,
  Copy,
  FileCheck2,
  Loader2,
  PackageCheck,
  Plus,
  ThermometerSnowflake,
  Trash2,
  X,
} from 'lucide-react';
import {
  ElementCombination,
  JointKind,
  PreheatRegimeRule,
  TechCardItem,
  WeldingMaterialCertificate,
  WeldingType,
} from '../../types/welding';
import { formatPreheatConditionLabel } from '../../utils/weldingTechUtils';

export interface TechCardEditModalProps {
  tcModal: {
    isOpen: boolean;
    item: TechCardItem | null;
    copiedFromId: string;
    copiedFromNumber: string;
  };
  setTcModal: React.Dispatch<React.SetStateAction<{
    isOpen: boolean;
    item: TechCardItem | null;
    copiedFromId: string;
    copiedFromNumber: string;
  }>>;
  tcForm: TechCardItem;
  setTcForm: React.Dispatch<React.SetStateAction<TechCardItem>>;
  techCards: TechCardItem[];
  sortedMaterialsForPicker: WeldingMaterialCertificate[];
  modalError: string;
  isSaving: boolean;
  setIsSaving: React.Dispatch<React.SetStateAction<boolean>>;
  setModalError: React.Dispatch<React.SetStateAction<string>>;
  confirmModalDelete: boolean;
  setConfirmModalDelete: React.Dispatch<React.SetStateAction<boolean>>;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  onApplyTemplateInModal: (sourceId: string) => void;
  onAppendMaterialFromDirectory: (brandAndDiameter: string) => void;
  onUpdatePreheatRule: (idx: number, patch: Partial<PreheatRegimeRule>) => void;
  onAddPreheatRule: () => void;
  onRemovePreheatRule: (idx: number) => void;
  onDeleteTechCard?: (id: string) => Promise<{ ok: boolean; error?: string } | void> | void;
}

export const TechCardEditModal: React.FC<TechCardEditModalProps> = ({
  tcModal,
  setTcModal,
  tcForm,
  setTcForm,
  techCards,
  sortedMaterialsForPicker,
  modalError,
  isSaving,
  setIsSaving,
  setModalError,
  confirmModalDelete,
  setConfirmModalDelete,
  onClose: closeTcModal,
  onSubmit: handleTcSubmit,
  onApplyTemplateInModal: handleApplyTemplateInModal,
  onAppendMaterialFromDirectory: handleAppendMaterialFromDirectory,
  onUpdatePreheatRule: updatePreheatRule,
  onAddPreheatRule: addPreheatRule,
  onRemovePreheatRule: removePreheatRule,
  onDeleteTechCard,
}) => {
  if (!tcModal.isOpen) return null;

  return (
    <>
  {tcModal.isOpen && (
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
      <div className="relative z-10 w-full max-w-2xl bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col zaychick-drawer-panel">
        <div className="flex items-center justify-between px-6 py-4 bg-[#1e3799] text-white shrink-0">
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
          <button
            type="button"
            onClick={closeTcModal}
            disabled={isSaving}
            className="p-1 rounded text-sky-100 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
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

          {/* Копирование данных из существующей ТК при создании новой */}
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
                    {tc.number} · {tc.weldingType} · Ø {tc.minDiameterMm}–{tc.maxDiameterMm} мм ·{' '}
                    {tc.title}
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
                placeholder="Напр.: ТК-045-РАД/РД-01"
                className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono font-bold text-[#1e3799]"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Способ сварки</label>
              <select
                value={tcForm.weldingType}
                onChange={(e) =>
                  setTcForm((prev) => ({
                    ...prev,
                    weldingType: e.target.value as WeldingType,
                  }))
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
              >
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
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Тип соединения *
              </label>
              <select
                value={tcForm.jointKind || 'Стыковое'}
                onChange={(e) =>
                  setTcForm((prev) => ({
                    ...prev,
                    jointKind: e.target.value as JointKind,
                  }))
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-md font-medium"
              >
                <option value="Стыковое">Стыковое соединение</option>
                <option value="Угловое">Угловое соединение</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Тип элементов *
              </label>
              <select
                value={tcForm.elementCombination || 'Труба+Труба'}
                onChange={(e) =>
                  setTcForm((prev) => ({
                    ...prev,
                    elementCombination: e.target.value as ElementCombination,
                  }))
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-md font-medium"
              >
                <option value="Труба+Труба">Труба + Труба</option>
                <option value="Труба+СДТ">Труба + СДТ</option>
                <option value="СДТ+СДТ">СДТ + СДТ</option>
                <option value="Труба+ЗРА">Труба + ЗРА</option>
                <option value="СДТ+ЗРА">СДТ + ЗРА</option>
              </select>
            </div>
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
                className="w-full px-3 py-2 border border-slate-300 rounded-md"
              />
            </div>
          </div>

          <div>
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

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Мин. диаметр, мм
              </label>
              <input
                type="number"
                min={10}
                max={2520}
                value={tcForm.minDiameterMm}
                onChange={(e) =>
                  setTcForm((prev) => ({
                    ...prev,
                    minDiameterMm: Number(e.target.value),
                  }))
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Макс. диаметр, мм
              </label>
              <input
                type="number"
                min={10}
                max={2520}
                value={tcForm.maxDiameterMm}
                onChange={(e) =>
                  setTcForm((prev) => ({
                    ...prev,
                    maxDiameterMm: Number(e.target.value),
                  }))
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Мин. толщина S, мм
              </label>
              <input
                type="number"
                step="0.5"
                min={1}
                max={150}
                value={tcForm.minWallThicknessMm}
                onChange={(e) =>
                  setTcForm((prev) => ({
                    ...prev,
                    minWallThicknessMm: Number(e.target.value),
                  }))
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Макс. толщина S, мм
              </label>
              <input
                type="number"
                step="0.5"
                min={1}
                max={150}
                value={tcForm.maxWallThicknessMm}
                onChange={(e) =>
                  setTcForm((prev) => ({
                    ...prev,
                    maxWallThicknessMm: Number(e.target.value),
                  }))
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="block font-medium text-slate-700">
              Применяемые сварочные материалы
            </label>
            <input
              type="text"
              value={tcForm.recommendedMaterials}
              onChange={(e) =>
                setTcForm((prev) => ({
                  ...prev,
                  recommendedMaterials: e.target.value,
                }))
              }
              placeholder="Напр.: Св-08Г2С Ø2.0 / УОНИ-13/55 Ø3.0"
              className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
            />
            {sortedMaterialsForPicker.length > 0 && (
              <div className="flex items-center gap-2">
                <PackageCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <select
                  value=""
                  onChange={(e) => handleAppendMaterialFromDirectory(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-[11px] text-slate-700"
                >
                  <option value="">Добавить из справочника сварочных материалов...</option>
                  {sortedMaterialsForPicker.map((m) => (
                    <option key={m.id} value={m.brandAndDiameter}>
                      {m.brandAndDiameter} · {m.weldingMethod}
                      {m.status === 'На испытании' ? ' · На испытании' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#1e3799]">
                Режимы температуры подогрева в зависимости от T окружающей среды
              </span>
              <button
                type="button"
                onClick={addPreheatRule}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-sky-300 bg-sky-50 text-[#1e3799] hover:bg-sky-100 text-[11px] font-semibold cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Добавить режим</span>
              </button>
            </div>

            {tcForm.preheatRules.length === 0 ? (
              <div className="p-3 rounded-lg bg-slate-50 border border-dashed border-slate-300 text-center text-[11px] text-slate-500">
                Режимы подогрева не заданы. Нажмите «Добавить режим», чтобы задать температурный диапазон.
              </div>
            ) : (
              tcForm.preheatRules.map((rule, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5"
                >
                  <div className="grid grid-cols-[1fr_1fr_1fr_auto] gap-2 items-end">
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">
                        T возд. от, °C
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={rule.ambientMinC}
                        onChange={(e) =>
                          updatePreheatRule(idx, {
                            ambientMinC: Number(e.target.value),
                          })
                        }
                        className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">
                        T возд. до, °C
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={rule.ambientMaxC}
                        onChange={(e) =>
                          updatePreheatRule(idx, {
                            ambientMaxC: Number(e.target.value),
                          })
                        }
                        className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">
                        Мин. подогрев, °C
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={600}
                        value={rule.minPreheatTempC}
                        onChange={(e) =>
                          updatePreheatRule(idx, {
                            minPreheatTempC: Number(e.target.value),
                          })
                        }
                        className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono font-bold text-[#1e3799]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => removePreheatRule(idx)}
                      className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                      title="Удалить строку режима подогрева"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="text-[10px] text-slate-500 font-mono">
                    {formatPreheatConditionLabel(rule)}
                  </div>
                </div>
              ))
            )}
          </div>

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
  )}
    </>
  );
};
