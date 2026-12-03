import React, { useState } from 'react';
import { Plus, Trash2, UserPlus } from 'lucide-react';
import type { CommissionMember, ResponsiblePerson } from '../../types/incomingControl';

interface ActCommissionSectionProps {
  responsiblePersons: ResponsiblePerson[];
  commissionMembers: CommissionMember[];
  onChangeMembers: (members: CommissionMember[]) => void;
  conclusionText: string;
  onChangeConclusion: (val: string) => void;
}

export const ActCommissionSection: React.FC<ActCommissionSectionProps> = ({
  responsiblePersons,
  commissionMembers,
  onChangeMembers,
  conclusionText,
  onChangeConclusion,
}) => {
  const [selectedPersonId, setSelectedPersonId] = useState('');

  const handleAddFromCatalog = (personId: string) => {
    const person = responsiblePersons.find((p) => p.id === personId);
    if (!person) return;
    onChangeMembers([
      ...commissionMembers,
      {
        roleLabel: person.roleLabel || '',
        organization: person.organization,
        position: person.position,
        fullName: person.fullName,
      },
    ]);
    setSelectedPersonId('');
  };

  const handleAddBlankRow = () => {
    onChangeMembers([
      ...commissionMembers,
      { roleLabel: '', organization: '', position: '', fullName: '' },
    ]);
  };

  const handleUpdateMember = (idx: number, patch: Partial<CommissionMember>) => {
    onChangeMembers(
      commissionMembers.map((m, i) => (i === idx ? { ...m, ...patch } : m))
    );
  };

  const handleRemoveMember = (idx: number) => {
    onChangeMembers(commissionMembers.filter((_, i) => i !== idx));
  };

  return (
    <section className="space-y-3 border-t border-slate-200 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
          Ответственные лица комиссии
        </h4>
        <div className="flex flex-wrap items-center gap-2">
          {responsiblePersons.length > 0 && (
            <div className="flex items-center gap-1.5">
              <UserPlus className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={selectedPersonId}
                onChange={(e) => {
                  const id = e.target.value;
                  if (id) handleAddFromCatalog(id);
                }}
                className="rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1.5 text-xs font-medium text-blue-800 max-w-[320px]"
              >
                <option value="">Добавить из каталога ответственных лиц...</option>
                {responsiblePersons.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.organization} — {p.position} — {p.fullName}
                  </option>
                ))}
              </select>
            </div>
          )}
          <button
            type="button"
            onClick={handleAddBlankRow}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Ввести вручную
          </button>
        </div>
      </div>

      {commissionMembers.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-3 py-2.5 text-xs text-slate-500">
          Выберите подписантов из каталога ответственных лиц или добавьте строку вручную.
        </div>
      ) : (
        <div className="space-y-2">
          {commissionMembers.map((member, idx) => (
            <div
              key={idx}
              className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center rounded-lg border border-slate-200 bg-slate-50/70 p-2"
            >
              <input
                type="text"
                value={member.organization}
                onChange={(e) => handleUpdateMember(idx, { organization: e.target.value })}
                placeholder="Организация"
                className="md:col-span-4 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
              />
              <input
                type="text"
                value={member.position}
                onChange={(e) => handleUpdateMember(idx, { position: e.target.value })}
                placeholder="Должность"
                className="md:col-span-4 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
              />
              <input
                type="text"
                value={member.fullName}
                onChange={(e) => handleUpdateMember(idx, { fullName: e.target.value })}
                placeholder="ФИО"
                className="md:col-span-3 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
              />
              <div className="md:col-span-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => handleRemoveMember(idx)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                  title="Удалить участника"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div>
        <label className="block text-xs font-medium text-slate-600 mb-1">
          Заключение комиссии
        </label>
        <textarea
          rows={2}
          value={conclusionText}
          onChange={(e) => onChangeConclusion(e.target.value)}
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-800"
        />
      </div>
    </section>
  );
};
