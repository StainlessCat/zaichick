import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { CommissionMember, ResponsiblePerson } from '../../types/incomingControl';
import {
  buildResponsibleAutocompleteSources,
  type ResponsibleAutocompletePerson,
  type ResponsibleAutocompleteSources,
} from './incomingControlHelpers';
import { ResponsibleAutocompleteInput } from './ResponsibleAutocompleteInput';

const LABEL_ROW_CLS = 'flex items-center justify-between gap-2 h-4 mb-1 min-w-0';
const LABEL_TEXT_CLS = 'text-xs font-semibold text-slate-700 truncate select-none';
const INPUT_CLS =
  'w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1e3799] focus:ring-2 focus:ring-[#1e3799]/20 focus:outline-none';

const SP_392_ROLE_OPTIONS = [
  { value: '', label: 'Автоопределение роли' },
  { value: 'Представитель субподрядчика', label: 'Представитель субподрядчика' },
  { value: 'СК подрядчика', label: 'СК подрядчика' },
  { value: 'СК застройщика / тех. заказчика', label: 'СК застройщика / тех. заказчика' },
  { value: 'Застройщик / тех. заказчик', label: 'Застройщик / тех. заказчик' },
] as const;

interface ActCommissionSectionProps {
  responsiblePersons: ResponsiblePerson[];
  autocompleteSources?: ResponsibleAutocompleteSources;
  commissionMembers: CommissionMember[];
  onChangeMembers: (members: CommissionMember[]) => void;
  conclusionText: string;
  onChangeConclusion: (val: string) => void;
}

export const ActCommissionSection: React.FC<ActCommissionSectionProps> = ({
  responsiblePersons,
  autocompleteSources,
  commissionMembers,
  onChangeMembers,
  conclusionText,
  onChangeConclusion,
}) => {
  const [quickPickQuery, setQuickPickQuery] = useState('');

  const sources = useMemo(
    () =>
      autocompleteSources ||
      buildResponsibleAutocompleteSources({ responsiblePersons }),
    [autocompleteSources, responsiblePersons]
  );

  const handleAddPersonFromAutocomplete = (person: ResponsibleAutocompletePerson) => {
    onChangeMembers([
      ...commissionMembers,
      {
        roleLabel: person.roleLabel || '',
        organization: person.organization,
        position: person.position,
        fullName: person.fullName,
      },
    ]);
    setQuickPickQuery('');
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

  const handleApplyPersonToRow = (idx: number, person: ResponsibleAutocompletePerson) => {
    onChangeMembers(
      commissionMembers.map((m, i) =>
        i === idx
          ? {
              ...m,
              roleLabel: m.roleLabel || person.roleLabel || '',
              organization: person.organization || m.organization,
              position: person.position || m.position,
              fullName: person.fullName || m.fullName,
            }
          : m
      )
    );
  };

  const handleRemoveMember = (idx: number) => {
    onChangeMembers(commissionMembers.filter((_, i) => i !== idx));
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3.5 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
          Ответственные лица комиссии *
        </h4>
        <div className="flex flex-wrap items-center gap-2">
          {sources.people.length > 0 && (
            <ResponsibleAutocompleteInput
              field="quickPick"
              value={quickPickQuery}
              onChangeText={setQuickPickQuery}
              onSelectPerson={handleAddPersonFromAutocomplete}
              peopleSuggestions={sources.people}
              placeholder="Найти и добавить ответственного…"
              ariaLabel="Поиск ответственного лица для добавления в комиссию"
              className="w-64 sm:w-72"
            />
          )}
          <button
            type="button"
            onClick={handleAddBlankRow}
            className="h-8 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Ввести вручную</span>
          </button>
        </div>
      </div>

      {commissionMembers.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-3 py-2.5 text-xs text-slate-500">
          Найдите подписантов через автоподбор или добавьте строку для ручного ввода.
        </div>
      ) : (
        <div className="space-y-2">
          <div className="hidden md:grid md:grid-cols-12 gap-2.5 px-2.5 text-[11px] font-semibold text-slate-500">
            <div className="md:col-span-3">Роль в бланке</div>
            <div className="md:col-span-3">Организация</div>
            <div className="md:col-span-3">Должность</div>
            <div className="md:col-span-2">ФИО</div>
            <div className="md:col-span-1" />
          </div>
          {commissionMembers.map((member, idx) => (
            <div
              key={idx}
              className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center rounded-lg border border-slate-200 bg-slate-50/70 p-2.5"
            >
              <select
                value={member.roleLabel || ''}
                onChange={(e) => handleUpdateMember(idx, { roleLabel: e.target.value })}
                aria-label={`Роль участника ${idx + 1}`}
                className={`md:col-span-3 ${INPUT_CLS} px-2 cursor-pointer`}
              >
                {SP_392_ROLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <ResponsibleAutocompleteInput
                field="organization"
                value={member.organization}
                onChangeText={(val) => handleUpdateMember(idx, { organization: val })}
                onSelectPerson={(person) => handleApplyPersonToRow(idx, person)}
                peopleSuggestions={sources.people}
                textSuggestions={sources.organizations}
                placeholder="Организация"
                ariaLabel={`Организация участника ${idx + 1}`}
                className="md:col-span-3"
              />
              <ResponsibleAutocompleteInput
                field="position"
                value={member.position}
                onChangeText={(val) => handleUpdateMember(idx, { position: val })}
                onSelectPerson={(person) => handleApplyPersonToRow(idx, person)}
                peopleSuggestions={sources.people}
                textSuggestions={sources.positions}
                placeholder="Должность"
                ariaLabel={`Должность участника ${idx + 1}`}
                className="md:col-span-3"
              />
              <ResponsibleAutocompleteInput
                field="fullName"
                value={member.fullName}
                onChangeText={(val) => handleUpdateMember(idx, { fullName: val })}
                onSelectPerson={(person) => handleApplyPersonToRow(idx, person)}
                peopleSuggestions={sources.people}
                placeholder="ФИО"
                ariaLabel={`ФИО участника ${idx + 1}`}
                className="md:col-span-2"
              />
              <div className="md:col-span-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => handleRemoveMember(idx)}
                  className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-rose-600 hover:border-rose-300 hover:bg-rose-50 transition-colors cursor-pointer"
                  title="Удалить участника"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div>
        <div className={LABEL_ROW_CLS}>
          <label className={LABEL_TEXT_CLS}>Заключение комиссии</label>
        </div>
        <textarea
          rows={2}
          value={conclusionText}
          onChange={(e) => onChangeConclusion(e.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#1e3799] focus:ring-2 focus:ring-[#1e3799]/20 focus:outline-none"
        />
      </div>
    </section>
  );
};
