import React from 'react';
import {
  Check,
  Loader2,
  PackageCheck,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  WeldingMaterialCertificate,
  WeldingType,
} from '../../types/welding';
import {
  formatDateDDMMYY,
  inferElectrodeCoatingFromBrand,
  NAKS_ELECTRODE_COATINGS,
} from '../../utils/weldingLogic';

const DIAMETER_PRESETS_MM = [2.0, 2.5, 3.0, 3.2, 4.0, 5.0];
const ELECTRODE_LENGTH_PRESETS_MM = [250, 300, 350, 400, 450];

function parseOptionalMetric(raw: string): number | null {
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export interface WeldingMaterialEditModalProps {
  matModal: {
    isOpen: boolean;
    item: WeldingMaterialCertificate | null;
  };
  setMatModal: React.Dispatch<React.SetStateAction<{
    isOpen: boolean;
    item: WeldingMaterialCertificate | null;
  }>>;
  matForm: WeldingMaterialCertificate;
  setMatForm: React.Dispatch<React.SetStateAction<WeldingMaterialCertificate>>;
  modalError: string;
  isSaving: boolean;
  setIsSaving: React.Dispatch<React.SetStateAction<boolean>>;
  setModalError: React.Dispatch<React.SetStateAction<string>>;
  confirmModalDelete: boolean;
  setConfirmModalDelete: React.Dispatch<React.SetStateAction<boolean>>;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  onDeleteMaterial?: (id: string) => Promise<{ ok: boolean; error?: string } | void> | void;
}

export const WeldingMaterialEditModal: React.FC<WeldingMaterialEditModalProps> = ({
  matModal,
  setMatModal,
  matForm,
  setMatForm,
  modalError,
  isSaving,
  setIsSaving,
  setModalError,
  confirmModalDelete,
  setConfirmModalDelete,
  onClose: closeMatModal,
  onSubmit: handleMatSubmit,
  onDeleteMaterial,
}) => {
  if (!matModal.isOpen) return null;

  return (
    <>
  {matModal.isOpen && (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 zaychick-drawer-wrap"
      role="dialog"
      aria-modal="true"
      aria-label="Сертификат и входной контроль сварочных материалов"
    >
      <div
        className="fixed inset-0 bg-slate-900/45 backdrop-blur-[1px] zaychick-drawer-backdrop"
        onClick={closeMatModal}
      />
      <div className="relative z-10 w-full max-w-xl bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col zaychick-drawer-panel">
        <div className="flex items-center justify-between px-6 py-4 bg-[#1e3799] text-white shrink-0">
          <div className="flex items-center gap-2.5">
            <PackageCheck className="w-5 h-5 text-sky-300" />
            <h2 className="text-sm font-bold">
              {matModal.item
                ? 'Редактирование сварочного материала'
                : 'Новый сварочный материал и акт входного контроля'}
            </h2>
          </div>
          <button
            type="button"
            onClick={closeMatModal}
            disabled={isSaving}
            className="p-1 rounded text-sky-100 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={handleMatSubmit}
          className="p-6 space-y-4 text-xs overflow-y-auto flex-1"
        >
          {modalError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-300 text-red-800 text-xs font-semibold">
              {modalError}
            </div>
          )}

          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Марка и диаметр сварочного материала *
            </label>
            <input
              type="text"
              required
              value={matForm.brandAndDiameter}
              onChange={(e) =>
                setMatForm((prev) => ({
                  ...prev,
                  brandAndDiameter: e.target.value,
                }))
              }
              placeholder="Напр.: Св-08Г2С Ø2.0 / УОНИ-13/55 Ø3.0"
              className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono font-bold text-[#1e3799]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Вид материалов *
              </label>
              <select
                value={matForm.materialType || ''}
                onChange={(e) =>
                  setMatForm((prev) => ({
                    ...prev,
                    materialType: e.target.value as WeldingMaterialCertificate['materialType'],
                  }))
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-md"
              >
                <option value="">— Выберите —</option>
                <option value="Комбинированный комплект (РАД+РД)">
                  Комбинированный комплект РАД+РД
                </option>
                <option value="Проволока сварочная">Проволока сварочная</option>
                <option value="Электроды покрытые">Электроды покрытые</option>
                <option value="Защитный газ">Защитный газ</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Способ сварки *
              </label>
              <select
                value={matForm.weldingMethod || ''}
                onChange={(e) =>
                  setMatForm((prev) => ({
                    ...prev,
                    weldingMethod: e.target.value as WeldingType,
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
              <label className="block font-medium text-slate-700 mb-1">Статус *</label>
              <select
                value={matForm.status || ''}
                onChange={(e) =>
                  setMatForm((prev) => ({
                    ...prev,
                    status: e.target.value as WeldingMaterialCertificate['status'],
                  }))
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-md font-semibold"
              >
                <option value="">— Выберите —</option>
                <option value="Допущен в производство">Допущен в производство</option>
                <option value="На испытании">На испытании</option>
              </select>
            </div>
          </div>

          {matForm.materialType !== 'Защитный газ' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="space-y-1.5">
                <label className="block font-medium text-slate-700">
                  Диаметр, мм
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  max="50"
                  value={matForm.diameterMm ?? ''}
                  onChange={(e) =>
                    setMatForm((prev) => ({
                      ...prev,
                      diameterMm: parseOptionalMetric(e.target.value),
                    }))
                  }
                  placeholder="Напр.: 3.0"
                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-md font-mono tabular-nums"
                />
                <div className="flex flex-wrap gap-1">
                  {DIAMETER_PRESETS_MM.map((d) => {
                    const isSelected = matForm.diameterMm === d;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() =>
                          setMatForm((prev) => ({
                            ...prev,
                            diameterMm: prev.diameterMm === d ? null : d,
                          }))
                        }
                        className={`px-2 py-0.5 rounded border text-[11px] font-mono tabular-nums font-semibold transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#1e3799] text-white border-[#1e3799]'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-sky-50'
                        }`}
                      >
                        {d.toFixed(1)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {(matForm.materialType === 'Электроды покрытые' ||
                matForm.materialType === 'Комбинированный комплект (РАД+РД)') && (
                <div className="space-y-1.5">
                  <label className="block font-medium text-slate-700">
                    Длина электрода L, мм
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="1"
                    max="2000"
                    value={matForm.electrodeLengthMm ?? ''}
                    onChange={(e) =>
                      setMatForm((prev) => ({
                        ...prev,
                        electrodeLengthMm: parseOptionalMetric(e.target.value),
                      }))
                    }
                    placeholder="Напр.: 350"
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-md font-mono tabular-nums"
                  />
                  <div className="flex flex-wrap gap-1">
                    {ELECTRODE_LENGTH_PRESETS_MM.map((len) => {
                      const isSelected = matForm.electrodeLengthMm === len;
                      return (
                        <button
                          key={len}
                          type="button"
                          onClick={() =>
                            setMatForm((prev) => ({
                              ...prev,
                              electrodeLengthMm: prev.electrodeLengthMm === len ? null : len,
                            }))
                          }
                          className={`px-2 py-0.5 rounded border text-[11px] font-mono tabular-nums font-semibold transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[#1e3799] text-white border-[#1e3799]'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-sky-50'
                          }`}
                        >
                          {len}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Номер сертификата качества *
              </label>
              <input
                type="text"
                required
                value={matForm.certificateNumber}
                onChange={(e) =>
                  setMatForm((prev) => ({
                    ...prev,
                    certificateNumber: e.target.value,
                  }))
                }
                placeholder="Напр.: Серт. № НАКС-СМ-9820"
                className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Партия / Плавка
              </label>
              <input
                type="text"
                value={matForm.batchNumber}
                onChange={(e) =>
                  setMatForm((prev) => ({ ...prev, batchNumber: e.target.value }))
                }
                placeholder="Напр.: Пл. 71902 / Партия 114"
                className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                № акта входного контроля
              </label>
              <input
                type="text"
                value={matForm.incomingControlAct}
                onChange={(e) =>
                  setMatForm((prev) => ({
                    ...prev,
                    incomingControlAct: e.target.value,
                  }))
                }
                placeholder="Напр.: Акт ВК № 175/26-СМ"
                className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
              />
            </div>
            <div>
              <label className="flex justify-between font-medium text-slate-700 mb-1">
                <span>Дата входного контроля</span>
                <span className="font-mono font-bold text-[#1e3799]">
                  {formatDateDDMMYY(matForm.incomingControlDate)}
                </span>
              </label>
              <input
                type="date"
                value={matForm.incomingControlDate}
                onChange={(e) =>
                  setMatForm((prev) => ({
                    ...prev,
                    incomingControlDate: e.target.value,
                  }))
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Код ЛРВ
              </label>
              <input
                type="text"
                value={matForm.lrvCode || ''}
                onChange={(e) =>
                  setMatForm((prev) => ({
                    ...prev,
                    lrvCode: e.target.value,
                  }))
                }
                placeholder="ЛРВ-СМ-001"
                className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
              />
            </div>
          </div>

          {/* Тип покрытия электрода и Реестр ПАО «Газпром» */}
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
            {(matForm.materialType === 'Электроды покрытые' ||
              matForm.weldingMethod === 'РД' ||
              matForm.weldingMethod === 'РАД+РД') && (
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="font-medium text-slate-700">
                    Тип покрытия электрода
                  </label>
                  {(() => {
                    const suggested = inferElectrodeCoatingFromBrand(
                      matForm.brandAndDiameter
                    );
                    if (!suggested || matForm.electrodeCoatingType === suggested) {
                      return null;
                    }
                    return (
                      <button
                        type="button"
                        onClick={() =>
                          setMatForm((prev) => ({
                            ...prev,
                            electrodeCoatingType: suggested,
                          }))
                        }
                        className="text-[11px] font-semibold text-[#1e3799] hover:underline cursor-pointer"
                      >
                        Определить по марке: {suggested}
                      </button>
                    );
                  })()}
                </div>
                <select
                  value={matForm.electrodeCoatingType || ''}
                  onChange={(e) =>
                    setMatForm((prev) => ({
                      ...prev,
                      electrodeCoatingType: e.target.value || undefined,
                    }))
                  }
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md font-mono"
                >
                  <option value="">— Не указан —</option>
                  {NAKS_ELECTRODE_COATINGS.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-md bg-white border border-slate-300 hover:border-sky-400 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={Boolean(matForm.isGazpromApproved)}
                  onChange={(e) =>
                    setMatForm((prev) => ({
                      ...prev,
                      isGazpromApproved: e.target.checked,
                    }))
                  }
                  className="rounded border-slate-300 text-[#1e3799] focus:ring-[#1e3799] cursor-pointer"
                />
                <ShieldCheck
                  className={`w-4 h-4 shrink-0 ${
                    matForm.isGazpromApproved ? 'text-sky-700' : 'text-slate-400'
                  }`}
                />
                <span className="font-semibold text-slate-800">
                  Реестр ПАО «Газпром»
                </span>
              </label>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  № записи в Реестре ПАО «Газпром»
                </label>
                <input
                  type="text"
                  value={matForm.gazpromRegistryNumber || ''}
                  onChange={(e) =>
                    setMatForm((prev) => ({
                      ...prev,
                      gazpromRegistryNumber: e.target.value,
                      isGazpromApproved: e.target.value.trim()
                        ? true
                        : prev.isGazpromApproved,
                    }))
                  }
                  placeholder="Напр.: СГ-01234-2025"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md font-mono"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-200">
            <div>
              {matModal.item &&
                onDeleteMaterial &&
                (confirmModalDelete ? (
                  <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 px-2.5 py-1.5 rounded-lg">
                    <span className="text-[11px] font-semibold text-red-800">
                      Удалить материал?
                    </span>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={async () => {
                        if (!matModal.item) return;
                        setModalError('');
                        setIsSaving(true);
                        try {
                          const res = await onDeleteMaterial(matModal.item.id);
                          if (res && res.ok === false) {
                            setModalError(
                              res.error || 'Не удалось удалить сварочный материал.'
                            );
                            setConfirmModalDelete(false);
                            return;
                          }
                          setMatModal({ isOpen: false, item: null });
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
                    <span>Удалить материал</span>
                  </button>
                ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isSaving}
                onClick={closeMatModal}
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
                <span>{isSaving ? 'Сохранение...' : 'Сохранить'}</span>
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
