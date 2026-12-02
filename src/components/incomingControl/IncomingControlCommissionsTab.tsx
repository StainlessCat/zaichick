import React, { useMemo, useState } from 'react';
import { Edit3, Plus, Star, Trash2, Users } from 'lucide-react';
import {
  DEFAULT_COMMISSION_ROLES,
  type CommissionMember,
  type CommissionTemplate,
} from '../../types/incomingControl';
import type { FacilityObject } from '../../types/welding';

interface IncomingControlCommissionsTabProps {
  commissions: CommissionTemplate[];
  facilities: FacilityObject[];
  selectedFacilityId: string;
  canManage: boolean;
  onSave: (payload: {
    id?: string;
    facilityId: string;
    name: string;
    isDefault: boolean;
    members: CommissionMember[];
  }) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export const IncomingControlCommissionsTab: React.FC<IncomingControlCommissionsTabProps> = ({
  commissions,
  facilities,
  selectedFacilityId,
  canManage,
  onSave,
  onDelete,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [facilityId, setFacilityId] = useState(
    selectedFacilityId !== 'ALL' ? selectedFacilityId : facilities[0]?.id || ''
  );
  const [name, setName] = useState('');
  const [isDefault, setIsDefault] = useState(true);
  const [members, setMembers] = useState<CommissionMember[]>(
    DEFAULT_COMMISSION_ROLES.map((m) => ({ ...m }))
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const facilityMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of facilities) map.set(f.id, f.shortName || f.name);
    return map;
  }, [facilities]);

  const visibleCommissions = useMemo(() => {
    if (selectedFacilityId === 'ALL') return commissions;
    return commissions.filter((c) => c.facilityId === selectedFacilityId);
  }, [commissions, selectedFacilityId]);

  const openNewForm = () => {
    setEditingId(null);
    setFacilityId(selectedFacilityId !== 'ALL' ? selectedFacilityId : facilities[0]?.id || '');
    setName('Основная комиссия ВК');
    setIsDefault(true);
    setMembers(DEFAULT_COMMISSION_ROLES.map((m) => ({ ...m })));
    setError(null);
    setShowForm(true);
  };

  const openEditForm = (tpl: CommissionTemplate) => {
    setEditingId(tpl.id);
    setFacilityId(tpl.facilityId);
    setName(tpl.name);
    setIsDefault(tpl.isDefault);
    setMembers(
      tpl.members.length > 0
        ? tpl.members.map((m) => ({ ...m }))
        : DEFAULT_COMMISSION_ROLES.map((m) => ({ ...m }))
    );
    setError(null);
    setShowForm(true);
  };

