import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  FileText,
  Loader2,
  Lock,
  Save,
} from 'lucide-react';
import type {
  FacilityObject,
  FacilityOrganizationRoleKey,
  FacilityOrganizationsMap,
} from '../../types/welding';
import type { SaveFacilityPassportPayload } from '../../hooks/directories/useFacilityPassportActions';
import {
  FACILITY_ORG_ROLE_META,
  hasOrganizationRequisitesData,
  normalizeFacilityOrganizations,
  resolveFacilityDocumentNaming,
} from '../../utils/facilityPassport';
import { FacilityOrganizationCard } from './FacilityOrganizationCard';

const ORG_ROLE_ORDER: FacilityOrganizationRoleKey[] = [
  'customer',
  'contractor',
  'designer',
  'customerSk',
];

export interface FacilityPassportTabProps {
  facility: FacilityObject | null;
  facilities: FacilityObject[];
  canEditPassport: boolean;
  onSelectFacility?: (facilityName: string) => void;
  onSavePassport?: (
    facilityIdOrName: string,
    payload: SaveFacilityPassportPayload
  ) => Promise<{ ok: boolean; error?: string; facility?: FacilityObject }>;
  onClose: () => void;
}

export const FacilityPassportTab: React.FC<FacilityPassportTabProps> = ({
  facility,
  facilities,
  canEditPassport,
  onSelectFacility,
  onSavePassport,
  onClose,
}) => {
  const [name, setName] = useState('');
  const [shortName, setShortName] = useState('');
  const [projectName, setProjectName] = useState('');
  const [objectFullName, setObjectFullName] = useState('');
  const [subObjectName, setSubObjectName] = useState('');
  const [fullName, setFullName] = useState('');
  const [address, setAddress] = useState('');
  const [latitudeInput, setLatitudeInput] = useState('');
  const [longitudeInput, setLongitudeInput] = useState('');
  const [organizations, setOrganizations] = useState<FacilityOrganizationsMap>(() =>
    normalizeFacilityOrganizations(null)
  );
  const [activeOrgRole, setActiveOrgRole] =
    useState<FacilityOrganizationRoleKey>('customer');

  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!facility) return;
    setName(facility.name || '');
    setShortName(facility.shortName || '');
    setProjectName(facility.projectName || '');
    setObjectFullName(facility.objectFullName || '');
    setSubObjectName(facility.subObjectName || '');
    setFullName(facility.fullName || '');
    setAddress(facility.address || '');
    setLatitudeInput(
      facility.latitude !== undefined && facility.latitude !== null && Number.isFinite(facility.latitude)
        ? String(facility.latitude)
        : ''
    );
    setLongitudeInput(
      facility.longitude !== undefined && facility.longitude !== null && Number.isFinite(facility.longitude)
        ? String(facility.longitude)
        : ''
    );
    setOrganizations(normalizeFacilityOrganizations(facility.organizations));
    setErrorMsg(null);
    setSuccessMsg(null);
  }, [
    facility?.id,
    facility?.name,
    facility?.version,
    facility?.address,
    facility?.latitude,
    facility?.longitude,
  ]);

  const previewNaming = useMemo(() => {
    const draftFacility: FacilityObject = {
      id: facility?.id || 'draft',
      name: name.trim() || facility?.name || '',
      shortName: shortName.trim() || name.trim() || facility?.shortName || '',
      fullName: fullName.trim() || undefined,
      projectName: projectName.trim() || undefined,
      objectFullName: objectFullName.trim() || undefined,
      subObjectName: subObjectName.trim() || undefined,
      organizations,
      region: facility?.region || '',
      latitude: facility?.latitude ?? 55,
      longitude: facility?.longitude ?? 55,
      rdCodes: facility?.rdCodes || [],
    };
    return resolveFacilityDocumentNaming(draftFacility);
  }, [
    facility,
    fullName,
    name,
    objectFullName,
    organizations,
    projectName,
    shortName,
    subObjectName,
  ]);

  const rdSubObjectOverrides = useMemo(() => {
    return (facility?.rdCodes || []).filter(
      (rc) => Boolean(rc.subObjectName && rc.subObjectName.trim())
    );
  }, [facility?.rdCodes]);

  const isRenamingWorkingName =
    Boolean(facility?.name) &&
    name.trim().length > 0 &&
    name.trim() !== (facility?.name || '').trim();

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!facility || !onSavePassport || !canEditPassport || isSaving) return;
    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorMsg('Укажите рабочее наименование объекта в программе.');
      return;
    }

    const parseCoord = (raw: string, min: number, max: number, label: string): number | null | 'invalid' => {
      const cleaned = raw.trim().replace(',', '.');
      if (!cleaned) return null;
      const num = Number(cleaned);
      if (!Number.isFinite(num) || num < min || num > max) {
        setErrorMsg(`${label} должна быть числом от ${min} до ${max}.`);
        return 'invalid';
      }
      return num;
    };

    const parsedLat = parseCoord(latitudeInput, -90, 90, 'Широта объекта');
    if (parsedLat === 'invalid') return;
    const parsedLon = parseCoord(longitudeInput, -180, 180, 'Долгота объекта');
    if (parsedLon === 'invalid') return;

    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSaving(true);
    try {
      const res = await onSavePassport(facility.id || facility.name, {
        name: trimmedName,
        shortName: shortName.trim() || trimmedName,
        fullName: fullName.trim(),
        projectName: projectName.trim(),
        objectFullName: objectFullName.trim(),
        subObjectName: subObjectName.trim(),
        address: address.trim(),
        latitude: parsedLat,
        longitude: parsedLon,
        organizations,
      });
      if (!res.ok) {
        setErrorMsg(res.error || 'Не удалось сохранить паспорт объекта.');
        return;
      }
      setSuccessMsg('Паспорт объекта и реквизиты участников сохранены.');
      if (res.facility && res.facility.name !== facility.name) {
        onSelectFacility?.(res.facility.name);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error && err.message
          ? err.message
          : 'Ошибка при сохранении паспорта объекта.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  if (!facility) {
    return (
      <div className="p-6 text-center text-xs text-slate-500">
        Выберите объект строительства для просмотра паспорта.
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => void handleSave(e)}
      className="flex-1 flex flex-col min-h-0"
    >
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
        {/* Переключатель объекта и статус доступа */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {facilities.length > 0 && (
            <div className="flex-1 min-w-[240px]">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Объект строительства
              </label>
              <select
                value={facility.name}
                onChange={(e) => onSelectFacility?.(e.target.value)}
                className="w-full h-9 px-3 bg-white border border-slate-300 rounded-xl font-medium text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#1e3799]"
              >
                {facilities.map((f) => (
                  <option key={f.id} value={f.name}>
                    {f.name}
                    {f.shortName && f.shortName !== f.name ? ` · ${f.shortName}` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {!canEditPassport && (
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-slate-500 shrink-0" />
            <span>
              Режим просмотра. Изменение наименований объекта и реквизитов организаций доступно только суперадминистратору.
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 text-xs font-medium flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-medium flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Блок 1: Многоуровневое наименование */}
        <section className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 sm:p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#1e3799] shrink-0" />
            <h3 className="text-xs sm:text-sm font-bold text-slate-900">
              Наименование проекта, объекта и подобъекта
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-7">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Рабочее наименование в программе *
              </label>
              <input
                type="text"
                readOnly={!canEditPassport}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                placeholder="Например: КС-9 Дальнереченская"
                className={`w-full h-9 px-3 rounded-lg border text-xs font-semibold focus:outline-none ${
                  canEditPassport
                    ? 'bg-white border-slate-300 text-slate-900 focus:border-[#1e3799] focus:ring-2 focus:ring-[#1e3799]/15'
                    : 'bg-slate-100 border-slate-200 text-slate-700'
                }`}
              />
            </div>

            <div className="sm:col-span-5">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Краткое наименование для таблиц
              </label>
              <input
                type="text"
                readOnly={!canEditPassport}
                value={shortName}
                onChange={(e) => {
                  setShortName(e.target.value);
                  setSuccessMsg(null);
                }}
                placeholder="Например: КС-9"
                className={`w-full h-9 px-3 rounded-lg border text-xs focus:outline-none ${
                  canEditPassport
                    ? 'bg-white border-slate-300 text-slate-900 focus:border-[#1e3799] focus:ring-2 focus:ring-[#1e3799]/15'
                    : 'bg-slate-100 border-slate-200 text-slate-700'
                }`}
              />
            </div>
          </div>

          {isRenamingWorkingName && (
            <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-[11px] font-medium flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                При изменении рабочего наименования все связанные линии, ЛРВ, стыки, техкарты, акты входного контроля, заявки ЛНК и допуски сварщиков обновятся автоматически.
              </span>
            </div>
          )}

          <div className="space-y-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Проект / Стройка
              </label>
              <input
                type="text"
                readOnly={!canEditPassport}
                value={projectName}
                onChange={(e) => {
                  setProjectName(e.target.value);
                  setSuccessMsg(null);
                }}
                placeholder="Например: Магистральный газопровод «Сахалин – Хабаровск – Владивосток»"
                className={`w-full h-9 px-3 rounded-lg border text-xs focus:outline-none ${
                  canEditPassport
                    ? 'bg-white border-slate-300 text-slate-900 focus:border-[#1e3799] focus:ring-2 focus:ring-[#1e3799]/15'
                    : 'bg-slate-100 border-slate-200 text-slate-700'
                }`}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Полное наименование объекта строительства
              </label>
              <textarea
                rows={2}
                readOnly={!canEditPassport}
                value={objectFullName}
                onChange={(e) => {
                  setObjectFullName(e.target.value);
                  setSuccessMsg(null);
                }}
                placeholder="Например: Этап 12.1. КС-9 «Дальнереченская». Два технологических модуля мощностью ГПА 16 МВт каждый"
                className={`w-full px-3 py-2 rounded-lg border text-xs leading-relaxed resize-y focus:outline-none ${
                  canEditPassport
                    ? 'bg-white border-slate-300 text-slate-900 focus:border-[#1e3799] focus:ring-2 focus:ring-[#1e3799]/15'
                    : 'bg-slate-100 border-slate-200 text-slate-700'
                }`}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Подобъект по умолчанию
                </label>
                <input
                  type="text"
                  readOnly={!canEditPassport}
                  value={subObjectName}
                  onChange={(e) => {
                    setSubObjectName(e.target.value);
                    setSuccessMsg(null);
                  }}
                  placeholder="Например: Внутриплощадочные сети технологического газа"
                  className={`w-full h-9 px-3 rounded-lg border text-xs focus:outline-none ${
                    canEditPassport
                      ? 'bg-white border-slate-300 text-slate-900 focus:border-[#1e3799] focus:ring-2 focus:ring-[#1e3799]/15'
                      : 'bg-slate-100 border-slate-200 text-slate-700'
                  }`}
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Запасное сводное наименование
                </label>
                <input
                  type="text"
                  readOnly={!canEditPassport}
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    setSuccessMsg(null);
                  }}
                  placeholder="Используется, если объект и подобъект не заданы отдельно"
                  className={`w-full h-9 px-3 rounded-lg border text-xs focus:outline-none ${
                    canEditPassport
                      ? 'bg-white border-slate-300 text-slate-900 focus:border-[#1e3799] focus:ring-2 focus:ring-[#1e3799]/15'
                      : 'bg-slate-100 border-slate-200 text-slate-700'
                  }`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-6">
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Адрес объекта
                </label>
                <input
                  type="text"
                  readOnly={!canEditPassport}
                  value={address}
                  onChange={(e) => {
                    setAddress(e.target.value);
                    setSuccessMsg(null);
                  }}
                  placeholder="Субъект РФ, населённый пункт, участок трассы"
                  className={`w-full h-9 px-3 rounded-lg border text-xs focus:outline-none ${
                    canEditPassport
                      ? 'bg-white border-slate-300 text-slate-900 focus:border-[#1e3799] focus:ring-2 focus:ring-[#1e3799]/15'
                      : 'bg-slate-100 border-slate-200 text-slate-700'
                  }`}
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Широта, °
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  readOnly={!canEditPassport}
                  value={latitudeInput}
                  onChange={(e) => {
                    setLatitudeInput(e.target.value);
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  placeholder="Например: 66.5300"
                  className={`w-full h-9 px-3 rounded-lg border text-xs font-mono tabular-nums focus:outline-none ${
                    canEditPassport
                      ? 'bg-white border-slate-300 text-slate-900 focus:border-[#1e3799] focus:ring-2 focus:ring-[#1e3799]/15'
                      : 'bg-slate-100 border-slate-200 text-slate-700'
                  }`}
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Долгота, °
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  readOnly={!canEditPassport}
                  value={longitudeInput}
                  onChange={(e) => {
                    setLongitudeInput(e.target.value);
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  placeholder="Например: 66.6000"
                  className={`w-full h-9 px-3 rounded-lg border text-xs font-mono tabular-nums focus:outline-none ${
                    canEditPassport
                      ? 'bg-white border-slate-300 text-slate-900 focus:border-[#1e3799] focus:ring-2 focus:ring-[#1e3799]/15'
                      : 'bg-slate-100 border-slate-200 text-slate-700'
                  }`}
                />
              </div>
            </div>
          </div>

          {/* Предпросмотр объединения для документов */}
          <div className="rounded-lg bg-white border border-slate-200 p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#1e3799]">
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>Формирование наименований для исполнительной документации</span>
            </div>
            <div className="space-y-1 text-xs">
              <div>
                <span className="text-slate-500 font-medium">Объект и подобъект: </span>
                <span className="font-semibold text-slate-900">
                  {previewNaming.objectWithSubobject || '—'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 font-medium">Проект, объект и подобъект: </span>
                <span className="font-semibold text-slate-900">
                  {previewNaming.fullProjectObjectTitle || '—'}
                </span>
              </div>
            </div>

            {rdSubObjectOverrides.length > 0 && (
              <div className="pt-2 border-t border-slate-100 space-y-1">
                <div className="text-[11px] font-semibold text-slate-600">
                  Уточнённые подобъекты по шифрам РД из СВОК:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {rdSubObjectOverrides.map((rc) => (
                    <span
                      key={rc.code}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-[11px] text-slate-800"
                    >
                      <span className="font-mono font-bold text-[#1e3799]">{rc.code}</span>
                      <span className="text-slate-400">→</span>
                      <span>{rc.subObjectName}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Блок 2: Участники строительства */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs sm:text-sm font-bold text-slate-900">
              Реквизиты участников строительства
            </h3>
            <span className="text-[11px] text-slate-500">
              Используются для автозаполнения актов, журналов и паспортов ЛНК
            </span>
          </div>

          <div
            className="grid grid-cols-2 sm:grid-cols-4 gap-1.5"
            role="tablist"
            aria-label="Организации участники строительства"
          >
            {ORG_ROLE_ORDER.map((roleKey) => {
              const meta = FACILITY_ORG_ROLE_META[roleKey];
              const active = activeOrgRole === roleKey;
              const hasData = hasOrganizationRequisitesData(organizations[roleKey]);
              return (
                <button
                  key={roleKey}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveOrgRole(roleKey)}
                  className={`h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    active
                      ? 'bg-[#1e3799] border-[#1e3799] text-white shadow-xs'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50 hover:border-slate-400'
                  }`}
                >
                  <span className="truncate">{meta.label}</span>
                  {hasData && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        active ? 'bg-emerald-300' : 'bg-emerald-500'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          <FacilityOrganizationCard
            roleKey={activeOrgRole}
            value={organizations[activeOrgRole]}
            canEdit={canEditPassport}
            onChange={(nextOrg) => {
              setSuccessMsg(null);
              setOrganizations((prev) => ({
                ...prev,
                [activeOrgRole]: nextOrg,
              }));
            }}
          />
        </section>
      </div>

      {/* Футер */}
      <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
        <div className="text-[11px] text-slate-500 truncate">
          {facility.name}
          {previewNaming.customerName ? ` · Заказчик: ${previewNaming.customerName}` : ''}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
          >
            Закрыть
          </button>
          {canEditPassport && onSavePassport && (
            <button
              type="submit"
              disabled={isSaving || !name.trim()}
              className="px-5 py-2 rounded-xl text-xs font-bold bg-[#1e3799] hover:bg-[#152a77] text-white transition-all shadow-sm hover:shadow disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
            >
              {isSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{isSaving ? 'Сохранение...' : 'Сохранить паспорт объекта'}</span>
            </button>
          )}
        </div>
      </div>
    </form>
  );
};
