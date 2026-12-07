import React, { useEffect, useState } from 'react';
import { Building2, Check, Edit3, Plus, Save, Trash2, Users } from 'lucide-react';
import type {
  IncomingControlHeaderDefaults,
  ResponsiblePerson,
} from '../../types/incomingControl';
import type { FacilityObject } from '../../types/welding';
import { formatApiErrorForUser } from '../../utils/apiErrorTranslator';

interface IncomingControlResponsibleCatalogTabProps {
  activeFacility: FacilityObject | null;
  responsiblePersons: ResponsiblePerson[];
  headerDefaults: IncomingControlHeaderDefaults;
  canWrite: boolean;
  onSavePerson: (payload: {
    id?: string;
    facilityId: string;
    organization: string;
    position: string;
    fullName: string;
    roleLabel?: string;
  }) => Promise<void>;
  onDeletePerson: (id: string) => Promise<void>;
  onSaveHeaderDefaults: (
    facilityId: string,
    defaults: IncomingControlHeaderDefaults
  ) => Promise<void>;
}

export const IncomingControlResponsibleCatalogTab: React.FC<
  IncomingControlResponsibleCatalogTabProps
> = ({
  activeFacility,
  responsiblePersons,
  headerDefaults,
  canWrite,
  onSavePerson,
  onDeletePerson,
  onSaveHeaderDefaults,
}) => {
  // Responsible person form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [organization, setOrganization] = useState('');
  const [position, setPosition] = useState('');
  const [fullName, setFullName] = useState('');
  const [savingPerson, setSavingPerson] = useState(false);
  const [personError, setPersonError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Per-facility prefilled act header defaults state
  const [orgMinistry, setOrgMinistry] = useState(headerDefaults.orgMinistry);
  const [orgTrust, setOrgTrust] = useState(headerDefaults.orgTrust);
  const [orgSmu, setOrgSmu] = useState(headerDefaults.orgSmu);
  const [orgSite, setOrgSite] = useState(headerDefaults.orgSite);
  const [constructionProject, setConstructionProject] = useState(
    headerDefaults.constructionProject
  );
  const [constructionObject, setConstructionObject] = useState(
    headerDefaults.constructionObject || activeFacility?.name || ''
  );
  const [pipelineBinding, setPipelineBinding] = useState(headerDefaults.pipelineBinding);
  const [savingDefaults, setSavingDefaults] = useState(false);
  const [defaultsSaved, setDefaultsSaved] = useState(false);
  const [defaultsError, setDefaultsError] = useState<string | null>(null);

  useEffect(() => {
    setOrgMinistry(headerDefaults.orgMinistry);
    setOrgTrust(headerDefaults.orgTrust);
    setOrgSmu(headerDefaults.orgSmu);
    setOrgSite(headerDefaults.orgSite);
    setConstructionProject(headerDefaults.constructionProject);
    setConstructionObject(headerDefaults.constructionObject || activeFacility?.name || '');
    setPipelineBinding(headerDefaults.pipelineBinding);
  }, [activeFacility?.name, headerDefaults]);

  const resetPersonForm = () => {
    setEditingId(null);
    setOrganization('');
    setPosition('');
    setFullName('');
    setPersonError(null);
  };

  const handleEditPerson = (p: ResponsiblePerson) => {
    setEditingId(p.id);
    setOrganization(p.organization);
    setPosition(p.position);
    setFullName(p.fullName);
    setPersonError(null);
  };

  const handleSavePerson = async (e: React.FormEvent) => {
    e.preventDefault();
    setPersonError(null);
    if (!activeFacility) {
      setPersonError('Сначала выберите объект строительства в верхней панели программы.');
      return;
    }
    if (!organization.trim() || !position.trim() || !fullName.trim()) {
      setPersonError('Заполните организацию, должность и ФИО.');
      return;
    }
    setSavingPerson(true);
    try {
      await onSavePerson({
        id: editingId || undefined,
        facilityId: activeFacility.id,
        organization: organization.trim(),
        position: position.trim(),
        fullName: fullName.trim(),
      });
      resetPersonForm();
    } catch (err) {
      setPersonError(formatApiErrorForUser(err, 'Не удалось сохранить запись.'));
    } finally {
      setSavingPerson(false);
    }
  };

  const handleSaveDefaults = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFacility) return;
    setSavingDefaults(true);
    setDefaultsSaved(false);
    setDefaultsError(null);
    try {
      await onSaveHeaderDefaults(activeFacility.id, {
        orgMinistry: orgMinistry.trim(),
        orgTrust: orgTrust.trim(),
        orgSmu: orgSmu.trim(),
        orgSite: orgSite.trim(),
        constructionProject: constructionProject.trim(),
        constructionObject: constructionObject.trim(),
        pipelineBinding: pipelineBinding.trim(),
      });
      setDefaultsSaved(true);
      window.setTimeout(() => setDefaultsSaved(false), 2500);
    } catch (err) {
      setDefaultsError(
        formatApiErrorForUser(err, 'Не удалось сохранить реквизиты шапки акта.')
      );
    } finally {
      setSavingDefaults(false);
    }
  };

  const scopedPersons = activeFacility
    ? responsiblePersons.filter((p) => p.facilityId === activeFacility.id)
    : responsiblePersons;

  return (
    <div className="space-y-5">
      {/* Section 1: Prefilled act header requisites for the current object (Reqs 11 & 12) */}
      <form
        onSubmit={(e) => void handleSaveDefaults(e)}
        className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-blue-600" />
            <h3 className="text-sm font-semibold text-slate-900">
              Реквизиты шапки акта по умолчанию
            </h3>
          </div>
          {canWrite && activeFacility && (
            <button
              type="submit"
              disabled={savingDefaults}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1e3799] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#192f85] disabled:opacity-50 transition-colors"
            >
              {defaultsSaved ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
              {defaultsSaved ? 'Сохранено' : 'Сохранить реквизиты'}
            </button>
          )}
        </div>

        {defaultsError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {defaultsError}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Министерство
            </label>
            <input
              type="text"
              value={orgMinistry}
              onChange={(e) => setOrgMinistry(e.target.value)}
              disabled={!canWrite}
              placeholder="Ведомство или министерство"
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-800 disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Объединение, трест
            </label>
            <input
              type="text"
              value={orgTrust}
              onChange={(e) => setOrgTrust(e.target.value)}
              disabled={!canWrite}
              placeholder="Наименование объединения или треста"
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-800 disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              СМУ, СУ, ПМК, КТП
            </label>
            <input
              type="text"
              value={orgSmu}
              onChange={(e) => setOrgSmu(e.target.value)}
              disabled={!canWrite}
              placeholder="Наименование строительно-монтажного управления"
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-800 disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Участок
            </label>
            <input
              type="text"
              value={orgSite}
              onChange={(e) => setOrgSite(e.target.value)}
              disabled={!canWrite}
              placeholder="Участок производства работ"
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-800 disabled:bg-slate-50"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Строительство
            </label>
            <input
              type="text"
              value={constructionProject}
              onChange={(e) => setConstructionProject(e.target.value)}
              disabled={!canWrite}
              placeholder="Наименование стройки / проекта"
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-800 disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Объект
            </label>
            <input
              type="text"
              value={constructionObject}
              onChange={(e) => setConstructionObject(e.target.value)}
              disabled={!canWrite}
              placeholder="Наименование объекта строительства"
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-800 disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Привязка, км / ПК
            </label>
            <input
              type="text"
              value={pipelineBinding}
              onChange={(e) => setPipelineBinding(e.target.value)}
              disabled={!canWrite}
              placeholder="Участок трубопровода, км / ПК"
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-800 disabled:bg-slate-50"
            />
          </div>
        </div>
      </form>

      {/* Section 2: Catalog of responsible persons from different parties (Req 9) */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50/70">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-600" />
            <h3 className="text-sm font-semibold text-slate-900">
              Каталог ответственных лиц
            </h3>
            <span className="text-xs text-slate-400 tabular-nums">
              · {scopedPersons.length}
            </span>
          </div>
        </div>

        {canWrite && (
          <form
            onSubmit={(e) => void handleSavePerson(e)}
            className="p-4 border-b border-slate-200 bg-slate-50/40 space-y-2.5"
          >
            {personError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {personError}
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
              <div className="md:col-span-4">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Организация *
                </label>
                <input
                  type="text"
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  placeholder="Например: ООО «СтройМонтаж»"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Должность *
                </label>
                <input
                  type="text"
                  value={position}
                  onChange={(e) => setPosition(e.target.value)}
                  placeholder="Инженер СК / Начальник участка"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  ФИО *
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Иванов И.И."
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800"
                />
              </div>
              <div className="md:col-span-2 flex items-center gap-1.5">
                <button
                  type="submit"
                  disabled={savingPerson || !activeFacility}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1e3799] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#192f85] disabled:opacity-50 transition-colors"
                >
                  {editingId ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  {editingId ? 'Сохранить' : 'Добавить'}
                </button>
                {editingId && (
                  <button
                    type="button"
                    onClick={resetPersonForm}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
                  >
                    Отмена
                  </button>
                )}
              </div>
            </div>
          </form>
        )}

        {scopedPersons.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            В каталоге пока нет ответственных лиц. Добавьте представителей сторон, чтобы выбирать их при оформлении актов входного контроля.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-2.5 text-left font-medium">Организация</th>
                  <th className="px-4 py-2.5 text-left font-medium">Должность</th>
                  <th className="px-4 py-2.5 text-left font-medium">ФИО</th>
                  {canWrite && (
                    <th className="px-4 py-2.5 text-right font-medium w-28">Действия</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scopedPersons.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 text-slate-800 font-medium">{p.organization}</td>
                    <td className="px-4 py-2.5 text-slate-600">{p.position}</td>
                    <td className="px-4 py-2.5 text-slate-900">{p.fullName}</td>
                    {canWrite && (
                      <td className="px-4 py-2.5 text-right">
                        {confirmDeleteId === p.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                void onDeletePerson(p.id).catch((err) => {
                                  setPersonError(
                                    formatApiErrorForUser(err, 'Не удалось удалить запись.')
                                  );
                                });
                                setConfirmDeleteId(null);
                              }}
                              className="rounded px-2 py-1 text-xs font-medium bg-rose-600 text-white hover:bg-rose-700"
                            >
                              Удалить
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded px-2 py-1 text-xs text-slate-600 hover:bg-slate-100"
                            >
                              Нет
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleEditPerson(p)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                              title="Редактировать"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(p.id)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                              title="Удалить"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