  const updateMember = (idx: number, field: keyof CommissionMember, val: string) => {
    setMembers((prev) => prev.map((m, i) => (i === idx ? { ...m, [field]: val } : m)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const effFac = facilityId || facilities[0]?.id || '';
    if (!effFac) {
      setError('Выберите объект строительства');
      return;
    }
    if (!name.trim()) {
      setError('Укажите название шаблона комиссии');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        id: editingId || undefined,
        facilityId: effFac,
        name: name.trim(),
        isDefault,
        members: members.map((m) => ({
          roleLabel: m.roleLabel.trim(),
          organization: m.organization.trim(),
          position: m.position.trim(),
          fullName: m.fullName.trim(),
        })),
      });
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения шаблона комиссии');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3.5">
        <div className="text-xs text-slate-600">
          Преднастроенные составы комиссий по объектам автоматически подставляются при создании
          новых актов входного контроля.
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openNewForm}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1e3799] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#15276e] whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Создать шаблон комиссии</span>
          </button>
        )}
      </div>

      {showForm && canManage && (
        <form onSubmit={handleSubmit} className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="mb-3 text-sm font-semibold text-slate-900">
            {editingId ? 'Редактирование шаблона комиссии' : 'Новый шаблон комиссии ВК'}
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Объект строительства
              </label>
              <select
                value={facilityId}
                disabled={Boolean(editingId)}
                onChange={(e) => setFacilityId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 disabled:bg-slate-50 focus:border-[#1e3799] focus:outline-none"
              >
                {facilities.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.shortName || f.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Название шаблона
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Напр. Основная комиссия УКПГ"
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#1e3799] focus:outline-none"
              />
            </div>
            <div className="flex items-end pb-1">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={isDefault}
                  onChange={(e) => setIsDefault(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#1e3799]"
                />
                <span>Использовать по умолчанию для объекта</span>
              </label>
            </div>
          </div>

          <div className="mt-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">Члены комиссии</span>
              <button
                type="button"
                onClick={() =>
                  setMembers((prev) => [
                    ...prev,
                    { roleLabel: 'Представитель', organization: '', position: '', fullName: '' },
                  ])
                }
                className="text-xs font-medium text-[#1e3799] hover:underline"
              >
                + Добавить подписанта
              </button>
            </div>
            {members.map((m, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 gap-2 rounded-md border border-slate-200 bg-slate-50/50 p-2.5 md:grid-cols-[1.1fr_1.1fr_1.1fr_1fr_auto]"
              >
                <input
                  type="text"
                  value={m.roleLabel}
                  onChange={(e) => updateMember(idx, 'roleLabel', e.target.value)}
                  placeholder="Роль в комиссии"
                  className="rounded border border-slate-200 bg-white px-2 py-1 text-xs focus:border-[#1e3799] focus:outline-none"
                />
                <input
                  type="text"
                  value={m.organization}
                  onChange={(e) => updateMember(idx, 'organization', e.target.value)}
                  placeholder="Организация"
                  className="rounded border border-slate-200 bg-white px-2 py-1 text-xs focus:border-[#1e3799] focus:outline-none"
                />
                <input
                  type="text"
                  value={m.position}
                  onChange={(e) => updateMember(idx, 'position', e.target.value)}
                  placeholder="Должность"
                  className="rounded border border-slate-200 bg-white px-2 py-1 text-xs focus:border-[#1e3799] focus:outline-none"
                />
                <input
                  type="text"
                  value={m.fullName}
                  onChange={(e) => updateMember(idx, 'fullName', e.target.value)}
                  placeholder="ФИО"
                  className="rounded border border-slate-200 bg-white px-2 py-1 text-xs focus:border-[#1e3799] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setMembers((prev) => prev.filter((_, i) => i !== idx))}
                  className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                  title="Удалить строку"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#1e3799] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#15276e] disabled:opacity-50"
            >
              {saving ? 'Сохранение…' : 'Сохранить шаблон'}
            </button>
          </div>
        </form>
      )}

      {visibleCommissions.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white px-6 py-10 text-center">
          <Users className="mx-auto h-8 w-8 text-slate-300" />
          <div className="mt-2 text-sm font-semibold text-slate-900">
            Шаблоны комиссий не настроены
          </div>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
            Создайте шаблон комиссии с ФИО и должностями представителей подрядчика, генподрядчика,
            СК Заказчика и Заказчика.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {visibleCommissions.map((tpl) => (
            <div
              key={tpl.id}
              className="rounded-lg border border-slate-200 bg-white p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <span>{tpl.name}</span>
                    {tpl.isDefault && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#1e3799]">
                        <Star className="h-3.5 w-3.5 fill-current" />
                        По умолчанию
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    {facilityMap.get(tpl.facilityId) || 'Объект'} · Подписантов: {tpl.members.length}
                  </div>
                </div>
                {canManage && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditForm(tpl)}
                      className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 hover:text-[#1e3799]"
                      title="Редактировать"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDelete(tpl.id)}
                      className="rounded-md border border-slate-200 p-1.5 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                      title="Удалить"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <div className="mt-3 divide-y divide-slate-100 border-t border-slate-100 text-xs">
                {tpl.members.map((m, idx) => (
                  <div key={idx} className="flex items-baseline justify-between gap-3 py-1.5">
                    <div className="min-w-0">
                      <span className="font-medium text-slate-800">{m.roleLabel || 'Член комиссии'}</span>
                      {(m.organization || m.position) && (
                        <span className="text-slate-500">
                          {' · '}
                          {[m.organization, m.position].filter(Boolean).join(', ')}
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 font-medium text-slate-900">{m.fullName || '—'}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
