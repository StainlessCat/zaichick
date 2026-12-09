import React, { useEffect, useState } from 'react';
import {
  Building2,
  Check,
  ChevronDown,
  MapPin,
  Plus,
  Trash2,
} from 'lucide-react';
import type { FacilityObject } from '../../types/welding';

export interface FacilitySwitcherMenuProps {
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  menuRef: React.RefObject<HTMLDivElement | null>;
  facilities: FacilityObject[];
  selectedObjectName: string;
  currentFacility?: FacilityObject;
  canManageObjects: boolean;
  onSelectFacility: (name: string) => void;
  onCreateObject?: (
    objectName: string
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onOpenFacilityLocation?: (
    objectName: string,
    tab?: 'passport' | 'weather'
  ) => void;
  onDeleteObject?: (objectName: string) => void;
}

export const FacilitySwitcherMenu: React.FC<FacilitySwitcherMenuProps> = ({
  isOpen,
  onToggle,
  onClose,
  menuRef,
  facilities,
  selectedObjectName,
  currentFacility,
  canManageObjects,
  onSelectFacility,
  onCreateObject,
  onOpenFacilityLocation,
  onDeleteObject,
}) => {
  const [isCreatingObj, setIsCreatingObj] = useState(false);
  const [newObjName, setNewObjName] = useState('');
  const [isCreatingObjSubmitting, setIsCreatingObjSubmitting] = useState(false);
  const [createObjError, setCreateObjError] = useState<string | null>(null);
  const [confirmDeleteObj, setConfirmDeleteObj] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setConfirmDeleteObj(null);
      setCreateObjError(null);
    }
  }, [isOpen]);

  const handleSelect = (name: string) => {
    setConfirmDeleteObj(null);
    onSelectFacility(name);
  };

  const handleCreateObjectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newObjName.trim();
    if (!clean || !onCreateObject || isCreatingObjSubmitting) return;
    setCreateObjError(null);
    setIsCreatingObjSubmitting(true);
    try {
      const result = await onCreateObject(clean);
      if (result && result.ok === false) {
        setCreateObjError(result.error || 'Не удалось создать объект.');
        return;
      }
      setNewObjName('');
      setCreateObjError(null);
      setIsCreatingObj(false);
      onClose();
    } catch (err) {
      setCreateObjError(
        err instanceof Error && err.message ? err.message : 'Не удалось создать объект.'
      );
    } finally {
      setIsCreatingObjSubmitting(false);
    }
  };

  return (
    <div className="relative min-w-0" ref={menuRef}>
      <button
        type="button"
        onClick={() => {
          setConfirmDeleteObj(null);
          onToggle();
        }}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label="Выбор и настройка объекта строительства"
        title="Выбор объекта строительства и настройка метеопункта"
        className={`h-8 inline-flex items-center gap-2 px-2.5 rounded-md border text-xs font-medium transition-colors cursor-pointer max-w-[200px] sm:max-w-[260px] md:max-w-[320px] ${
          isOpen
            ? 'bg-white/20 border-white/40 text-white'
            : 'bg-white/10 hover:bg-white/15 border-white/20 text-white'
        }`}
      >
        <Building2 className="w-3.5 h-3.5 text-sky-200 shrink-0" />
        <span className="truncate">
          {selectedObjectName === 'ALL' ? 'Все объекты' : selectedObjectName}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-white/70 shrink-0 transition-transform ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div
          role="menu"
          className="absolute left-0 top-full mt-1.5 w-80 sm:w-96 bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-200 overflow-hidden z-50"
        >
          <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
              Объект строительства
            </span>
            {canManageObjects && onCreateObject && (
              <button
                type="button"
                onClick={() => setIsCreatingObj((prev) => !prev)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1e3799] hover:text-[#15276e] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Новый объект</span>
              </button>
            )}
          </div>

          {isCreatingObj && canManageObjects && onCreateObject && (
            <form
              onSubmit={(e) => {
                void handleCreateObjectSubmit(e);
              }}
              className="p-2.5 bg-slate-50 border-b border-slate-200 space-y-1.5"
            >
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newObjName}
                  disabled={isCreatingObjSubmitting}
                  onChange={(e) => {
                    setNewObjName(e.target.value);
                    if (createObjError) setCreateObjError(null);
                  }}
                  placeholder="Название объекта, например КС Волховская"
                  autoFocus
                  className="flex-1 min-w-0 h-8 px-2.5 bg-white border border-slate-300 focus:border-[#1e3799] focus:outline-none rounded-md text-xs font-medium disabled:bg-slate-100"
                />
                <button
                  type="submit"
                  disabled={!newObjName.trim() || isCreatingObjSubmitting}
                  className="h-8 px-3 rounded-md bg-[#1e3799] text-white text-xs font-semibold hover:bg-[#15276e] disabled:opacity-45 shrink-0 cursor-pointer"
                >
                  {isCreatingObjSubmitting ? 'Создание...' : 'Создать'}
                </button>
              </div>
              {createObjError && (
                <p className="text-[11px] font-medium text-rose-600 leading-snug">
                  {createObjError}
                </p>
              )}
            </form>
          )}

          <div className="max-h-64 overflow-y-auto py-1 divide-y divide-slate-100">
            <button
              type="button"
              role="menuitem"
              onClick={() => handleSelect('ALL')}
              className={`w-full px-3.5 py-2 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                selectedObjectName === 'ALL'
                  ? 'bg-[#f0f5fc] text-[#1e3799]'
                  : 'hover:bg-slate-50 text-slate-800'
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold truncate">Все объекты</div>
                <div className="text-[11px] text-slate-500">
                  Сводное отображение всех площадок
                </div>
              </div>
              {selectedObjectName === 'ALL' && (
                <Check className="w-4 h-4 text-[#1e3799] shrink-0" />
              )}
            </button>

            {facilities.map((fac) => {
              const isSelected = selectedObjectName === fac.name;
              return (
                <button
                  key={fac.id}
                  type="button"
                  role="menuitem"
                  onClick={() => handleSelect(fac.name)}
                  className={`w-full px-3.5 py-2 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#f0f5fc] text-[#1e3799]'
                      : 'hover:bg-slate-50 text-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">
                      {fac.name}
                      {fac.shortName && fac.shortName !== fac.name
                        ? ` · ${fac.shortName}`
                        : ''}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {fac.projectName || `${fac.region} · ${fac.weatherStation || 'Метеопункт площадки'}`}
                    </div>
                  </div>
                  {isSelected && (
                    <Check className="w-4 h-4 text-[#1e3799] shrink-0" />
                  )}
                </button>
              );
            })}
          </div>

          {selectedObjectName !== 'ALL' && currentFacility && (
            <div className="p-3 bg-slate-50 border-t border-slate-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-slate-700 truncate">
                    Метеостанция: {currentFacility.weatherStation || 'Не назначена'}
                  </div>
                  <div className="text-[10px] text-slate-500 truncate">
                    {currentFacility.region}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {confirmDeleteObj !== currentFacility.name ? (
                    <>
                      {onOpenFacilityLocation && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenFacilityLocation(currentFacility.name, 'passport');
                          }}
                          className="h-7 inline-flex items-center gap-1.5 px-2.5 rounded-md bg-white border border-slate-300 hover:border-[#1e3799] text-[#1e3799] text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Building2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Паспорт объекта</span>
                        </button>
                      )}
                      {onOpenFacilityLocation && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenFacilityLocation(currentFacility.name, 'weather');
                          }}
                          title="Настройка геопозиции и метеостанции"
                          aria-label="Геопозиция и метеостанция"
                          className="h-7 w-7 inline-flex items-center justify-center rounded-md bg-white border border-slate-300 hover:border-[#1e3799] text-[#1e3799] transition-colors cursor-pointer"
                        >
                          <MapPin className="w-3.5 h-3.5 shrink-0" />
                        </button>
                      )}
                      {canManageObjects && onDeleteObject && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteObj(currentFacility.name)}
                          title="Удалить объект"
                          aria-label="Удалить объект"
                          className="h-7 w-7 inline-flex items-center justify-center rounded-md bg-white border border-slate-200 text-slate-400 hover:text-red-600 hover:border-red-300 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </>
                  ) : (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteObject?.(currentFacility.name);
                          setConfirmDeleteObj(null);
                          onClose();
                        }}
                        className="h-7 px-2.5 rounded-md bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Удалить
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteObj(null)}
                        className="h-7 px-2 rounded-md bg-white border border-slate-300 text-slate-700 text-[11px] font-medium cursor-pointer"
                      >
                        Отмена
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
