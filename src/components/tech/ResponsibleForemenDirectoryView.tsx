import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Edit3,
  HardHat,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { ResponsibleForeman } from '../../types/welding';
import { checkNaksCertStatus, formatDateDDMMYY } from '../../utils/weldingLogic';
import { formatNaksOpoScopeWithDescriptions } from '../../utils/naksOpoCatalog';
import { useModalDismiss } from '../../hooks/useModalDismiss';
import { Button, Input, Select } from '../ui';
import { NaksOpoGroupPicker } from './NaksOpoGroupPicker';

export interface ResponsibleForemenDirectoryViewProps {
  foremen: ResponsibleForeman[];
  onSaveForeman: (
    foreman: ResponsibleForeman
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
  onDeleteForeman?: (id: string) => Promise<{ ok: boolean; error?: string } | void> | void;
  canEdit?: boolean;
}

const NAKS_SUPERVISOR_LEVEL_OPTIONS = [
  'I уровень',
  'II уровень',
  'III уровень',
  'IV уровень',
];

const ITR_POSITION_SUGGESTIONS = [
  'Прораб',
  'Мастер СМР',
  'Мастер сварочных работ',
  'Начальник участка',
  'Инженер ПТО',
  'Главный сварщик',
  'Специалист сварочного производства',
];

function createEmptyForeman(): ResponsibleForeman {
  return {
    id: `rf-${Date.now()}`,
    fullName: '',
    position: '',
    naksLevel: '',
    certNumber: '',
    certDate: '',
    naksExpiryDate: '',
    opoGroups: [],
  };
}

export const ResponsibleForemenDirectoryView: React.FC<
  ResponsibleForemenDirectoryViewProps
> = ({ foremen, onSaveForeman, onDeleteForeman, canEdit = true }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingForm, setEditingForm] = useState<ResponsibleForeman | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredForemen = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return foremen;
    return foremen.filter(
      (f) =>
        f.fullName.toLowerCase().includes(q) ||
        (f.position || '').toLowerCase().includes(q) ||
        (f.naksLevel || '').toLowerCase().includes(q) ||
        (f.certNumber || '').toLowerCase().includes(q) ||
        (f.opoGroups || []).some((g) => g.group.toLowerCase().includes(q))
    );
  }, [foremen, searchQuery]);

  const { handleRequestClose } = useModalDismiss({
    isOpen: modalOpen,
    isDirty: Boolean(
      editingForm?.fullName ||
        editingForm?.position ||
        editingForm?.certNumber ||
        editingForm?.naksExpiryDate ||
        (editingForm?.opoGroups && editingForm.opoGroups.length > 0)
    ),
    onClose: () => {
      setModalOpen(false);
      setEditingForm(null);
      setModalError(null);
    },
  });

  const handleOpenCreate = () => {
    setEditingForm(createEmptyForeman());
    setModalError(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (item: ResponsibleForeman) => {
    setEditingForm({
      ...item,
      position: item.position || '',
      naksExpiryDate: item.naksExpiryDate || '',
      opoGroups: (item.opoGroups || []).map((g) => ({
        group: g.group,
        points: [...(g.points || [])],
      })),
    });
    setModalError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingForm || isSaving) return;
    if (!editingForm.fullName.trim()) {
      setModalError('Укажите Фамилию Имя Отчество ответственного лица.');
      return;
    }
    setModalError(null);
    setIsSaving(true);
    try {
      const res = await onSaveForeman({
        ...editingForm,
        fullName: editingForm.fullName.trim(),
        position: (editingForm.position || '').trim(),
        naksLevel: (editingForm.naksLevel || '').trim(),
        certNumber: (editingForm.certNumber || '').trim(),
        certDate: editingForm.certDate || undefined,
        naksExpiryDate: editingForm.naksExpiryDate || undefined,
        opoGroups: (editingForm.opoGroups || []).filter((g) => g.group.trim()),
      });
      if (res && res.ok === false) {
        setModalError(res.error || 'Не удалось сохранить запись.');
        return;
      }
      setModalOpen(false);
      setEditingForm(null);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Панель поиска и добавления */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#1e3799]/10 text-[#1e3799] flex items-center justify-center shrink-0">
            <HardHat className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Реестр ответственных лиц
            </h3>
            <p className="text-[11px] text-slate-500">
              ИТР, прорабы и мастера строительно-монтажных работ, назначаемые на сварные стыки
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 flex-1 justify-end min-w-[260px]">
          <div className="relative w-full sm:w-80">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Поиск по ФИО, должности, НАКС, ОПО..."
              className="pl-8 pr-7 text-xs w-full"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Сбросить поиск"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {canEdit && (
            <Button
              type="button"
              variant="primary"
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Добавить ответственное лицо</span>
            </Button>
          )}
        </div>
      </div>

      {/* Таблица реестра ответственных лиц */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wide text-slate-600">
                <th className="py-2.5 px-3 w-10 text-center">№</th>
                <th className="py-2.5 px-3">Фамилия Имя Отчество</th>
                <th className="py-2.5 px-3 w-44">Должность</th>
                <th className="py-2.5 px-3 w-32">Уровень НАКС</th>
                <th className="py-2.5 px-3 w-44">Удостоверение, №</th>
                <th className="py-2.5 px-3 w-40">Срок действия НАКС</th>
                <th className="py-2.5 px-3 w-52">Группы ТУ ОПО</th>
                {canEdit && <th className="py-2.5 px-3 w-24 text-right">Действия</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredForemen.length === 0 ? (
                <tr>
                  <td
                    colSpan={canEdit ? 8 : 7}
                    className="py-8 px-4 text-center text-slate-500"
                  >
                    {foremen.length === 0
                      ? 'В реестре ответственных лиц пока нет записей.'
                      : 'По заданному поиску записей не найдено.'}
                  </td>
                </tr>
              ) : (
                filteredForemen.map((item, idx) => {
                  const expiryStatus = item.naksExpiryDate
                    ? checkNaksCertStatus(item.naksExpiryDate)
                    : null;
                  const opoGroups = (item.opoGroups || []).filter((g) => g.group);
                  const opoTooltip = formatNaksOpoScopeWithDescriptions(opoGroups);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 px-3 text-center font-mono text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">
                        {item.fullName}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        {item.position || <span className="text-slate-400">—</span>}
                      </td>
                      <td className="py-2.5 px-3">
                        {item.naksLevel ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-[#1e3799] font-semibold">
                            {item.naksLevel}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-800">
                        <div>{item.certNumber || <span className="text-slate-400">—</span>}</div>
                        {item.certDate && (
                          <div className="text-[10px] text-slate-500 tabular-nums">
                            от {formatDateDDMMYY(item.certDate)}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums">
                        {item.naksExpiryDate ? (
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-semibold ${
                              expiryStatus?.badgeVariant === 'expired'
                                ? 'bg-rose-50 border-rose-200 text-rose-700'
                                : expiryStatus?.badgeVariant === 'expiring'
                                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            }`}
                          >
                            до {formatDateDDMMYY(item.naksExpiryDate)}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3" title={opoTooltip || undefined}>
                        {opoGroups.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {opoGroups.map((g, gIdx) => (
                              <span
                                key={`${g.group}-${gIdx}`}
                                className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-mono text-slate-800"
                              >
                                {g.group}
                                {g.points && g.points.length > 0
                                  ? ` п. ${g.points.join(', ')}`
                                  : ''}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      {canEdit && (
                        <td className="py-2.5 px-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(item)}
                              title="Редактировать"
                              className="p-1.5 rounded-md text-slate-600 hover:text-[#1e3799] hover:bg-sky-50 transition-colors cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            {onDeleteForeman &&
                              (confirmDeleteId === item.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await onDeleteForeman(item.id);
                                      setConfirmDeleteId(null);
                                    }}
                                    className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold hover:bg-rose-700 cursor-pointer"
                                  >
                                    Удалить
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-semibold hover:bg-slate-300 cursor-pointer"
                                  >
                                    Отмена
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(item.id)}
                                  title="Удалить"
                                  className="p-1.5 rounded-md text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              ))}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Модальное окно создания/редактирования ответственного лица */}
      {modalOpen && editingForm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Карточка ответственного лица"
        >
          <div
            className="fixed inset-0 bg-slate-900/45 backdrop-blur-[1px]"
            onClick={handleRequestClose}
          />
          <div className="relative z-10 w-full max-w-2xl max-h-[90vh] flex flex-col bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 bg-[#1e3799] text-white flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <HardHat className="w-4 h-4 text-sky-200" />
                <h3 className="text-sm font-bold">
                  {editingForm.version
                    ? 'Редактирование ответственного лица'
                    : 'Новое ответственное лицо'}
                </h3>
              </div>
              <button
                type="button"
                onClick={handleRequestClose}
                aria-label="Закрыть окно"
                className="p-1 rounded-lg text-sky-100 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSubmit(e)}
              className="flex-1 overflow-y-auto p-5 space-y-4"
            >
              {modalError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Фамилия Имя Отчество *
                  </label>
                  <Input
                    type="text"
                    value={editingForm.fullName}
                    onChange={(e) =>
                      setEditingForm((prev) =>
                        prev ? { ...prev, fullName: e.target.value } : prev
                      )
                    }
                    placeholder="Например: Громов Иван Алексеевич"
                    className="w-full"
                    autoFocus
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Должность
                  </label>
                  <Input
                    type="text"
                    list="itr-position-suggestions"
                    value={editingForm.position || ''}
                    onChange={(e) =>
                      setEditingForm((prev) =>
                        prev ? { ...prev, position: e.target.value } : prev
                      )
                    }
                    placeholder="Например: Прораб или Мастер СМР"
                    className="w-full"
                  />
                  <datalist id="itr-position-suggestions">
                    {ITR_POSITION_SUGGESTIONS.map((pos) => (
                      <option key={pos} value={pos} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Уровень НАКС
                  </label>
                  <Select
                    value={editingForm.naksLevel}
                    onChange={(e) =>
                      setEditingForm((prev) =>
                        prev ? { ...prev, naksLevel: e.target.value } : prev
                      )
                    }
                    className="w-full"
                  >
                    <option value="">— Выберите уровень НАКС —</option>
                    {NAKS_SUPERVISOR_LEVEL_OPTIONS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                    {editingForm.naksLevel &&
                      !NAKS_SUPERVISOR_LEVEL_OPTIONS.includes(editingForm.naksLevel) && (
                        <option value={editingForm.naksLevel}>{editingForm.naksLevel}</option>
                      )}
                  </Select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Номер удостоверения
                  </label>
                  <Input
                    type="text"
                    value={editingForm.certNumber}
                    onChange={(e) =>
                      setEditingForm((prev) =>
                        prev ? { ...prev, certNumber: e.target.value } : prev
                      )
                    }
                    placeholder="Например: УР-2ГАЦ-II-0412"
                    className="w-full font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Дата удостоверения
                  </label>
                  <Input
                    type="date"
                    value={editingForm.certDate || ''}
                    onChange={(e) =>
                      setEditingForm((prev) =>
                        prev ? { ...prev, certDate: e.target.value } : prev
                      )
                    }
                    className="w-full font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Срок действия НАКС
                  </label>
                  <Input
                    type="date"
                    value={editingForm.naksExpiryDate || ''}
                    onChange={(e) =>
                      setEditingForm((prev) =>
                        prev ? { ...prev, naksExpiryDate: e.target.value } : prev
                      )
                    }
                    className="w-full font-mono"
                  />
                </div>
              </div>

              <NaksOpoGroupPicker
                value={editingForm.opoGroups || []}
                onChange={(nextOpo) =>
                  setEditingForm((prev) => (prev ? { ...prev, opoGroups: nextOpo } : prev))
                }
                title="Группы ТУ ОПО"
                emptyHint="Выберите область аттестации ИТР и отметьте пункты ТУ ОПО НАКС."
              />

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
                <Button type="button" variant="secondary" onClick={handleRequestClose}>
                  Отмена
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>{isSaving ? 'Сохранение...' : 'Сохранить'}</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
